// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {OrbitCircle, CircleParams, OrderMode} from "./OrbitCircle.sol";
import {RecordRegistry} from "./RecordRegistry.sol";
import {OrderRandomizer} from "./OrderRandomizer.sol";
import {IEAS, ISchemaRegistry, IVRFCoordinator} from "./interfaces/External.sol";

/// @notice Deploys circles and lists them so the app can find them (the brief's "CircleFactory").
/// TESTNET DRAFT.
contract OrbitCircleFactory {
    RecordRegistry public immutable registry;
    OrderRandomizer public immutable randomizer; // zero where Chainlink VRF is not configured
    address public immutable demoOperator; // passed to every circle, see OrbitCircle.skipMonth
    address[] public circles;

    event CircleCreated(address indexed circle, address indexed creator, CircleParams params);

    /// @param eas zero to run without attestations (local chains)
    /// @param vrfCoordinator zero to run without random order
    constructor(
        IEAS eas,
        ISchemaRegistry schemas,
        IVRFCoordinator vrfCoordinator,
        bytes32 vrfKeyHash,
        address demoOperator_
    ) {
        demoOperator = demoOperator_;
        registry = new RecordRegistry(eas, schemas);
        randomizer = address(vrfCoordinator) == address(0)
            ? OrderRandomizer(address(0))
            : new OrderRandomizer(vrfCoordinator, vrfKeyHash);
    }

    function createCircle(CircleParams calldata params) external returns (address circle) {
        OrbitCircle c = new OrbitCircle(params, registry, randomizer, demoOperator);
        circle = address(c);
        circles.push(circle);
        emit CircleCreated(circle, msg.sender, params);
        registry.addCircle(circle);
        if (params.orderMode == OrderMode.Random) randomizer.addCircle(circle);
    }

    function circlesLength() external view returns (uint256) {
        return circles.length;
    }
}
