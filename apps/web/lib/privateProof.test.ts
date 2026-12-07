import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { poseidon2 } from "poseidon-lite";
import { DEPTH, decodeProof, encodeProof, leafFor, rootOf } from "./privateProof.ts";

test("browser hashing gives the same root as the Solidity registry", () => {
  // Same state as packages/contracts/test/PrivateProof.t.sol: two members, two payments each.
  const empty = [0n];
  for (let i = 1; i < DEPTH; i++) empty.push(poseidon2([empty[i - 1], empty[i - 1]]));
  const path = [leafFor(999n, 2), ...empty.slice(1)];
  const publicInputs = readFileSync(new URL("../../../packages/contracts/test/fixtures/public_inputs.bin", import.meta.url));
  assert.equal(rootOf(leafFor(12345n, 2), 0, path), BigInt("0x" + publicInputs.subarray(0, 32).toString("hex")));
});

test("a proof survives being put in a link", () => {
  const shared = { root: 123n, min: 3, challenge: 482913n, proof: Uint8Array.from({ length: 8768 }, (_, i) => i % 256) };
  assert.deepEqual(decodeProof(encodeProof(shared)), shared);
});

test("damaged links are refused", () => {
  assert.equal(decodeProof("not a proof"), null);
  assert.equal(decodeProof(""), null);
  assert.equal(decodeProof(encodeProof({ root: 1n, min: 0, challenge: 0n, proof: new Uint8Array(10) })), null);
});
