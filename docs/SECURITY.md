# Orbit security notes

**Unaudited testnet draft.** Written by the team about its own code. Test money only.

## Design choices that limit what can go wrong
- No owner, no admin, no pause, no upgrade, no fees. Nobody, including the authors, can move a circle's money.
- Rules (amount, size, deposit, round length) are fixed when a circle is created.
- OpenZeppelin `SafeERC20` for token transfers and `ReentrancyGuard` on every function that moves money or changes membership.
- At most 20 members, so the loops that settle a round cannot run out of gas by growing.
- The app approves only the exact amount needed for each join or payment.

## Threats, protections and the test that proves each
| Threat | Protection | Test |
|---|---|---|
| Late member skips every round | Deposit sized to the worse of before/after turn; missed payment forfeits payout | `test_attack_lastMemberSkipsEveryRound` |
| Middle member (smallest deposit) skips every round | Forfeited pot covers later shortfalls | `test_attack_middleMemberSkipsEveryRound` |
| Re-entering during a transfer | `ReentrancyGuard` | `test_reentryDuringPayIsBlocked`, `test_reentryDuringPayoutIsBlocked` |
| Vault owes more than it holds | Accounting of deposits and reserve | `invariant_vaultCoversDepositsAndReserve`, `invariant_noMoneyCreatedOrLost` (random action sequences) |
| Outsider or double withdrawal | Membership and `withdrawn` checks | `test_outsiderCannotTakeMoney`, `test_cannotWithdrawTwice` |
| Recipient quietly underpaid | Shortfall stored and emitted | `test_shortfallIsVisible` |
| Refund, then the circle starts anyway | Joining closes when refunds open | `test_refundedCircleCanNeverStart` |

Run `cd packages/contracts && forge test` and `forge coverage`. Current numbers are in `apps/web/lib/evidence.json` (regenerate with `scripts/gen-evidence.py`).

## Bug found and fixed (2026-12-07)
`join()` did not close when the 30-day refund window opened. A member could take their deposit back with `refundUnstarted()`, stay a member, and the circle could still fill and start. They could then collect a pot with nothing at stake. Reproduced with a test, fixed by closing joining at the same moment refunds open.
Redeployed the same day with the fix: `0xb9FEe8bA5cdAa2eAc32A01c5b6E9e6172e35Ea45` (Sourcify exact match). The old factory `0x61eb7f6cE0d9C6b68c5aFc01B0396fF932B3eaDf` still has the bug; it had no circles when the bug was found. Do not use it.

## Static analysis (Slither, 2026-12-07)
102 detectors, 11 results, none treated as a vulnerability:
- `timestamp` (5): round and join deadlines use block time on purpose; rounds are at least an hour, far longer than any validator drift.
- `incorrect-equality` (1): `startTime == 0` means "not started".
- `uninitialized-local` (3): counters that rely on Solidity's zero default.
- `cache-array-length` (2): small gas savings; the loops are capped at 20.

Re-run: `pip install slither-analyzer`, then `slither . --filter-paths "lib/|test/|script/"` in `packages/contracts`.

## Known limits (not fixed)
- No external audit.
- Payout order is join order, so members can race to join first.
- One person can take several seats with several wallets. There is no identity check.
- If every member misses a payment, the reserve cannot be claimed and stays locked. Division remainders of the reserve also stay locked.
- One missed payment forfeits that member's payout, even if it was a mistake. This is deliberate, and harsh.
- The token is trusted. A different token with transfer fees or freezes would break the accounting; the app only uses test USDC.
- Until the private-proof contracts are deployed, sharing is a public record and the link carries the wallet address.
- The demo wallet keeps its private key in the browser's localStorage. Fine for test money only.
- Coinbase passkey sign-in did not work on Base Sepolia in testing (D-011).

## Private proof (built, not yet deployed)
| Threat | Protection | Test |
|---|---|---|
| Faking a count | Leaf must be in the registry, which only factory circles update | `rejects_an_invented_count` (circuit), `test_onlyCirclesChangeCounts` |
| Editing a proof's claim, code or root | Public inputs are bound into the proof | `test_changedProofClaimsAreRejected`, browser test |
| Reusing an old clean proof after a miss | A miss cancels older roots | `test_aMissCancelsOlderProofs` |
| Settlement too big to run | Worst case measured | `test_settlingTwentyMissesFitsInOneTransaction` |

Gaps are listed in `docs/DECISIONS.md` (D-015). Slither on factory, circle and registry: 17 results, none treated as a vulnerability. The added ones are calls into our own registry (it never calls back) and an intentional XOR in the tree code. Slither crashes on the generated verifier, which is therefore not analysed; run it as
`slither src/OrbitCircleFactory.sol --compile-force-framework solc --solc-remaps "$(cat remappings.txt | tr '\n' ' ')" --filter-paths lib/`.

## Secrets
No private key is committed. Deploys use a Foundry encrypted keystore with a throwaway wallet. Two throwaway keys were pasted into a chat during setup; those wallets are retired.
