# Presenting Orbit

Two ways to run the demo. Rehearse the one you pick at least once.

| | Live (Base Sepolia) | Local demo mode |
|---|---|---|
| Shows real public transactions | Yes | No (clearly bannered) |
| Needs faucets | Yes | No |
| Can close a round on stage | Only if prepared 1+ hour before | Yes, `demo.sh skip` |
| Needs internet | Yes | Only at start (copies one contract) |

## Before the day (live)
1. Check that `/demo` shows no "deployed copy is older" warning.
2. Make four test wallets: four browser profiles, click "Use a test wallet" in each.
3. Send each a little Base Sepolia ETH and test USDC. Faucets give limited amounts, so use a small contribution such as $1: for 4 people each wallet then needs at most $7 (up to $3 deposit plus $4 of payments). With $100 it would need $700. Start a few days early.
4. **At least one hour before presenting:** create a 4-person, 1-hour-round circle, join all four, have three pay round 1 and leave one unpaid. On stage you can then close round 1 live.
5. Keep screenshots (`docs/screens/`) open as a backup.

## Local demo mode
```
cd apps/web
./scripts/demo.sh start          # leave running, open http://localhost:3100
./scripts/demo.sh fund 0xADDR    # for each test wallet (address is on its fund card)
./scripts/demo.sh skip           # when you want the round to end
```

## Script (about 5 minutes)
1. **Problem and idea (30s).** Savings circles rely on trusting one person with the pot. Here the contract holds it.
2. **Create (45s).** $100, 4 people, 1-hour rounds. Point at the safety deposit text. Type 3 members to show the error.
3. **Join (60s).** Show the invite link, join from other windows. Positions are assigned, not chosen.
4. **Pay (60s).** Three pay, one does not. Show the ring, coins, countdown, transaction tracker and live activity.
5. **Close the round (45s).** Winner still receives $400: the missing person's deposit covered it, and that person loses their own payout.
6. **Private proof (90s).** In a signed-out window open `/verify` and make a request. On your side open the request link, turn on private proofs, make the proof (about 10 seconds). Open the proof link in the signed-out window: it shows only the claim. Have two other wallets turn private proofs on beforehand, so you are hidden among more than one.
7. **Show the work (60s).** Footer link "How it works and proof": contracts, Sourcify verification, wallet, security table, test results. Open "under the hood" on a circle.

## Say these honestly
- It is an unaudited testnet draft with test money.
- The private proof hides which wallet is yours; it does not prove the sender owns it.
- The demo uses a test wallet so nothing needs installing. People can also connect their own wallet.
- Middle positions, not late ones, now post the smallest deposit.

## Likely questions
- *What if someone stops paying?* Their deposit covers it and they lose their payout. Show the attack tests.
- *Can you take the money?* No: no owner or upgrade function exists.
- *How do you know it works?* 100% line coverage, random-sequence invariant tests, a browser test with four people, and a bug we found and fixed ourselves (`docs/SECURITY.md`).

## New things worth showing
- **Auction** (create with "bid a discount to go early"): one person bids, receives less, the others earn the difference.
- **Late payment**: create with a grace period and pay after the deadline.
- **My record**: badges, round-by-round history and the attestation link.
- **Evidence of a real run**: `docs/TESTNET_RUN.md`, once you have run `scripts/testnet-run.ts`.
- Random draw only after the VRF subscription is funded (`docs/CHAINLINK.md`).
