"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { parseEventLogs } from "viem";
import { usePublicClient } from "wagmi";
import RequireWallet from "@/components/RequireWallet";
import TxNote from "@/components/TxNote";
import { orbitCircleFactoryAbi } from "@/lib/abi/OrbitCircleFactory";
import { FACTORY_ADDRESS, ROUND_LENGTHS, USDC_ADDRESS } from "@/lib/contracts";
import { dollarsToUnits, formatUsd } from "@/lib/money";
import { MAX_MEMBERS, MIN_MEMBERS, clamp, collateralFor } from "@/lib/rules";
import { useSend } from "@/lib/useSend";

export default function Create() {
  const router = useRouter();
  const client = usePublicClient();
  const { state, send, busy } = useSend();
  const [amount, setAmount] = useState(100);
  const [members, setMembers] = useState(10);
  const [bps, setBps] = useState(10_000);
  const [seconds, setSeconds] = useState<number>(ROUND_LENGTHS[1].seconds);

  const contribution = dollarsToUnits(amount);
  const valid = amount > 0;
  const mid = Math.ceil(members / 2);

  async function submit() {
    const hash = await send({
      address: FACTORY_ADDRESS,
      abi: orbitCircleFactoryAbi,
      functionName: "createCircle",
      args: [USDC_ADDRESS, contribution, BigInt(members), BigInt(bps), BigInt(seconds)],
    });
    if (!hash || !client) return;
    const receipt = await client.getTransactionReceipt({ hash });
    const [created] = parseEventLogs({ abi: orbitCircleFactoryAbi, logs: receipt.logs, eventName: "CircleCreated" });
    if (created) router.push(`/circle/${created.args.circle}/invite`);
  }

  return (
    <RequireWallet>
      <div className="card">
        <h2>Create a circle</h2>
        <label htmlFor="amount">Contribution per round ($)</label>
        <input id="amount" type="number" min={1} step={1} value={amount} onChange={(e) => setAmount(clamp(Number(e.target.value), 1, 100000))} />
        <label htmlFor="members">Members ({MIN_MEMBERS} to {MAX_MEMBERS})</label>
        <input id="members" type="number" min={MIN_MEMBERS} max={MAX_MEMBERS} value={members} onChange={(e) => setMembers(clamp(Number(e.target.value), MIN_MEMBERS, MAX_MEMBERS))} />
        <label htmlFor="length">Round length</label>
        <select id="length" value={seconds} onChange={(e) => setSeconds(Number(e.target.value))}>
          {ROUND_LENGTHS.map((r) => <option key={r.seconds} value={r.seconds}>{r.label}</option>)}
        </select>
        <label htmlFor="bps">Collateral (% of the worst case)</label>
        <input id="bps" type="number" min={0} max={100} value={bps / 100} onChange={(e) => setBps(clamp(Number(e.target.value), 0, 100) * 100)} />
        <p className="note">Payout order: fixed (the order people join). Random draw and auction come later.</p>
      </div>
      {valid && (
        <div className="card">
          <h2>Review the rules</h2>
          <div className="row"><span>Each member pays per round</span><b>{formatUsd(contribution)}</b></div>
          <div className="row"><span>Pot each round</span><b>{formatUsd(contribution * BigInt(members))}</b></div>
          <div className="row"><span>Collateral, first and last position</span><b>{formatUsd(collateralFor(contribution, members, 1, bps))}</b></div>
          <div className="row"><span>Collateral, middle position</span><b>{formatUsd(collateralFor(contribution, members, mid, bps))}</b></div>
          <p>Collateral covers skipping before your turn or leaving after it. Anyone who misses a payment forfeits their payout. Unaudited testnet draft.</p>
        </div>
      )}
      <button onClick={submit} disabled={!valid || busy}>Create circle</button>
      <TxNote state={state} />
    </RequireWallet>
  );
}
