"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

export default function HostCreate() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [amountText, setAmountText] = useState("100");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const amount = /^\d+$/.test(amountText) ? Number(amountText) : 0;
  const valid = amount >= 1 && amount <= 100;

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { slug } = await api<{ slug: string }>("/lobbies", { body: { amount }, password });
      sessionStorage.setItem("orbit-host-password", password);
      router.push(`/host/${slug}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form className="card narrow" onSubmit={create}>
      <h2>Host a demo circle</h2>
      <label htmlFor="password">Host password</label>
      <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
      <label htmlFor="amount">Each person pays per month (ORB)</label>
      <input id="amount" inputMode="numeric" value={amountText} onChange={(e) => setAmountText(e.target.value)} aria-invalid={!valid} />
      {!valid && <p role="alert" className="field-error">Enter a whole number from 1 to 100.</p>}
      <button disabled={!valid || !password || busy}>Create lobby</button>
      {error && <p role="alert" className="field-error">{error}</p>}
      <p className="note">Creating a lobby ends the previous one.</p>
    </form>
  );
}
