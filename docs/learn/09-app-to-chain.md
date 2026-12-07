# How the app talks to the chain (wagmi and viem)

- **viem** turns TypeScript calls into the bytes a node understands.
- **wagmi** adds React hooks and wallet connections on top.
- The **ABI** lists a contract's functions and events. Ours are generated into `packages/shared/abi` so they cannot drift from the Solidity.

## Reading is free
```ts
client.readContract({ address, abi: orbitCircleAbi, functionName: "settledRounds" })
```
No wallet, no fee. This is how the landlord page works.

## Writing is a transaction
`lib/useSend.ts` does: ask the wallet, send, wait for the receipt, then report the block, gas and events.

## Two traps we hit
- A computer's clock and the chain's clock differ, so countdowns use the chain's (`CircleView.tsx`, "chain-skew").
- Public servers can lag a block behind, so scripts retry.

**Check yourself**
1. Why does the app never decide who gets paid?
2. What is a receipt?

<details><summary>Answers</summary>

1. Anyone can edit code running in their browser. The contract decides.
2. The network's record of what a transaction did: success, gas, events.
</details>
