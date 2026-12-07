// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {MockUSDC} from "./MockUSDC.sol";

/// A hostile token: during a transfer it calls back into a target, trying to re-enter it.
contract ReentrantToken is MockUSDC {
    address public target;
    bytes public payload;
    bytes public lastError;

    function arm(address target_, bytes calldata payload_) external {
        target = target_;
        payload = payload_;
    }

    function transferFrom(address from, address to, uint256 amount) public override returns (bool) {
        _attack();
        return super.transferFrom(from, to, amount);
    }

    function transfer(address to, uint256 amount) public override returns (bool) {
        _attack();
        return super.transfer(to, amount);
    }

    function _attack() private {
        if (target == address(0)) return;
        address t = target;
        target = address(0);
        (bool ok, bytes memory err) = t.call(payload);
        require(!ok, "re-entry succeeded");
        lastError = err;
    }
}
