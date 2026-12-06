# Phase 0 Audit: existing Orbit prototype

Audited by: Principal Engineer. Commit `dcc0a59` ("added website"). Scope: review of code, written so it can be shared as feedback.

## Commands run
| Command | Result |
|---|---|
| `npm ci` | OK, 333 packages. No `pnpm-lock.yaml`; repo uses npm. |
| `npx next build` | **Passes.** 6 routes. `/verify` is partially prerendered. |
| `npx eslint` | **1 error**: `app/dashboard/page.js:14` `react-hooks/set-state-in-effect`. |
| Tests | None exist. |

## Inventory
A single Next.js 16 (App Router, JavaScript, no TypeScript) app at the repo root. 100% front-end mock. There is no Solidity, no wallet, no chain code, no dependencies beyond Next/React.

| File | Intended purpose | Status |
|---|---|---|
| `app/layout.js` | Shell, Inter + Space Grotesk fonts, ring logo, "class demo" note | Works |
| `app/page.js` | Sign-up: "Continue with Face ID" (fake 1.2s delay, then `/circle`) | Works (mock) |
| `app/circle/page.js` | Create or join a circle; shows rules and collateral; saves to `localStorage` | Works (mock) |
| `app/dashboard/page.js` | Round progress, pay button, "who has paid" list | Works (mock), lint error |
| `app/share/page.js` | Meant to be "Share my payment record" | **Broken**: byte-for-byte copy of `circle/page.js` |
| `app/verify/page.js` | Landlord check: "N+ on-time payments, 0 defaults" | Works (hardcoded result) |
| `app/globals.css` | Palette (green `#1F4D3A`, terracotta, amber, cream), cards, buttons | Works |
| `app/page.module.css` | Unused create-next-app template CSS | Dead code |
| `public/*.svg`, `README.md` | create-next-app defaults | Boilerplate |

## Findings
### Works
- Builds and renders. Good small-screen layout (460px column). Fonts match the spec (Space Grotesk headings, Inter body).
- Copy is plain and friendly ("pot held by code instead of a person"). Honest disclaimer on every page.
- `/verify` uses `await io()` from `next/cache`, which is valid in this Next version (Cache Components is on).

### Broken
1. **`/share` is a duplicate of `/circle`.** The proof/share screen does not exist. Fix: replace with the Share Proof screen.
2. **Lint error** in `dashboard/page.js`: state set inside `useEffect`. Fix: read `localStorage` with `useSyncExternalStore`, or replace with chain reads.
3. **Collateral formula does not match the spec.** Code: `amount * (members - position)` (always full coverage, no `collateralBps`). Fix: `contribution * (members - position) * collateralBps / 10000`, computed from the contract.
4. **Payout position is user-chosen** ("Your payout month"). In the spec, position comes from fixed order or the random draw, so users cannot pick it. Fix: remove the input; show position after joining.
5. **Dashboard hardcodes `round = 4`**, fake paid statuses (`i % 3 !== 2`) and "due in 3 days". Fix: drive from contract state and events.

### Quality notes
- **Security:** nothing sensitive exists yet. `localStorage` holds mock circle data only. No `.gitignore` existed, so `.next/` (build cache) showed up as untracked; added in this audit.
- **Accessibility:** inputs have `<label>` but no `htmlFor`/`id`, so labels are not programmatically linked. Status uses emoji only (✅/⏳). `button:disabled` is only faded. No visible focus style. `Number()` inputs allow `NaN`, negatives and decimals. `members` is clamped to 20 but not to 4.
- **States:** no loading, error or empty states beyond the fake Face ID delay. No handling for rejected signatures.
- **Structure:** the Create and Join flows are one page with a mode toggle; spec wants separate Create, Invite and Join screens. Styling is global CSS only.
- **Missing vs spec:** Orbit ring view, round timeline, activity feed, transaction tracker, "Under the hood" toggle, proof builder, My Record, Framer Motion, wallet, all contracts, circuits, shared package, CI, tests.
- **Layout vs spec:** app lives at the repo root, spec says `apps/web/`. Package manager is npm, spec says a pnpm workspace.

## Verdicts
| Piece | Verdict | Reason |
|---|---|---|
| Brand fonts, palette tokens, logo SVG | **Keep** | Matches the spec. Palette looks like option B "Harvest Circle"; owner to confirm. |
| Copy and tone | **Keep** | Good voice; reuse it. |
| `layout.js` | **Refactor** | Keep logo/fonts; move to `apps/web`, add providers and nav. |
| `page.js` (sign in) | **Refactor** | Keep layout; replace fake delay with Coinbase Smart Wallet. |
| `circle/page.js` | **Refactor** | Keep review-the-rules card idea; split into Create/Invite/Join; fix collateral; drive from contract. |
| `dashboard/page.js` | **Replace** | Fully mocked. Rebuild as Orbit view + timeline + feed. |
| `share/page.js` | **Replace** | Wrong content. |
| `verify/page.js` | **Refactor** | Keep the "what is not shown" idea; make it a real read-only verifier call. |
| `page.module.css`, `public/*.svg` | **Replace** | Unused boilerplate; move to `legacy/`. |
| `README.md` | **Replace** | Boilerplate. |

## Open issues for the owner
1. **Worktree:** this checkout is a git worktree; the brief says no worktrees (disk space). See the plan.
2. Palette: A Night Orbit, B Harvest Circle or C Trust Teal? Existing code already uses warm green/terracotta (closest to B).
3. Move existing app to `apps/web/` and switch to pnpm? (Recommended, yes.)
4. JavaScript vs TypeScript for the new frontend (spec expects type-checked builds; recommend TypeScript).
