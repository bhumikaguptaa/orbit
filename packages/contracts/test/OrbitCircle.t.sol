// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {RecordRegistry} from "../src/RecordRegistry.sol";
import {OrderRandomizer} from "../src/OrderRandomizer.sol";
import {params, plainFactory} from "./mocks/Helpers.sol";
import {Test} from "forge-std/Test.sol";
import {OrbitCircle} from "../src/OrbitCircle.sol";
import {OrbitCircleFactory} from "../src/OrbitCircleFactory.sol";
import {MockUSDC} from "./mocks/MockUSDC.sol";

contract OrbitCircleTest is Test {
    MockUSDC usdc;
    OrbitCircle circle;
    address[] users;

    uint256 constant C = 100e6; // $100
    uint256 constant N = 10;
    uint256 constant D = 30 days;
    uint256 constant START = 100_000e6;

    RecordRegistry constant NONE = RecordRegistry(address(0));
    OrderRandomizer constant NO_VRF = OrderRandomizer(address(0));

    function setUp() public {
        usdc = new MockUSDC();
        circle = _make(10_000);
        for (uint256 i = 0; i < N; i++) {
            address u = address(uint160(0x1000 + i));
            users.push(u);
            usdc.mint(u, 100_000e6);
            vm.prank(u);
            usdc.approve(address(circle), type(uint256).max);
        }
    }

    function _make(uint256 bps) internal returns (OrbitCircle) {
        return new OrbitCircle(params(address(usdc), C, N, bps, D), NONE, NO_VRF, address(0));
    }

    function _joinAll() internal {
        for (uint256 i = 0; i < N; i++) {
            vm.prank(users[i]);
            circle.join();
        }
    }

    function _payAll(uint256 skipIndex) internal {
        for (uint256 i = 0; i < N; i++) {
            if (i == skipIndex) continue;
            vm.prank(users[i]);
            circle.contribute();
        }
    }

    // ---- collateral formula (matches docs/INTERFACES.md) ----
    // collateral = contribution * max(position - 1, members - position) * bps
    function test_collateralFormula() public view {
        assertEq(circle.collateralFor(1), 900e6);
        assertEq(circle.collateralFor(3), 700e6);
        assertEq(circle.collateralFor(5), 500e6); // the middle posts the least
        assertEq(circle.collateralFor(6), 500e6);
        assertEq(circle.collateralFor(10), 900e6); // the last position posts the most too
    }

    function test_collateralFormulaPartial() public {
        OrbitCircle half = _make(5_000);
        assertEq(half.collateralFor(3), 350e6);
    }

    function testFuzz_collateralNeverExceedsFull(uint256 position) public view {
        position = bound(position, 1, N);
        assertLe(circle.collateralFor(position), C * (N - 1));
    }

    // ---- joining ----
    function test_positionIsJoinOrderAndCollateralLocked() public {
        vm.prank(users[0]);
        circle.join();
        (, uint8 pos,,,,, uint256 col,) = circle.memberInfo(users[0]);
        assertEq(pos, 1);
        assertEq(col, 900e6);
        assertEq(usdc.balanceOf(address(circle)), 900e6);
    }

    function test_cannotJoinTwiceOrWhenFull() public {
        vm.prank(users[0]);
        circle.join();
        vm.prank(users[0]);
        vm.expectRevert("already member");
        circle.join();
        for (uint256 i = 1; i < N; i++) {
            vm.prank(users[i]);
            circle.join();
        }
        address extra = address(0xBEEF);
        vm.prank(extra);
        vm.expectRevert("started");
        circle.join();
    }

    function test_startsWhenFull() public {
        _joinAll();
        assertEq(circle.startTime(), block.timestamp);
        assertEq(circle.currentRound(), 1);
    }

    function test_constructorRejectsBadParams() public {
        vm.expectRevert("members");
        new OrbitCircle(params(address(usdc), C, 3, 10_000, D), NONE, NO_VRF, address(0));
        vm.expectRevert("members");
        new OrbitCircle(params(address(usdc), C, 21, 10_000, D), NONE, NO_VRF, address(0));
        vm.expectRevert(bytes("bps"));
        new OrbitCircle(params(address(usdc), C, N, 10_001, D), NONE, NO_VRF, address(0));
        vm.expectRevert("contribution");
        new OrbitCircle(params(address(usdc), 0, N, 10_000, D), NONE, NO_VRF, address(0));
    }

    // ---- paying and settling ----
    function test_happyPathFullCircle() public {
        _joinAll();
        uint256 totalCollateral = usdc.balanceOf(address(circle));
        assertEq(totalCollateral, 7000e6); // 100 * (9+8+7+6+5+5+6+7+8+9)

        for (uint256 r = 1; r <= N; r++) {
            _payAll(type(uint256).max);
            vm.warp(circle.startTime() + r * D);
            uint256 before = usdc.balanceOf(users[r - 1]);
            circle.settleRound();
            assertEq(usdc.balanceOf(users[r - 1]) - before, C * N);
        }
        for (uint256 i = 0; i < N; i++) {
            (uint32 onTime,, uint32 defaults) = circle.record(users[i]);
            assertEq(onTime, N);
            assertEq(defaults, 0);
            vm.prank(users[i]);
            circle.claimCollateral();
        }
        assertEq(usdc.balanceOf(address(circle)), 0);
        // everyone paid 1000 and received 1000: net zero
        for (uint256 i = 0; i < N; i++) assertEq(usdc.balanceOf(users[i]), 100_000e6);
    }

    function test_cannotPayTwiceInARound() public {
        _joinAll();
        vm.prank(users[0]);
        circle.contribute();
        vm.prank(users[0]);
        vm.expectRevert("nothing due");
        circle.contribute();
    }

    function test_nonMemberCannotPay() public {
        _joinAll();
        vm.prank(address(0xBEEF));
        vm.expectRevert("not member");
        circle.contribute();
    }

    function test_cannotSettleWhileRoundOpen() public {
        _joinAll();
        vm.expectRevert("round open");
        circle.settleRound();
    }

    function test_cannotPayBeforeStart() public {
        vm.prank(users[0]);
        circle.join();
        vm.prank(users[0]);
        vm.expectRevert("nothing due");
        circle.contribute();
    }

    // ---- defaults ----
    function test_missedPaymentCoveredByCollateral() public {
        _joinAll();
        _payAll(1); // user at position 2 skips round 1
        vm.warp(circle.startTime() + D);
        uint256 before = usdc.balanceOf(users[0]);
        circle.settleRound();
        assertEq(usdc.balanceOf(users[0]) - before, C * N); // recipient paid in full
        (, uint8 pos,,, uint32 defaults,, uint256 col,) = circle.memberInfo(users[1]);
        assertEq(pos, 2);
        assertEq(defaults, 1);
        assertEq(col, 800e6 - C);
    }

    function _zeroCollateralCircle() internal returns (OrbitCircle zero) {
        zero = _make(0);
        for (uint256 i = 0; i < N; i++) {
            vm.prank(users[i]);
            usdc.approve(address(zero), type(uint256).max);
            vm.prank(users[i]);
            zero.join();
        }
    }

    function _payExcept(OrbitCircle c, uint256 skip) internal {
        for (uint256 i = 0; i < N; i++) {
            if (i == skip) continue;
            vm.prank(users[i]);
            c.contribute();
        }
    }

    // The shortfall is stored and emitted: "recipient received $900 of $1,000".
    function test_shortfallIsVisible() public {
        OrbitCircle zero = _zeroCollateralCircle();
        _payExcept(zero, 1); // users[1] skips round 1, no collateral to cover it
        vm.warp(zero.startTime() + D);

        vm.expectEmit(true, true, false, true);
        emit OrbitCircle.PaidOut(1, users[0], 900e6, 100e6, false, 0);
        zero.settleRound();

        (address recipient, uint256 paidOut, uint256 shortfall,, bool forfeited) = zero.roundResult(1);
        assertEq(recipient, users[0]);
        assertEq(paidOut, 900e6);
        assertEq(shortfall, 100e6);
        assertFalse(forfeited);
    }

    // A member who missed a payment forfeits their payout; the pot stays in the vault.
    function test_missedPaymentForfeitsPayout() public {
        _joinAll();
        _payAll(0); // users[0] (position 1) skips their own round
        vm.warp(circle.startTime() + D);
        uint256 before = usdc.balanceOf(users[0]);
        circle.settleRound();

        (, uint256 paidOut, uint256 shortfall,, bool forfeited) = circle.roundResult(1);
        assertTrue(forfeited);
        assertEq(paidOut, 0);
        assertEq(shortfall, C * N);
        assertEq(usdc.balanceOf(users[0]), before);
        assertEq(circle.reserve(), C * N);
    }

    // Forfeited pots in the reserve fill later shortfalls.
    function test_reserveCoversLaterShortfall() public {
        OrbitCircle zero = _zeroCollateralCircle();
        _payExcept(zero, 0); // users[0] skips round 1: forfeits, reserve = 900
        vm.warp(zero.startTime() + D);
        zero.settleRound();
        assertEq(zero.reserve(), 900e6);

        _payExcept(zero, 2); // users[2] skips round 2, no collateral: 100 uncovered
        vm.warp(zero.startTime() + 2 * D);
        zero.settleRound();
        (, uint256 paidOut, uint256 shortfall,,) = zero.roundResult(2);
        assertEq(paidOut, C * N); // recipient made whole from the reserve
        assertEq(shortfall, 0);
        assertEq(zero.reserve(), 800e6);
    }

    // The attack: a late-position member skips every round. The group must not be left short.
    function test_attack_lastMemberSkipsEveryRound() public {
        _joinAll();
        address attacker = users[N - 1]; // position 10
        uint256 attackerStart = START;
        uint256[] memory honestStart = new uint256[](N);
        for (uint256 i = 0; i < N; i++) honestStart[i] = START; // balance before joining

        for (uint256 r = 1; r <= N; r++) {
            _payAll(N - 1);
            vm.warp(circle.startTime() + r * D);
            circle.settleRound();
            (, uint256 paidOut, uint256 shortfall,, bool forfeited) = circle.roundResult(r);
            if (r < N) {
                // every honest recipient is paid in full
                assertEq(paidOut, C * N, "honest recipient paid in full");
                assertEq(shortfall, 0);
                assertFalse(forfeited);
            } else {
                assertTrue(forfeited, "attacker forfeits their own turn");
            }
        }

        for (uint256 i = 0; i < N; i++) {
            uint256 had = usdc.balanceOf(users[i]);
            vm.prank(users[i]);
            circle.claimCollateral();
            if (i == N - 1) assertEq(usdc.balanceOf(users[i]), had, "attacker's collateral was fully used up");
        }

        // honest members: paid 1000, received 1000, plus a share of the forfeited pot
        for (uint256 i = 0; i < N - 1; i++) {
            assertGe(usdc.balanceOf(users[i]), honestStart[i], "honest member left short");
        }
        // attacker is strictly worse off, and the contract is empty
        assertLt(usdc.balanceOf(attacker), attackerStart);
        assertEq(usdc.balanceOf(address(circle)), 0);
        (uint32 onTime,, uint32 defaults) = circle.record(attacker);
        assertEq(onTime, 0);
        assertEq(defaults, N);
    }

    // Same attack from a middle position with the minimum collateral.
    function test_attack_middleMemberSkipsEveryRound() public {
        _joinAll();
        address attacker = users[4]; // position 5, collateral 500
        uint256[] memory honestStart = new uint256[](N);
        for (uint256 i = 0; i < N; i++) honestStart[i] = START; // balance before joining

        for (uint256 r = 1; r <= N; r++) {
            _payAll(4);
            vm.warp(circle.startTime() + r * D);
            circle.settleRound();
        }
        for (uint256 i = 0; i < N; i++) {
            if (i == 4) continue;
            vm.prank(users[i]);
            circle.claimCollateral();
            assertGe(usdc.balanceOf(users[i]), honestStart[i], "honest member left short");
        }
        assertLt(usdc.balanceOf(attacker), honestStart[4]);
    }

    function test_withdrawOnlyAfterFinished() public {
        _joinAll();
        vm.prank(users[0]);
        vm.expectRevert("not finished");
        circle.claimCollateral();
    }

    // ---- unfilled circle ----
    function test_refundIfNeverFills() public {
        vm.prank(users[0]);
        circle.join();
        vm.prank(users[0]);
        vm.expectRevert("window open");
        circle.refundUnstarted();
        vm.warp(block.timestamp + 31 days);
        vm.prank(users[0]);
        circle.refundUnstarted();
        assertEq(usdc.balanceOf(users[0]), 100_000e6);
        assertEq(usdc.balanceOf(address(circle)), 0);
    }

    // ---- factory ----
    function test_factoryCreatesAndLists() public {
        OrbitCircleFactory f = plainFactory();
        address c = f.createCircle(params(address(usdc), C, N, 10_000, D));
        assertEq(f.circlesLength(), 1);
        assertEq(f.circles(0), c);
        assertEq(OrbitCircle(c).contribution(), C);
    }
}
