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

## D-015: Private proof with Noir (built, owner approved; deployed, see D-016)
From the owner's summary of the Orca brief (`orbit-orca-prompt.md`; the file itself has not been read here).
Tools: Noir/nargo 1.0.0, Barretenberg 6.0.0 (UltraHonk), `@aztec-foundation/bb.js` 6.0.0 in the browser, Poseidon (`poseidon-solidity` submodule, `poseidon-lite` in the app).

**Change from the brief, and why.** A contract cannot compute `Poseidon(onTime, missed, salt)` without the salt, cannot trust a commitment the member computes, and checking against one member's commitment would reveal the member. So:
- Member registers `id = Poseidon(salt)` once. The salt stays in the browser.
- `RecordRegistry` (made by the factory; written only by its circles) keeps `Poseidon(id, onTime, 0)` per member in a Merkle tree of depth 16. A member with any miss has an empty leaf.
- Leaves update inside `pay()`. Making a proof sends no transaction, which would otherwise point at the prover.
- The circuit proves some leaf in the tree has at least N on-time payments and 0 missed, with a request code as a public input.
- New payments keep older roots valid. A miss cancels all older roots.
- `ProofVerifier.sol` is generated by `bb` (`scripts/make-proof-fixture.sh`). The landlord page calls it read-only, no wallet.

**Known gaps**
- The proof does not show that the sender owns it. A request code stops reuse with another verifier, not the owner lending one.
- Small anonymity set on testnet. Counts per address are public; the proof only hides which address is yours. The app shows how many wallets qualify.
- If yours was the latest registry change, someone technical can guess it is you. The app warns.
- Any member's miss makes everyone's earlier proofs out of date. Someone could do that on purpose, at the cost of their own deposit and gas.
- The salt lives only in the browser. Losing it means that wallet can never make private proofs.
- Setup: UltraHonk uses a universal setup from Aztec's public ceremony, not a per-circuit one. The browser downloads it from `crs.aztec-cdn.foundation`; we rely on it being correct.
- Gas: a registered member's payment costs several hundred thousand gas more; a 20-miss settlement costs about 11.8M.
- Noir, Barretenberg and the generated verifier are not audited by us.

## D-016: Deployment with private proofs (2026-12-07)
Base Sepolia, block 68796329-68796331. Replaces the factory in D-014, which had no circles.
- OrbitCircleFactory `0x490C0Bd385FdBcC771D952B159337C2022b299e4` (tx `0xc7375ac6242b862525795fa237e3f205c38114d0ff0b7658f17dfe6b989fb564`), Sourcify exact match
- RecordRegistry `0xA3a61950954Bd8d51C96D1Ae3b11c1b30BF6Ac9d` (made by the factory), Sourcify match
- ProofVerifier (HonkVerifier) `0x3124B5aC2d2a131d2aBc1E108Fa5522D6Cb94fc0`, Sourcify exact match
- Libraries: PoseidonT3 `0xE5875dA80D9b275A202397d2Bd40A837f81483a9`; PoseidonT4 `0xb68e83c938dB88524262c7b2A9C5EcaC98D9edc9` (an existing deployment, byte-for-byte equal to our build); ZKTranscriptLib `0x0a7025879ad114d9DB7f780c8C9caDCcC71c64c9`; RelationsLib `0xa76D7be28f7D88FeC88869690906039B8ccC31E3`
- The public record link (wallet address in the URL) is removed.

## D-017: Activity history server (2026-12-07)
Found while testing against the deployed contracts: `sepolia.base.org` allows only 200 blocks per log request, so the activity feed on the hosted site would have been empty. History is now read from `base-sepolia-rpc.publicnode.com` (50,000 blocks per request, free, third party), in chunks, back to about 45 days. It only receives public reads. If it fails, the feed shows the last few minutes or nothing; balances and payments do not depend on it.

## D-018: Completing the brief (2026-12-07, owner asked for everything)
- Added grace period and late status, auction order, Chainlink VRF random order, Chainlink Automation interface, EAS attestations, Framer Motion, badges and payment history, `packages/shared`, `legacy/`.
- Renamed to the brief's function and event names. Contract names kept.
- One `OrderRandomizer` owns the VRF subscription, so no per-circle setup.
- Minimum round lowered from 1 hour to 5 minutes so a whole circle can be shown on testnet.
- Proof tree depth 16 → 12 (4096 members) to keep the worst settlement under the per-transaction gas limit with attestations.
- Attestations are not wrapped in try/catch: gas estimation would then skip them silently.
- Still not done: gas sponsorship (needs a Coinbase Developer Platform account), working passkey sign-in on testnet, late fee, vouching and reputation discounts (v2 in the brief).

