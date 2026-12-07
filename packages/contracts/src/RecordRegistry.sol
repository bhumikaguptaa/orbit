// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {PoseidonT3} from "poseidon-solidity/PoseidonT3.sol";
import {PoseidonT4} from "poseidon-solidity/PoseidonT4.sol";

/// @title RecordRegistry
/// @notice Payment records of all circles, kept in a Merkle tree so a member can prove
/// "at least N on-time payments and none missed" without saying which member they are.
///
/// - A member registers once with id = Poseidon(salt). The salt never goes on-chain.
/// - Leaf = Poseidon(id, onTime, 0). A member with any missed payment has an empty leaf.
/// - The leaf is updated as part of each payment, so making a proof needs no transaction
///   (which would point at the prover). Older roots only understate a record: they stay valid.
/// - A miss empties the leaf at once and cancels every older root, so a clean record
///   cannot be reused afterwards.
///
/// Only circles made by the factory can change counts. UNAUDITED TESTNET DRAFT.
contract RecordRegistry {
    uint256 public constant DEPTH = 16; // must match circuits/src/main.nr
    uint256 private constant FIELD = 21888242871839275222246405745257275088548364400416034343698204186575808495617;

    struct Member {
        uint256 id; // Poseidon(salt); 0 = not registered
        uint256 index; // leaf position
        uint32 onTime;
        uint32 missed;
    }

    address public immutable factory;
    mapping(address => bool) public isCircle;
    mapping(address => Member) public members;
    uint256 public leafCount;
    mapping(uint256 => address) public memberAt; // leaf position => member
    address public lastChanged; // whose entry produced the current root

    uint256 public root;
    uint256 public rootNumber; // how many roots have existed
    mapping(uint256 => uint256) public rootNumberOf;
    uint256 public oldestValidRoot; // roots numbered below this contain a since-revoked record

    uint256[DEPTH] private emptyAt; // value of an empty subtree at each level
    mapping(uint256 => mapping(uint256 => uint256)) private nodes; // level => index => value (0 = empty)

    event Registered(address indexed member, uint256 index);
    event RootChanged(uint256 root, uint256 number);

    constructor() {
        factory = msg.sender;
        uint256 value = 0;
        for (uint256 i = 0; i < DEPTH; i++) {
            emptyAt[i] = value;
            value = PoseidonT3.hash([value, value]);
        }
        root = value;
    }

    modifier onlyCircle() {
        require(isCircle[msg.sender], "not a circle");
        _;
    }

    function addCircle(address circle) external {
        require(msg.sender == factory, "not factory");
        isCircle[circle] = true;
    }

    /// @notice Register your hidden id. Once only: it cannot be changed or reset.
    function register(uint256 id) external {
        Member storage m = members[msg.sender];
        require(m.id == 0, "already registered");
        require(id != 0 && id < FIELD, "bad id");
        require(leafCount < (1 << DEPTH), "full");
        m.id = id;
        m.index = leafCount++;
        memberAt[m.index] = msg.sender;
        emit Registered(msg.sender, m.index);
        _write(msg.sender);
    }

    function recordPaid(address member) external onlyCircle {
        Member storage m = members[member];
        m.onTime += 1;
        if (m.id != 0) _write(member);
    }

    function recordMissed(address member) external onlyCircle {
        Member storage m = members[member];
        m.missed += 1;
        // Only a clean leaf already in the tree needs revoking.
        if (m.id != 0 && nodes[0][m.index] != 0) {
            _write(member);
            oldestValidRoot = rootNumber;
        }
    }

    /// @notice A proof is only worth anything against a root for which this is true.
    function isValidRoot(uint256 value) external view returns (bool) {
        uint256 n = rootNumberOf[value];
        return n != 0 && n >= oldestValidRoot;
    }

    /// @notice The sibling values needed to prove the leaf at `index`.
    function pathFor(uint256 index) external view returns (uint256[DEPTH] memory path) {
        for (uint256 level = 0; level < DEPTH; level++) {
            path[level] = _node(level, (index >> level) ^ 1);
        }
    }

    function _node(uint256 level, uint256 index) private view returns (uint256) {
        uint256 value = nodes[level][index];
        return value == 0 ? emptyAt[level] : value;
    }

    function _write(address member) private {
        Member storage m = members[member];
        uint256 leaf = m.missed == 0 ? PoseidonT4.hash([m.id, m.onTime, uint256(0)]) : 0;
        uint256 index = m.index;
        if (nodes[0][index] == leaf) return;
        nodes[0][index] = leaf;

        uint256 value = leaf;
        for (uint256 level = 0; level < DEPTH; level++) {
            uint256 sibling = _node(level, index ^ 1);
            value = index & 1 == 0 ? PoseidonT3.hash([value, sibling]) : PoseidonT3.hash([sibling, value]);
            index >>= 1;
            if (level + 1 < DEPTH) nodes[level + 1][index] = value;
        }
        root = value;
        lastChanged = member;
        rootNumberOf[value] = ++rootNumber;
        emit RootChanged(value, rootNumber);
    }
}
