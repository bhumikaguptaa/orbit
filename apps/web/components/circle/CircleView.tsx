"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { erc20Abi, type Address } from "viem";
import { useConnection, usePublicClient } from "wagmi";
import RequireWallet from "@/components/RequireWallet";
import Countdown from "@/components/Countdown";
import TxTracker, { type Tracker } from "@/components/TxTracker";
import OrbitRing from "@/components/circle/OrbitRing";
import { orbitCircleAbi } from "@/lib/abi/OrbitCircle";
import { loadCircle, loadEvents } from "@/lib/chain";
import { historyClient } from "@/lib/wagmi";
import { EXPLORER } from "@/lib/contracts";
import { describeRound, shortAddress, toFeed, who } from "@/lib/feed";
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
  const localNow = useNow();
  // Rounds end by the chain's clock, not this computer's, so measure the difference.
  const chainSkew = useQuery({
    queryKey: ["chain-skew"],
    queryFn: async () => Number((await client!.getBlock()).timestamp) - Math.floor(Date.now() / 1000),
    enabled: !!client,
    refetchInterval: 15_000,
  });
  const skew = chainSkew.data ?? 0;
  const now = localNow + skew;
  const { state, send, busy } = useSend();
  const [under, setUnder] = useState(false);
  const [tracker, setTracker] = useState<Tracker | null>(null);

  const circle = useQuery({
    queryKey: ["circle", address, account],
    queryFn: () => loadCircle(client!, address, account),
    enabled: !!client,
    refetchInterval: 8000,
  });
  const c = circle.data;

  const events = useQuery({
    queryKey: ["events", address],
    queryFn: () => loadEvents(historyClient, address, c!.createdAt),
    enabled: !!client && !!c,
    refetchInterval: 8000,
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

  const LABELS = {
    join: "Join the circle",
    pay: "Pay this round",
    settleRound: "Close the round",
    withdraw: "Withdraw",
    refundUnstarted: "Take collateral back",
  } as const;

  async function act(fn: keyof typeof LABELS, need = 0n) {
    if (need > 0n && balance < need) return;
    const approve = need > 0n && allowance < need;
    const steps = [...(approve ? ["Approve test USDC for this circle"] : []), LABELS[fn], "Confirmed on the network"];
    let index = 0;
    const show = (failed = false) => setTracker({ title: "Latest action", steps, index, failed });
    show();
    if (approve) {
      const ok = await send({ address: c!.token, abi: erc20Abi, functionName: "approve", args: [address, need] });
      if (!ok) return show(true);
      index += 1;
      show();
    }
    const ok = await send({ address, abi: orbitCircleAbi, functionName: fn });
    if (!ok) return show(true);
    index = steps.length;
    show();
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

  const periodEnd = c.startTime + c.currentRound * c.roundDuration;
  return (
    <>
      <div className="grid">
        <div>
          <div className="card">
            <h2>Your circle</h2>
            <OrbitRing memberCount={c.memberCount} members={c.members} paidThisRound={c.paidThisRound} currentRound={c.currentRound} settledRounds={c.settledRounds} me={account} />
            <div className="row"><span>Each person pays</span><b>{formatUsd(c.contribution)} per round</b></div>
            <div className="row"><span>The winner of each round gets</span><b>{formatUsd(c.contribution * BigInt(c.memberCount))}</b></div>
            <div className="row"><span>Round length</span><b>{c.roundDuration >= 86_400 ? `${c.roundDuration / 86_400} day(s)` : `${c.roundDuration / 3600} hour(s)`}</b></div>
            <div className="row"><span>Held back from people who missed</span><b>{formatUsd(c.reserve)}</b></div>
            <p className="note">Your test USDC: {formatUsd(balance)}</p>
          </div>

          {filling && !me && !full && now <= c.createdAt + JOIN_WINDOW && (
            <div className="card">
              <h2>Join this circle</h2>
              <p>You would be person {c.members.length + 1} of {c.memberCount}, so you win round {c.members.length + 1}. You lock a safety deposit of {formatUsd(joinNeed)} and get back what is left at the end.</p>
              {short(joinNeed) && faucet}
              <button onClick={() => act("join", joinNeed)} disabled={busy || short(joinNeed)}>Join and lock {formatUsd(joinNeed)}</button>
            </div>
          )}

          {filling && !me && now > c.createdAt + JOIN_WINDOW && (
            <div className="card">
              <h2>Joining has closed</h2>
              <p>This circle did not fill within 30 days. Members can take their deposits back.</p>
            </div>
          )}

          {filling && me && (
            <div className="card">
              <h2>You are in</h2>
              <p>You are person {me.position}. Waiting for {c.memberCount - c.members.length} more.</p>
              <Link className="btn secondary" href={`/circle/${address}/invite`}>Invite people</Link>
              {now > c.createdAt + JOIN_WINDOW && me.collateral > 0n && (
                <button onClick={() => act("refundUnstarted")} disabled={busy}>The circle never filled: take my deposit back</button>
              )}
            </div>
          )}

          {running && me && (
            <div className="card">
              <h2>Your payment for round {c.currentRound}</h2>
              <p>
                {me.position === c.currentRound
                  ? "This round is yours: you receive the whole pot."
                  : me.position < c.currentRound
                    ? `You already received your pot in round ${me.position}. Keep paying so the others get theirs.`
                    : `You receive the pot in round ${me.position}, in ${me.position - c.currentRound} round(s).`}
              </p>
              {me.paidThisRound ? (
                <p><b>✓ You paid this round.</b></p>
              ) : (
                <>
                  {short(c.contribution) && faucet}
                  <button onClick={() => act("pay", c.contribution)} disabled={busy || short(c.contribution)}>Pay {formatUsd(c.contribution)}</button>
                </>
              )}
              <p className="note">Missing a payment uses your deposit and loses your own payout.</p>
            </div>
          )}

          {canSettle && (
            <div className="card">
              <h2>Round {c.settledRounds + 1} has ended</h2>
              <p>Anyone can close it. The circle pays the winner, or covers a missed payment from the missing person&apos;s deposit.</p>
              <button onClick={() => act("settleRound")} disabled={busy}>Close round {c.settledRounds + 1}</button>
            </div>
          )}

          {finished && me && !me.withdrawn && (
            <div className="card">
              <h2>The circle is complete</h2>
              <p>Take back your leftover deposit. People who never missed a payment also share any payouts that were held back.</p>
              <button onClick={() => act("withdraw")} disabled={busy}>Withdraw</button>
            </div>
          )}

          <TxTracker tracker={tracker} state={state} />
        </div>

        <div>
          <div className="card">
            {running ? (
              <>
                <h2>Round {c.currentRound} of {c.memberCount}</h2>
                <p className="note" style={{ textAlign: "left" }}>{now < periodEnd ? "Time left to pay" : "Time is up, waiting for the round to be closed"}</p>
                {now < periodEnd ? <Countdown to={periodEnd} skew={skew} /> : <span className="countdown">0m 00s</span>}
                <p className="note" style={{ textAlign: "left" }}>Round ends {date(periodEnd)}</p>
              </>
            ) : filling ? (
              <>
                <h2>Waiting for people</h2>
                <p>{c.members.length} of {c.memberCount} have joined. The first round starts the moment the circle is full.</p>
              </>
            ) : (
              <>
                <h2>All rounds are done</h2>
                <p>{c.settledRounds} of {c.memberCount} rounds closed.</p>
              </>
            )}
          </div>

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
            <h2>Live activity</h2>
            {events.data && events.data.length > 0 ? (
              toFeed(events.data, account).reverse().map((f) => <div className="row feed-row" key={f.id}><span>{f.text}</span></div>)
            ) : (
              <p className="note">Nothing yet. New activity shows up here by itself.</p>
            )}
          </div>
        </div>
      </div>

      <button className="secondary" onClick={() => setUnder((v) => !v)} aria-expanded={under}>
        {under ? "Hide" : "Show"} under the hood
      </button>
      {under && (
        <div className="card">
          <div className="row"><span>Circle contract</span><a href={`${EXPLORER}/address/${address}`} target="_blank" rel="noreferrer">{shortAddress(address)}</a></div>
          <div className="row"><span>Safety deposit setting</span><b>{c.collateralBps / 100}% of the worst case</b></div>
          {me && <div className="row"><span>Your deposit locked</span><b>{formatUsd(me.collateral)}</b></div>}
          {me && <div className="row"><span>Your record</span><b>{me.onTime} paid, {me.defaults} missed</b></div>}
          {c.members.map((m, i) => (
            <div className="row" key={m}><span>Person {i + 1}: {who(m, account)}</span><a href={`${EXPLORER}/address/${m}`} target="_blank" rel="noreferrer">{shortAddress(m)}</a></div>
          ))}
          <p className="note">The pot is held by this contract on the Base Sepolia test network. Unaudited testnet draft.</p>
        </div>
      )}
    </>
  );
}
