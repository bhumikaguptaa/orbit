# Orbit

**Live (test money only):** https://orbit-orcin-alpha-65.vercel.app

Savings circles with the pot held by code. **Unaudited testnet draft.** Base Sepolia only. Class demo, no real money. Do not use with real funds.

```bash
pnpm install
pnpm dev          # http://localhost:3000
pnpm lint && pnpm typecheck && pnpm build
```

Layout: `apps/web` (Next.js, TypeScript). Docs: `docs/` (`TASKS.md`, `DECISIONS.md`, `INTERFACES.md`, `AUDIT.md`, `learn/`). Copy `.env.example` to `apps/web/.env.local`; never commit secrets.

Contracts: `cd packages/contracts && forge test` (needs [Foundry](https://getfoundry.sh)). After cloning, run `git submodule update --init --recursive`.

Tests: `pnpm test` (unit), `cd packages/contracts && forge test`, and a browser end-to-end run with `PW_DIR=<playwright-core folder> apps/web/scripts/e2e.sh` (local chain, real Chrome).

Presenting: `docs/DEMO.md`. Security notes: `docs/SECURITY.md`. In the app: the footer link "How it works and proof" (`/demo`).

Private proofs: `circuits/` (Noir). Tests: `cd circuits && nargo test`. Rebuild the verifier and test proof with `scripts/make-proof-fixture.sh`. How it works: `docs/learn/04-private-proof.md`.

## Contracts (Base Sepolia)
Addresses are in [`packages/shared/deployment.json`](packages/shared/deployment.json), written after each deploy.

<!-- addresses -->

| Contract | Address |
|---|---|
| Factory | [`0x499168F14760bcd4aA47748C19595410119af2d1`](https://repo.sourcify.dev/84532/0x499168F14760bcd4aA47748C19595410119af2d1) |
| Record registry | [`0x503a1fA85A9A8711c6c39A049c327CE24d149687`](https://repo.sourcify.dev/84532/0x503a1fA85A9A8711c6c39A049c327CE24d149687) |
| Randomizer | [`0x7A86aF52DC8d66dEB2E42B908195Ba3d90B0ef0a`](https://repo.sourcify.dev/84532/0x7A86aF52DC8d66dEB2E42B908195Ba3d90B0ef0a) |
| Proof verifier | [`0xa2fC1C8DCd20db2df3C0Bde980d19cFaeeA6a569`](https://repo.sourcify.dev/84532/0xa2fC1C8DCd20db2df3C0Bde980d19cFaeeA6a569) |
<!-- /addresses -->

The app's currency is **OrbitCoin** (`ORB`), play money that anyone can mint. Its address is `orbitCoin` in `deployment.json`.

```bash
./scripts/deploy-coin.sh                 # once: deploys OrbitCoin and records its address
./scripts/mint.sh 0xWALLET 1000          # mints 1000 ORB to a wallet
```

Outside contracts used: EAS `0x4200000000000000000000000000000000000021`, Chainlink VRF coordinator `0x5C210eF41CD1a72de73bF76eC39637bB0d3d7BEE`.

## Live demo
`/host` creates a lobby, guests use `/join`. It needs the backend: see `backend/README.md`. `make buildBackend buildFrontend` builds both.

## Where to look
- How it works: `docs/learn/HOW_ORBIT_WORKS.md`, then `docs/learn/LEARNING_LOG.md`
- Security checklist: `docs/SECURITY.md`
- Chainlink setup: `docs/CHAINLINK.md`
- Full testnet run: `cd apps/web && node scripts/testnet-run.ts`
- The original prototype: `legacy/`
