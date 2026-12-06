# Orbit

Savings circles with the pot held by code. **Unaudited testnet draft.** Base Sepolia only. Class demo, no real money. Do not use with real funds.

```bash
pnpm install
pnpm dev          # http://localhost:3000
pnpm lint && pnpm typecheck && pnpm build
```

Layout: `apps/web` (Next.js, TypeScript). Docs: `docs/` (`TASKS.md`, `DECISIONS.md`, `INTERFACES.md`, `AUDIT.md`, `learn/`). Copy `.env.example` to `apps/web/.env.local`; never commit secrets.

Contracts: `cd packages/contracts && forge test` (needs [Foundry](https://getfoundry.sh)). After cloning, run `git submodule update --init --recursive`.
