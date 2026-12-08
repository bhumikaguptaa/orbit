// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {OrbitCircle, CircleParams, OrderMode} from "../src/OrbitCircle.sol";
import {OrbitCircleFactory} from "../src/OrbitCircleFactory.sol";
import {RecordRegistry} from "../src/RecordRegistry.sol";
import {OrderRandomizer} from "../src/OrderRandomizer.sol";
import {IEAS, ISchemaRegistry, IVRFCoordinator} from "../src/interfaces/External.sol";
import {MockUSDC} from "./mocks/MockUSDC.sol";
import {MockEAS, MockVRF} from "./mocks/Outside.sol";

abstract contract Base is Test {
    uint256 constant C = 100e6;
    uint256 constant D = 1 days;
    uint256 constant G = 2 hours;

    MockUSDC usdc;
    MockEAS eas;
    MockVRF vrf;
    OrbitCircleFactory factory;
    RecordRegistry registry;
    OrbitCircle circle;
    address[4] users = [address(0xA1), address(0xB2), address(0xC3), address(0xD4)];

    function _setUp(OrderMode mode) internal {
        usdc = new MockUSDC();
        eas = new MockEAS();
        vrf = new MockVRF();
        factory = new OrbitCircleFactory(
            IEAS(address(eas)),
            ISchemaRegistry(address(eas)),
            IVRFCoordinator(address(vrf)),
            bytes32(uint256(1)),
            address(0)
        );
        registry = factory.registry();
        circle =
            OrbitCircle(factory.createCircle(CircleParams(address(usdc), C, 4, uint32(D), uint32(G), mode, 10_000)));
        for (uint256 i = 0; i < 4; i++) {
            usdc.mint(users[i], 10_000e6);
            vm.prank(users[i]);
            usdc.approve(address(circle), type(uint256).max);
        }
    }

    function _joinAll() internal {
        for (uint256 i = 0; i < 4; i++) {
            vm.prank(users[i]);
            circle.join();
        }
    }

    function _pay(uint256 i) internal {
        vm.prank(users[i]);
        circle.contribute();
    }

    /// Everyone except `skip` pays, then the round is closed after its grace period.
    function _round(uint256 skip) internal {
        for (uint256 i = 0; i < 4; i++) {
            if (i != skip) _pay(i);
        }
        vm.warp(circle.deadline(circle.settledRounds() + 1) + G);
        circle.settleRound();
    }

    function _status(uint256 i) internal view returns (uint8 status) {
        (,,, bytes memory data) = eas.entries(i);
        (,,, status) = abi.decode(data, (address, address, uint8, uint8));
    }
}

contract GraceAndRecordsTest is Base {
    function setUp() public {
        _setUp(OrderMode.Fixed);
        _joinAll();
    }

    function test_paymentInGracePeriodIsLateNotMissed() public {
        _pay(0);
        vm.warp(circle.deadline(1) + 1);
        _pay(1);
        (uint32 onTime, uint32 late, uint32 defaults) = circle.record(users[1]);
        assertEq(onTime, 0);
        assertEq(late, 1);
        assertEq(defaults, 0);
        assertEq(_status(1), registry.LATE());
    }

    function test_cannotCloseARoundDuringGrace() public {
        vm.warp(circle.deadline(1));
        vm.expectRevert("round open");
        circle.settleRound();
    }

    function test_duringGraceTheOlderRoundIsPaidFirst() public {
        vm.warp(circle.deadline(1) + 1); // round 2 has opened, round 1 is in grace
        assertEq(circle.dueRound(users[0]), 1);
        _pay(0);
        assertEq(circle.dueRound(users[0]), 2);
        _pay(0);
        (uint32 onTime, uint32 late,) = circle.record(users[0]);
        assertEq(onTime, 1);
        assertEq(late, 1);
    }

    function test_afterGraceTheRoundCannotBePaid() public {
        vm.warp(circle.deadline(1) + G);
        assertEq(circle.dueRound(users[0]), 2);
    }

    function test_automationClosesDueRounds() public {
        (bool needed,) = circle.checkUpkeep("");
        assertFalse(needed);
        vm.warp(circle.deadline(1) + G);
        (needed,) = circle.checkUpkeep("");
        assertTrue(needed);
        circle.performUpkeep("");
        assertEq(circle.settledRounds(), 1);
        (needed,) = circle.checkUpkeep("");
        assertFalse(needed);
    }

    function test_everyPaymentAndCompletionIsAttested() public {
        assertEq(registry.schemaUid(), eas.registered());
        _round(3); // three on time, one missed
        assertEq(eas.count(), 4);
        assertEq(_status(0), registry.ON_TIME());
        assertEq(_status(3), registry.MISSED());
        (, address attester, address recipient,) = eas.entries(3);
        assertEq(attester, address(registry));
        assertEq(recipient, users[3]);

        _round(4);
        _round(4);
        _round(4);
        assertEq(uint256(circle.state()), uint256(OrbitCircle.State.Completed));
        vm.prank(users[0]);
        circle.claimCollateral();
        assertEq(_status(eas.count() - 1), registry.COMPLETED());
    }
}

