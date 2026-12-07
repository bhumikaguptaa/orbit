import { test } from "node:test";
import assert from "node:assert/strict";
import { toFeed, describeRound } from "./feed.ts";
import { formatUsd, dollarsToUnits } from "./money.ts";
import { collateralFor } from "./rules.ts";
import { nickname } from "./names.ts";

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
  assert.equal(describeRound(priya, 900_000_000n, 100_000_000n, false, 4), `${nickname(priya)} received $900 of $1,000 for round 4`);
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

test("nicknames are stable, friendly and not hex", () => {
  assert.equal(nickname(priya), nickname(priya.toUpperCase().replace("0X", "0x")));
  assert.match(nickname(priya), /^[A-Z][a-z]+ [A-Z][a-z]+$/);
  assert.notEqual(nickname(priya), nickname("0x2222222222222222222222222222222222222222"));
});

import { meetsProof, parseMin } from "./proof.ts";
test("proof rule: enough on-time payments and zero defaults", () => {
  assert.equal(meetsProof(12, 0, 12), true);
  assert.equal(meetsProof(11, 0, 12), false);
  assert.equal(meetsProof(30, 1, 12), false); // any default fails the proof
  assert.equal(parseMin("abc"), 1);
  assert.equal(parseMin("24"), 24);
});
