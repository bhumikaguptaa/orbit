// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test, console} from "forge-std/Test.sol";
import {OrbitCircle} from "../src/OrbitCircle.sol";
import {OrbitCircleFactory} from "../src/OrbitCircleFactory.sol";
import {RecordRegistry} from "../src/RecordRegistry.sol";
import {HonkVerifier} from "../src/ProofVerifier.sol";
import {PoseidonT2} from "poseidon-solidity/PoseidonT2.sol";
import {MockUSDC} from "./mocks/MockUSDC.sol";
import {params, plainFactory} from "./mocks/Helpers.sol";

/// The proof in test/fixtures was made by scripts/make-proof-fixture.sh from the state built here.
contract PrivateProofTest is Test {
    uint256 constant SALT = 12345;
    uint256 constant CHALLENGE = 777;
    uint256 constant MIN = 2;

    MockUSDC usdc;
    OrbitCircleFactory factory;
    RecordRegistry registry;
    OrbitCircle circle;
    address[4] users = [address(0xA1), address(0xB2), address(0xC3), address(0xD4)];

    function setUp() public {
        usdc = new MockUSDC();
        factory = plainFactory();
        registry = factory.registry();
        circle = OrbitCircle(factory.createCircle(params(address(usdc), 100e6, 4, 10_000, 1 hours)));
        for (uint256 i = 0; i < 4; i++) {
            usdc.mint(users[i], 10_000e6);
            vm.startPrank(users[i]);
            usdc.approve(address(circle), type(uint256).max);
            circle.join();
            vm.stopPrank();
        }
        _round(4); // everyone pays round 1
        _round(4); // everyone pays round 2

        uint256 aliceId = PoseidonT2.hash([SALT]);
        uint256 bobId = PoseidonT2.hash([uint256(999)]);
        vm.prank(users[0]);
        registry.register(aliceId);
        vm.prank(users[1]);
        registry.register(bobId);
    }

    /// Pay with the first `payers` users, end the round and settle it.
    function _round(uint256 payers) internal {
        for (uint256 i = 0; i < payers; i++) {
            vm.prank(users[i]);
            circle.contribute();
        }
        vm.warp(circle.startTime() + (circle.settledRounds() + 1) * circle.roundDuration());
        circle.settleRound();
    }

    function _publicInputs(uint256 root, uint256 min, uint256 challenge) internal pure returns (bytes32[] memory p) {
        p = new bytes32[](3);
        p[0] = bytes32(root);
        p[1] = bytes32(min);
        p[2] = bytes32(challenge);
    }

    function _accepts(HonkVerifier v, bytes memory proof, bytes32[] memory inputs) internal view returns (bool) {
        try v.verify(proof, inputs) returns (bool ok) {
            return ok;
        } catch {
            return false;
        }
    }

    function test_realProofVerifiesOnChain() public {
        HonkVerifier v = new HonkVerifier();
        bytes memory proof = vm.readFileBinary("test/fixtures/proof.bin");
        assertTrue(registry.isValidRoot(registry.root()));
        assertTrue(_accepts(v, proof, _publicInputs(registry.root(), MIN, CHALLENGE)));
    }

    function test_changedProofClaimsAreRejected() public {
        HonkVerifier v = new HonkVerifier();
        bytes memory proof = vm.readFileBinary("test/fixtures/proof.bin");
        uint256 root = registry.root();
        assertFalse(_accepts(v, proof, _publicInputs(root, MIN + 1, CHALLENGE)), "higher minimum");
        assertFalse(_accepts(v, proof, _publicInputs(root, MIN, CHALLENGE + 1)), "other challenge");
        assertFalse(_accepts(v, proof, _publicInputs(root + 1, MIN, CHALLENGE)), "other root");
    }

    function test_aMissCancelsOlderProofs() public {
        uint256 oldRoot = registry.root();
        vm.prank(users[1]);
        circle.contribute();
        vm.warp(circle.startTime() + 3 * circle.roundDuration());
        circle.settleRound(); // alice missed round 3
        assertFalse(registry.isValidRoot(oldRoot));
        assertTrue(registry.isValidRoot(registry.root()));
        uint256 revokedRoot = registry.root();
        vm.prank(users[0]);
        circle.contribute(); // paying again cannot bring the clean record back
        assertEq(registry.root(), revokedRoot);
        assertFalse(registry.isValidRoot(oldRoot));
    }

    function test_newPaymentsKeepOlderProofsValid() public {
        uint256 oldRoot = registry.root();
        _round(4); // each payment updates the payer's entry, no extra transaction
        assertTrue(registry.root() != oldRoot);
        assertEq(registry.lastChanged(), users[1]);
        assertTrue(registry.isValidRoot(oldRoot));
    }

    function test_onlyCirclesChangeCounts() public {
        vm.expectRevert("not a circle");
        registry.recordPayment(users[0], 1, false);
        vm.expectRevert("not a circle");
        registry.recordMissed(users[0], 1);
        vm.expectRevert("not factory");
        registry.addCircle(address(this));
    }

    function test_registerOnlyOnce() public {
        vm.prank(users[0]);
        vm.expectRevert("already registered");
        registry.register(42);
        vm.prank(users[2]);
        vm.expectRevert("bad id");
        registry.register(0);
    }

    /// Worst case: a full circle where every member has a record in the tree and all miss at once.
    function test_settlingTwentyMissesFitsInOneTransaction() public {
        OrbitCircle big = OrbitCircle(factory.createCircle(params(address(usdc), 100e6, 20, 10_000, 1 hours)));
        for (uint256 i = 0; i < 20; i++) {
            address u = address(uint160(0x3000 + i));
            usdc.mint(u, 10_000e6);
            vm.startPrank(u);
            usdc.approve(address(big), type(uint256).max);
            big.join();
            registry.register(1000 + i);
            vm.stopPrank();
        }
        vm.warp(big.startTime() + big.roundDuration());
        uint256 before = gasleft();
        big.settleRound();
        uint256 used = before - gasleft();
        console.log("gas for 20 misses", used);
        assertLt(used, 16_000_000);
    }

    /// Prints the circuit inputs for the fixture.
    function test_printProofInputs() public view {
        (, uint256 index, uint32 onTime,,,) = registry.members(users[0]);
        uint256[12] memory path = registry.pathFor(index);
        console.log("on_time", onTime);
        console.log("index", index);
        console.log("root", registry.root());
        for (uint256 i = 0; i < 12; i++) {
            console.log("path", path[i]);
        }
    }
}
