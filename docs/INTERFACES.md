# Interfaces

What the app relies on. Change this file first, then the code. ABIs and addresses live in `packages/shared` (`scripts/gen-abi.sh`, `scripts/sync-deployment.py`).

Names: `OrbitCircleFactory` is the brief's `CircleFactory`; `OrbitCircle` is its `CircleVault`.

## OrbitCircleFactory
- `createCircle((token, contribution, members, roundLength, gracePeriod, orderMode, collateralBps)) → circle`; emits `CircleCreated(circle, creator, params)`.
- `circles(i)`, `circlesLength()`, `registry()`, `randomizer()`.
- `orderMode`: 0 fixed, 1 random, 2 auction.

## OrbitCircle
- Actions: `join()`, `contribute()`, `bid(discount)`, `settleRound()`, `performUpkeep(data)`, `claimCollateral()`, `requestDraw()`, `refundUnstarted()`.
- Chainlink: `checkUpkeep(data)`; `setOrder(seed)` (randomizer only).
- Reads: parameters, `state()` (0 open, 1 active, 2 completed), `startTime`, `currentRound()`, `deadline(round)`, `dueRound(member)`, `settledRounds`, `reserve`, `members(i)`, `recipientAt(round)`, `paid(round, member)`, `highestBid(round)`, `collateralFor(seat)`, `record(member)` → (onTime, late, defaults), `memberInfo(member)` → (seat, position, onTime, late, defaults, claimed, collateral, earnings), `roundResult(round)` → (recipient, paidOut, shortfall, discount, forfeited).
- Events: `Joined(member, seat, collateral)`, `Started`, `OrderDrawn(order)`, `Contributed(round, member, late)`, `Defaulted(round, member, covered, shortfall)`, `BidPlaced(round, member, discount)`, `PaidOut(round, recipient, paidOut, shortfall, forfeited, discount)`, `RoundAdvanced(round)`, `CircleCompleted`, `Claimed(member, collateral, bonus)`.

## RecordRegistry
`register(id)`, `members(address)` → (id, index, onTime, missed, late, completed), `pathFor(index)`, `root`, `isValidRoot(root)`, `leafCount`, `memberAt(i)`, `lastChanged`, `schemaUid`.
Attestation schema: `address member,address circle,uint8 round,uint8 status` (1 on time, 2 late, 3 missed, 4 completed); attester is the registry.

## ProofVerifier
`verify(proof, [root, minOnTime, requestCode])`, read-only; reverts on a bad proof. Also check `isValidRoot(root)`.
Links: request `/share?min=N&code=C`; proof `/verify#proof=<base64url of root, min, code, proof>`.

## Rules
- Pot per round: `contribution * members`.
- Collateral, fixed order: `contribution * max(p - 1, members - p) * collateralBps / 10000`; random or auction: `contribution * (members - 1) * collateralBps / 10000`.
- On time before `deadline(round)`; late until `deadline(round) + gracePeriod`; missed after.
