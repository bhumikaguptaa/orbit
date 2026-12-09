import assert from "node:assert/strict";
import { test } from "node:test";
import { guestStory, moves, type LobbyView, type Person } from "./lobby.ts";

const person = (seat: number, balance: number, extra: Partial<Person> = {}): Person => ({
  seat, name: `P${seat}`, address: `0x${seat}`, balance, you: false, joined: true, paid: false, deposit: 0, claimed: false, ...extra,
});
const view = (seats: (Person | null)[], extra: Partial<LobbyView> = {}): LobbyView => ({
  slug: "maple-42", amount: 100, status: "active", circle: null, activity: [], size: 4, pot: 0, month: 0,
  receiver: null, lastPayout: null, seats, ...extra,
});

test("a payment moves toward the pot and a payout moves to the person", () => {
  const before = view([person(1, 600), person(2, 700), null]);
  const after = view([person(1, 500), person(2, 1100), null]);
  assert.deepEqual(moves(before, after), [
    { seat: 1, amount: 100, to: "pot" },
    { seat: 2, amount: 400, to: "person" },
  ]);
});

test("a person arriving or leaving moves no money", () => {
  assert.deepEqual(moves(view([null]), view([person(1, 1000)])), []);
  assert.deepEqual(moves(view([person(1, 1000)]), view([null])), []);
});

test("the guest is asked to pay, then told they have", () => {
  const owing = person(1, 1000, { deposit: 300 });
  assert.match(guestStory(view([owing], { month: 1 }), owing), /Month 2 is waiting for your payment/);
  const paid = person(1, 900, { deposit: 300, paid: true });
  assert.match(guestStory(view([paid], { month: 1 }), paid), /You have paid month 2/);
  const finished = person(1, 900, { deposit: 300 });
  assert.doesNotMatch(guestStory(view([finished], { month: 4, size: 4 }), finished), /payment/);
});

test("the guest is told when the pot is theirs", () => {
  const you = person(1, 1100, { deposit: 300 });
  const story = guestStory(view([you], { month: 1, receiver: "0x2", lastPayout: { address: "0x1", amount: 400 } }), you);
  assert.match(story, /just received 400 ORB/);
  assert.match(story, /300 ORB of yours/);
});
