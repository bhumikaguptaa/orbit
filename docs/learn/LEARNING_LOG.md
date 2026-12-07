# Learning log

One entry per milestone. Each: what, why, how, try it, check yourself.

## 1. Foundations
**What:** one repository with the app and contracts, and CI that runs tests on every change.
**Why:** so a broken change is caught before it reaches `main`.
**How:** `.github/workflows/ci.yml` runs lint, types, tests, the browser test and the circuit tests.
**Try it:** open the Actions tab on GitHub.

## 2. The circle contract
**What:** the vault that holds the pot.
**Why:** it removes the person who could run off with the money.
**How:** the heart is covering misses before paying:
```solidity
uint256 covered = m.collateral < contribution ? m.collateral : contribution;
m.collateral -= covered;
m.defaults += 1;
```
**Try it:** `forge test --match-test test_attack` and read what the attacker loses.
**Check yourself:** why does someone who missed lose their own payout? *(It makes stopping cost more than it gains.)*

## 3. The bug we found in our own code
**What:** a member could take their deposit back after 30 days while others could still join.
**Why it mattered:** they could collect a pot with nothing at stake.
**How it was fixed:** joining closes when refunds open: `require(block.timestamp <= createdAt + JOIN_WINDOW, "join closed");`
**Lesson:** check how two rules interact, not only each rule. The same trap came back with random order (a late Chainlink answer), and `setOrder` guards it.

## 4. The app
**What:** screens that read the chain and send transactions.
**How:** see `09-app-to-chain.md`.
**Try it:** turn on "Show under the hood" and make a payment.

## 5. The private proof
**What:** prove a clean record without showing your wallet. See `04-private-proof.md`.
**What we got wrong first:** the brief had the contract store a hash that includes a secret the contract never sees, so it could not compute it. We keep a tree of records instead.
**Then:** updating your record just before proving would have pointed at you, so records now update when you pay.
**Try it:** `cd circuits && nargo test`.

## 6. Grace period, auction, random order, attestations, automation
**What:** the rest of the brief.
**How:** late is decided by one line, `bool isLate = block.timestamp >= deadline(r);`. In an auction the winner gets the pot minus their bid, and the others share it.
**Gas lesson:** closing a round where 20 people all miss costs about 14 million gas with real attestations, close to the 16.7 million limit per transaction. That is why the proof tree is 12 levels, not 16.
**Try it:** `forge test --match-contract AuctionTest -vv`.
**Check yourself:** why does everyone lock the maximum deposit in an auction? *(Nobody knows their turn in advance.)*

## 7. Reviewing our own work
**What:** the security checklist in `docs/SECURITY.md`.
**Lesson:** the same team wrote and reviewed the code. That finds some bugs, not all of them.
