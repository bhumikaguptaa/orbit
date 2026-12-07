# Coordination

One session played all four roles at the owner's choice, so there were no cross-agent requests. Announcements that matter:

- **2026-12-07, interface changed (Backend to Frontend):** `createCircle` takes one tuple; `pay` → `contribute`; `withdraw` → `claimCollateral`; events renamed. See `INTERFACES.md`. ABIs and addresses moved to `packages/shared`.
- **Blocked on the owner:** deploy; test funds for the full testnet run; test LINK for random draws.
- **Rules not followed:** work happened on feature branches with pull requests (owner agreed) instead of one branch; contracts live in `packages/contracts` rather than `contracts/`.
