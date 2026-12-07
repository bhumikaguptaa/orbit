// Hashing and link format for the private proof. Must match circuits/src/main.nr and RecordRegistry.sol.
import { poseidon1, poseidon2, poseidon3 } from "poseidon-lite";

export const DEPTH = 12;
const FIELD = 21888242871839275222246405745257275088548364400416034343698204186575808495617n;

export const idFor = (salt: bigint) => poseidon1([salt]);

/** The registry entry for a record with no missed payments. */
export const leafFor = (salt: bigint, onTime: number) => poseidon3([idFor(salt), BigInt(onTime), 0n]);

export function rootOf(leaf: bigint, index: number, path: readonly bigint[]) {
  return path.reduce((node, sibling, level) => poseidon2((index >> level) & 1 ? [sibling, node] : [node, sibling]), leaf);
}

export function randomSalt() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return BigInt("0x" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")) % FIELD;
}

export type SharedProof = { root: bigint; min: number; challenge: bigint; proof: Uint8Array };

const toBytes = (value: bigint) => Uint8Array.from(value.toString(16).padStart(64, "0").match(/../g)!, (h) => parseInt(h, 16));
const toBig = (bytes: Uint8Array) => BigInt("0x" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(""));

/** Packs a proof into link text. It goes after "#", so it is never sent to the web server. */
export function encodeProof({ root, min, challenge, proof }: SharedProof) {
  const all = new Uint8Array(96 + proof.length);
  all.set(toBytes(root), 0);
  all.set(toBytes(BigInt(min)), 32);
  all.set(toBytes(challenge), 64);
  all.set(proof, 96);
  let text = "";
  for (const b of all) text += String.fromCharCode(b);
  return btoa(text).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

export function decodeProof(text: string): SharedProof | null {
  try {
    const all = Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
    if (all.length <= 96 || all.length > 40_000) return null;
    const root = toBig(all.slice(0, 32));
    const min = toBig(all.slice(32, 64));
    const challenge = toBig(all.slice(64, 96));
    if (root >= FIELD || challenge >= FIELD || min < 1n || min > 1000n) return null;
    return { root, min: Number(min), challenge, proof: all.slice(96) };
  } catch {
    return null;
  }
}
