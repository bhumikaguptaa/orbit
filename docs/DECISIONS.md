# Decisions

Short log. One entry per decision: what, why, who. Newest last.

## D-001: Testnet only (Base Sepolia, chain id 84532)
No mainnet, no real money, no secrets in the repo. Owner rule.

## D-002: pnpm workspace, app in `apps/web`
`apps/*` and `packages/*` are workspace members. Contracts and shared packages land in `packages/` later. The old npm lockfile is removed. Recommended in the Phase 0 audit; owner approved. (Principal Engineer)

## D-003: TypeScript for the frontend
Strict mode. `pnpm typecheck` runs `next typegen` first so the global `PageProps` helper exists. (Frontend Engineer)

## D-004: TypeScript pinned to 6.x
`typescript-eslint` (pulled in by `eslint-config-next`) rejects TypeScript 7.0. Revisit when typescript-eslint supports it. (Frontend Engineer)

## D-005: Palette A, Night Orbit (owner confirmed)
Dark theme: bg `#0B1020`, surface `#151B33`, text `#E8ECFA`, primary `#8FA0FF`, accent `#5EE6C8`, highlight `#FFC857`. Hex values are the Frontend Engineer's proposal, so the owner can still adjust them. Adds a visible focus outline. Supersedes the earlier lean toward B.

## D-006: Prototype stays mock until contracts exist
Pages keep their `localStorage` mock data. `/share` is still a copy of `/circle` (known, audit finding 1). Both are replaced in later milestones, not Milestone 1.

## D-007: Wallet stack: wagmi + viem + Coinbase Smart Wallet
`wagmi` 3, `viem` 2, `@coinbase/wallet-sdk` 4 and `@tanstack/react-query`. The connector is `smartWalletOnly` (passkey sign-in, no seed phrase). Only Base Sepolia is configured; there is no mainnet chain. Sign-in lives in `apps/web/components/SignIn.tsx`; config in `apps/web/lib/wagmi.ts`. The Create/Join pages do not yet require a connected wallet.

## D-008: Foundry, fixed-order circle first (owner reviewed)
`packages/contracts` uses Foundry (Solidity 0.8.28), forge-std and OpenZeppelin (`SafeERC20`, `ReentrancyGuard`) as submodules.
- Fixed order only; position is join order. Random draw (needs Chainlink VRF and test LINK) comes after the core works; auction last.
- Everyone, including that round's recipient, pays every round. Pot = contribution x members.
- **Collateral = contribution x max(position - 1, members - position) x collateralBps.** Covers skipping before your turn or leaving after it. Positions 1 and N post the most; the middle posts the least. This replaces the earlier formula that only covered obligations after the payout.
- A missed payment is taken from the member's collateral.
- **Forfeiture:** a member who has missed any payment forfeits their payout. That pot stays in the contract's reserve, covers later shortfalls, and what is left at the end is split among members who never missed.
- **Visible shortfall:** if collateral and reserve cannot cover a miss, the recipient is paid less. `RoundSettled` emits `paidOut` and `shortfall`, and `roundResult(round)` stores them.
- A circle that does not fill in 30 days lets members take their collateral back.
- No upgradeability, no admin, no fees. Settlement is callable by anyone. Unaudited testnet draft.
- Not deployed. Deploys use a Foundry encrypted keystore with a throwaway testnet wallet; no key goes in a file.
- Honest note for the presentation: late positions are no longer nearly free, the middle ones are. A member who skips every round loses their collateral and forfeits their payout; tests `test_attack_*` show honest members still get paid in full.

## D-009: OrbitCircleFactory deployed to Base Sepolia (2026-12-07)
- Factory: `0x61eb7f6cE0d9C6b68c5aFc01B0396fF932B3eaDf` (chain 84532), tx `0x90be8a45c997565cb3ff3472faa0cf228b88d64b6978b628172355ebb905e0e0`, block 68744760, about 0.000008 test ETH.
- Deployed from a throwaway wallet via a Foundry encrypted keystore. Public addresses are safe to commit; no keys were.
- Contract source is not yet verified on Basescan. Unaudited testnet draft.
- Two earlier throwaway wallets had keys exposed in chat; they are retired and must not be reused.

## D-010: Web app talks to the live contracts (Milestone 4)
- ABIs are generated from the Solidity sources by `scripts/gen-abi.sh` into `apps/web/lib/abi/`. Re-run it after any contract change.
- Circles are addressed by contract address: `/circle/[address]`, `/circle/[address]/invite`. The old localStorage mock, `/dashboard`, and the circle name are gone. The contract has no name field, so circles have no name for now.
- Create approves nothing; Join and Pay approve exactly the amount needed, then call the contract (two wallet prompts). The Smart Wallet is the only connector.
- Test USDC is Circle's Base Sepolia token `0x036C...3dCF7e`; members get it from Circle's faucet. The screens show a link when the balance is too low.
- The activity feed reads logs best-effort: public RPCs limit log ranges, so long-running circles may show only recent events. State (members, rounds, shortfalls) is read directly from the contract and is always complete.
- Verified locally with `apps/web/scripts/smoke-anvil.ts` (deploys, joins, pays, misses, settles on Anvil and checks what the screens read). Not yet verified with a real passkey on Base Sepolia.

