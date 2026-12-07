import { formatUsd } from "./money.ts";
import { nickname } from "./names.ts";

export type RawEvent = {
  eventName?: string;
  args?: Record<string, unknown>;
  blockNumber?: bigint | null;
  logIndex?: number | null;
};

export type FeedItem = { id: string; text: string };

export function shortAddress(a: string) {
  return `${a.slice(0, 6)}…${a.slice(-4)}`;
}

export function who(addr: unknown, me?: string) {
  const a = String(addr);
  return me && a.toLowerCase() === me.toLowerCase() ? "You" : nickname(a);
}

/** "Priya received $900 of $1,000 for round 4" (the shortfall is never hidden). */
export function describeRound(recipient: string, paidOut: bigint, shortfall: bigint, forfeited: boolean, round: number, me?: string, discount: bigint = 0n) {
  const name = who(recipient, me);
  if (forfeited) {
    return `${name} missed a payment, so round ${round}'s pot of ${formatUsd(shortfall)} stays in the reserve`;
  }
  if (discount > 0n) {
    return `${name} received ${formatUsd(paidOut)} for round ${round} after a winning bid of ${formatUsd(discount)}`;
  }
  if (shortfall > 0n) {
    return `${name} received ${formatUsd(paidOut)} of ${formatUsd(paidOut + shortfall)} for round ${round}`;
  }
  return `${name} received ${formatUsd(paidOut)} for round ${round}`;
}

export function toFeed(events: RawEvent[], me?: string): FeedItem[] {
  const items: FeedItem[] = [];
  for (const e of events) {
    const a = e.args ?? {};
    const id = `${e.blockNumber ?? 0}-${e.logIndex ?? 0}`;
    switch (e.eventName) {
      case "Joined":
        items.push({ id, text: `${who(a.member, me)} joined (person ${a.seat})` });
        break;
      case "Started":
        items.push({ id, text: "The circle is full. Round 1 has started." });
        break;
      case "OrderDrawn":
        items.push({ id, text: `The random draw is done: ${(a.order as string[]).map((m) => who(m, me)).join(", then ")}` });
        break;
      case "Contributed":
        items.push({ id, text: `${who(a.member, me)} paid for round ${a.round}${a.late ? " (late)" : ""}` });
        break;
      case "BidPlaced":
        items.push({ id, text: `${who(a.member, me)} bid ${formatUsd(a.discount as bigint)} to receive round ${a.round}` });
        break;
      case "Defaulted": {
        const short = a.shortfall as bigint;
        const covered = a.covered as bigint;
        items.push({
          id,
          text:
            short > 0n
              ? `${who(a.member, me)} missed round ${a.round}. Collateral covered ${formatUsd(covered)}; ${formatUsd(short)} is still short`
              : `${who(a.member, me)} missed round ${a.round}. Collateral covered ${formatUsd(covered)}`,
        });
        break;
      }
      case "PaidOut":
        items.push({
          id,
          text: describeRound(String(a.recipient), a.paidOut as bigint, a.shortfall as bigint, Boolean(a.forfeited), Number(a.round), me, a.discount as bigint),
        });
        break;
      case "CircleCompleted":
        items.push({ id, text: "Every round is done. Members can collect what is left of their deposits." });
        break;
      case "Claimed":
        items.push({ id, text: `${who(a.member, me)} collected ${formatUsd((a.collateral as bigint) + (a.bonus as bigint))}` });
        break;
    }
  }
  return items;
}
