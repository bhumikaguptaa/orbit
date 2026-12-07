// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {RecordRegistry} from "./RecordRegistry.sol";

/// @title OrbitCircle
/// @notice One savings circle with a fixed payout order. The pot is held by this contract.
/// Position = order of joining. Round r pays position r.
///
/// Rules:
/// - Collateral = contribution * max(position - 1, members - position) * collateralBps / 10000.
///   It covers the worse of two risks: skipping before your turn, or leaving after it.
/// - A missed payment is taken from the member's collateral.
/// - A member who has missed any payment forfeits their payout. That pot stays in the vault
///   (the reserve) and covers later shortfalls. Whatever is left goes back, at the end, to
///   members who never missed a payment.
/// - If collateral and reserve cannot cover a miss, the recipient is paid less. The shortfall
///   is stored and emitted, never silent.
///
/// UNAUDITED TESTNET DRAFT. Do not use with real money.
contract OrbitCircle is ReentrancyGuard {
    using SafeERC20 for IERC20;

    // ---- parameters (immutable) ----
    IERC20 public immutable token;
    uint256 public immutable contribution; // token units per member per round
    uint256 public immutable memberCount; // 4 to 20
    uint256 public immutable collateralBps; // 0 to 10000
    uint256 public immutable roundDuration; // seconds
    uint256 public immutable createdAt;
    RecordRegistry public immutable registry; // zero for a circle not made by the factory

    uint256 public constant MIN_MEMBERS = 4;
    uint256 public constant MAX_MEMBERS = 20;
    uint256 public constant JOIN_WINDOW = 30 days;

    // ---- state ----
    struct Member {
        uint8 position; // 0 = not a member
        uint32 onTime;
        uint32 defaults;
        bool withdrawn;
        uint256 collateral;
    }

    /// @notice What a round actually paid. `shortfall` = expected pot minus paidOut.
    struct RoundResult {
        address recipient;
        uint256 paidOut;
        uint256 shortfall;
        bool forfeited; // recipient had missed a payment, so nothing was paid out
    }

    address[] public members; // index = position - 1
    mapping(address => Member) public memberInfo;
    mapping(uint256 => mapping(address => bool)) public paid; // round => member => paid
    mapping(uint256 => RoundResult) public roundResult;
    uint256 public startTime; // 0 until the circle is full
    uint256 public settledRounds;
    uint256 public reserve; // forfeited pots, kept to cover shortfalls
    uint256 public reserveShare; // per on-time member, fixed after the last round

    // ---- events (the activity feed and timeline are built from these) ----
    event Joined(address indexed member, uint256 position, uint256 collateral);
    event Started(uint256 startTime);
    event Paid(uint256 indexed round, address indexed member);
    event Defaulted(uint256 indexed round, address indexed member, uint256 covered, uint256 shortfall);
    /// @dev Priya received `paidOut` of `paidOut + shortfall`.
    event RoundSettled(
        uint256 indexed round, address indexed recipient, uint256 paidOut, uint256 shortfall, bool forfeited
    );
    event Withdrawn(address indexed member, uint256 collateral, uint256 reserveShare);

    constructor(
        address token_,
        uint256 contribution_,
        uint256 memberCount_,
        uint256 collateralBps_,
        uint256 roundDuration_,
        RecordRegistry registry_
    ) {
        require(token_ != address(0), "token");
        require(contribution_ > 0, "contribution");
        require(memberCount_ >= MIN_MEMBERS && memberCount_ <= MAX_MEMBERS, "members");
        require(collateralBps_ <= 10_000, "bps");
        require(roundDuration_ >= 1 hours, "duration");
        token = IERC20(token_);
        contribution = contribution_;
        memberCount = memberCount_;
        collateralBps = collateralBps_;
        roundDuration = roundDuration_;
        createdAt = block.timestamp;
        registry = registry_;
    }

    // ---- views ----

    /// @notice contribution * max(position - 1, members - position) * collateralBps / 10000
    function collateralFor(uint256 position) public view returns (uint256) {
        uint256 before = position - 1; // rounds you could skip before your turn
        uint256 afterTurn = memberCount - position; // rounds you could skip after your turn
        uint256 worst = before > afterTurn ? before : afterTurn;
        return (contribution * worst * collateralBps) / 10_000;
    }

    /// @notice 0 before start, 1..memberCount while running, memberCount + 1 after the last round.
    function currentRound() public view returns (uint256) {
        if (startTime == 0) return 0;
        uint256 r = (block.timestamp - startTime) / roundDuration + 1;
        return r > memberCount ? memberCount + 1 : r;
    }

    function membersLength() external view returns (uint256) {
        return members.length;
    }

    /// @notice Raw payment record for the future verifier.
    function record(address member) external view returns (uint32 onTime, uint32 defaults) {
        Member storage m = memberInfo[member];
        return (m.onTime, m.defaults);
    }

    // ---- actions ----

    /// @notice Join and lock collateral. Position is the order of joining; it cannot be chosen.
    function join() external nonReentrant {
        require(startTime == 0, "started");
        // Joining closes when refunds open. Otherwise a member could take their deposit back and the
        // circle could still fill and start, leaving them in it with nothing at stake.
        require(block.timestamp <= createdAt + JOIN_WINDOW, "join closed");
        require(members.length < memberCount, "full");
        require(memberInfo[msg.sender].position == 0, "already member");

        uint256 position = members.length + 1;
        uint256 collateral = collateralFor(position);
        memberInfo[msg.sender] =
            Member({position: uint8(position), onTime: 0, defaults: 0, withdrawn: false, collateral: collateral});
        members.push(msg.sender);
        emit Joined(msg.sender, position, collateral);

        if (collateral > 0) token.safeTransferFrom(msg.sender, address(this), collateral);

        if (members.length == memberCount) {
            startTime = block.timestamp;
            emit Started(startTime);
        }
    }

    /// @notice Pay this round's contribution. Allowed once per round, while the round is open.
    function pay() external nonReentrant {
        uint256 r = currentRound();
        require(r >= 1 && r <= memberCount, "not running");
        require(memberInfo[msg.sender].position != 0, "not member");
        require(!paid[r][msg.sender], "already paid");

        paid[r][msg.sender] = true;
        memberInfo[msg.sender].onTime += 1;
        emit Paid(r, msg.sender);
        if (address(registry) != address(0)) registry.recordPaid(msg.sender);
        token.safeTransferFrom(msg.sender, address(this), contribution);
    }

    /// @notice After a round ends, anyone can settle it: cover misses from collateral, then pay or forfeit.
    function settleRound() external nonReentrant {
        uint256 r = settledRounds + 1;
        require(startTime != 0 && r <= memberCount, "nothing to settle");
        require(block.timestamp >= startTime + r * roundDuration, "round open");

        settledRounds = r;
        uint256 expected = contribution * memberCount;
        uint256 uncovered; // misses that collateral could not cover

        for (uint256 i = 0; i < members.length; i++) {
            address a = members[i];
            if (paid[r][a]) continue;
            Member storage m = memberInfo[a];
            uint256 covered = m.collateral < contribution ? m.collateral : contribution;
            m.collateral -= covered;
            m.defaults += 1;
            uncovered += contribution - covered;
            emit Defaulted(r, a, covered, contribution - covered);
            if (address(registry) != address(0)) registry.recordMissed(a);
        }

        address recipient = members[r - 1];
        uint256 collected = expected - uncovered;
        uint256 paidOut;
        bool forfeited = memberInfo[recipient].defaults > 0;

        if (forfeited) {
            reserve += collected; // stays in the vault
        } else {
            uint256 fromReserve = reserve < uncovered ? reserve : uncovered;
            reserve -= fromReserve;
            paidOut = collected + fromReserve;
        }

        roundResult[r] =
            RoundResult({recipient: recipient, paidOut: paidOut, shortfall: expected - paidOut, forfeited: forfeited});
        emit RoundSettled(r, recipient, paidOut, expected - paidOut, forfeited);

        if (r == memberCount) _fixReserveShare();
        if (paidOut > 0) token.safeTransfer(recipient, paidOut);
    }

    /// @notice After the final round: take back leftover collateral, plus a share of the reserve
    /// if you never missed a payment.
    function withdraw() external nonReentrant {
        require(settledRounds == memberCount, "not finished");
        Member storage m = memberInfo[msg.sender];
        require(m.position != 0 && !m.withdrawn, "nothing");

        uint256 share = m.defaults == 0 ? reserveShare : 0;
        uint256 amount = m.collateral + share;
        require(amount > 0, "nothing");
        emit Withdrawn(msg.sender, m.collateral, share);
        m.withdrawn = true;
        m.collateral = 0;
        token.safeTransfer(msg.sender, amount);
    }

    /// @notice If the circle never filled within JOIN_WINDOW, members take their collateral back.
    function refundUnstarted() external nonReentrant {
        require(startTime == 0, "started");
        require(block.timestamp > createdAt + JOIN_WINDOW, "window open");
        Member storage m = memberInfo[msg.sender];
        uint256 amount = m.collateral;
        require(m.position != 0 && amount > 0, "nothing");
        m.collateral = 0;
        emit Withdrawn(msg.sender, amount, 0);
        token.safeTransfer(msg.sender, amount);
    }

    function _fixReserveShare() private {
        uint256 eligible;
        for (uint256 i = 0; i < members.length; i++) {
            if (memberInfo[members[i]].defaults == 0) eligible++;
        }
        if (eligible > 0) reserveShare = reserve / eligible;
    }
}
