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
- Collateral for a member at payout position `p`: `contribution * (members - p) * collateralBps / 10000`
- Computed by the contract; the frontend only displays what the contract returns.

## Frontend reads (TBD signatures)
`getCircle`, `getMember`, `getRound`, plus events for payment, payout and default. These drive the Orbit view, timeline and feed.

## Environment
See `.env.example`. Public values use the `NEXT_PUBLIC_` prefix. `DEPLOYER_PRIVATE_KEY` is server/CI only and never committed.

## Open
- Contract ABI location (proposed: `packages/contracts` exports typed ABIs to `apps/web`).
- Proof / verifier call shape for `/verify`.
