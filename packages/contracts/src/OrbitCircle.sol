// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

interface IERC20 {
    function transfer(address to, uint256 amount) external returns (bool);
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
}

/// @title OrbitCircle
/// @notice One savings circle with a fixed payout order. The pot is held by this contract.
/// Position = order of joining. Round r pays position r. A member who misses a round has the
/// missed contribution taken from their collateral; the round is still paid out in full when
/// collateral covers it, otherwise the recipient receives less (a "shortfall").
/// TESTNET DRAFT: not audited. Do not use with real money.
contract OrbitCircle {
    // ---- parameters (immutable) ----
    IERC20 public immutable token;
    uint256 public immutable contribution; // token units per member per round
    uint256 public immutable memberCount; // 4 to 20
    uint256 public immutable collateralBps; // 0 to 10000
    uint256 public immutable roundDuration; // seconds
    uint256 public immutable createdAt;

    uint256 public constant MIN_MEMBERS = 4;
    uint256 public constant MAX_MEMBERS = 20;
    uint256 public constant JOIN_WINDOW = 30 days;

    // ---- state ----
    struct Member {
        uint8 position; // 0 = not a member
        uint32 onTime;
        uint32 defaults;
        uint256 collateral;
    }

    address[] public members; // index = position - 1
    mapping(address => Member) public memberInfo;
    mapping(uint256 => mapping(address => bool)) public paid; // round => member => paid
    uint256 public startTime; // 0 until the circle is full
    uint256 public settledRounds;
    bool private locked;

    // ---- events (the activity feed and timeline are built from these) ----
    event Joined(address indexed member, uint256 position, uint256 collateral);
    event Started(uint256 startTime);
    event Paid(uint256 indexed round, address indexed member);
    event Defaulted(uint256 indexed round, address indexed member, uint256 covered, uint256 shortfall);
    event RoundSettled(uint256 indexed round, address indexed recipient, uint256 payout);
    event CollateralWithdrawn(address indexed member, uint256 amount);

    modifier nonReentrant() {
        require(!locked, "reentrancy");
        locked = true;
        _;
        locked = false;
    }

    constructor(
        address token_,
        uint256 contribution_,
        uint256 memberCount_,
        uint256 collateralBps_,
        uint256 roundDuration_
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
    }

    // ---- views ----

    /// @notice contribution * (members - position) * collateralBps / 10000 (docs/INTERFACES.md)
    function collateralFor(uint256 position) public view returns (uint256) {
        return (contribution * (memberCount - position) * collateralBps) / 10_000;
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
        require(members.length < memberCount, "full");
        require(memberInfo[msg.sender].position == 0, "already member");

        uint256 position = members.length + 1;
        uint256 collateral = collateralFor(position);
        memberInfo[msg.sender] = Member({position: uint8(position), onTime: 0, defaults: 0, collateral: collateral});
        members.push(msg.sender);
        emit Joined(msg.sender, position, collateral);

        if (collateral > 0) _pull(msg.sender, collateral);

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
        require(settledRounds < r, "round settled");

        paid[r][msg.sender] = true;
        memberInfo[msg.sender].onTime += 1;
        emit Paid(r, msg.sender);
        _pull(msg.sender, contribution);
    }

    /// @notice After a round ends, anyone can settle it: cover misses from collateral, pay the recipient.
    function settleRound() external nonReentrant {
        uint256 r = settledRounds + 1;
        require(startTime != 0 && r <= memberCount, "nothing to settle");
        require(block.timestamp >= startTime + r * roundDuration, "round open");

        settledRounds = r;
        uint256 pot = contribution * memberCount;

        for (uint256 i = 0; i < members.length; i++) {
            address a = members[i];
            if (paid[r][a]) continue;
            Member storage m = memberInfo[a];
            uint256 covered = m.collateral < contribution ? m.collateral : contribution;
            m.collateral -= covered;
            m.defaults += 1;
            uint256 shortfall = contribution - covered;
            pot -= shortfall;
            emit Defaulted(r, a, covered, shortfall);
        }

        address recipient = members[r - 1];
        emit RoundSettled(r, recipient, pot);
        if (pot > 0) _push(recipient, pot);
    }

    /// @notice After the final round, take back whatever collateral is left.
    function withdrawCollateral() external nonReentrant {
        require(settledRounds == memberCount, "not finished");
        uint256 amount = memberInfo[msg.sender].collateral;
        require(amount > 0, "nothing");
        memberInfo[msg.sender].collateral = 0;
        emit CollateralWithdrawn(msg.sender, amount);
        _push(msg.sender, amount);
    }

    /// @notice If the circle never filled within JOIN_WINDOW, members take their collateral back.
    function refundUnstarted() external nonReentrant {
        require(startTime == 0, "started");
        require(block.timestamp > createdAt + JOIN_WINDOW, "window open");
        uint256 amount = memberInfo[msg.sender].collateral;
        require(memberInfo[msg.sender].position != 0 && amount > 0, "nothing");
        memberInfo[msg.sender].collateral = 0;
        emit CollateralWithdrawn(msg.sender, amount);
        _push(msg.sender, amount);
    }

    // ---- token helpers (handle tokens that return nothing) ----
    function _pull(address from, uint256 amount) private {
        (bool ok, bytes memory data) =
            address(token).call(abi.encodeCall(IERC20.transferFrom, (from, address(this), amount)));
        require(ok && (data.length == 0 || abi.decode(data, (bool))), "pull failed");
    }

    function _push(address to, uint256 amount) private {
        (bool ok, bytes memory data) = address(token).call(abi.encodeCall(IERC20.transfer, (to, amount)));
        require(ok && (data.length == 0 || abi.decode(data, (bool))), "push failed");
    }
}
