"use client";
import { orbitCircleAbi } from "@orbit/shared";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { erc20Abi, type Address } from "viem";
import { useAccount, usePublicClient } from "wagmi";
import RequireWallet from "@/components/RequireWallet";
import Countdown from "@/components/Countdown";
import TxTracker, { type Tracker } from "@/components/TxTracker";
import OrbitRing from "@/components/circle/OrbitRing";
import { loadCircle, loadEvents } from "@/lib/chain";
import { historyClient } from "@/lib/wagmi";
import { EXPLORER } from "@/lib/contracts";
import { describeRound, shortAddress, toFeed, who } from "@/lib/feed";
import { formatUsd } from "@/lib/money";
import { useSend } from "@/lib/useSend";

const JOIN_WINDOW = 30 * 86_400;
const MODE_LABEL = ["Order of joining", "Random draw (Chainlink VRF)", "Auction"];

// One plain sentence per contract function, shown under the hood.
const EXPLAIN: Record<string, string> = {
  approve: "Lets this circle take exactly this much OrbitCoin from your wallet.",
  join: "Locks your safety deposit in the circle and gives you a seat.",
  contribute: "Moves this round's payment into the pot and records it as on time or late.",
  bid: "Offers to take this round's pot early for less. The difference goes to the others.",
  settleRound: "Covers any missed payment from that person's deposit, then pays the round's winner.",
  claimCollateral: "Returns what is left of your deposit, plus anything you earned.",
  requestDraw: "Asks Chainlink again for the random payout order.",
  refundUnstarted: "Returns your deposit from a circle that never started.",
};

