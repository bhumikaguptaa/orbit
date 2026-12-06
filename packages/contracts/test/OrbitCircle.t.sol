// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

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
        return new OrbitCircle(address(usdc), C, N, bps, D);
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
            circle.pay();
        }
    }

    // ---- collateral formula (matches docs/INTERFACES.md) ----
    function test_collateralFormula() public view {
        assertEq(circle.collateralFor(3), 700e6); // 100 * (10 - 3)
        assertEq(circle.collateralFor(10), 0);
    }

    function test_collateralFormulaPartial() public {
        OrbitCircle half = _make(5_000);
        assertEq(half.collateralFor(3), 350e6);
    }

    function testFuzz_collateralNeverExceedsFull(uint256 position) public view {
        position = bound(position, 1, N);
        assertLe(circle.collateralFor(position), C * (N - position));
    }

    // ---- joining ----
    function test_positionIsJoinOrderAndCollateralLocked() public {
        vm.prank(users[0]);
        circle.join();
        (uint8 pos,,, uint256 col) = circle.memberInfo(users[0]);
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
        new OrbitCircle(address(usdc), C, 3, 10_000, D);
        vm.expectRevert("members");
        new OrbitCircle(address(usdc), C, 21, 10_000, D);
        vm.expectRevert(bytes("bps"));
        new OrbitCircle(address(usdc), C, N, 10_001, D);
        vm.expectRevert("contribution");
        new OrbitCircle(address(usdc), 0, N, 10_000, D);
    }

    // ---- paying and settling ----
    function test_happyPathFullCircle() public {
        _joinAll();
        uint256 totalCollateral = usdc.balanceOf(address(circle));
        assertEq(totalCollateral, 4500e6); // 100 * (9+8+...+0)

        for (uint256 r = 1; r <= N; r++) {
            _payAll(type(uint256).max);
            vm.warp(circle.startTime() + r * D);
            uint256 before = usdc.balanceOf(users[r - 1]);
            circle.settleRound();
            assertEq(usdc.balanceOf(users[r - 1]) - before, C * N);
        }
        for (uint256 i = 0; i < N; i++) {
            (uint32 onTime, uint32 defaults) = circle.record(users[i]);
            assertEq(onTime, N);
            assertEq(defaults, 0);
            if (circle.collateralFor(i + 1) > 0) {
                vm.prank(users[i]);
                circle.withdrawCollateral();
            }
        }
        assertEq(usdc.balanceOf(address(circle)), 0);
        // everyone paid 1000 and received 1000: net zero
        for (uint256 i = 0; i < N; i++) assertEq(usdc.balanceOf(users[i]), 100_000e6);
    }

    function test_cannotPayTwiceInARound() public {
        _joinAll();
        vm.prank(users[0]);
        circle.pay();
        vm.prank(users[0]);
        vm.expectRevert("already paid");
        circle.pay();
    }

    function test_nonMemberCannotPay() public {
        _joinAll();
        vm.prank(address(0xBEEF));
        vm.expectRevert("not member");
        circle.pay();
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
        vm.expectRevert("not running");
        circle.pay();
    }

    // ---- defaults ----
    function test_missedPaymentCoveredByCollateral() public {
        _joinAll();
        _payAll(1); // user at position 2 skips round 1
        vm.warp(circle.startTime() + D);
        uint256 before = usdc.balanceOf(users[0]);
        circle.settleRound();
        assertEq(usdc.balanceOf(users[0]) - before, C * N); // recipient paid in full
        (uint8 pos,, uint32 defaults, uint256 col) = circle.memberInfo(users[1]);
        assertEq(pos, 2);
        assertEq(defaults, 1);
        assertEq(col, 800e6 - C);
    }

    function test_shortfallWhenCollateralRunsOut() public {
        OrbitCircle zero = _make(0); // no collateral at all
        for (uint256 i = 0; i < N; i++) {
            vm.prank(users[i]);
            usdc.approve(address(zero), type(uint256).max);
            vm.prank(users[i]);
            zero.join();
        }
        for (uint256 i = 1; i < N; i++) {
            vm.prank(users[i]);
            zero.pay(); // users[0] skips
        }
        vm.warp(zero.startTime() + D);
        uint256 before = usdc.balanceOf(users[0]);
        zero.settleRound();
        assertEq(usdc.balanceOf(users[0]) - before, C * (N - 1)); // paid less by one contribution
    }

    function test_withdrawOnlyAfterFinished() public {
        _joinAll();
        vm.prank(users[0]);
        vm.expectRevert("not finished");
        circle.withdrawCollateral();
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
        OrbitCircleFactory f = new OrbitCircleFactory();
        address c = f.createCircle(address(usdc), C, N, 10_000, D);
        assertEq(f.circlesLength(), 1);
        assertEq(f.circles(0), c);
        assertEq(OrbitCircle(c).contribution(), C);
    }
}
