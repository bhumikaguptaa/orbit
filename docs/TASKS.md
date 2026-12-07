# Tasks

## Milestone 1: Foundations
- [x] Phase 0 audit (`docs/AUDIT.md`)
- [x] Repair git, prune stale worktree, ignore `.next/`
- [x] pnpm workspace, move app to `apps/web`
- [x] TypeScript, lint and typecheck clean, build passes
- [x] `.env.example`
- [x] CI (lint, typecheck, build)
- [x] `docs/DECISIONS.md`, `docs/INTERFACES.md`
- [x] Primers: wallets, gas, contracts (`docs/learn/`)
- [x] Owner confirms palette: A Night Orbit (D-005)
- [x] `vodyanoy/` confirmed redundant and deleted
- [ ] Owner pushes branch / opens PR (CI has not run on GitHub yet)

## Milestone 2: Screens and sign-in
- [x] Replace `/share` with the Share Proof screen
- [x] Split Create / Invite / Join (`/circle/create`, `/circle/invite`, `/circle/join`); payout position is assigned, not chosen
- [x] Collateral formula in `apps/web/lib/circle.ts` matches `docs/INTERFACES.md`
- [x] Labels linked to inputs, inputs clamped, focus styles
- [ ] Smart Wallet sign-in (adds wagmi/viem and a Coinbase wallet SDK; needs owner go-ahead on dependencies)
- [ ] Orbit ring view, timeline, activity feed (need contract data)

## Milestone 3: Contracts
- [x] Foundry package `packages/contracts`
- [x] `OrbitCircle` (fixed order) and `OrbitCircleFactory`, 21 tests passing, including attack scenarios
- [x] CI job for contracts
- [x] Max-based collateral, forfeiture, visible shortfall (owner decisions)
- [x] Throwaway wallet funded; factory deployed to Base Sepolia (D-009)
- [x] Connect the web app to the contracts (Milestone 4)

## Milestone 4: Connect the app
- [x] Typed ABIs from the contracts (`scripts/gen-abi.sh`)
- [x] Create, Invite, Join, Circle screens against the live factory
- [x] Orbit ring, timeline, activity feed, shortfall wording, "under the hood" panel
- [x] Unit tests for money, rules and feed text (`pnpm --filter web test`), Anvil smoke test
- [ ] Owner tries it end to end on Base Sepolia (needs test USDC from Circle's faucet)
- [ ] Verify contract source on Basescan

## Milestone 5: Record, proof, tested in a browser
- [x] My Record, Share and Verify read real chain data
- [x] Chain-time round clock, hydration fixes, centered layout
- [x] Browser end-to-end test (`apps/web/scripts/e2e.sh`) passes locally
- [x] Add the e2e test to CI
- [ ] Zero-knowledge proof (private version of Verify)

## Milestone 6: Demo, evidence, security
- [x] Proof page `/demo`, local demo mode, `docs/DEMO.md`, `docs/SECURITY.md`
- [x] Source verified on Sourcify (current deployment)
- [x] Reentrancy and invariant tests; join-window bug fixed
- [x] Factory redeployed with the fix and verified (D-014)
- [ ] Rehearse the demo
- [x] Static analysis (Slither), results in `docs/SECURITY.md`
- [x] Browser end-to-end test runs in CI
- [x] Hosted on Vercel, redeploys from `main`
- [ ] Outside review

## Milestone 7: Private proof (D-015)
- [x] Noir circuit, registry, generated verifier, browser prover, request and check pages
- [ ] Owner deploys the new factory and verifier; set both addresses in `lib/contracts.ts`
- [ ] Try one proof on Base Sepolia

## Later (not started)
- Random draw and auction orders, proof builder, transaction tracker
