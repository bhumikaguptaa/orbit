# Events, in plain language

A contract cannot send you a message. Instead it writes **events**: short, permanent notes in the transaction's log. Apps read them.

```solidity
event Contributed(uint256 indexed round, address indexed member, bool late);
...
emit Contributed(r, msg.sender, isLate);
```

- `indexed` fields can be searched ("all payments by this member").
- Events are cheap, but the contract itself cannot read them back. Anything the rules depend on is stored in state too.

**In Orbit:** the live activity feed, payment history and "under the hood" panel are built from events (`apps/web/lib/feed.ts`).

**A real problem we hit:** the official test server returns only 200 blocks of history per request, so the feed was empty on the live site. The fix reads from a server that allows 50,000 (`lib/chain.ts`, D-017).

**Try it:** open a circle, pay, then open the transaction on Basescan and click "Logs".

**Check yourself**
1. Why store `paid[r][member]` if there is already an event?
2. What breaks if the history server is down?

<details><summary>Answers</summary>

1. Contracts cannot read events; the rules need the fact in storage.
2. Only the feed and history. Money and rules do not depend on it.
</details>
