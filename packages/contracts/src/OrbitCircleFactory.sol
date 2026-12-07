// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {OrbitCircle} from "./OrbitCircle.sol";
import {RecordRegistry} from "./RecordRegistry.sol";

/// @notice Deploys circles and lists them so the app can find them. TESTNET DRAFT.
contract OrbitCircleFactory {
    RecordRegistry public immutable registry = new RecordRegistry();
    address[] public circles;

    event CircleCreated(
        address indexed circle,
        address indexed creator,
        address token,
        uint256 contribution,
        uint256 memberCount,
        uint256 collateralBps,
        uint256 roundDuration
    );

    function createCircle(
        address token,
        uint256 contribution,
        uint256 memberCount,
        uint256 collateralBps,
        uint256 roundDuration
    ) external returns (address circle) {
        circle = address(new OrbitCircle(token, contribution, memberCount, collateralBps, roundDuration, registry));
        registry.addCircle(circle);
        circles.push(circle);
        emit CircleCreated(circle, msg.sender, token, contribution, memberCount, collateralBps, roundDuration);
    }

    function circlesLength() external view returns (uint256) {
        return circles.length;
    }
}
