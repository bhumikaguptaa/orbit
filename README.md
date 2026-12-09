# Orbit

Savings circles where code holds the pot, not a person.

**Live demo (test money only):** https://orbit-orcin-alpha-65.vercel.app

> **Unaudited testnet draft.** Base Sepolia only. A class capstone, not a product. Never use real funds.

## What is a savings circle?

A group of people each pay the same amount every month. Each month, one person takes the whole pot. After everyone has had a turn, everyone has paid in as much as they took out.

The weak point is trust: someone has to hold the money. In Orbit a smart contract holds it.

- **No organizer can run off with the pot.** The contract has no owner, no admin key and no way to move money outside the rules.
- **Deposits protect the group.** Everyone locks a deposit when they join. If someone stops paying, their deposit covers the missing payment.
- **Reliable people are rewarded.** Whoever never missed a payment gets their deposit back, plus a share of any penalties.
- **Reputation you can prove.** Each payment is recorded, and a member can prove their good record (for example to a landlord) without revealing which wallet or circles it came from.

## The live demo

The demo lets a room full of people play a circle on their own phones, without wallets or test-coin faucets.

1. The **host** opens `/host`, enters the host password and a monthly amount, and gets a join code like `maple-42`.
2. Each **guest** opens `/join`, types the code and their name, and is given one of 20 prepared demo wallets that already hold 1,000 OrbitCoin (ORB).
3. With 4 or 5 people in, the host presses **Start circle**. The circle is created and every person's deposit is locked.
4. Each month, guests press **Pay**, and coins fly from each person into the pot on everyone's screen. The host presses **Skip month** to jump the demo clock to the end of the month. That pays for anyone who has not paid yet, so nobody can skip a payment, and then pays out the pot.
5. After the last month, everyone gets their deposit back.

Closing a tab before the start frees the place. After the start, nobody is removed.

### How the demo is wired

```
 phones / laptops ──► Next.js app (apps/web) ──► FastAPI backend (backend/) ──► Base Sepolia contracts
                                                        │
                                                        └──► Supabase (users, lobbies, who has which wallet)
```

- In the demo the browser never signs anything. The backend holds the keys of the 20 throwaway demo wallets (in a table that only the backend can read) and signs for whoever clicks.
- One **operator wallet** (`0x244D37aa3a5210535f19EdaC6362EA0554Baeb9b`) creates circles, tops up the demo wallets with test ETH for network fees, and may jump the circle's clock (`skipMonth`, demo only).
- The screens ask the backend for the lobby every two seconds. The coin animations are drawn from the balance changes between two looks.

## Run it locally

