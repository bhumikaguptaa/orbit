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
