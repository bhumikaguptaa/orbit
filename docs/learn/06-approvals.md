# ERC-20 approvals, in plain language

USDC is itself a contract that keeps a table of balances. A circle cannot just take your USDC: you must first **approve** it, then it **pulls**.

Analogy: you sign a slip allowing the gym to charge up to $100. The gym then charges it.

```solidity
token.safeTransferFrom(msg.sender, address(this), contribution);
```

So paying is two transactions: `approve(circle, amount)` and `contribute()`.

**In Orbit:** the app approves exactly the amount needed, never "unlimited" (`CircleView.tsx`, function `act`). If a contract had a bug, an unlimited approval would let it drain your whole balance.

`SafeERC20` handles tokens that return `false` instead of failing.

**Try it:** join a circle and watch the two steps in the transaction tracker.

**Check yourself**
1. Who calls `transferFrom`?
2. Why not approve once for a huge amount?

<details><summary>Answers</summary>

1. The circle contract.
2. It raises what a bug or attack could take.
</details>
