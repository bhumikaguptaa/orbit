// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IEAS, IVRFCoordinator} from "../../src/interfaces/External.sol";

contract MockEAS {
    struct Entry {
        bytes32 schema;
        address attester;
        address recipient;
        bytes data;
    }

    Entry[] public entries;
    bytes32 public registered;

    function register(string calldata schema, address resolver, bool revocable) external returns (bytes32) {
        registered = keccak256(abi.encodePacked(schema, resolver, revocable));
        return registered;
    }

    function attest(IEAS.AttestationRequest calldata r) external payable returns (bytes32) {
        entries.push(Entry(r.schema, msg.sender, r.data.recipient, r.data.data));
        return bytes32(entries.length);
    }

    function count() external view returns (uint256) {
        return entries.length;
    }
}

contract MockVRF {
    uint256 public requests;
    address public consumer;

    function createSubscription() external pure returns (uint256) {
        return 77;
    }

    function addConsumer(uint256, address c) external {
        consumer = c;
    }

    function requestRandomWords(IVRFCoordinator.RandomWordsRequest calldata r) external returns (uint256) {
        require(r.subId == 77, "sub");
        return ++requests;
    }

    function fulfill(uint256 requestId, uint256 word) external {
        uint256[] memory words = new uint256[](1);
        words[0] = word;
        (bool ok,) =
            consumer.call(abi.encodeWithSignature("rawFulfillRandomWords(uint256,uint256[])", requestId, words));
        require(ok, "callback failed");
    }
}
