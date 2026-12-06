"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { collateral, saveCircle, type Circle } from "@/lib/circle";

// Sample circle shown for any code in the demo. A contract read replaces this later.
const sample: Circle = { name: "Patel Family Circle", amount: 100, members: 10, position: 7, order: "Fixed order", collateralBps: 10000, code: "DEMO" };

export default function Join() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const valid = code.trim() !== "";

  function submit() {
    saveCircle({ ...sample, code: code.trim().toUpperCase() });
    router.push("/dashboard");
  }

  return (
    <>
      <div className="card">
        <h2>Join a circle</h2>
        <label htmlFor="code">Invite code</label>
        <input id="code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Any code works in the demo" />
      </div>
      {valid && (
        <div className="card">
          <h2>Review the rules</h2>
          <div className="row"><span>You pay monthly</span><b>${sample.amount}</b></div>
          <div className="row"><span>Pot each month</span><b>${sample.amount * sample.members}</b></div>
          <div className="row"><span>Your payout month (assigned)</span><b>{sample.position} of {sample.members}</b></div>
          <div className="row"><span>Your collateral</span><b>${collateral(sample)}</b></div>
          <p>Collateral equals what you still owe after your payout. Missed payments come out of it.</p>
        </div>
      )}
      <button onClick={submit} disabled={!valid}>Join and post collateral</button>
    </>
  );
}
