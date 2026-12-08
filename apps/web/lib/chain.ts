import { orbitCircleAbi, orbitCircleFactoryAbi } from "@orbit/shared";
import type { Address, PublicClient } from "viem";
import type { RawEvent } from "./feed.ts";

export type RoundInfo = {
  round: number;
  recipient: Address;
  paidOut: bigint;
  shortfall: bigint;
  discount: bigint;
  forfeited: boolean;
};

export type MeInfo = {
  seat: number;
  position: number; // round in which they receive; 0 = not decided yet
  onTime: number;
  late: number;
  defaults: number;
  claimed: boolean;
  collateral: bigint;
  earnings: bigint;
  dueRound: number; // round they would pay now; 0 = nothing due
  paidThisRound: boolean;
};

export type CircleState = {
  address: Address;
  token: Address;
  contribution: bigint;
  memberCount: number;
  collateralBps: number;
  roundDuration: number;
  gracePeriod: number;
  orderMode: number;
  createdAt: number;
  startTime: number;
  timeSkipped: number; // seconds added by the demo's skip-month
  currentRound: number;
  settledRounds: number;
  reserve: bigint;
  members: Address[]; // by seat
  recipients: (Address | undefined)[]; // by round, undefined until decided
  paidThisRound: boolean[]; // aligned with members
  rounds: RoundInfo[]; // settled rounds only
  nextCollateral: bigint; // collateral the next joiner would lock
  topBid?: { bidder: Address; discount: bigint }; // auction: for the next round to close
  me?: MeInfo;
};

const ZERO = "0x0000000000000000000000000000000000000000";

/** Reads everything the screens need. In the browser, wagmi's client batches these into multicalls. */
export async function loadCircle(client: PublicClient, address: Address, account?: Address): Promise<CircleState> {
  const c = { address, abi: orbitCircleAbi } as const;
  const read = <
    F extends
      | "token" | "contribution" | "memberCount" | "collateralBps" | "roundDuration" | "gracePeriod" | "orderMode"
      | "createdAt" | "startTime" | "currentRound" | "settledRounds" | "reserve" | "membersLength",
  >(
    functionName: F,
  ) => client.readContract({ ...c, functionName });

  const [token, contribution, memberCount, collateralBps, roundDuration, gracePeriod, orderMode, createdAt, startTime, currentRound, settledRounds, reserve, membersLength] =
    await Promise.all([
      read("token"),
      read("contribution"),
      read("memberCount"),
      read("collateralBps"),
      read("roundDuration"),
      read("gracePeriod"),
      read("orderMode"),
      read("createdAt"),
      read("startTime"),
      read("currentRound"),
      read("settledRounds"),
      read("reserve"),
      read("membersLength"),
    ]);

  // Circles from before the demo contracts have no skip-month clock.
  const timeSkipped = await client.readContract({ ...c, functionName: "timeSkipped" }).catch(() => 0n);

  const count = Number(membersLength);
  const size = Number(memberCount);
  const round = Number(currentRound);
  const settled = Number(settledRounds);
  const members = await Promise.all(
    Array.from({ length: count }, (_, i) => client.readContract({ ...c, functionName: "members", args: [BigInt(i)] })),
  );
  const recipients = await Promise.all(
    Array.from({ length: size }, async (_, i) => {
      const a = await client.readContract({ ...c, functionName: "recipientAt", args: [BigInt(i + 1)] });
      return a === ZERO ? undefined : a;
    }),
  );
  const running = round >= 1 && round <= size;
  const paidThisRound = await Promise.all(
    members.map((m) => (running ? client.readContract({ ...c, functionName: "paid", args: [BigInt(round), m] }) : Promise.resolve(false))),
  );
  const rounds = await Promise.all(
    Array.from({ length: settled }, async (_, i) => {
      const [recipient, paidOut, shortfall, discount, forfeited] = await client.readContract({ ...c, functionName: "roundResult", args: [BigInt(i + 1)] });
      return { round: i + 1, recipient, paidOut, shortfall, discount, forfeited };
    }),
  );
  const nextCollateral = count < size ? await client.readContract({ ...c, functionName: "collateralFor", args: [BigInt(count + 1)] }) : 0n;

  let topBid: CircleState["topBid"];
  if (orderMode === 2 && settled < size) {
    const [bidder, discount] = await client.readContract({ ...c, functionName: "highestBid", args: [BigInt(settled + 1)] });
    if (bidder !== ZERO) topBid = { bidder, discount };
  }

  let me: MeInfo | undefined;
  if (account) {
    const [[seat, position, onTime, late, defaults, claimed, collateral, earnings], dueRound] = await Promise.all([
      client.readContract({ ...c, functionName: "memberInfo", args: [account] }),
      client.readContract({ ...c, functionName: "dueRound", args: [account] }),
    ]);
    if (seat !== 0) {
      const idx = members.findIndex((m) => m.toLowerCase() === account.toLowerCase());
      me = { seat, position, onTime, late, defaults, claimed, collateral, earnings, dueRound: Number(dueRound), paidThisRound: idx >= 0 && paidThisRound[idx] };
    }
  }

  return {
    address,
    token,
    contribution,
    memberCount: size,
    collateralBps: Number(collateralBps),
    roundDuration: Number(roundDuration),
    gracePeriod: Number(gracePeriod),
    orderMode,
    createdAt: Number(createdAt),
    startTime: Number(startTime),
    timeSkipped: Number(timeSkipped),
    currentRound: round,
    settledRounds: settled,
    reserve,
    members,
    recipients,
    paidThisRound,
    rounds,
    nextCollateral,
    topBid,
    me,
  };
}

