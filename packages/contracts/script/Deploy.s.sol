// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script, console} from "forge-std/Script.sol";
import {OrbitCircleFactory} from "../src/OrbitCircleFactory.sol";
import {HonkVerifier} from "../src/ProofVerifier.sol";

/// Base Sepolia only. Signs with a Foundry encrypted keystore, never a key in a file:
///   forge script script/Deploy.s.sol --rpc-url base_sepolia --account orbit-test --broadcast
/// Do not run without owner approval.
contract Deploy is Script {
    function run() external {
        require(block.chainid == 84532, "Base Sepolia only");
        vm.startBroadcast();
        OrbitCircleFactory f = new OrbitCircleFactory();
        HonkVerifier v = new HonkVerifier();
        vm.stopBroadcast();
        console.log("OrbitCircleFactory:", address(f));
        console.log("RecordRegistry:", address(f.registry()));
        console.log("ProofVerifier:", address(v));
    }
}
