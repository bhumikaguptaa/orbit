// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script, console} from "forge-std/Script.sol";
import {OrbitCircleFactory} from "../src/OrbitCircleFactory.sol";
import {HonkVerifier} from "../src/ProofVerifier.sol";
import {IEAS, ISchemaRegistry, IVRFCoordinator} from "../src/interfaces/External.sol";

/// Base Sepolia only. Signs with a Foundry encrypted keystore, never a key in a file:
///   forge script script/Deploy.s.sol --rpc-url base_sepolia --account orbit-deploy --broadcast
/// Do not run without owner approval.
contract Deploy is Script {
    // Base Sepolia. EAS and its schema registry are OP Stack predeploys.
    address constant OPERATOR = 0x244D37aa3a5210535f19EdaC6362EA0554Baeb9b; // may skip months
    address constant EAS = 0x4200000000000000000000000000000000000021;
    address constant SCHEMAS = 0x4200000000000000000000000000000000000020;
    // Chainlink VRF v2.5 (docs.chain.link/vrf/v2-5/supported-networks), 30 gwei lane.
    address constant VRF = 0x5C210eF41CD1a72de73bF76eC39637bB0d3d7BEE;
    bytes32 constant KEY_HASH = 0x9e1344a1247c8a1785d0a4681a27152bffdb43666ae5bf7d14d24a5efd44bf71;

    function run() external {
        require(block.chainid == 84532, "Base Sepolia only");
        // A local test chain has the same chain id but none of these contracts.
        bool hasEas = EAS.code.length > 0;
        bool hasVrf = VRF.code.length > 0;

        vm.startBroadcast();
        OrbitCircleFactory f = new OrbitCircleFactory(
            IEAS(hasEas ? EAS : address(0)),
            ISchemaRegistry(hasEas ? SCHEMAS : address(0)),
            IVRFCoordinator(hasVrf ? VRF : address(0)),
            KEY_HASH,
            OPERATOR
        );
        HonkVerifier v = new HonkVerifier();
        vm.stopBroadcast();

        console.log("OrbitCircleFactory:", address(f));
        console.log("RecordRegistry:", address(f.registry()));
        console.log("OrderRandomizer:", address(f.randomizer()));
        console.log("ProofVerifier:", address(v));
        if (hasVrf) console.log("VRF subscription id:", f.randomizer().subscriptionId());
    }
}