You need Node 22+, pnpm, Python 3.13 with [uv](https://docs.astral.sh/uv/), and [Foundry](https://getfoundry.sh).

```bash
git submodule update --init --recursive   # contract libraries
pnpm install
cp .env.example apps/web/.env.local
cp backend/.env.example backend/.env      # then fill it in, see below
make buildBackend buildFrontend           # installs, tests and builds both halves
make runBackend                           # http://localhost:8000
make runFrontend                          # http://localhost:3000
```

Open http://localhost:3000/host, create a lobby, then open 4 or 5 new tabs on `/join` (not duplicated tabs).

`backend/.env`:

| Name | What it is |
|---|---|
| `OPERATOR_PRIVATE_KEY` | Key of the operator wallet. Testnet only. |
| `HOST_PASSWORD` | What the host types to create, start and advance a circle |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | The Supabase project holding the demo tables |
| `RPC_URL` | Base Sepolia RPC, default `https://sepolia.base.org` |
| `ALLOWED_ORIGINS` | Web addresses allowed to call the backend, comma separated |

The database tables are in `supabase/migrations/`. Load the 20 demo users with `backend/.venv/bin/python backend/seed_users.py`. The wallets and keys come from `users.json` and the gitignored `users.keys.json`, made by `scripts/create-users.py`.

**The operator needs test ETH.** A full circle of five costs it roughly 0.0001 ETH in fees. Top up from a [Base Sepolia faucet](https://docs.base.org/chain/network-faucets).

### Deploying

Two Vercel projects from this repository: the web app (root directory `apps/web`) and the backend (root directory `backend`). Set `NEXT_PUBLIC_API_URL` on the web project to the backend's address, and put the web address in the backend's `ALLOWED_ORIGINS`. Details are in [`backend/README.md`](backend/README.md). Pushing to `main` redeploys both once they are connected to Git.

## The contracts

Base Sepolia (chain id 84532). Addresses are in [`packages/shared/deployment.json`](packages/shared/deployment.json), written after each deploy.

<!-- addresses -->

| Contract | Address |
|---|---|
| Factory | [`0x499168F14760bcd4aA47748C19595410119af2d1`](https://repo.sourcify.dev/84532/0x499168F14760bcd4aA47748C19595410119af2d1) |
| Record registry | [`0x503a1fA85A9A8711c6c39A049c327CE24d149687`](https://repo.sourcify.dev/84532/0x503a1fA85A9A8711c6c39A049c327CE24d149687) |
| Randomizer | [`0x7A86aF52DC8d66dEB2E42B908195Ba3d90B0ef0a`](https://repo.sourcify.dev/84532/0x7A86aF52DC8d66dEB2E42B908195Ba3d90B0ef0a) |
| Proof verifier | [`0xa2fC1C8DCd20db2df3C0Bde980d19cFaeeA6a569`](https://repo.sourcify.dev/84532/0xa2fC1C8DCd20db2df3C0Bde980d19cFaeeA6a569) |
<!-- /addresses -->

| Piece | Job |
|---|---|
| `OrbitCircleFactory` | Creates circles |
| `OrbitCircle` | One circle: holds the pot and enforces the rules (deposits, deadlines, grace period, payouts, fixed, random or auction order) |
| `RecordRegistry` | Keeps each wallet's payment record and writes attestations |
| `OrderRandomizer` | Draws a random order with Chainlink VRF |
| `ProofVerifier` + `circuits/` | Checks a zero-knowledge proof of a good record (Noir) |
| `OrbitCoin` | `ORB`, 6 decimals, play money that **anyone can mint** |

OrbitCoin exists because USDC on Base Sepolia was slow to get and slow to mine. It is deployed at the `orbitCoin` address in `deployment.json`.

```bash
./scripts/deploy-coin.sh               # once: deploys OrbitCoin and records its address
./scripts/mint.sh 0xWALLET 1000        # mints 1000 ORB to any wallet
./scripts/redeploy-factory.sh          # a new factory, after changing the circle contract
```

Other contracts used: EAS `0x4200000000000000000000000000000000000021`, Chainlink VRF coordinator `0x5C210eF41CD1a72de73bF76eC39637bB0d3d7BEE`.

**Demo-only parts:** `skipMonth()` lets the operator jump a circle's clock so a five-month circle fits in a few minutes. It is not a way to skip payments, and a real deployment would not have it. See `docs/DECISIONS.md` (D-022).

## Tests

```bash
pnpm lint && pnpm typecheck && pnpm test      # the web app
cd packages/contracts && forge test           # contracts
cd backend && .venv/bin/python -m pytest -q   # backend, including a full circle on a local chain
cd circuits && nargo test                     # private proof
```

GitHub Actions runs the web, contract and circuit tests plus a browser end-to-end run on every push. The backend tests run locally.

## Repository map

| Folder | What is in it |
|---|---|
| `apps/web` | Next.js app: the demo screens, and the full app for creating, joining and proving a circle with your own wallet |
| `backend` | FastAPI demo backend |
| `packages/contracts` | Solidity contracts and Foundry tests |
| `packages/shared` | ABIs and deployed addresses shared by the app and backend |
| `circuits` | Noir circuit for the private proof |
| `supabase` | Database migrations |
| `scripts` | Deploy, mint and user-creation helpers |
| `docs` | Notes: [how it works](docs/learn/HOW_ORBIT_WORKS.md), [security](docs/SECURITY.md), [decisions](docs/DECISIONS.md), [presenting](docs/DEMO.md), [Chainlink setup](docs/CHAINLINK.md) |
| `legacy` | The original prototype |

## Safety

- Testnet only. The deploy scripts refuse other networks.
- The 20 demo wallets are throwaway and their keys sit in the backend's database. Never reuse them anywhere else.
- Secrets live in `.env` files and Foundry keystores, never in git. `backend/.env` and `users.keys.json` are ignored.
- The contracts have **not been audited**. See [`docs/SECURITY.md`](docs/SECURITY.md) for what was checked and what can still go wrong.