contract RandomOrderTest is Base {
    function setUp() public {
        _setUp(OrderMode.Random);
    }

    function test_everyonePostsFullCollateralAndWaitsForTheDraw() public {
        _joinAll();
        assertEq(vrf.requests(), 1);
        assertEq(circle.startTime(), 0);
        for (uint256 i = 0; i < 4; i++) {
            (, uint8 position,,,,, uint256 collateral,) = circle.memberInfo(users[i]);
            assertEq(position, 0);
            assertEq(collateral, C * 3);
        }
    }

    function testFuzz_drawGivesEveryMemberExactlyOneTurn(uint256 word) public {
        _joinAll();
        vrf.fulfill(1, word);
        assertGt(circle.startTime(), 0);
        uint256 seen;
        for (uint256 i = 0; i < 4; i++) {
            (, uint8 position,,,,,,) = circle.memberInfo(users[i]);
            assertEq(circle.recipientAt(position), users[i]);
            seen |= 1 << position;
        }
        assertEq(seen, 30); // positions 1,2,3,4
    }

    function test_onlyTheRandomizerCanSetTheOrder() public {
        _joinAll();
        vm.expectRevert("not randomizer");
        circle.setOrder(1);
        OrderRandomizer randomizer = factory.randomizer();
        uint256[] memory words = new uint256[](1);
        vm.expectRevert("not coordinator");
        randomizer.rawFulfillRandomWords(1, words);
    }

    function test_aSecondAnswerChangesNothing() public {
        _joinAll();
        vm.warp(block.timestamp + 1 hours);
        vm.prank(users[0]);
        circle.requestDraw();
        vrf.fulfill(2, 5);
        address first = circle.recipientAt(1);
        uint256 started = circle.startTime();
        vm.warp(block.timestamp + 1);
        vrf.fulfill(1, 999);
        assertEq(circle.recipientAt(1), first);
        assertEq(circle.startTime(), started);
    }

    function test_anAnswerAfterRefundsOpenCannotStartTheCircle() public {
        _joinAll();
        vm.warp(block.timestamp + 31 days);
        vm.prank(users[0]);
        circle.refundUnstarted();
        vrf.fulfill(1, 5);
        assertEq(circle.startTime(), 0);
    }
}

contract AuctionTest is Base {
    function setUp() public {
        _setUp(OrderMode.Auction);
        _joinAll();
    }

    function _bid(uint256 i, uint256 amount) internal {
        vm.prank(users[i]);
        circle.bid(amount);
    }

    function test_highestBidderTakesThePotAndOthersShareTheDiscount() public {
        _bid(1, 30e6);
        _bid(2, 60e6);
        _round(4);
        (address recipient, uint256 paidOut, uint256 shortfall, uint256 discount,) = circle.roundResult(1);
        assertEq(recipient, users[2]);
        assertEq(discount, 60e6);
        assertEq(paidOut, 340e6);
        assertEq(shortfall, 0);
        (,,,,,,, uint256 earnings) = circle.memberInfo(users[0]);
        assertEq(earnings, 20e6);
    }

    function test_bidRules() public {
        _bid(1, 30e6);
        vm.expectRevert("bid too low");
        _bid(2, 30e6);
        vm.expectRevert("bid too high");
        _bid(2, 201e6);
        _round(4);
        vm.expectRevert("cannot bid"); // already received
        _bid(1, 1e6);
    }

    function test_bidderWhoDoesNotPayLosesTheAuction() public {
        _bid(3, 100e6);
        _round(3);
        (address recipient,,, uint256 discount,) = circle.roundResult(1);
        assertEq(recipient, users[0]);
        assertEq(discount, 0);
    }

    function test_fullAuctionPaysEveryoneOnceAndEmptiesTheVault() public {
        for (uint256 r = 1; r <= 4; r++) {
            if (r < 4) _bid(4 - r, 40e6); // users 3, 2, 1 take the early rounds
            _round(4);
        }
        uint256 total;
        for (uint256 i = 0; i < 4; i++) {
            vm.prank(users[i]);
            circle.claimCollateral();
            total += usdc.balanceOf(users[i]);
        }
        assertEq(total, 40_000e6);
        assertEq(usdc.balanceOf(address(circle)), 0);
        assertGt(usdc.balanceOf(users[0]), 10_000e6); // waited longest, earned the discounts
    }

    function test_noBidsInFixedModeCircles() public {
        OrbitCircle fixedCircle =
            OrbitCircle(factory.createCircle(CircleParams(address(usdc), C, 4, uint32(D), 0, OrderMode.Fixed, 10_000)));
        vm.expectRevert("not an auction");
        fixedCircle.bid(1);
    }
}

