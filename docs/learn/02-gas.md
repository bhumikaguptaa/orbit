# Gas, in plain language

**What is gas?** A small fee paid to the network each time something is written to the blockchain: sending money, joining a circle, paying a round. Reading is free. Writing costs, because thousands of computers must record it.

## Why it matters for Orbit
Our users save $100 a month. A fee of several dollars would be unacceptable. That is one reason we use **Base**, a cheap layer-2 network (fees are usually cents or less). Smart wallets can also let the app *sponsor* the fee, so the user sees only "Pay $100".

## Vocabulary
- **Transaction**: one request to change something on-chain.
- **Gas limit / gas price**: how much work, and the price per unit of work. Fee = work x price.
- **Failed transaction**: still costs gas. Another reason to show clear states in the UI (pending, confirmed, failed) instead of a silent spinner.

## On testnet
Gas is paid in free test ETH from a faucet. Real value is never involved.
