# Oracles: Chainlink VRF and Automation

Contracts cannot see the outside world, cannot make secret random numbers, and cannot wake themselves up. **Oracles** do those jobs.

## VRF: a random order anyone can check
Block data is not safe randomness: whoever builds blocks can influence it. Chainlink VRF returns a number with a proof that its coordinator checks before delivering it.

1. The circle fills and calls `randomizer.requestDraw()`.
2. A minute or two later the coordinator calls `rawFulfillRandomWords`.
3. `setOrder` shuffles the members with that number:

```solidity
for (uint256 i = order.length - 1; i > 0; i--) {
    uint256 j = uint256(keccak256(abi.encode(seed, i))) % (i + 1);
    (order[i], order[j]) = (order[j], order[i]);
}
```

Two safety rules: only the randomizer can call `setOrder`, and a late answer cannot start a circle whose members were already refunded.

**It needs LINK** (test tokens) in the randomizer's subscription. Until funded, draws wait.

## Automation: closing rounds on time
`checkUpkeep()` answers "is a round due?" and `performUpkeep()` closes it. Chainlink's network can call these if an "upkeep" is registered and funded for a circle. Without that, anyone presses **Close round**.

**Check yourself**
1. What happens if Chainlink never answers?
2. Why may anyone call `performUpkeep`?

<details><summary>Answers</summary>

1. A member can ask again after an hour; after 30 days everyone can take their deposit back.
2. It only does what the rules already require, so the caller cannot gain anything.
</details>
