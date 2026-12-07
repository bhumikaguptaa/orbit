# Loading Orbit in Remix (as taught in class)

1. Open remix.ethereum.org. Create a folder `orbit` and copy in everything from `packages/contracts/src` (keep the `interfaces` folder).
2. Remix downloads the `@openzeppelin/...` and `poseidon-solidity/...` imports by itself.
3. Compiler tab: version **0.8.28**, optimization on, 200 runs.
4. To try it without a testnet, use "Remix VM":
   - Deploy any test ERC-20 (for example `test/mocks/MockUSDC.sol`).
   - Deploy `OrbitCircleFactory` with `0x0000000000000000000000000000000000000000` for the three addresses and `0x0000000000000000000000000000000000000000000000000000000000000000` for the key hash. This turns off attestations and random order.
   - Call `createCircle` with a tuple: `["<token>", 1000000, 4, 300, 0, 0, 10000]`.
5. To look at the live contracts, choose "Injected Provider", paste an address from `packages/shared/deployment.json` into "At Address".

I have not run these steps inside Remix myself; tell me if one fails.
