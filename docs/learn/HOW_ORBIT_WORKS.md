# How Orbit works, end to end

## The pieces
| Piece | Job | File |
|---|---|---|
| Factory | Makes circles and lists them | `src/OrbitCircleFactory.sol` |
| Circle (vault) | Holds the money and enforces the rules | `src/OrbitCircle.sol` |
| Record registry | Keeps each wallet's record, writes attestations, holds the tree for private proofs | `src/RecordRegistry.sol` |
| Randomizer | Gets Chainlink's random number for random-order circles | `src/OrderRandomizer.sol` |
| Verifier | Checks a private proof (generated, not hand-written) | `src/ProofVerifier.sol` |
| Circuit | What the private proof proves | `circuits/src/main.nr` |
| App | What people see | `apps/web` |

## One circle's life
1. **Create.** The factory makes a vault with fixed rules: amount, people, round length, grace period, order, deposit.
2. **Join.** Each person approves OrbitCoin and locks a deposit. When full, it starts (or draws the order first).
3. **Pay.** `contribute()` is on time before the deadline, late during grace. The registry records it and writes an attestation.
4. **Close.** `settleRound()` (or Chainlink Automation): takes missed payments from deposits, then pays the winner. Someone who ever missed forfeits their turn into a reserve that protects the others.
5. **Complete.** `claimCollateral()` returns what is left plus any earnings and records completion.
6. **Prove.** The member's browser builds a zero-knowledge proof; the landlord page asks the verifier. No wallet needed.

## Why the deposit is the size it is
With a fixed order, you could skip the rounds before your turn or leave after it, so you lock the larger of the two. With random or auction order nobody knows their turn, so everyone locks the maximum.

## What can still go wrong
See `docs/SECURITY.md`. The short list: not audited, one person can use several wallets, and the private proof hides little while few people use it.

## Explain it back (practice for the presentation)
1. Why can't the organizer run off with the money?
2. Someone takes the first pot and vanishes. Walk through what happens.
3. What does the landlord learn, and what don't they?

<details><summary>Answers</summary>

1. No person holds it. The vault has no owner and no function to move money outside the rules.
2. Each round they miss, their deposit pays. Honest members are paid in full.
3. Learns: at least N on-time payments and none missed. Not: wallet, circles, people, amounts.
</details>
