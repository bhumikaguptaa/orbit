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
export function describeRound(recipient: string, paidOut: bigint, shortfall: bigint, forfeited: boolean, round: number, me?: string) {
  const name = who(recipient, me);
  if (forfeited) {
    return `${name} missed a payment, so round ${round}'s pot of ${formatUsd(shortfall)} stays in the reserve`;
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
        items.push({ id, text: `${who(a.member, me)} joined at position ${a.position}` });
        break;
      case "Started":
        items.push({ id, text: "The circle is full. Round 1 has started." });
        break;
      case "Paid":
        items.push({ id, text: `${who(a.member, me)} paid for round ${a.round}` });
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
      case "RoundSettled":
        items.push({
          id,
          text: describeRound(String(a.recipient), a.paidOut as bigint, a.shortfall as bigint, Boolean(a.forfeited), Number(a.round), me),
        });
        break;
      case "Withdrawn":
        items.push({ id, text: `${who(a.member, me)} withdrew ${formatUsd((a.collateral as bigint) + (a.reserveShare as bigint))}` });
        break;
    }
  }
  return items;
}
