// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {RecordRegistry} from "./RecordRegistry.sol";
import {OrderRandomizer} from "./OrderRandomizer.sol";
import {IAutomationCompatible} from "./interfaces/External.sol";

enum OrderMode {
    Fixed, // order of joining
    Random, // drawn with Chainlink VRF once the circle is full
    Auction // members bid a discount to receive early
}

struct CircleParams {
    address token;
    uint256 contribution; // token units per member per round
    uint8 members; // 4 to 20
    uint32 roundLength; // seconds
    uint32 gracePeriod; // seconds after a round's deadline in which a payment counts as late
    OrderMode orderMode;
    uint16 collateralBps; // 0 to 10000
}

/// @title OrbitCircle
/// @notice One savings circle (the brief's "CircleVault"). The pot is held by this contract.
///
/// Rules:
/// - Collateral covers what you could fail to pay: with a fixed order,
///   contribution * max(position - 1, members - position) * collateralBps / 10000.
///   With a random or auction order your turn is not known when you join, so everyone posts
///   contribution * (members - 1) * collateralBps / 10000.
/// - Paying by the deadline is "on time"; within the grace period "late"; after that "missed",
///   and the payment is taken from your collateral.
/// - A member who has missed any payment forfeits their payout. That pot stays in the vault
///   (the reserve) and covers later shortfalls. Whatever is left goes back, at the end, to
///   members who never missed a payment.
/// - Auction: the highest bidder receives the pot less their bid. The bid is shared among the
///   other members who never missed.
/// - If collateral and reserve cannot cover a miss, the recipient is paid less. The shortfall
///   is stored and emitted, never silent.
///
/// UNAUDITED TESTNET DRAFT. Do not use with real money.
contract OrbitCircle is ReentrancyGuard, IAutomationCompatible {
    using SafeERC20 for IERC20;

    enum State {
        Open,
        Active,
        Completed
    }

    uint256 public constant MIN_MEMBERS = 4;
    uint256 public constant MAX_MEMBERS = 20;
    uint256 public constant MIN_ROUND = 5 minutes; // short on purpose, for testnet demos
    uint256 public constant JOIN_WINDOW = 30 days;
    uint256 public constant DRAW_RETRY = 1 hours;

    // ---- parameters (immutable) ----
    IERC20 public immutable token;
    uint256 public immutable contribution;
    uint256 public immutable memberCount;
    uint256 public immutable collateralBps;
    uint256 public immutable roundDuration;
    uint256 public immutable gracePeriod;
    OrderMode public immutable orderMode;
    uint256 public immutable createdAt;
    RecordRegistry public immutable registry; // zero for a circle not made by the factory
    address public immutable demoOperator; // may skip months; zero turns skipping off
    OrderRandomizer public immutable randomizer; // zero when random order is unavailable

    // ---- state ----
    struct Member {
        uint8 seat; // order of joining, 1-based; 0 = not a member
        uint8 position; // round in which they receive; 0 = not decided yet
        uint32 onTime;
        uint32 late;
        uint32 defaults;
        bool claimed;
        uint256 collateral;
        uint256 earnings; // share of auction discounts
    }

    /// @notice What a round actually paid.
    struct RoundResult {
        address recipient;
        uint256 paidOut;
        uint256 shortfall;
        uint256 discount; // auction: the winning bid, shared with others
        bool forfeited; // recipient had missed a payment, so nothing was paid out
    }

    struct Bid {
        address bidder;
        uint256 discount;
    }

    address[] public members; // index = seat - 1
    mapping(address => Member) public memberInfo;
    mapping(uint256 => address) public recipientAt; // round => member, once decided
    mapping(uint256 => mapping(address => bool)) public paid; // round => member => paid
    mapping(uint256 => RoundResult) public roundResult;
    mapping(uint256 => Bid) public highestBid;
    uint256 public startTime; // 0 until the circle starts
    uint256 public settledRounds;
    uint256 public reserve;
    uint256 public reserveShare; // per never-missed member, fixed after the last round
    uint256 public lastDrawRequest;

    // ---- events (the activity feed and timeline are built from these) ----
    event Joined(address indexed member, uint256 seat, uint256 collateral);
    event Started(uint256 startTime);
    event OrderDrawn(address[] order);
    event Contributed(uint256 indexed round, address indexed member, bool late);
    event Defaulted(uint256 indexed round, address indexed member, uint256 covered, uint256 shortfall);
    event BidPlaced(uint256 indexed round, address indexed member, uint256 discount);
    /// @dev Priya received `paidOut`; `shortfall` is what the pot was missing.
    event PaidOut(
        uint256 indexed round,
        address indexed recipient,
        uint256 paidOut,
        uint256 shortfall,
        bool forfeited,
        uint256 discount
    );
    event RoundAdvanced(uint256 round);
    event CircleCompleted();
    event Claimed(address indexed member, uint256 collateral, uint256 bonus);
    event MonthSkipped(uint256 indexed round, uint256 skippedSeconds);

    constructor(CircleParams memory p, RecordRegistry registry_, OrderRandomizer randomizer_, address demoOperator_) {
        require(p.token != address(0), "token");
        require(p.contribution > 0, "contribution");
        require(p.members >= MIN_MEMBERS && p.members <= MAX_MEMBERS, "members");
        require(p.collateralBps <= 10_000, "bps");
        require(p.roundLength >= MIN_ROUND, "duration");
        require(p.gracePeriod <= p.roundLength, "grace");
        require(p.orderMode != OrderMode.Random || address(randomizer_) != address(0), "no randomness");
        token = IERC20(p.token);
        contribution = p.contribution;
        memberCount = p.members;
        collateralBps = p.collateralBps;
        roundDuration = p.roundLength;
        gracePeriod = p.gracePeriod;
        orderMode = p.orderMode;
        createdAt = block.timestamp;
        registry = registry_;
        randomizer = randomizer_;
        demoOperator = demoOperator_;
    }

    // ---- demo clock ----

    /// @notice Time added by `skipMonth`. Round deadlines are measured against block time plus this.
    uint256 public timeSkipped;

    function clock() public view returns (uint256) {
        return block.timestamp + timeSkipped;
    }

    /// @notice DEMO ONLY. Jumps this circle's clock to the end of the oldest open round, so it can be
    /// settled now. A real savings circle must never have this.
    function skipMonth() external {
        require(msg.sender == demoOperator, "not operator");
        uint256 r = settledRounds + 1;
        require(startTime != 0 && r <= memberCount, "not running");
        uint256 due = deadline(r) + gracePeriod;
        require(clock() < due, "already due");
        uint256 jump = due - clock();
        timeSkipped += jump;
        emit MonthSkipped(r, jump);
    }

    // ---- views ----

    /// @notice Collateral for the member who takes seat `seat` (the position, with a fixed order).
    function collateralFor(uint256 seat) public view returns (uint256) {
        uint256 worst = memberCount - 1;
        if (orderMode == OrderMode.Fixed) {
            uint256 before = seat - 1; // rounds you could skip before your turn
            uint256 afterTurn = memberCount - seat; // rounds you could skip after your turn
            worst = before > afterTurn ? before : afterTurn;
        }
        return (contribution * worst * collateralBps) / 10_000;
    }

    /// @notice 0 before start, 1..memberCount while running, memberCount + 1 after the last deadline.
    function currentRound() public view returns (uint256) {
        if (startTime == 0) return 0;
        uint256 r = (clock() - startTime) / roundDuration + 1;
        return r > memberCount ? memberCount + 1 : r;
    }

    function state() external view returns (State) {
        if (startTime == 0) return State.Open;
        return settledRounds == memberCount ? State.Completed : State.Active;
    }

    function deadline(uint256 round) public view returns (uint256) {
        return startTime + round * roundDuration;
    }

    /// @notice The round `member` would pay now, or 0 if nothing is due.
    function dueRound(address member) public view returns (uint256) {
        uint256 last = currentRound();
        if (last > memberCount) last = memberCount;
        for (uint256 r = settledRounds + 1; r <= last; r++) {
            if (!paid[r][member] && clock() < deadline(r) + gracePeriod) return r;
        }
        return 0;
    }

    function membersLength() external view returns (uint256) {
        return members.length;
    }

    function record(address member) external view returns (uint32 onTime, uint32 late, uint32 defaults) {
        Member storage m = memberInfo[member];
        return (m.onTime, m.late, m.defaults);
    }

    // ---- joining ----

    /// @notice Join and lock collateral. Nobody can choose their payout position.
    function join() external nonReentrant {
        require(startTime == 0, "started");
        // Joining closes when refunds open. Otherwise a member could take their deposit back and the
        // circle could still fill and start, leaving them in it with nothing at stake.
        require(block.timestamp <= createdAt + JOIN_WINDOW, "join closed");
        require(members.length < memberCount, "full");
        require(memberInfo[msg.sender].seat == 0, "already member");

        uint256 seat = members.length + 1;
        uint256 collateral = collateralFor(seat);
        Member storage m = memberInfo[msg.sender];
        m.seat = uint8(seat);
        m.collateral = collateral;
        if (orderMode == OrderMode.Fixed) {
            m.position = uint8(seat);
            recipientAt[seat] = msg.sender;
        }
        members.push(msg.sender);
        emit Joined(msg.sender, seat, collateral);

        if (collateral > 0) token.safeTransferFrom(msg.sender, address(this), collateral);

        if (members.length == memberCount) {
            if (orderMode == OrderMode.Random) _requestDraw();
            else _start();
        }
    }

    /// @notice Ask for the random draw again if the first request was never answered.
    function requestDraw() external nonReentrant {
        require(orderMode == OrderMode.Random && startTime == 0 && members.length == memberCount, "no draw due");
        require(memberInfo[msg.sender].seat != 0, "not member");
        require(block.timestamp >= lastDrawRequest + DRAW_RETRY, "too soon");
        _requestDraw();
    }

    /// @notice The randomizer delivers the verified random number; this shuffles the order.
    function setOrder(uint256 seed) external {
        require(msg.sender == address(randomizer), "not randomizer");
        // A second answer, or one arriving after refunds opened, changes nothing.
        if (startTime != 0 || members.length != memberCount || block.timestamp > createdAt + JOIN_WINDOW) return;

        address[] memory order = members;
        for (uint256 i = order.length - 1; i > 0; i--) {
            uint256 j = uint256(keccak256(abi.encode(seed, i))) % (i + 1);
            (order[i], order[j]) = (order[j], order[i]);
        }
        for (uint256 i = 0; i < order.length; i++) {
            recipientAt[i + 1] = order[i];
            memberInfo[order[i]].position = uint8(i + 1);
        }
        emit OrderDrawn(order);
        _start();
    }

    // ---- paying ----

    /// @notice Pay the oldest round you still owe that has not closed.
    function contribute() external nonReentrant {
        require(memberInfo[msg.sender].seat != 0, "not member");
        uint256 r = dueRound(msg.sender);
        require(r != 0, "nothing due");
        bool isLate = clock() >= deadline(r);

        paid[r][msg.sender] = true;
        if (isLate) memberInfo[msg.sender].late += 1;
        else memberInfo[msg.sender].onTime += 1;
        emit Contributed(r, msg.sender, isLate);
        if (address(registry) != address(0)) registry.recordPayment(msg.sender, uint8(r), isLate);
        token.safeTransferFrom(msg.sender, address(this), contribution);
    }

    /// @notice Auction mode: offer to take this round's pot early for `discount` less.
    function bid(uint256 discount) external nonReentrant {
        require(orderMode == OrderMode.Auction, "not an auction");
        uint256 r = settledRounds + 1;
        require(startTime != 0 && r <= memberCount && clock() < deadline(r), "bidding closed");
        require(currentRound() >= r, "round not open");
        Member storage m = memberInfo[msg.sender];
        require(m.seat != 0 && m.position == 0 && m.defaults == 0, "cannot bid");
        require(discount > highestBid[r].discount, "bid too low");
        require(discount <= (contribution * memberCount) / 2, "bid too high");
        highestBid[r] = Bid(msg.sender, discount);
        emit BidPlaced(r, msg.sender, discount);
    }

    // ---- closing rounds ----

    function checkUpkeep(bytes calldata) external view returns (bool upkeepNeeded, bytes memory performData) {
        upkeepNeeded = _roundIsDue();
        performData = "";
    }

    /// @notice Chainlink Automation calls this when `checkUpkeep` says a round is due.
    function performUpkeep(bytes calldata) external nonReentrant {
        _settle();
    }

    /// @notice The same, for any person: after a round and its grace period, anyone can close it.
    function settleRound() external nonReentrant {
        _settle();
    }

    function _roundIsDue() private view returns (bool) {
        uint256 r = settledRounds + 1;
        return startTime != 0 && r <= memberCount && clock() >= deadline(r) + gracePeriod;
    }

    function _settle() private {
        require(_roundIsDue(), "round open");
        uint256 r = ++settledRounds;
        uint256 expected = contribution * memberCount;
        uint256 uncovered = _coverMisses(r);
        address recipient = orderMode == OrderMode.Auction ? _pickAuctionWinner(r) : recipientAt[r];

        RoundResult memory result;
        result.recipient = recipient;
        uint256 collected = expected - uncovered;

        if (memberInfo[recipient].defaults > 0) {
            result.forfeited = true;
            reserve += collected; // stays in the vault
        } else {
            uint256 fromReserve = reserve < uncovered ? reserve : uncovered;
            reserve -= fromReserve;
            uint256 pot = collected + fromReserve;
            if (orderMode == OrderMode.Auction && highestBid[r].bidder == recipient) {
                result.discount = _shareDiscount(recipient, highestBid[r].discount, pot);
            }
            result.paidOut = pot - result.discount;
        }
        result.shortfall = result.forfeited ? expected : expected - result.paidOut - result.discount;

        roundResult[r] = result;
        emit PaidOut(r, recipient, result.paidOut, result.shortfall, result.forfeited, result.discount);

        if (r == memberCount) {
            _fixReserveShare();
            emit CircleCompleted();
        } else {
            emit RoundAdvanced(r + 1);
        }
        if (result.paidOut > 0) token.safeTransfer(recipient, result.paidOut);
    }

    /// @return uncovered the part of the missed payments that collateral could not cover
    function _coverMisses(uint256 r) private returns (uint256 uncovered) {
        uint256 count = members.length;
        for (uint256 i = 0; i < count; i++) {
            address a = members[i];
            if (paid[r][a]) continue;
            Member storage m = memberInfo[a];
            uint256 covered = m.collateral < contribution ? m.collateral : contribution;
            m.collateral -= covered;
            m.defaults += 1;
            uncovered += contribution - covered;
            emit Defaulted(r, a, covered, contribution - covered);
            if (address(registry) != address(0)) registry.recordMissed(a, uint8(r));
        }
    }

    /// @dev The highest bidder if still in good standing, else the first member still waiting.
    function _pickAuctionWinner(uint256 r) private returns (address winner) {
        winner = highestBid[r].bidder;
        if (winner == address(0) || memberInfo[winner].defaults > 0) {
            uint256 count = members.length;
            for (uint256 i = 0; i < count; i++) {
                if (memberInfo[members[i]].position == 0) {
                    winner = members[i];
                    break;
                }
            }
        }
        memberInfo[winner].position = uint8(r);
        recipientAt[r] = winner;
    }

    /// @return shared how much of the bid was credited to other members
    function _shareDiscount(address winner, uint256 discount, uint256 pot) private returns (uint256 shared) {
        if (discount > pot) discount = pot;
        uint256 count = members.length;
        uint256 eligible;
        for (uint256 i = 0; i < count; i++) {
            if (members[i] != winner && memberInfo[members[i]].defaults == 0) eligible++;
        }
        if (eligible == 0) return 0;
        uint256 each = discount / eligible;
        for (uint256 i = 0; i < count; i++) {
            if (members[i] != winner && memberInfo[members[i]].defaults == 0) memberInfo[members[i]].earnings += each;
        }
        return each * eligible;
    }

    // ---- leaving ----

    /// @notice After the final round: take back leftover collateral, auction earnings, and a share
    /// of the reserve if you never missed. Also writes your "circle completed" record.
    function claimCollateral() external nonReentrant {
        require(settledRounds == memberCount, "not finished");
        Member storage m = memberInfo[msg.sender];
        require(m.seat != 0 && !m.claimed, "nothing");

        uint256 bonus = m.earnings + (m.defaults == 0 ? reserveShare : 0);
        uint256 amount = m.collateral + bonus;
        emit Claimed(msg.sender, m.collateral, bonus);
        m.claimed = true;
        m.collateral = 0;
        m.earnings = 0;
        if (address(registry) != address(0)) registry.recordCompleted(msg.sender);
        if (amount > 0) token.safeTransfer(msg.sender, amount);
    }

    /// @notice If the circle never started within JOIN_WINDOW, members take their collateral back.
    function refundUnstarted() external nonReentrant {
        require(startTime == 0, "started");
        require(block.timestamp > createdAt + JOIN_WINDOW, "window open");
        Member storage m = memberInfo[msg.sender];
        uint256 amount = m.collateral;
        require(m.seat != 0 && amount > 0, "nothing");
        m.collateral = 0;
        emit Claimed(msg.sender, amount, 0);
        token.safeTransfer(msg.sender, amount);
    }

    // ---- internal ----

    function _start() private {
        startTime = block.timestamp;
        emit Started(startTime);
    }

    function _requestDraw() private {
        lastDrawRequest = block.timestamp;
        randomizer.requestDraw();
    }

    function _fixReserveShare() private {
        uint256 count = members.length;
        uint256 eligible;
        for (uint256 i = 0; i < count; i++) {
            if (memberInfo[members[i]].defaults == 0) eligible++;
        }
        if (eligible > 0) reserveShare = reserve / eligible;
    }
}
