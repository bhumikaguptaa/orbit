"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ORDERS, MIN_MEMBERS, MAX_MEMBERS, clamp, collateral, saveCircle, type Order } from "@/lib/circle";

export default function Create() {
  const router = useRouter();
  const [name, setName] = useState("Patel Family Circle");
  const [amount, setAmount] = useState(100);
  const [members, setMembers] = useState(10);
  const [order, setOrder] = useState<Order>("Fixed order");
  const [bps, setBps] = useState(10000);

  const valid = name.trim() !== "" && amount > 0;
  // The creator takes position 1 in a fixed order; otherwise it is assigned later.
  const worst = collateral({ amount, members, position: 1, collateralBps: bps });

  function submit() {
    const code = Math.random().toString(36).slice(2, 8).toUpperCase();
    saveCircle({ name: name.trim(), amount, members, position: 1, order, collateralBps: bps, code });
    router.push("/circle/invite");
  }

  return (
    <>
      <div className="card">
        <h2>Create a circle</h2>
        <label htmlFor="name">Circle name</label>
        <input id="name" value={name} onChange={(e) => setName(e.target.value)} />
        <label htmlFor="amount">Monthly amount ($)</label>
        <input id="amount" type="number" min={1} step={1} value={amount} onChange={(e) => setAmount(clamp(Number(e.target.value), 1, 100000))} />
        <label htmlFor="members">Members ({MIN_MEMBERS} to {MAX_MEMBERS})</label>
        <input id="members" type="number" min={MIN_MEMBERS} max={MAX_MEMBERS} value={members} onChange={(e) => setMembers(clamp(Number(e.target.value), MIN_MEMBERS, MAX_MEMBERS))} />
        <label htmlFor="order">Payout order</label>
        <select id="order" value={order} onChange={(e) => setOrder(e.target.value as Order)}>
          {ORDERS.map((o) => <option key={o}>{o}</option>)}
        </select>
        <label htmlFor="bps">Collateral (% of what a member still owes)</label>
        <input id="bps" type="number" min={0} max={100} value={bps / 100} onChange={(e) => setBps(clamp(Number(e.target.value), 0, 100) * 100)} />
      </div>
      {valid && (
        <div className="card">
          <h2>Review the rules</h2>
          <div className="row"><span>Each member pays monthly</span><b>${amount}</b></div>
          <div className="row"><span>Pot each month</span><b>${amount * members}</b></div>
          <div className="row"><span>Highest collateral (first payout)</span><b>${worst}</b></div>
          <p>Payout months are assigned by the circle&apos;s rules, not picked. Collateral covers missed payments.</p>
        </div>
      )}
      <button onClick={submit} disabled={!valid}>Lock rules and continue</button>
    </>
  );
}
