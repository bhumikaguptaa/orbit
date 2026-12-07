import type { Address, PublicClient } from "viem";
import { orbitCircleAbi } from "./abi/OrbitCircle.ts";
import { orbitCircleFactoryAbi } from "./abi/OrbitCircleFactory.ts";
import type { RawEvent } from "./feed.ts";

export type RoundInfo = { round: number; recipient: Address; paidOut: bigint; shortfall: bigint; forfeited: boolean };

export type MeInfo = {
  position: number;
  onTime: number;
  defaults: number;
  collateral: bigint;
  withdrawn: boolean;
  paidThisRound: boolean;
};

export type CircleState = {
  address: Address;
  token: Address;
  contribution: bigint;
  memberCount: number;
  collateralBps: number;
  roundDuration: number;
  createdAt: number;
  startTime: number;
  currentRound: number;
  settledRounds: number;
  reserve: bigint;
  members: Address[];
  paidThisRound: boolean[]; // aligned with members
  rounds: RoundInfo[]; // settled rounds only
  nextCollateral: bigint; // collateral the next joiner would lock
  me?: MeInfo;
};

/** Reads everything the screens need. In the browser, wagmi's client batches these into multicalls. */
export async function loadCircle(client: PublicClient, address: Address, account?: Address): Promise<CircleState> {
  const c = { address, abi: orbitCircleAbi } as const;
  const read = <F extends "token" | "contribution" | "memberCount" | "collateralBps" | "roundDuration" | "createdAt" | "startTime" | "currentRound" | "settledRounds" | "reserve" | "membersLength">(
    functionName: F,
  ) => client.readContract({ ...c, functionName });

  const [token, contribution, memberCount, collateralBps, roundDuration, createdAt, startTime, currentRound, settledRounds, reserve, membersLength] =
    await Promise.all([
      read("token"),
      read("contribution"),
      read("memberCount"),
      read("collateralBps"),
      read("roundDuration"),
      read("createdAt"),
      read("startTime"),
      read("currentRound"),
      read("settledRounds"),
      read("reserve"),
      read("membersLength"),
    ]);

  const count = Number(membersLength);
  const round = Number(currentRound);
  const members = await Promise.all(
    Array.from({ length: count }, (_, i) => client.readContract({ ...c, functionName: "members", args: [BigInt(i)] })),
  );
  const running = round >= 1 && round <= Number(memberCount);
  const paidThisRound = await Promise.all(
    members.map((m) => (running ? client.readContract({ ...c, functionName: "paid", args: [BigInt(round), m] }) : Promise.resolve(false))),
  );
  const rounds = await Promise.all(
    Array.from({ length: Number(settledRounds) }, async (_, i) => {
      const [recipient, paidOut, shortfall, forfeited] = await client.readContract({ ...c, functionName: "roundResult", args: [BigInt(i + 1)] });
      return { round: i + 1, recipient, paidOut, shortfall, forfeited };
    }),
  );
  const nextCollateral =
    count < Number(memberCount) ? await client.readContract({ ...c, functionName: "collateralFor", args: [BigInt(count + 1)] }) : 0n;

  let me: MeInfo | undefined;
  if (account) {
    const [position, onTime, defaults, withdrawn, collateral] = await client.readContract({ ...c, functionName: "memberInfo", args: [account] });
    if (position !== 0) {
      const idx = members.findIndex((m) => m.toLowerCase() === account.toLowerCase());
      me = { position, onTime, defaults, collateral, withdrawn, paidThisRound: idx >= 0 ? paidThisRound[idx] : false };
    }
  }

  return {
    address,
    token,
    contribution,
    memberCount: Number(memberCount),
    collateralBps: Number(collateralBps),
    roundDuration: Number(roundDuration),
    createdAt: Number(createdAt),
    startTime: Number(startTime),
    currentRound: round,
    settledRounds: Number(settledRounds),
    reserve,
    members,
    paidThisRound,
    rounds,
    nextCollateral,
    me,
  };
}

/** Best-effort activity feed. Public RPCs limit log ranges, so fall back to the most recent blocks. */
export async function loadEvents(client: PublicClient, address: Address, createdAt: number): Promise<RawEvent[]> {
  const latest = await client.getBlockNumber();
  const ageSeconds = Math.max(0, Math.floor(Date.now() / 1000) - createdAt);
  const guess = latest - BigInt(Math.ceil(ageSeconds / 2) + 600); // Base: about 2s per block, plus margin
  const attempts = [guess < 0n ? 0n : guess, latest > 9000n ? latest - 9000n : 0n];
  for (const fromBlock of attempts) {
    try {
      const logs = await client.getContractEvents({ address, abi: orbitCircleAbi, fromBlock, toBlock: latest });
      return logs as unknown as RawEvent[];
    } catch {
      // try the smaller window
    }
  }
  return [];
}

export type RecordRow = { circle: Address; position: number; onTime: number; defaults: number };
export type PaymentRecord = { onTime: number; defaults: number; circles: RecordRow[] };

/**
 * A person's payment record across every circle from the factory.
 * This reads public chain data: it is a record, not a private proof. It scans all circles, which is fine at class scale.
 */
export async function loadRecord(client: PublicClient, factory: Address, account: Address): Promise<PaymentRecord> {
  const n = Number(await client.readContract({ address: factory, abi: orbitCircleFactoryAbi, functionName: "circlesLength" }));
  const circles = await Promise.all(
    Array.from({ length: n }, (_, i) => client.readContract({ address: factory, abi: orbitCircleFactoryAbi, functionName: "circles", args: [BigInt(i)] })),
  );
  const rows = await Promise.all(
    circles.map(async (circle) => {
      const [info, rec] = await Promise.all([
        client.readContract({ address: circle, abi: orbitCircleAbi, functionName: "memberInfo", args: [account] }),
        client.readContract({ address: circle, abi: orbitCircleAbi, functionName: "record", args: [account] }),
      ]);
      return { circle, position: info[0], onTime: rec[0], defaults: rec[1] };
    }),
  );
  const mine = rows.filter((r) => r.position !== 0);
  return {
    onTime: mine.reduce((t, r) => t + r.onTime, 0),
    defaults: mine.reduce((t, r) => t + r.defaults, 0),
    circles: mine,
  };
}
