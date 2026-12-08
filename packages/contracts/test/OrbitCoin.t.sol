// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {OrbitCoin} from "../src/OrbitCoin.sol";

contract OrbitCoinTest is Test {
    function test_mint() public {
        OrbitCoin coin = new OrbitCoin();
        address wallet = makeAddr("wallet");

        coin.mint(wallet, 100e6);

        assertEq(coin.balanceOf(wallet), 100e6);
        assertEq(coin.totalSupply(), 100e6);
    }
}
