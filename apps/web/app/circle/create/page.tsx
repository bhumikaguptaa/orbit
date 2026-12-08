"use client";
import { ORDER_MODE, orbitCircleFactoryAbi } from "@orbit/shared";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { parseEventLogs } from "viem";
import { usePublicClient, useReadContract } from "wagmi";
import RequireWallet from "@/components/RequireWallet";
import TxNote from "@/components/TxNote";
import { FACTORY_ADDRESS, GRACE_PERIODS, ROUND_LENGTHS, TOKEN_ADDRESS } from "@/lib/contracts";
import { dollarsToUnits, formatUsd } from "@/lib/money";
import { MAX_MEMBERS, MIN_MEMBERS, collateralFor } from "@/lib/rules";
import { useSend } from "@/lib/useSend";

// The safety deposit is always the full amount. Lower settings would weaken the guarantee that
// honest members get paid, so the app does not offer them.
const FULL_COLLATERAL_BPS = 10_000;

function wholeNumber(text: string) {
  return /^\d+$/.test(text.trim()) ? Number(text.trim()) : NaN;
}

export default function Create() {
  const router = useRouter();
  const client = usePublicClient();
  const { state, send, busy } = useSend();
  const [amountText, setAmountText] = useState("100");
  const [membersText, setMembersText] = useState("10");
  const [seconds, setSeconds] = useState<number>(ROUND_LENGTHS[2].seconds);
  const [grace, setGrace] = useState<number>(GRACE_PERIODS[0].fraction);
  const [mode, setMode] = useState<number>(ORDER_MODE.fixed);
  const randomizer = useReadContract({ address: FACTORY_ADDRESS, abi: orbitCircleFactoryAbi, functionName: "randomizer" }).data;
  const canDraw = !!randomizer && !/^0x0+$/.test(randomizer);
  const fixedOrder = mode === ORDER_MODE.fixed;

  const amount = wholeNumber(amountText);
  const members = wholeNumber(membersText);
  const amountError = !(amount >= 1 && amount <= 100_000) ? "Enter a whole dollar amount from 1 to 100,000." : "";
  const membersError = !(members >= MIN_MEMBERS && members <= MAX_MEMBERS) ? `Members must be ${MIN_MEMBERS} to ${MAX_MEMBERS}.` : "";
  const valid = !amountError && !membersError;

  const contribution = valid ? dollarsToUnits(amount) : 0n;
  const mid = valid ? Math.ceil(members / 2) : 1;

  async function submit() {
    if (!valid) return;
    const hash = await send({
      address: FACTORY_ADDRESS,
      abi: orbitCircleFactoryAbi,
      functionName: "createCircle",
      args: [
        {
          token: TOKEN_ADDRESS,
          contribution,
          members,
          roundLength: seconds,
          gracePeriod: Math.round(seconds * grace),
          orderMode: mode,
          collateralBps: FULL_COLLATERAL_BPS,
        },
      ],
    });
    if (!hash || !client) return;
    const receipt = await client.getTransactionReceipt({ hash });
    const [created] = parseEventLogs({ abi: orbitCircleFactoryAbi, logs: receipt.logs, eventName: "CircleCreated" });
    if (created) router.push(`/circle/${created.args.circle}/invite`);
  }

  return (
    <RequireWallet>
      <div className="grid">
        <div>
          <div className="card">
            <h2>Create a circle</h2>
            <label htmlFor="amount">Each person pays per round ($)</label>
            <input id="amount" inputMode="numeric" value={amountText} onChange={(e) => setAmountText(e.target.value)} aria-invalid={Boolean(amountError)} aria-describedby="amount-err" />
            {amountError && <p id="amount-err" role="alert" className="field-error">{amountError}</p>}
            <label htmlFor="members">How many people ({MIN_MEMBERS} to {MAX_MEMBERS})</label>
            <input id="members" inputMode="numeric" value={membersText} onChange={(e) => setMembersText(e.target.value)} aria-invalid={Boolean(membersError)} aria-describedby="members-err" />
            {membersError && <p id="members-err" role="alert" className="field-error">{membersError}</p>}
            <label htmlFor="length">How long is each round</label>
            <select id="length" value={seconds} onChange={(e) => setSeconds(Number(e.target.value))}>
              {ROUND_LENGTHS.map((r) => <option key={r.seconds} value={r.seconds}>{r.label}</option>)}
            </select>
            <label htmlFor="grace">Grace period for late payments</label>
            <select id="grace" value={grace} onChange={(e) => setGrace(Number(e.target.value))}>
              {GRACE_PERIODS.map((g) => <option key={g.fraction} value={g.fraction}>{g.label}</option>)}
            </select>
            <label htmlFor="mode">Who gets the pot first</label>
            <select id="mode" value={mode} onChange={(e) => setMode(Number(e.target.value))}>
              <option value={ORDER_MODE.fixed}>Order of joining</option>
              <option value={ORDER_MODE.random} disabled={!canDraw}>Random draw (Chainlink VRF){canDraw ? "" : " - not available here"}</option>
              <option value={ORDER_MODE.auction}>Auction: bid a discount to go early</option>
            </select>
          </div>
        </div>
        <div>
          <div className="card">
            <h2>Review the rules</h2>
            {valid ? (
              <>
                <div className="row"><span>Each person pays per round</span><b>{formatUsd(contribution)}</b></div>
                <div className="row"><span>The winner of each round gets</span><b>{formatUsd(contribution * BigInt(members))}</b></div>
                <div className="row"><span>Rounds</span><b>{members}</b></div>
                <h3>Safety deposit</h3>
                {fixedOrder ? (
                  <p>
                    Everyone locks a deposit when they join, so the group is protected if someone stops paying:{" "}
                    <b>{formatUsd(collateralFor(contribution, members, 1, FULL_COLLATERAL_BPS))}</b> for the first and last spots, down to{" "}
                    <b>{formatUsd(collateralFor(contribution, members, mid, FULL_COLLATERAL_BPS))}</b> in the middle. You get back what is left at the end.
                  </p>
                ) : (
                  <p>
                    Nobody knows their turn when joining, so everyone locks{" "}
                    <b>{formatUsd(collateralFor(contribution, members, 1, FULL_COLLATERAL_BPS, false))}</b>. You get back what is left at the end.
                  </p>
                )}
                <p>Anyone who misses a payment uses up their deposit and loses their own payout. Unaudited testnet draft.</p>
              </>
            ) : (
              <p className="note">Fix the highlighted fields to see the rules.</p>
            )}
          </div>
          <button onClick={submit} disabled={!valid || busy}>Create circle</button>
          <TxNote state={state} />
        </div>
      </div>
    </RequireWallet>
  );
}
