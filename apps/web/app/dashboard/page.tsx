"use client";
import { useState, useSyncExternalStore } from "react";
import Link from "next/link";

const names = ["Asha", "Luis", "Wanjiru", "Min", "Kofi", "Priya", "Diego", "Mei", "Amara", "Ravi",
  "Sofia", "Juma", "Hana", "Carlos", "Nia", "Arjun", "Lucia", "Kwame", "Yuna", "Omar"];

type Circle = { name: string; amount: number; members: number; position: number };
const defaultCircle: Circle = { name: "Patel Family Circle", amount: 100, members: 10, position: 7 };

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

export default function Dashboard() {
  const saved = useSyncExternalStore(subscribe, () => localStorage.getItem("circle"), () => null);
  const circle: Circle = saved ? JSON.parse(saved) : defaultCircle;
  const [paidNow, setPaidNow] = useState(false);
  const storedPaid = useSyncExternalStore(subscribe, () => localStorage.getItem("paid") === "yes", () => false);
  const paid = paidNow || storedPaid;

  function pay() {
    setPaidNow(true);
    localStorage.setItem("paid", "yes");
  }

  const round = 4;
  const list = names.slice(0, circle.members);
  list[circle.position - 1] = "You";

  return (
    <>
      <div className="card">
        <h2>{circle.name}</h2>
        <p>Round {round} of {circle.members}</p>
        <progress value={round} max={circle.members} />
        <p>This month&apos;s ${circle.amount * circle.members} pot goes to <b>{list[round - 1]}</b>.</p>
        <p>Your payout: round {circle.position}. Payment due in 3 days.</p>
        <button onClick={pay} disabled={paid}>
          {paid ? "✓ Paid" : `Pay $${circle.amount}`}
        </button>
      </div>
      <div className="card">
        <h2>Who has paid</h2>
        {list.map((person, i) => {
          const done = person === "You" ? paid : i % 3 !== 2;
          return (
            <div className="row" key={person}>
              <span>{person}</span>
              <span>{done ? "✅ Paid" : "⏳ Pending"}</span>
            </div>
          );
        })}
      </div>
      <Link className="btn secondary" href="/share">Share my payment record</Link>
    </>
  );
}