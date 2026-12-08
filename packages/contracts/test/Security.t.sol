// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {RecordRegistry} from "../src/RecordRegistry.sol";
import {OrderRandomizer} from "../src/OrderRandomizer.sol";
import {params} from "./mocks/Helpers.sol";
import {Test} from "forge-std/Test.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {OrbitCircle} from "../src/OrbitCircle.sol";
import {MockUSDC} from "./mocks/MockUSDC.sol";
import {ReentrantToken} from "./mocks/ReentrantToken.sol";

/// Hostile token and outsider scenarios.
contract SecurityTest is Test {
    uint256 constant C = 100e6;
    ReentrantToken token;
    OrbitCircle circle;
    address[4] users = [address(0xA1), address(0xA2), address(0xA3), address(0xA4)];

    function setUp() public {
        token = new ReentrantToken();
        circle = new OrbitCircle(
            params(address(token), C, 4, 10_000, 1 hours),
            RecordRegistry(address(0)),
            OrderRandomizer(address(0)),
            address(0)
        );
        for (uint256 i = 0; i < 4; i++) {
            token.mint(users[i], 10_000e6);
            vm.startPrank(users[i]);
            token.approve(address(circle), type(uint256).max);
            circle.join();
            vm.stopPrank();
        }
    }

    function _blocked() internal view {
        assertEq(bytes4(token.lastError()), ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
    }

    function test_reentryDuringPayIsBlocked() public {
        token.arm(address(circle), abi.encodeCall(OrbitCircle.contribute, ()));
        vm.prank(users[0]);
        circle.contribute();
        _blocked();
    }

    function test_reentryDuringPayoutIsBlocked() public {
        for (uint256 i = 0; i < 4; i++) {
            vm.prank(users[i]);
            circle.contribute();
        }
        vm.warp(circle.startTime() + 1 hours);
        uint256 before = token.balanceOf(users[0]);
        token.arm(address(circle), abi.encodeCall(OrbitCircle.settleRound, ()));
        circle.settleRound();
        _blocked(); // the hostile call ran and the guard rejected it
        assertEq(token.balanceOf(users[0]) - before, 4 * C); // paid exactly once
        assertEq(circle.settledRounds(), 1);
    }

    function test_outsiderCannotTakeMoney() public {
        for (uint256 r = 1; r <= 4; r++) {
            vm.warp(circle.startTime() + r * 1 hours);
            circle.settleRound();
        }
        vm.prank(address(0xBAD));
        vm.expectRevert("nothing");
        circle.claimCollateral();
    }

    function test_cannotWithdrawTwice() public {
        for (uint256 r = 1; r <= 4; r++) {
            for (uint256 i = 0; i < 4; i++) {
                vm.prank(users[i]);
                circle.contribute();
            }
            vm.warp(circle.startTime() + r * 1 hours);
            circle.settleRound();
        }
        vm.startPrank(users[0]);
        circle.claimCollateral();
        vm.expectRevert("nothing");
        circle.claimCollateral();
        vm.stopPrank();
    }
}

/// Regression: refunding a deposit and then letting the circle start (found 2026-12-07).
contract JoinWindowTest is Test {
    MockUSDC usdc;
    OrbitCircle circle;
    address[4] users = [address(0xE1), address(0xE2), address(0xE3), address(0xE4)];

    function setUp() public {
        usdc = new MockUSDC();
        circle = new OrbitCircle(
            params(address(usdc), 100e6, 4, 10_000, 1 hours),
            RecordRegistry(address(0)),
            OrderRandomizer(address(0)),
            address(0)
        );
        for (uint256 i = 0; i < 4; i++) {
            usdc.mint(users[i], 1_000e6);
            vm.prank(users[i]);
            usdc.approve(address(circle), type(uint256).max);
        }
        vm.prank(users[0]);
        circle.join();
    }

    function test_refundedCircleCanNeverStart() public {
        vm.warp(circle.createdAt() + 30 days + 1);
        vm.prank(users[0]);
        circle.refundUnstarted();

        vm.prank(users[1]);
        vm.expectRevert("join closed");
        circle.join();
        assertEq(circle.startTime(), 0);
    }

    function test_canJoinUntilTheLastSecondButNotRefundYet() public {
        vm.warp(circle.createdAt() + 30 days);
        vm.prank(users[0]);
        vm.expectRevert("window open");
        circle.refundUnstarted();
        vm.prank(users[1]);
        circle.join();
        assertEq(circle.membersLength(), 2);
    }
}

/// Random sequences of pay / skip / close / withdraw by random members.
contract Handler is Test {
    OrbitCircle public circle;
    address[] public users;

    constructor(OrbitCircle circle_, address[] memory users_) {
        circle = circle_;
        users = users_;
    }

    function pay(uint256 who) external {
        vm.prank(users[who % users.length]);
        try circle.contribute() {} catch {}
    }

    function closeRound(uint256 wait) external {
        vm.warp(block.timestamp + bound(wait, 0, 2 hours));
        try circle.settleRound() {} catch {}
    }

    function withdraw(uint256 who) external {
        vm.prank(users[who % users.length]);
        try circle.claimCollateral() {} catch {}
    }
}

contract SolvencyInvariantTest is Test {
    uint256 constant C = 100e6;
    MockUSDC usdc;
    OrbitCircle circle;
    address[] users;
    Handler handler;

    function setUp() public {
        usdc = new MockUSDC();
        circle = new OrbitCircle(
            params(address(usdc), C, 5, 10_000, 1 hours),
            RecordRegistry(address(0)),
            OrderRandomizer(address(0)),
            address(0)
        );
        for (uint256 i = 0; i < 5; i++) {
            address u = address(uint160(0x2000 + i));
            users.push(u);
            usdc.mint(u, 10_000e6);
            vm.startPrank(u);
            usdc.approve(address(circle), type(uint256).max);
            circle.join();
            vm.stopPrank();
        }
        handler = new Handler(circle, users);
        targetContract(address(handler));
    }

    /// The vault must always hold at least what it owes: every locked deposit plus the reserve.
    function invariant_vaultCoversDepositsAndReserve() public view {
        uint256 owed;
        for (uint256 i = 0; i < users.length; i++) {
            (,,,,,, uint256 collateral,) = circle.memberInfo(users[i]);
            owed += collateral;
        }
        if (circle.settledRounds() < 5) owed += circle.reserve();
        assertGe(usdc.balanceOf(address(circle)), owed);
    }

    /// Nobody can create money: members plus vault always add up to what was minted.
    function invariant_noMoneyCreatedOrLost() public view {
        uint256 total = usdc.balanceOf(address(circle));
        for (uint256 i = 0; i < users.length; i++) {
            total += usdc.balanceOf(users[i]);
        }
        assertEq(total, 5 * 10_000e6);
    }
}
