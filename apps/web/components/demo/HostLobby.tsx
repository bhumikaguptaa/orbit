"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { useMounted } from "@/lib/useMounted";
import Activity from "./Activity";
import CircleStage from "./CircleStage";
import { useLobby } from "./useLobby";

export default function HostLobby({ slug }: { slug: string }) {
  const mounted = useMounted();
  const lobby = useLobby(slug);
  const [typed, setTyped] = useState("");
  const [working, setWorking] = useState("");
  const [error, setError] = useState("");

  const stored = mounted ? sessionStorage.getItem("orbit-host-password") ?? "" : "";
  const password = typed || stored;
  const view = lobby.data;

  if (lobby.error?.status === 404) return <div className="card narrow"><h2>No circle has that slug</h2></div>;
  if (!view) return <p>{lobby.error?.message ?? "Loading lobby..."}</p>;

  const path = `/lobbies/${view.slug}`;
  const joined = view.seats.filter(Boolean).length;

  async function run(label: string, task: () => Promise<unknown>) {
    setWorking(label);
    setError("");
    try {
      await task();
      if (typed) sessionStorage.setItem("orbit-host-password", typed);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setWorking("");
      await lobby.refetch();
    }
  }

  const waiting = view.status === "open" || view.status === "starting";
  const paid = view.seats.filter((p) => p?.paid).length;

  return (
    <div className="grid">
      <div>
        <div className="card">
          <p className="note">Join code</p>
          <p className="slug">{view.slug}</p>
          <CircleStage view={view} />
        </div>
      </div>
      <div>
        <div className="card">
          <h2>
            {waiting ? `${joined} of 4 joined` : view.status === "active" ? `Month ${view.month} of ${view.size} done` : view.status === "completed" ? "Circle complete" : "This lobby has ended"}
          </h2>
          <p>{view.amount} ORB per person per month. Payouts follow the order people joined.</p>
          {!stored && view.status !== "closed" && view.status !== "completed" && (
            <>
              <label htmlFor="host-password">Host password</label>
              <input id="host-password" type="password" value={typed} onChange={(e) => setTyped(e.target.value)} />
            </>
          )}
          {waiting && (
            <button onClick={() => run("Creating the circle and joining everyone, about a minute...", () => api(`${path}/start`, { post: true, password }))} disabled={!!working || !password || joined < 4}>
              {joined < 4 ? `Waiting for ${4 - joined} more` : "Start circle"}
            </button>
          )}
          {view.status === "active" && view.month < view.size && (
            <p role="status">{paid} of {joined} have paid month {view.month + 1}.</p>
          )}
          {view.status === "active" && (
            <button onClick={() => run("Paying, then skipping the month...", () => api(`${path}/skip-month`, { post: true, password }))} disabled={!!working || !password}>
              Skip month
            </button>
          )}
          {view.status === "active" && <p className="note">Guests pay with their own button. Skipping the month pays for anyone who has not.</p>}
          {working && <p role="status" className="note">{working}</p>}
          {error && <p role="alert" className="field-error">{error}</p>}
        </div>
        <Activity items={view.activity} />
      </div>
    </div>
  );
}
