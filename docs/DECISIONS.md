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

## D-005: Palette: PENDING owner confirmation
The existing tokens (green `#1F4D3A`, terracotta `#A9442F` / `#C8553D`, amber `#F2A541`, cream `#FBF3E6`) are closest to option B, Harvest Circle. They are unchanged for now. Options: A Night Orbit, B Harvest Circle, C Trust Teal. Frontend Engineer recommends B (keeps working code and the existing brand); nothing ships until the owner confirms.

## D-006: Prototype stays mock until contracts exist
Pages keep their `localStorage` mock data. `/share` is still a copy of `/circle` (known, audit finding 1). Both are replaced in later milestones, not Milestone 1.
