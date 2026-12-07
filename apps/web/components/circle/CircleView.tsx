"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { erc20Abi, type Address } from "viem";
import { useConnection, usePublicClient } from "wagmi";
import RequireWallet from "@/components/RequireWallet";
import TxNote from "@/components/TxNote";
import OrbitRing from "@/components/circle/OrbitRing";
import { orbitCircleAbi } from "@/lib/abi/OrbitCircle";
import { loadCircle, loadEvents } from "@/lib/chain";
import { EXPLORER } from "@/lib/contracts";
import { describeRound, toFeed, who } from "@/lib/feed";
import { formatUsd } from "@/lib/money";
import { useSend } from "@/lib/useSend";

const JOIN_WINDOW = 30 * 86_400;

function useNow() {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 15_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function date(sec: number) {
  return new Date(sec * 1000).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export default function CircleView({ address }: { address: Address }) {
  return (
    <RequireWallet>
      <Inner address={address} />
    </RequireWallet>
  );
}

function Inner({ address }: { address: Address }) {
  const { address: account } = useConnection();
  const client = usePublicClient();
  const qc = useQueryClient();
  const now = useNow();
  const { state, send, busy } = useSend();
  const [under, setUnder] = useState(false);

  const circle = useQuery({
    queryKey: ["circle", address, account],
    queryFn: () => loadCircle(client!, address, account),
    enabled: !!client,
    refetchInterval: 8000,
  });
  const c = circle.data;

  const events = useQuery({
    queryKey: ["events", address, c?.members.length, c?.settledRounds, c?.currentRound],
    queryFn: () => loadEvents(client!, address, c!.createdAt),
    enabled: !!client && !!c,
  });

  const wallet = useQuery({
    queryKey: ["usdc", c?.token, account, address],
    queryFn: async () => {
      const [balance, allowance] = await Promise.all([
        client!.readContract({ address: c!.token, abi: erc20Abi, functionName: "balanceOf", args: [account!] }),
        client!.readContract({ address: c!.token, abi: erc20Abi, functionName: "allowance", args: [account!, address] }),
      ]);
      return { balance, allowance };
    },
    enabled: !!client && !!c && !!account,
    refetchInterval: 8000,
  });

  if (circle.isLoading) return <p>Loading circle...</p>;
  if (!c || circle.isError) {
    return (
      <div className="card">
        <h2>We could not read this circle</h2>
        <p>Check the link, or try again in a moment. Circles live on the Base Sepolia test network.</p>
        <Link className="btn secondary" href="/circle/join">Try another link</Link>
      </div>
    );
  }

  const balance = wallet.data?.balance ?? 0n;
  const allowance = wallet.data?.allowance ?? 0n;
  const running = c.currentRound >= 1 && c.currentRound <= c.memberCount;
  const filling = c.startTime === 0;
  const finished = c.settledRounds === c.memberCount;
  const roundEnds = c.startTime + (c.settledRounds + 1) * c.roundDuration;
  const canSettle = !filling && !finished && now >= roundEnds;
  const full = c.members.length >= c.memberCount;

  async function refresh() {
    await qc.invalidateQueries({ queryKey: ["circle", address] });
    await qc.invalidateQueries({ queryKey: ["usdc"] });
    await qc.invalidateQueries({ queryKey: ["events", address] });
  }

  async function approveIfNeeded(need: bigint) {
    if (need === 0n || allowance >= need) return true;
    return Boolean(await send({ address: c!.token, abi: erc20Abi, functionName: "approve", args: [address, need] }));
  }

  async function act(fn: "join" | "pay" | "settleRound" | "withdraw" | "refundUnstarted", need = 0n) {
    if (need > 0n && balance < need) return;
    if (!(await approveIfNeeded(need))) return;
    await send({ address, abi: orbitCircleAbi, functionName: fn });
    await refresh();
  }

  const me = c.me;
  const joinNeed = c.nextCollateral;
  const short = (need: bigint) => balance < need;
  const faucet = (
    <p role="alert" className="note">
      Not enough test USDC in your wallet. Get free test USDC from <a href="https://faucet.circle.com" target="_blank" rel="noreferrer">Circle&apos;s faucet</a> (choose Base Sepolia), then come back.
    </p>
  );

  return (
    <>
      <div className="card">
        <h2>Your circle</h2>
        <OrbitRing memberCount={c.memberCount} members={c.members} paidThisRound={c.paidThisRound} currentRound={c.currentRound} settledRounds={c.settledRounds} me={account} />
        <div className="row"><span>Each member pays</span><b>{formatUsd(c.contribution)} per round</b></div>
        <div className="row"><span>Pot each round</span><b>{formatUsd(c.contribution * BigInt(c.memberCount))}</b></div>
        <div className="row"><span>Round length</span><b>{c.roundDuration >= 86_400 ? `${c.roundDuration / 86_400} day(s)` : `${c.roundDuration / 3600} hour(s)`}</b></div>
        <div className="row"><span>Reserve (forfeited pots)</span><b>{formatUsd(c.reserve)}</b></div>
        <p className="note">Your test USDC: {formatUsd(balance)}</p>
      </div>

      {filling && !me && !full && (
        <div className="card">
          <h2>Join this circle</h2>
          <p>You would be member {c.members.length + 1} of {c.memberCount}, so you get round {c.members.length + 1}. You lock {formatUsd(joinNeed)} as collateral, and get back what is left at the end.</p>
          {short(joinNeed) && faucet}
          <button onClick={() => act("join", joinNeed)} disabled={busy || short(joinNeed)}>Join and lock {formatUsd(joinNeed)}</button>
        </div>
      )}

      {filling && me && (
        <div className="card">
          <h2>You are in</h2>
          <p>You are member {me.position}. Waiting for {c.memberCount - c.members.length} more.</p>
          <Link className="btn secondary" href={`/circle/${address}/invite`}>Invite people</Link>
          {now > c.createdAt + JOIN_WINDOW && me.collateral > 0n && (
            <button onClick={() => act("refundUnstarted")} disabled={busy}>The circle never filled: take my collateral back</button>
          )}
        </div>
      )}

      {running && me && (
        <div className="card">
          <h2>Round {c.currentRound}</h2>
          <p>Round ends {date(c.startTime + c.currentRound * c.roundDuration)}. You receive round {me.position}.</p>
          {me.paidThisRound ? (
            <p><b>✓ You paid this round.</b></p>
          ) : (
            <>
              {short(c.contribution) && faucet}
              <button onClick={() => act("pay", c.contribution)} disabled={busy || short(c.contribution)}>Pay {formatUsd(c.contribution)}</button>
            </>
          )}
          <p className="note">Missing a payment uses your collateral and forfeits your payout.</p>
        </div>
      )}

      {canSettle && (
        <div className="card">
          <h2>Round {c.settledRounds + 1} has ended</h2>
          <p>Anyone can close it. The circle pays the recipient, or covers a missed payment from collateral.</p>
          <button onClick={() => act("settleRound")} disabled={busy}>Close round {c.settledRounds + 1}</button>
        </div>
      )}

      {finished && me && !me.withdrawn && (
        <div className="card">
          <h2>The circle is complete</h2>
          <p>Take back your leftover collateral. Members who never missed a payment also share any forfeited pots.</p>
          <button onClick={() => act("withdraw")} disabled={busy}>Withdraw</button>
        </div>
      )}

      <TxNote state={state} />

      <div className="card">
        <h2>Timeline</h2>
        {Array.from({ length: c.memberCount }, (_, i) => {
          const r = i + 1;
          const result = c.rounds[i];
          const recipient = c.members[i];
          return (
            <div className="row" key={r}>
              <span>Round {r}{recipient ? `: ${who(recipient, account)}` : ""}</span>
              <span>
                {result
                  ? describeRound(result.recipient, result.paidOut, result.shortfall, result.forfeited, r, account).replace(/^.*?(received|missed)/, "$1")
                  : running && r === c.currentRound
                    ? "in progress"
                    : filling
                      ? "waiting"
                      : `starts ${date(c.startTime + (r - 1) * c.roundDuration)}`}
              </span>
            </div>
          );
        })}
      </div>

      <div className="card">
        <h2>Activity</h2>
        {events.data && events.data.length > 0 ? (
          toFeed(events.data, account).reverse().map((f) => <div className="row" key={f.id}><span>{f.text}</span></div>)
        ) : (
          <p className="note">Nothing yet.</p>
        )}
      </div>

      <button className="secondary" onClick={() => setUnder((v) => !v)} aria-expanded={under}>
        {under ? "Hide" : "Show"} under the hood
      </button>
      {under && (
        <div className="card">
          <div className="row"><span>Circle contract</span><a href={`${EXPLORER}/address/${address}`} target="_blank" rel="noreferrer">{who(address)}</a></div>
          <div className="row"><span>Collateral setting</span><b>{c.collateralBps / 100}%</b></div>
          {me && <div className="row"><span>Your collateral locked</span><b>{formatUsd(me.collateral)}</b></div>}
          {me && <div className="row"><span>Your record</span><b>{me.onTime} paid, {me.defaults} missed</b></div>}
          <p className="note">The pot is held by this contract on the Base Sepolia test network. Unaudited testnet draft.</p>
        </div>
      )}
    </>
  );
}