const SPAN = 50_000n; // blocks per history request
const MAX_SPANS = 40n; // about 45 days

type LogClient = Pick<PublicClient, "getBlockNumber" | "getContractEvents">;

/** Best-effort activity feed from the circle's creation, read in chunks. `client` must allow SPAN-sized log requests. */
export async function loadEvents(client: LogClient, address: Address, createdAt: number): Promise<RawEvent[]> {
  const latest = await client.getBlockNumber();
  const ageSeconds = Math.max(0, Math.floor(Date.now() / 1000) - createdAt);
  let first = latest - BigInt(Math.ceil(ageSeconds / 2) + 600); // Base: about 2s per block, plus margin
  if (first < latest - SPAN * MAX_SPANS) first = latest - SPAN * MAX_SPANS;
  if (first < 0n) first = 0n;

  const read = (fromBlock: bigint, toBlock: bigint) =>
    client.getContractEvents({ address, abi: orbitCircleAbi, fromBlock, toBlock });
  try {
    const chunks = [];
    for (let from = first; from <= latest; from += SPAN) {
      chunks.push(read(from, from + SPAN - 1n < latest ? from + SPAN - 1n : latest));
    }
    return (await Promise.all(chunks)).flat() as unknown as RawEvent[];
  } catch {
    // A server with a tighter limit: show at least the last few minutes.
    try {
      return (await read(latest > 199n ? latest - 199n : 0n, latest)) as unknown as RawEvent[];
    } catch {
      return [];
    }
  }
}

export type HistoryLine = { round: number; status: "on time" | "late" | "missed" };

/** One member's payment history in one circle, from its events. */
export function historyOf(events: RawEvent[], account: Address): HistoryLine[] {
  const lines: HistoryLine[] = [];
  for (const e of events) {
    const a = e.args ?? {};
    if (String(a.member).toLowerCase() !== account.toLowerCase()) continue;
    if (e.eventName === "Contributed") lines.push({ round: Number(a.round), status: a.late ? "late" : "on time" });
    if (e.eventName === "Defaulted") lines.push({ round: Number(a.round), status: "missed" });
  }
  return lines.sort((x, y) => x.round - y.round);
}

export type RecordRow = {
  circle: Address;
  createdAt: number;
  onTime: number;
  late: number;
  defaults: number;
  completed: boolean;
};
export type PaymentRecord = { onTime: number; late: number; defaults: number; completed: number; circles: RecordRow[] };

/**
 * A person's payment record across every circle from the factory.
 * This reads public chain data about your own wallet. It scans all circles, which is fine at class scale.
 */
export async function loadRecord(client: PublicClient, factory: Address, account: Address): Promise<PaymentRecord> {
  const n = Number(await client.readContract({ address: factory, abi: orbitCircleFactoryAbi, functionName: "circlesLength" }));
  const circles = await Promise.all(
    Array.from({ length: n }, (_, i) => client.readContract({ address: factory, abi: orbitCircleFactoryAbi, functionName: "circles", args: [BigInt(i)] })),
  );
  const rows = await Promise.all(
    circles.map(async (circle) => {
      const c = { address: circle, abi: orbitCircleAbi } as const;
      const [info, state, createdAt] = await Promise.all([
        client.readContract({ ...c, functionName: "memberInfo", args: [account] }),
        client.readContract({ ...c, functionName: "state" }),
        client.readContract({ ...c, functionName: "createdAt" }),
      ]);
      const [seat, , onTime, late, defaults] = info;
      return { seat, row: { circle, createdAt: Number(createdAt), onTime, late, defaults, completed: state === 2 } };
    }),
  );
  const mine = rows.filter((r) => r.seat !== 0).map((r) => r.row);
  return {
    onTime: mine.reduce((t, r) => t + r.onTime, 0),
    late: mine.reduce((t, r) => t + r.late, 0),
    defaults: mine.reduce((t, r) => t + r.defaults, 0),
    completed: mine.filter((r) => r.completed).length,
    circles: mine,
  };
}

export type Badge = { name: string; why: string; earned: boolean };

export function badgesFor(r: { onTime: number; late: number; defaults: number; completed: number }): Badge[] {
  return [
    { name: "First payment", why: "Paid one round on time", earned: r.onTime >= 1 },
    { name: "Reliable", why: "Six rounds paid on time", earned: r.onTime >= 6 },
    { name: "Circle completed", why: "Stayed to the final round", earned: r.completed >= 1 },
    { name: "Clean record", why: "Paid at least once and never missed", earned: r.onTime + r.late >= 1 && r.defaults === 0 },
  ];
}
