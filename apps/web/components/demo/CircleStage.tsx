"use client";
import { animate, motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { moves, type LobbyView, type Move } from "@/lib/lobby";

const SIZE = 420;
const MID = SIZE / 2;
const RADIUS = 140;
const SEATS = 4;

const spot = (seat: number) => {
  const angle = ((seat - 1) / SEATS) * 2 * Math.PI - Math.PI / 2;
  return { x: MID + RADIUS * Math.cos(angle), y: MID + RADIUS * Math.sin(angle) };
};

/** A number that counts up or down to its new value. */
function Amount({ value }: { value: number }) {
  const ref = useRef<SVGTSpanElement>(null);
  const shown = useRef(value);
  const still = useReducedMotion();
  useEffect(() => {
    const controls = animate(shown.current, value, {
      duration: still ? 0 : 1.2,
      onUpdate: (v) => {
        shown.current = v;
        if (ref.current) ref.current.textContent = Math.round(v).toLocaleString("en-US");
      },
    });
    return () => controls.stop();
  }, [value, still]);
  return <tspan ref={ref} />;
}

/** Four figures around the pot. Coins fly whenever money moves between a figure and the pot. */
export default function CircleStage({ view }: { view: LobbyView }) {
  const still = useReducedMotion();
  const [seen, setSeen] = useState(view);
  const [flight, setFlight] = useState<{ id: number; moves: Move[] }>({ id: 0, moves: [] });
  if (view !== seen) {
    setSeen(view);
    const moved = moves(seen, view);
    if (moved.length) setFlight({ id: flight.id + 1, moves: moved });
  }
  const started = view.status === "active" || view.status === "completed";
  const joined = view.seats.filter(Boolean).length;

  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`${joined} of ${SEATS} people. The pot holds ${view.pot} ORB.`} className="stage">
      <circle cx={MID} cy={MID} r={RADIUS} fill="none" stroke="var(--line)" strokeWidth="2" />

      <motion.g key={`pot-${flight.id}`} initial={still || !flight.id ? false : { scale: 1.15 }} animate={{ scale: 1 }} transition={{ duration: 0.8 }}>
        <circle cx={MID} cy={MID} r="52" fill="var(--surface)" stroke="var(--highlight)" strokeWidth="3" />
        <text x={MID} y={MID - 8} textAnchor="middle" fontSize="13" fill="var(--text)" opacity="0.7">Pot</text>
        <text x={MID} y={MID + 16} textAnchor="middle" fontSize="22" fontWeight="700" fill="var(--text)"><Amount value={view.pot} /></text>
      </motion.g>

      {view.seats.map((p, i) => {
        const { x, y } = spot(i + 1);
        const next = !!p && view.status === "active" && p.address === view.receiver;
        const won = !!p && view.lastPayout?.address === p.address;
        const colour = !p ? "var(--line)" : next ? "var(--highlight)" : p.paid ? "var(--accent)" : "var(--primary)";
        return (
          <g key={i}>
            <motion.g
              key={p?.address ?? "empty"}
              initial={still ? false : { scale: 0.4, opacity: 0 }}
              animate={{ scale: 1, opacity: p ? 1 : 0.5 }}
              transition={{ type: "spring", stiffness: 220, damping: 16 }}
              style={{ transformOrigin: `${x}px ${y}px` }}
            >
              <circle cx={x} cy={y} r="30" fill="var(--bg)" stroke={colour} strokeWidth={next || won ? 5 : 2} strokeDasharray={p ? undefined : "4 4"} />
              <circle cx={x} cy={y - 8} r="7" fill={colour} />
              <path d={`M${x - 14} ${y + 16}a14 13 0 0 1 28 0z`} fill={colour} />
            </motion.g>
            <text x={x} y={y + 45} textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--text)">
              {p ? `${p.name}${p.you ? " (you)" : ""}` : "Waiting"}
            </text>
            {p && (
              <text x={x} y={y + 61} textAnchor="middle" fontSize="12" fill="var(--text)" opacity="0.8">
                <Amount value={p.balance} /> ORB
              </text>
            )}
            {p && started && next && <text x={x} y={y - 37} textAnchor="middle" fontSize="11" fill="var(--highlight)">gets the next pot</text>}
          </g>
        );
      })}

      {!still && flight.moves.map((m) => {
        const person = spot(m.seat);
        const pot = { x: MID, y: MID };
        const [from, to] = m.to === "pot" ? [person, pot] : [pot, person];
        return (
          <motion.g
            key={`${flight.id}-${m.seat}`}
            initial={{ x: from.x, y: from.y, opacity: 1 }}
            animate={{ x: to.x, y: to.y, opacity: [1, 1, 0] }}
            transition={{ duration: 1.8, ease: "easeInOut" }}
          >
            <circle r="17" fill="var(--highlight)" />
            <text y="4" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--on-primary)">{m.amount}</text>
          </motion.g>
        );
      })}
    </svg>
  );
}
