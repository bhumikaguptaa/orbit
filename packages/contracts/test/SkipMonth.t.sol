// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {OrbitCircle} from "../src/OrbitCircle.sol";
import {RecordRegistry} from "../src/RecordRegistry.sol";
import {OrderRandomizer} from "../src/OrderRandomizer.sol";
import {OrbitCoin} from "../src/OrbitCoin.sol";
import {params} from "./mocks/Helpers.sol";

contract SkipMonthTest is Test {
    uint256 constant C = 100e6;
    uint256 constant N = 4;
    address operator = makeAddr("operator");
    OrbitCoin coin;
    OrbitCircle circle;
    address[] users;

    function setUp() public {
        coin = new OrbitCoin();
        circle = new OrbitCircle(
            params(address(coin), C, N, 10_000, 30 days),
            RecordRegistry(address(0)),
            OrderRandomizer(address(0)),
            operator
        );
        for (uint256 i = 0; i < N; i++) {
            users.push(makeAddr(string(abi.encodePacked("user", i))));
            coin.mint(users[i], 1000e6);
            vm.startPrank(users[i]);
            coin.approve(address(circle), type(uint256).max);
            vm.stopPrank();
        }
    }

    function _joinAll() internal {
        for (uint256 i = 0; i < N; i++) {
            vm.prank(users[i]);
            circle.join();
        }
    }

    function _month() internal {
        for (uint256 i = 0; i < N; i++) {
            vm.prank(users[i]);
            circle.contribute();
        }
        vm.prank(operator);
        circle.skipMonth();
        circle.settleRound();
    }

    function test_wholeCircleRunsWithoutRealTimePassing() public {
        _joinAll();
        for (uint256 m = 0; m < N; m++) {
            _month();
        }
        for (uint256 i = 0; i < N; i++) {
            vm.prank(users[i]);
            circle.claimCollateral();
            // Everyone paid and received the same, and got the deposit back.
            assertEq(coin.balanceOf(users[i]), 1000e6);
            (uint32 onTime, uint32 late, uint32 missed) = circle.record(users[i]);
            assertEq(onTime, N);
            assertEq(late + missed, 0);
        }
        assertEq(coin.balanceOf(address(circle)), 0);
    }

    function test_onlyOperatorCanSkip() public {
        _joinAll();
        vm.expectRevert("not operator");
        circle.skipMonth();
    }

    function test_cannotSkipTwiceWithoutSettling() public {
        _joinAll();
        vm.startPrank(operator);
        circle.skipMonth();
        vm.expectRevert("already due");
        circle.skipMonth();
        vm.stopPrank();
    }

    function test_cannotSkipBeforeStartOrAfterTheEnd() public {
        vm.prank(operator);
        vm.expectRevert("not running");
        circle.skipMonth();
        _joinAll();
        for (uint256 m = 0; m < N; m++) {
            _month();
        }
        vm.prank(operator);
        vm.expectRevert("not running");
        circle.skipMonth();
    }
}
