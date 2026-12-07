# Legacy: the original prototype

`prototype/` is Ewa's original front-end (commit `dcc0a59`, "added website"), kept as the team's rules ask.
It is not built, linted or deployed. Why each part was replaced is in `docs/AUDIT.md`:

| Original | Replaced by | Why |
|---|---|---|
| `app/page.js` (pretend Face ID) | `apps/web/app/page.tsx` | Real wallet connection |
| `app/circle/page.js` | `apps/web/app/circle/create`, `join`, `[address]` | Real contract; position is not chosen by the user |
| `app/dashboard/page.js` (mock data) | `apps/web/components/circle/CircleView.tsx` | Reads the chain |
| `app/share/page.js` (copy of circle page) | `apps/web/components/PrivateShare.tsx` | The screen did not exist |
| `app/verify/page.js` (hard-coded result) | `apps/web/components/VerifyView.tsx` | Real zero-knowledge verification |

Kept from the prototype: the ring logo, Space Grotesk and Inter, and the plain, friendly wording.
