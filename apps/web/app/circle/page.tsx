"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function Circle() {
  const router = useRouter();
  const [mode, setMode] = useState<"create" | "join">("create");
  const [name, setName] = useState("Patel Family Circle");
  const [amount, setAmount] = useState(100);
  const [members, setMembers] = useState(10);
  const [position, setPosition] = useState(7);
  const [order, setOrder] = useState("Fixed order");
  const [code, setCode] = useState("");

  const joining = mode === "join";
  const circle = joining
    ? { name: "Patel Family Circle", amount: 100, members: 10, position: 7, order: "Fixed order" }
    : { name, amount, members, position: Math.min(position, members), order };
  const collateral = circle.amount * (circle.members - circle.position);
  const valid = joining ? code.trim() !== "" : name.trim() !== "" && amount > 0 && members >= 4 && position >= 1;

  function submit() {
    localStorage.setItem("circle", JSON.stringify(circle));
    localStorage.removeItem("paid");
    router.push("/dashboard");
  }

  return (
    <>
      <button className="secondary" onClick={() => setMode(joining ? "create" : "join")}>
        {joining ? "Create a circle instead" : "Have an invite? Join a circle"}
      </button>
      <div className="card">
        <h2>{joining ? "Join a circle" : "Create a circle"}</h2>
        {joining ? (
          <>
            <label>Invite code</label>
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Any code works in the demo" />
          </>
        ) : (
          <>
            <label>Circle name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} />
            <label>Monthly amount ($)</label>
            <input type="number" value={amount} onChange={(e) => setAmount(Number(e.target.value))} />
            <label>Members (4 to 20)</label>
            <input type="number" min="4" max="20" value={members} onChange={(e) => setMembers(Math.min(20, Number(e.target.value)))} />
            <label>Payout order</label>
            <select value={order} onChange={(e) => setOrder(e.target.value)}>
              <option>Fixed order</option>
              <option>Random draw</option>
              <option>Auction</option>
            </select>
            <label>Your payout month (sample)</label>
            <input type="number" min="1" max={members} value={position} onChange={(e) => setPosition(Number(e.target.value))} />
          </>
        )}
      </div>
      {valid && (
        <div className="card">
          <h2>Review the rules</h2>
          <div className="row"><span>You pay monthly</span><b>${circle.amount}</b></div>
          <div className="row"><span>Pot each month</span><b>${circle.amount * circle.members}</b></div>
          <div className="row"><span>Your payout month</span><b>{circle.position} of {circle.members}</b></div>
          <div className="row"><span>Your collateral</span><b>${collateral}</b></div>
          <p>Collateral equals what you still owe after your payout. Missed payments come out of it.</p>
        </div>
      )}
      <button onClick={submit} disabled={!valid}>
        {joining ? "Join and post collateral" : "Lock rules and post collateral"}
      </button>
    </>
  );
}