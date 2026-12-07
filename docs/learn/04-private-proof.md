# How the private proof works

**The aim:** show "I paid on time at least N times and never missed" without showing which wallet you are.

1. **Secret.** Your browser makes a random number, the salt. Its hash is your ID, which you register once.
2. **The list.** The registry keeps one scrambled line per member: ID, payments on time, no misses. Your line updates each time you pay. A miss blanks it.
3. **One fingerprint for the whole list.** The lines are hashed in pairs, again and again, into a single value, the root (a Merkle tree).
4. **The proof.** Your browser shows, mathematically: "I know a salt whose line is in the list with this root, and that line has at least N." It reveals neither the salt nor the line. This is a zero-knowledge proof, written in Noir.
5. **The check.** A verifier contract says yes or no. Reading it is free and needs no wallet.

**What it does not do:** prove that the person sending it is you, or hide you if very few people use it. See D-015.

**Files:** `circuits/src/main.nr`, `packages/contracts/src/RecordRegistry.sol`, `apps/web/lib/privateProof.ts`, `apps/web/components/PrivateShare.tsx`.
