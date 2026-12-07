# Smart contracts, in plain language

**What is a smart contract?** A small program stored on the blockchain that holds money and follows rules nobody can quietly change. Orbit's tagline: "the pot held by code instead of a person."

## Savings circle, as a contract
1. Everyone pays the monthly contribution into the contract.
2. Each round, the contract pays the whole pot to that round's member.
3. If someone misses a payment, their **collateral** (locked at joining) covers it.

## The golden rule
**The UI displays, the contract decides.** Anything in the browser can be edited by a user. The collateral formula, payout order and deadlines must be computed by the contract. See `docs/INTERFACES.md`.

## Properties to remember
- **Public**: anyone can read the code and the balances.
- **Hard to change**: a bug can't just be patched, so we test heavily before deploying (testnet first, always).
- **Events**: the contract announces what happened ("Asha paid round 4"). The activity feed and timeline will be built from these.

## Try it
Read the collateral formula in `docs/INTERFACES.md`. For 10 members, $100, 100% collateral, what does the member paid out in round 3 have to lock?
(Answer: 100 x max(3 - 1, 10 - 3) = $700.)
