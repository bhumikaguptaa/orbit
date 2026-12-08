// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script} from "forge-std/Script.sol";
import {OrbitCoin} from "../src/OrbitCoin.sol";

/// Tops up each wallet in USERS to 1000 ORB. Safe to run again. Run through scripts/seed-users.sh.
contract SeedUsers is Script {
    uint256 constant TARGET = 1000e6;

    function run() external {
        require(block.chainid == 84532, "Base Sepolia only");
        OrbitCoin coin = OrbitCoin(vm.envAddress("COIN"));
        address[] memory users = vm.envAddress("USERS", ",");

        vm.startBroadcast();
        for (uint256 i = 0; i < users.length; i++) {
            uint256 balance = coin.balanceOf(users[i]);
            if (balance < TARGET) coin.mint(users[i], TARGET - balance);
        }
        vm.stopBroadcast();
    }
}
