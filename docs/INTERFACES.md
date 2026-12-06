# Interfaces (DRAFT)

The contracts between lanes. Change a signature here first, then in code. Anything marked TBD is not decided.

## Circle parameters (from the Phase 0 audit)
| Field | Type | Notes |
|---|---|---|
| `contribution` | uint (USDC, 6 decimals) | Paid each round by every member |
| `members` | uint, 4 to 20 | Fixed at creation |
| `collateralBps` | uint, 0 to 10000 | Share of remaining obligation locked as collateral |
| `order` | enum: Fixed, RandomDraw, Auction | Position is assigned, never user-chosen |

## Formulas
- Pot per round: `contribution * members`
- Collateral for a member at payout position `p`: `contribution * max(p - 1, members - p) * collateralBps / 10000` (covers skipping before your turn or leaving after it; the middle positions post the least)
- Computed by the contract; the frontend only displays what the contract returns.

## Contracts (draft, `packages/contracts`)
`OrbitCircleFactory.createCircle(token, contribution, memberCount, collateralBps, roundDuration)` deploys an `OrbitCircle` and emits `CircleCreated`.

`OrbitCircle`:
- Actions: `join()` (locks collateral; position = join order), `pay()` (this round's contribution), `settleRound()` (anyone, after the round ends), `withdraw()` (after the last round: leftover collateral plus a share of the reserve if you never missed), `refundUnstarted()` (circle never filled within 30 days).
- Reads: `collateralFor(position)`, `currentRound()`, `startTime`, `settledRounds`, `memberInfo(address)`, `paid(round, address)`, `roundResult(round)` returns (recipient, paidOut, shortfall, forfeited), `reserve`, `record(address)` returns (onTime, defaults), `members(i)`.
- Events: `Joined`, `Started`, `Paid`, `Defaulted`, `RoundSettled(round, recipient, paidOut, shortfall, forfeited)`, `Withdrawn`. The app shows "recipient received paidOut of paidOut + shortfall".
- The frontend approves the token for the circle before `join()` and `pay()`.

## Environment
See `.env.example`. Public values use the `NEXT_PUBLIC_` prefix. `DEPLOYER_PRIVATE_KEY` is server/CI only and never committed.

## Open
- How ABIs reach `apps/web` (proposed: copy `out/` ABIs into a typed file).
- Random draw and auction orders (not built; fixed order only).
- Proof / verifier call shape for `/verify`.