## D-019: Deployed the completed version (2026-12-07)
Base Sepolia, deploy transaction `0x6a55a0be9b7a49ca885e1309eacdf99accca46007d1d9e4f0256b6770528346a`. All six contracts are an exact source match on Sourcify.
- OrbitCircleFactory `0xa703b672fC6353FE1cF24b8aEb9d878e270AE928`
- RecordRegistry `0x2C97225A649d59F8AC849DeF0aBb51366569caA5`
- OrderRandomizer `0xcD2b38fb2D00A98F0f55bF219cCd4f5fAD7ae3dC` (VRF subscription not yet funded)
- ProofVerifier `0xa2fC1C8DCd20db2df3C0Bde980d19cFaeeA6a569`
- Libraries: ZKTranscriptLib `0x12831E9C9F60E9EEcC140D089548E94E97a34341`, RelationsLib `0x18968Ef4c8341359C4aA66EF55938e10bDFe289C`

Earlier factories are retired. The subscription ID in `deployment.json` is read from the chain; the one forge prints comes from its simulation and differs.

## D-020: RainbowKit replaces Coinbase Smart Wallet (2026-12-07, owner asked)
- Replaces the connector choice in D-007 and closes the gap in D-011: Coinbase wallet does not support Base Sepolia.
- `@rainbow-me/rainbowkit` 2 handles wallet choice. It supports only `wagmi` 2, so `wagmi` moved from 3 back to 2. `@coinbase/wallet-sdk` is no longer a direct dependency.
- Browser wallets work with no setup. Phone wallets need `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`.
- Every write switches to Base Sepolia first and is pinned to chain 84532.
- The test wallet stays for demos and the browser test.
- Passkey (Face ID) sign-in is dropped. People need their own wallet or the test wallet.

## D-021: OrbitCoin replaces test USDC (owner asked)
- Circle's faucet was too slow and limited for a capstone demo.
- `OrbitCoin` (`ORB`, 6 decimals) lets anyone mint any amount to any address. That is deliberate: it is play money.
- Only new circles use it. A circle keeps the token it was created with.
- The factory is unchanged.

## D-022: Live demo with a backend, demo users and skip-month (owner approved plan)
- `backend/` (FastAPI) plus Supabase project `orbit`. Guests type a slug and are shown one of 20 demo users; nothing goes on chain until the host presses Start. The operator wallet then creates the circle, so the host needs only the password.
- `OrbitCircle.skipMonth()` is **demo only**: the operator wallet can move a circle's clock to the end of the open month. A real circle must never have this. The factory must be redeployed (`scripts/redeploy-factory.sh`).
- The backend holds the demo users' keys (Supabase table with no public access) and the operator key (environment variable). This is an exception to "no key in any env file", for testnet only.
- The operator tops up each user's test ETH just before they sign. One full five-person circle measured about 15.5 million gas on a fork.
- One circle at a time: creating a lobby ends the previous one.

## D-023: Guests choose their name and press Pay (owner asked)
- A guest types a name (up to 20 characters) when joining. It is stored with the place, not on the demo user, and replaces the demo user's name on every screen. A blank name falls back to the demo user's name. The wallet behind it is still one of the 20.
- Once a circle is running, each guest has a **Pay** button. The backend signs the contribution with that guest's key (`POST /sessions/{id}/pay`), so the guest's browser still holds no key.
- **Skip month** still pays for anyone who has not paid, so a payment can never be skipped (owner's earlier rule). Pay is refused while the host's button is working, so the two never pay the same person twice.
- Operator transactions take a lock, because several people can press Pay at once and the operator tops up each wallet's test ETH.

## D-024: The demo circle is four people over four months (owner asked)
- The lobby holds at most four people, which is also the contract's minimum, so the host starts when all four are in. The circle has four months. A full circle costs the operator a little less in fees.
- A demo wallet is only given to a guest if the chain says it holds enough ORB for the whole circle (the largest deposit plus every payment), so none needs topping up. The stored balance is only a first filter, because it can be out of date.