## D-011: Test wallet for the demo; Smart Wallet is a known gap (2026-12-07)
- **Known gap against the plan:** the demo signs in with a browser-local test wallet (`apps/web/lib/testWallet.ts`, Base Sepolia only), not the Coinbase passkey Smart Wallet. The Smart Wallet connector is still wired as the main button. Its popup stalled before the passkey step on localhost, and Coinbase's own confirm screen reported "Base Sepolia is not supported" for the tested account. Not resolved; revisit before any real launch.
- The test wallet pays its own gas, so it needs a little test ETH, and test USDC from Circle's faucet. Its key sits in localStorage, so nothing of value may ever go in it.
- UI rules adopted from owner review: people appear as friendly nicknames (hex only in the "under the hood" view); form fields show an error instead of silently clamping; the safety deposit is always 100% of the worst case (lower settings are not offered, they weaken the guarantee); one sign-in state at a time, with the account in a small menu.

## D-012: My Record, real Share and Verify; chain time; browser e2e (2026-12-07)
- `/record` reads a person's on-time and missed counts across every circle the factory made. `/share` offers 1, 3, 6, 12, 24 and 36+ proofs the person actually meets. `/verify?a=<address>&min=N` needs no sign-in and reads the chain. **Known limit:** this is a public record, not a private proof. The link carries the wallet address. The zero-knowledge version is still planned, not built.
- The circle screen decides whether a round has ended by the chain's clock (latest block time), not the computer's, so a skewed laptop clock cannot show "Close round" early or late.
- Wallet-dependent screens wait until the browser has loaded before choosing what to show; before that, the server and browser rendered different HTML (hydration errors found by the browser test).
- `apps/web/scripts/e2e.sh` runs four simulated people through create, join, pay, a missed payment, close, record, share and verify in real Chrome on a local chain with Multicall3 copied from Base Sepolia. Run it with `PW_DIR=<folder with playwright-core> ./scripts/e2e.sh`. Not part of CI yet.
- `NEXT_DIST_DIR` lets a second dev server run with its own build folder.

## D-013: Demo and evidence (2026-12-07)
- `/demo` ("How it works and proof") shows deployed contracts, Sourcify verification, the wallet, each security claim next to its test, known limits and recorded test results.
- Test numbers come from `scripts/gen-evidence.py`, never typed by hand. Re-run it after changing contracts or tests.
- `apps/web/scripts/demo.sh` is a bannered local mode for presenting without faucets or waiting an hour.
- Join-window bug found and fixed; see `docs/SECURITY.md`. Redeploy pending.
- Docs for the presentation: `docs/DEMO.md`, `docs/SECURITY.md`, `docs/screens/`.

## D-014: Factory redeployed with the join-window fix (2026-12-07)
- Factory: `0xb9FEe8bA5cdAa2eAc32A01c5b6E9e6172e35Ea45` (Base Sepolia), tx `0x77bea2d6d6fa62c42b46e6533c7191a9cd8c04c9bee353d48ed5342016ea3f08`, block 68780547. Sourcify exact match with the source on `main`.
- Replaces `0x61eb7f6cE0d9C6b68c5aFc01B0396fF932B3eaDf` (D-009), which must not be used.

## D-015: Private proof with Noir (PROPOSED, nothing built or installed)
From the owner's summary of the Orca brief (`orbit-orca-prompt.md`; the file itself has not been read here).
- Noir circuit in `circuits/` (Backend owns it). Prove "at least N on-time payments and 0 missed": N public; counts and salt private.
- Commitment with Poseidon; the salt stays in the member's app and never goes on-chain.
- Noir-generated Solidity verifier (`ProofVerifier`) on Base Sepolia. Proof built in the browser. Landlord page checks it with a read-only call, no wallet.
- Proof builder shows what is being proven, progress while building, and what the landlord will and will not see.

**Open design problem (needs approval before building).** A contract cannot compute `Poseidon(onTime, missed, salt)` without the salt, and cannot trust a commitment the member computes. Checking a proof against one member's stored commitment would also reveal which member it is. Proposed change:
- Member registers `id = Poseidon(salt)` once.
- A shared `RecordRegistry`, written only by factory-made circles, stores the leaf `Poseidon(id, onTime, missed)` per member in an updatable Merkle tree, so counts add up across circles.
- The circuit proves a leaf in the current tree meets the statement, without revealing which. Only the current root is accepted, so an old clean record cannot be reused after a miss.

**Known gaps to keep documented**
- No proof of who is sending the proof. Plan: include a landlord-chosen challenge as a public input, which stops reuse with another landlord but not the owner lending a proof.
- Small anonymity set on testnet. Counts per address are already public on-chain; the proof only hides which address is yours.
- Setup trust: Noir's usual backend uses a universal setup rather than a per-circuit demo ceremony. Confirm for the installed version before claiming either way.
