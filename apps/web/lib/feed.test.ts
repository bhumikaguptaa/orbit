import { test } from "node:test";
import assert from "node:assert/strict";
import { toFeed, describeRound } from "./feed.ts";
import { formatUsd, dollarsToUnits } from "./money.ts";
import { collateralFor } from "./rules.ts";

const priya = "0x1111111111111111111111111111111111111111";

test("formatUsd", () => {
  assert.equal(formatUsd(900_000_000n), "$900");
  assert.equal(formatUsd(1_000_000_000n), "$1,000");
  assert.equal(formatUsd(12_500_000n), "$12.50");
  assert.equal(dollarsToUnits(100), 100_000_000n);
});

test("collateral preview matches the contract formula (10 members, $100, 100%)", () => {
  const c = dollarsToUnits(100);
  assert.equal(collateralFor(c, 10, 1, 10_000), dollarsToUnits(900));
  assert.equal(collateralFor(c, 10, 5, 10_000), dollarsToUnits(500));
  assert.equal(collateralFor(c, 10, 10, 10_000), dollarsToUnits(900));
  assert.equal(collateralFor(c, 10, 3, 5_000), dollarsToUnits(350));
});

test("a shortfall is shown, never hidden", () => {
  assert.equal(describeRound(priya, 900_000_000n, 100_000_000n, false, 4), "0x1111…1111 received $900 of $1,000 for round 4");
  assert.equal(describeRound(priya, 1_000_000_000n, 0n, false, 4, priya), "You received $1,000 for round 4");
  assert.match(describeRound(priya, 0n, 1_000_000_000n, true, 2), /stays in the reserve/);
});

test("toFeed renders events and ignores unknown ones", () => {
  const feed = toFeed(
    [
      { eventName: "Joined", args: { member: priya, position: 1n }, blockNumber: 1n, logIndex: 0 },
      { eventName: "Defaulted", args: { round: 1n, member: priya, covered: 100_000_000n, shortfall: 0n }, blockNumber: 2n, logIndex: 0 },
      { eventName: "Mystery", args: {}, blockNumber: 3n, logIndex: 0 },
    ],
    priya,
  );
  assert.equal(feed.length, 2);
  assert.equal(feed[0].text, "You joined at position 1");
  assert.match(feed[1].text, /Collateral covered \$100/);
});
