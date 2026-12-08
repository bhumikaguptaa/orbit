// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script, console} from "forge-std/Script.sol";
import {OrbitCircleFactory} from "../src/OrbitCircleFactory.sol";
import {IEAS, ISchemaRegistry, IVRFCoordinator} from "../src/interfaces/External.sol";

/// Redeploys only the circle factory (and the registry and randomizer it creates). The proof verifier
/// and OrbitCoin stay. Run through scripts/redeploy-factory.sh.
contract DeployFactory is Script {
    address constant EAS = 0x4200000000000000000000000000000000000021;
    address constant SCHEMAS = 0x4200000000000000000000000000000000000020;
    address constant VRF = 0x5C210eF41CD1a72de73bF76eC39637bB0d3d7BEE;
    bytes32 constant KEY_HASH = 0x9e1344a1247c8a1785d0a4681a27152bffdb43666ae5bf7d14d24a5efd44bf71;

    function run() external {
        require(block.chainid == 84532, "Base Sepolia only");
        address operator = vm.envOr("OPERATOR", address(0x244D37aa3a5210535f19EdaC6362EA0554Baeb9b));
        bool hasEas = EAS.code.length > 0; // a local chain has neither of these
        bool hasVrf = VRF.code.length > 0;

        vm.startBroadcast();
        OrbitCircleFactory f = new OrbitCircleFactory(
            IEAS(hasEas ? EAS : address(0)),
            ISchemaRegistry(hasEas ? SCHEMAS : address(0)),
            IVRFCoordinator(hasVrf ? VRF : address(0)),
            KEY_HASH,
            operator
        );
        vm.stopBroadcast();

        console.log("OrbitCircleFactory:", address(f));
    }
}
