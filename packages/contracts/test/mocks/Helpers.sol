// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {CircleParams, OrderMode} from "../../src/OrbitCircle.sol";
import {OrbitCircleFactory} from "../../src/OrbitCircleFactory.sol";
import {IEAS, ISchemaRegistry, IVRFCoordinator} from "../../src/interfaces/External.sol";

function params(address token, uint256 contribution, uint256 members, uint256 bps, uint256 length)
    pure
    returns (CircleParams memory)
{
    return CircleParams(token, contribution, uint8(members), uint32(length), 0, OrderMode.Fixed, uint16(bps));
}

/// A factory with no attestations and no randomness, like a local chain.
function plainFactory() returns (OrbitCircleFactory) {
    return new OrbitCircleFactory(
        IEAS(address(0)), ISchemaRegistry(address(0)), IVRFCoordinator(address(0)), bytes32(0), address(0)
    );
}
