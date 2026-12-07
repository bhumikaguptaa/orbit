// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IVRFCoordinator} from "./interfaces/External.sol";

interface IDrawable {
    function setOrder(uint256 seed) external;
}

/// @title OrderRandomizer
/// @notice The single Chainlink VRF consumer for all random-order circles. It owns its own
/// subscription, so nothing has to be set up per circle. Anyone can fund the subscription with
/// LINK: LINK.transferAndCall(coordinator, amount, abi.encode(subscriptionId)).
/// UNAUDITED TESTNET DRAFT.
contract OrderRandomizer {
    uint32 private constant CALLBACK_GAS = 1_000_000;
    uint16 private constant CONFIRMATIONS = 3;
    bytes4 private constant EXTRA_ARGS_V1 = bytes4(keccak256("VRF ExtraArgsV1"));

    address public immutable factory;
    IVRFCoordinator public immutable coordinator;
    bytes32 public immutable keyHash;
    uint256 public immutable subscriptionId;

    mapping(address => bool) public isCircle;
    mapping(uint256 => address) public circleOfRequest;

    event DrawRequested(address indexed circle, uint256 requestId);
    event DrawFulfilled(address indexed circle, uint256 requestId, uint256 randomWord);

    constructor(IVRFCoordinator coordinator_, bytes32 keyHash_) {
        factory = msg.sender;
        coordinator = coordinator_;
        keyHash = keyHash_;
        uint256 id = coordinator_.createSubscription();
        coordinator_.addConsumer(id, address(this));
        subscriptionId = id;
    }

    function addCircle(address circle) external {
        require(msg.sender == factory, "not factory");
        isCircle[circle] = true;
    }

    function requestDraw() external returns (uint256 requestId) {
        require(isCircle[msg.sender], "not a circle");
        requestId = coordinator.requestRandomWords(
            IVRFCoordinator.RandomWordsRequest({
                keyHash: keyHash,
                subId: subscriptionId,
                requestConfirmations: CONFIRMATIONS,
                callbackGasLimit: CALLBACK_GAS,
                numWords: 1,
                extraArgs: abi.encodeWithSelector(EXTRA_ARGS_V1, false) // pay in LINK
            })
        );
        circleOfRequest[requestId] = msg.sender;
        emit DrawRequested(msg.sender, requestId);
    }

    /// @dev Called by the coordinator with the verified random number.
    function rawFulfillRandomWords(uint256 requestId, uint256[] calldata randomWords) external {
        require(msg.sender == address(coordinator), "not coordinator");
        address circle = circleOfRequest[requestId];
        require(circle != address(0), "unknown request");
        emit DrawFulfilled(circle, requestId, randomWords[0]);
        IDrawable(circle).setOrder(randomWords[0]);
    }
}