function duration(sec: number) {
  if (sec >= 86_400) return `${sec / 86_400} day(s)`;
  if (sec >= 3600) return `${sec / 3600} hour(s)`;
  return `${Math.round(sec / 60)} minute(s)`;
}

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
  const { address: account } = useAccount();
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
  const chainNow = localNow + skew;
  const { state, send, busy } = useSend();
  const [under, setUnder] = useState(false);
  const [tracker, setTracker] = useState<Tracker | null>(null);
  const [bidText, setBidText] = useState("");

  const circle = useQuery({
    queryKey: ["circle", address, account],
    queryFn: () => loadCircle(client!, address, account),
    enabled: !!client,
    refetchInterval: 8000,
  });
  const c = circle.data;
  const now = chainNow + (c?.timeSkipped ?? 0); // the circle's own clock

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
  const nextToClose = c.settledRounds + 1;
  const canSettle = !filling && !finished && now >= c.startTime + nextToClose * c.roundDuration + c.gracePeriod;
  const full = c.members.length >= c.memberCount;

  async function refresh() {
    await qc.invalidateQueries({ queryKey: ["circle", address] });
    await qc.invalidateQueries({ queryKey: ["usdc"] });
    await qc.invalidateQueries({ queryKey: ["events", address] });
  }

  const LABELS = {
    join: "Join the circle",
    contribute: "Pay this round",
    bid: "Place your bid",
    settleRound: "Close the round",
    claimCollateral: "Collect",
    requestDraw: "Ask for the draw again",
    refundUnstarted: "Take collateral back",
  } as const;

  async function act(fn: keyof typeof LABELS, need = 0n, bidAmount?: bigint) {
    if (need > 0n && balance < need) return;
    const approve = need > 0n && allowance < need;
    const steps = [...(approve ? ["Approve OrbitCoin for this circle"] : []), `Confirm in your wallet: ${LABELS[fn]}`, "Sent to Base Sepolia", "Confirmed and recorded"];
    let index = 0;
    const show = (failed = false) => setTracker({ title: "Latest action", steps, index, failed });
    show();
    if (approve) {
      const ok = await send({ address: c!.token, abi: erc20Abi, functionName: "approve", args: [address, need] });
      if (!ok) return show(true);
      index += 1;
      show();
    }
    const ok = await send(
      fn === "bid"
        ? { address, abi: orbitCircleAbi, functionName: "bid", args: [bidAmount!] }
        : { address, abi: orbitCircleAbi, functionName: fn },
    );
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
      Not enough OrbitCoin in your wallet. Mint some with <code>./scripts/mint.sh {account} 1000</code>, then come back.
    </p>
  );

  const periodEnd = c.startTime + c.currentRound * c.roundDuration;
  const fixedOrder = c.orderMode === 0;
  const auction = c.orderMode === 2;
  const pot = c.contribution * BigInt(c.memberCount);
  const recipientNow = running ? c.recipients[c.currentRound - 1] : undefined;
  const lastResult = c.rounds[c.rounds.length - 1];
  const covered = (events.data ?? [])
    .filter((e) => e.eventName === "Defaulted" && Number(e.args?.round) === c.settledRounds)
    .map((e) => e.args!.member as Address);
  const late = !!me && me.dueRound > 0 && now >= c.startTime + me.dueRound * c.roundDuration;
  const bidAmount = /^\d+(\.\d{1,2})?$/.test(bidText) ? BigInt(Math.round(Number(bidText) * 100)) * 10_000n : 0n;
  const bidOpen = auction && !filling && !finished && c.currentRound >= nextToClose && now < c.startTime + nextToClose * c.roundDuration;
  const canBid = bidOpen && !!me && me.position === 0 && me.defaults === 0;
  const bidValid = bidAmount > (c.topBid?.discount ?? 0n) && bidAmount <= pot / 2n;

  const turn = !me
    ? ""
    : me.position === 0
      ? auction
        ? "You have not received a pot yet. Bid to get it early, or wait and share the others' bids."
        : "Your turn is decided by the draw."
      : me.position === c.currentRound
        ? "This round is yours: you receive the pot."
        : me.position < c.currentRound
          ? `You received your pot in round ${me.position}. Keep paying so the others get theirs.`
          : `You receive the pot in round ${me.position}, in ${me.position - c.currentRound} round(s).`;

  return (
    <>
      <div className="grid">
        <div>
          <div className="card">
            <h2>Your circle</h2>
            <OrbitRing
              memberCount={c.memberCount}
              members={c.members}
              paidThisRound={c.paidThisRound}
              currentRound={c.currentRound}
              settledRounds={c.settledRounds}
              recipient={recipientNow}
              lastWinner={lastResult && !lastResult.forfeited ? lastResult.recipient : undefined}
              covered={covered}
              me={account}
            />
            <div className="row"><span>Each person pays</span><b>{formatUsd(c.contribution)} per round</b></div>
            <div className="row"><span>The pot each round</span><b>{formatUsd(pot)}</b></div>
            <div className="row"><span>Payout order</span><b>{MODE_LABEL[c.orderMode]}</b></div>
            <div className="row"><span>Round length</span><b>{duration(c.roundDuration)}</b></div>
            <div className="row"><span>Grace period for late payments</span><b>{c.gracePeriod ? duration(c.gracePeriod) : "none"}</b></div>
            <div className="row"><span>Held back from people who missed</span><b>{formatUsd(c.reserve)}</b></div>
            <p className="note">Your OrbitCoin: {formatUsd(balance)}</p>
          </div>

          {filling && !me && !full && now <= c.createdAt + JOIN_WINDOW && (
            <div className="card">
              <h2>Join this circle</h2>
              <p>
                {fixedOrder
                  ? `You would be person ${c.members.length + 1} of ${c.memberCount}, so you win round ${c.members.length + 1}.`
                  : auction
                    ? "Each round, whoever bids the biggest discount receives the pot."
                    : "The payout order is drawn at random once the circle is full."}{" "}
                You lock a safety deposit of {formatUsd(joinNeed)} and get back what is left at the end.
              </p>
              {short(joinNeed) && faucet}
              <button onClick={() => act("join", joinNeed)} disabled={busy || short(joinNeed)}>Join and lock {formatUsd(joinNeed)}</button>
            </div>
          )}

          {filling && !me && now > c.createdAt + JOIN_WINDOW && (
            <div className="card">
              <h2>Joining has closed</h2>
              <p>This circle did not start within 30 days. Members can take their deposits back.</p>
            </div>
          )}

          {filling && me && (
            <div className="card">
              <h2>You are in</h2>
              {full ? (
                <>
                  <p>Everyone has joined. Waiting for Chainlink to draw the payout order; this usually takes a minute or two.</p>
                  <button className="secondary" onClick={() => act("requestDraw")} disabled={busy}>Still waiting after an hour? Ask again</button>
                </>
              ) : (
                <>
                  <p>You are person {me.seat}. Waiting for {c.memberCount - c.members.length} more.</p>
                  <Link className="btn secondary" href={`/circle/${address}/invite`}>Invite people</Link>
                </>
              )}
              {now > c.createdAt + JOIN_WINDOW && me.collateral > 0n && (
                <button onClick={() => act("refundUnstarted")} disabled={busy}>The circle never started: take my deposit back</button>
              )}
            </div>
          )}

          {!filling && !finished && me && (running || me.dueRound > 0) && (
            <div className="card">
              <h2>Your payment for round {me.dueRound || c.currentRound}</h2>
              <p>{turn}</p>
              {me.dueRound === 0 ? (
                <p><b>✓ You paid this round.</b></p>
              ) : (
                <>
                  {late && <p role="alert" className="field-error">The deadline has passed. Pay now and it counts as late; wait and it counts as missed.</p>}
                  {short(c.contribution) && faucet}
                  <button onClick={() => act("contribute", c.contribution)} disabled={busy || short(c.contribution)}>Pay {formatUsd(c.contribution)}</button>
                </>
              )}
              <p className="note">Missing a payment uses your deposit and loses your own payout.</p>
            </div>
          )}

          {bidOpen && (
            <div className="card">
              <h2>Auction for round {nextToClose}</h2>
              <p>
                {c.topBid
                  ? `Highest bid: ${formatUsd(c.topBid.discount)} by ${who(c.topBid.bidder, account)}.`
                  : "No bids yet. With no bids, the pot goes to the first person still waiting."}
              </p>
              {canBid && (
                <>
                  <label htmlFor="bid">Take the pot for this much less ($, up to {formatUsd(pot / 2n)})</label>
                  <input id="bid" inputMode="decimal" value={bidText} onChange={(e) => setBidText(e.target.value)} />
                  <button disabled={busy || !bidValid} onClick={() => act("bid", 0n, bidAmount)}>Place bid</button>
                </>
              )}
            </div>
          )}

          {canSettle && (
            <div className="card">
              <h2>Round {nextToClose} has ended</h2>
              <p>Chainlink Automation closes it when set up, and anyone can. The circle pays the winner and covers a missed payment from that person&apos;s deposit.</p>
              <button onClick={() => act("settleRound")} disabled={busy}>Close round {nextToClose}</button>
            </div>
          )}

          {finished && me && !me.claimed && (
            <div className="card">
              <h2>The circle is complete</h2>
              <p>Collect your leftover deposit and anything you earned, and record that you completed the circle.</p>
              <button onClick={() => act("claimCollateral")} disabled={busy}>Collect and finish</button>
            </div>
          )}

          {finished && me?.claimed && (
            <div className="card">
              <h2>🏅 Circle completed</h2>
              <p><Link href="/record">See it on your record</Link></p>
            </div>
          )}

          <TxTracker tracker={tracker} state={state} />
        </div>

        <div>
          <div className="card">
            {running ? (
              <>
                <h2>Round {c.currentRound} of {c.memberCount}</h2>
                <p className="note" style={{ textAlign: "left" }}>{now < periodEnd ? "Time left to pay on time" : "Time is up, waiting for the round to be closed"}</p>
                {now < periodEnd ? <Countdown to={periodEnd} skew={skew + c.timeSkipped} /> : <span className="countdown">0m 00s</span>}
                <p className="note" style={{ textAlign: "left" }}>Round ends {date(periodEnd)}</p>
              </>
            ) : filling ? (
              <>
                <h2>Waiting for people</h2>
                <p>{c.members.length} of {c.memberCount} have joined. The first round starts {c.orderMode === 1 ? "after the random draw" : "the moment the circle is full"}.</p>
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
              const recipient = result?.recipient ?? c.recipients[i];
              return (
                <div className="row" key={r}>
                  <span>Round {r}{recipient ? `: ${who(recipient, account)}` : ""}</span>
                  <span>
                    {result
                      ? describeRound(result.recipient, result.paidOut, result.shortfall, result.forfeited, r, account, result.discount).replace(/^.*?(received|missed)/, "$1")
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
          <h3>Your last action</h3>
          {state.receipt ? (
            <>
              <p>{EXPLAIN[state.receipt.fn] ?? "A call to the contract."}</p>
              <div className="row"><span>Function</span><code>{state.receipt.fn}()</code></div>
              <div className="row"><span>Contract</span><a href={`${EXPLORER}/address/${state.receipt.contract}`} target="_blank" rel="noreferrer">{shortAddress(state.receipt.contract)}</a></div>
              <div className="row"><span>Events emitted</span><code>{state.receipt.events.join(", ") || "none"}</code></div>
              <div className="row"><span>Transaction</span><a href={`${EXPLORER}/tx/${state.hash}`} target="_blank" rel="noreferrer">{shortAddress(state.hash!)}</a></div>
              <div className="row"><span>Gas used</span><b>{state.receipt.gasUsed.toLocaleString()}</b></div>
            </>
          ) : (
            <p className="note">Do something above and the function, events, transaction and gas show up here.</p>
          )}
          <h3>This circle</h3>
          <div className="row"><span>Circle contract</span><a href={`${EXPLORER}/address/${address}`} target="_blank" rel="noreferrer">{shortAddress(address)}</a></div>
          <div className="row"><span>Safety deposit setting</span><b>{c.collateralBps / 100}% of the worst case</b></div>
          {me && <div className="row"><span>Your deposit locked</span><b>{formatUsd(me.collateral)}</b></div>}
          {me && me.earnings > 0n && <div className="row"><span>Earned from others&apos; bids</span><b>{formatUsd(me.earnings)}</b></div>}
          {me && <div className="row"><span>Your record here</span><b>{me.onTime} on time, {me.late} late, {me.defaults} missed</b></div>}
          {c.members.map((m, i) => (
            <div className="row" key={m}><span>Person {i + 1}: {who(m, account)}</span><a href={`${EXPLORER}/address/${m}`} target="_blank" rel="noreferrer">{shortAddress(m)}</a></div>
          ))}
          <p className="note">The pot is held by this contract on the Base Sepolia test network. Unaudited testnet draft.</p>
        </div>
      )}
    </>
  );
}