contract BigDrawTest is Base {
    /// Chainlink gives the callback 1,000,000 gas. A draw that needed more would never start.
    function test_twentyPersonDrawFitsTheCallbackGas() public {
        _setUp(OrderMode.Random);
        OrbitCircle big = OrbitCircle(
            factory.createCircle(CircleParams(address(usdc), C, 20, uint32(D), 0, OrderMode.Random, 10_000))
        );
        for (uint256 i = 0; i < 20; i++) {
            address u = address(uint160(0x5000 + i));
            usdc.mint(u, 10_000e6);
            vm.startPrank(u);
            usdc.approve(address(big), type(uint256).max);
            big.join();
            vm.stopPrank();
        }
        vm.cool(address(big)); // measure as a fresh transaction would
        uint256 before = gasleft();
        vrf.fulfill(vrf.requests(), 12345);
        uint256 used = before - gasleft();
        assertGt(big.startTime(), 0);
        assertLt(used, 900_000);
    }
}

/// Random bids, payments, misses, closes and claims in an auction circle.
contract AuctionHandler is Test {
    OrbitCircle circle;
    address[] users;

    constructor(OrbitCircle c, address[] memory u) {
        circle = c;
        users = u;
    }

    function pay(uint256 who) external {
        vm.prank(users[who % users.length]);
        try circle.contribute() {} catch {}
    }

    function bid(uint256 who, uint256 amount) external {
        vm.prank(users[who % users.length]);
        try circle.bid(amount % 300e6) {} catch {}
    }

    function passTimeAndClose() external {
        vm.warp(block.timestamp + 1 days);
        try circle.settleRound() {} catch {}
    }

    function claim(uint256 who) external {
        vm.prank(users[who % users.length]);
        try circle.claimCollateral() {} catch {}
    }
}

contract AuctionSolvencyTest is Test {
    MockUSDC usdc;
    OrbitCircle circle;
    address[] users;

    function setUp() public {
        usdc = new MockUSDC();
        circle = new OrbitCircle(
            CircleParams(address(usdc), 100e6, 5, 1 days, 1 hours, OrderMode.Auction, 10_000),
            RecordRegistry(address(0)),
            OrderRandomizer(address(0)),
            address(0)
        );
        for (uint256 i = 0; i < 5; i++) {
            address u = address(uint160(0x6000 + i));
            users.push(u);
            usdc.mint(u, 10_000e6);
            vm.startPrank(u);
            usdc.approve(address(circle), type(uint256).max);
            circle.join();
            vm.stopPrank();
        }
        targetContract(address(new AuctionHandler(circle, users)));
    }

    function invariant_auctionVaultCoversWhatItOwes() public view {
        uint256 owed = circle.reserve();
        for (uint256 i = 0; i < users.length; i++) {
            (,,,,, bool claimed, uint256 collateral, uint256 earnings) = circle.memberInfo(users[i]);
            if (!claimed) owed += collateral + earnings;
        }
        // After the last round, reserve shares are paid out without lowering `reserve`, so stop there.
        // Before that, this round's payments are in the vault too.
        if (circle.settledRounds() < 5) assertGe(usdc.balanceOf(address(circle)), owed);
    }

    function invariant_auctionCreatesNoMoney() public view {
        uint256 total = usdc.balanceOf(address(circle));
        for (uint256 i = 0; i < users.length; i++) {
            total += usdc.balanceOf(users[i]);
        }
        assertEq(total, 50_000e6);
    }
}
