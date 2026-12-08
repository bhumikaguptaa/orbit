"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api, API_URL } from "@/lib/api";
import { guestStory, type Person } from "@/lib/lobby";
import { useMounted } from "@/lib/useMounted";
import Activity from "./Activity";
import CircleStage from "./CircleStage";
import { useLobby } from "./useLobby";

/** One id per browser tab. It survives a reload and disappears with the tab. */
function tabId() {
  let id = sessionStorage.getItem("orbit-tab");
  if (!id) {
    id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
    sessionStorage.setItem("orbit-tab", id);
  }
  return id;
}

export default function GuestView({ slug }: { slug: string }) {
  return useMounted() ? <Inner slug={slug} /> : <p>Loading...</p>;
}

function Inner({ slug }: { slug: string }) {
  const [session] = useState(tabId);
  const flag = `orbit-assigned-${slug}`;
  const [wanted, setWanted] = useState(() => sessionStorage.getItem(flag) === "1");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lobby = useLobby(slug, session);
  const view = lobby.data;
  const you = view?.seats.find((p): p is Person => !!p?.you);

  const assign = useCallback(async () => {
    const result = await api<{ status: "assigned" | "full" }>(`/lobbies/${encodeURIComponent(slug)}/assign`, { body: { session_id: session } });
    if (result.status === "assigned") sessionStorage.setItem(flag, "1");
    return result.status;
  }, [slug, session, flag]);

  async function press() {
    setBusy(true);
    setError("");
    try {
      if ((await assign()) === "assigned") setWanted(true);
      else setError("No place or free demo user right now. Try again in a moment.");
      await lobby.refetch();
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  }

  // While this tab is open, say so. When it closes, give the user back.
  useEffect(() => {
    if (!wanted) return;
    const beat = async () => {
      try {
        const { assigned } = await api<{ assigned: boolean }>(`/sessions/${session}/heartbeat`, { post: true });
        if (!assigned) await assign(); // reloaded, or the phone slept too long
      } catch {
        // Try again at the next beat.
      }
    };
    const leave = () => navigator.sendBeacon(`${API_URL}/sessions/${session}/release`);
    const wake = () => {
      if (document.visibilityState === "visible") void beat();
    };
    void beat();
    const timer = setInterval(beat, 15_000);
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", wake);
    document.addEventListener("visibilitychange", wake);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [wanted, session, assign]);

  if (lobby.error?.status === 404) {
    return (
      <div className="card narrow">
        <h2>No circle has that slug</h2>
        <Link className="btn" href="/join">Try again</Link>
      </div>
    );
  }
  if (!view) return <p>{lobby.error?.message ?? "Loading circle..."}</p>;

  const taken = view.seats.filter(Boolean).length;
  if (!you && (view.status !== "open" || taken >= 5)) {
    return (
      <div className="card narrow">
        <h2>This circle is full</h2>
        <p className="slug">{view.slug}</p>
        <p>
          {view.status === "open"
            ? "Five people are already in. If one leaves before the start, a place opens up."
            : view.status === "closed"
              ? "The host has ended this circle."
              : "It has already started, so nobody else can join."}
        </p>
        <Link className="btn secondary" href="/join">Try another slug</Link>
      </div>
    );
  }

  return (
    <div className="narrow">
      <div className="card">
        <p className="note">Circle {view.slug}</p>
        {you ? (
          <>
            <h2>You are {you.name}</h2>
            <p className="balance">{you.balance.toLocaleString("en-US")} ORB</p>
            <p role="status">{guestStory(view, you)}</p>
          </>
        ) : (
          <>
            <h2>Join this circle</h2>
            <p>You will be given a demo user with test money. Each month everyone pays {view.amount} ORB and one person takes the pot.</p>
            <button onClick={press} disabled={busy}>Assign me a user</button>
          </>
        )}
        {error && <p role="alert" className="field-error">{error}</p>}
      </div>
      <div className="card"><CircleStage view={view} /></div>
      <Activity items={view.activity} />
    </div>
  );
}
