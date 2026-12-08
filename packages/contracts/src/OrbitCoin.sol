// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @title OrbitCoin
/// @notice Play money for the Orbit capstone demo. Anyone can mint any amount to any address,
/// on purpose. It has no value. TESTNET ONLY.
contract OrbitCoin is ERC20 {
    constructor() ERC20("OrbitCoin", "ORB") {}

    /// @dev 6 decimals, like USDC, so the app's dollar amounts keep working.
    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}
