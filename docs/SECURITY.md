# Orbit security notes and checklist

**Unaudited testnet draft.** Test money only. The team that wrote the code also reviewed it, so this is not an independent audit.

## Review checklist

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Reentrancy: every function that moves money or changes membership is guarded; state is written before tokens move | Pass | `nonReentrant` on `join`, `contribute`, `bid`, `settleRound`, `performUpkeep`, `claimCollateral`, `refundUnstarted`, `requestDraw`; `test_reentryDuringPayIsBlocked`, `test_reentryDuringPayoutIsBlocked` |
| 2 | Access control: no owner, admin, pause, upgrade or fee. Only the randomizer sets an order; only factory circles write records | Pass | `test_onlyTheRandomizerCanSetTheOrder`, `test_onlyCirclesChangeCounts` |
| 3 | The vault always holds what it owes; no money created or lost | Pass | `invariant_vaultCoversDepositsAndReserve`, `invariant_noMoneyCreatedOrLost`, `invariant_auctionVaultCoversWhatItOwes`, `invariant_auctionCreatesNoMoney` |
| 4 | Integer edge cases: 4 to 20 members, rounds of at least 5 minutes, grace no longer than a round, bids capped at half the pot | Pass | `test_constructorRejectsBadParams`, `test_bidRules`, `testFuzz_collateralNeverExceedsFull` |
| 5 | Approvals: the app approves the exact amount, never unlimited | Pass | `CircleView.tsx`, function `act` |
| 6 | A member who stops paying cannot leave honest members short | Pass | `test_attack_lastMemberSkipsEveryRound`, `test_attack_middleMemberSkipsEveryRound` |
| 7 | Outsiders cannot take money; nobody collects twice | Pass | `test_outsiderCannotTakeMoney`, `test_cannotWithdrawTwice` |
| 8 | Waiting states cannot trap money or be exploited | Pass | `test_refundedCircleCanNeverStart`, `test_anAnswerAfterRefundsOpenCannotStartTheCircle`, `test_aSecondAnswerChangesNothing` |
| 9 | Worst cases fit in one transaction | Pass | 20 misses: about 14.1M gas with the real attestation service (measured on a fork; limit 16.7M). `test_settlingTwentyMissesFitsInOneTransaction`, `test_twentyPersonDrawFitsTheCallbackGas` |
| 10 | Private proof: cannot be faked, edited, or reused after a miss | Pass | circuit tests, `test_changedProofClaimsAreRejected`, `test_aMissCancelsOlderProofs` |
| 11 | No secrets committed; testnet only | Pass | Foundry keystore for deploys; `.env` and `.testnet-run.json` ignored; deploy script refuses other chains |
| 12 | Static analysis | Pass with notes | below |
| 13 | Independent review | **Not done** | |

**Principal Engineer sign-off (2026-12-07):** items 1 to 12 checked for a testnet class demo. Not signed off for real money; item 13 is open.

## Static analysis
Slither on factory, circle, registry and randomizer: 29 results, none treated as a vulnerability. They are block-time comparisons (deadlines, on purpose), calls into our own contracts (which never call back), loops capped at 20, ignored return values we do not need, zero-default counters, an intentional XOR in the tree, and an intentional divide-then-multiply that keeps auction remainders with the recipient. Slither crashes on the generated verifier, which is not analysed.

```
cd packages/contracts
slither src/OrbitCircleFactory.sol --compile-force-framework solc --solc-remaps "$(tr '\n' ' ' < remappings.txt)" --filter-paths lib/
```

## Bug found and fixed (2026-12-07)
`join()` did not close when the 30-day refund window opened, so a member could take their deposit back, stay a member, and the circle could still start. Fixed. Factories deployed before the fix (`0x61eb...eaDf`) must not be used. The same trap would exist for a late Chainlink answer; `setOrder` refuses it.

## Known limits (not fixed)
- Not independently audited.
- With a fixed order, people can race to join first. One person can take several seats with several wallets; there is no identity check.
- If every member misses, the reserve stays locked. Division remainders of the reserve also stay locked.
- One missed payment forfeits that member's payout, even if it was a mistake.
- Random and auction circles need the maximum deposit from everyone.
- An auction bidder who pays late can still win.
- The token is trusted. A token with transfer fees or freezes would break the accounting; the app only uses OrbitCoin, which anyone can mint, so it is worth nothing by design.
- Random order depends on Chainlink and a funded subscription. Attestations depend on the EAS contract: if it failed, payments would fail.
- Private proof: does not show the sender owns it; hides little while few wallets use it; any member's miss makes earlier proofs out of date; losing the browser's secret ends proofs for that wallet; relies on Aztec's public setup and unaudited Noir tooling.
- The demo wallet keeps its key in the browser. Other people connect their own wallet through RainbowKit (D-020).

## Secrets
No private key is committed. Two throwaway keys were pasted into a chat during setup; those wallets are retired.
