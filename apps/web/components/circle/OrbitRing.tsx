"use client";
import { motion, useReducedMotion } from "framer-motion";
import type { Address } from "viem";
import { who } from "@/lib/feed";

type Props = {
  memberCount: number;
  members: Address[]; // by seat
  paidThisRound: boolean[];
  currentRound: number; // 0 = not started, > memberCount = finished
  settledRounds: number;
  recipient?: Address; // this round's winner, if decided
  lastWinner?: Address; // who the last closed round paid
  covered: Address[]; // members whose deposit covered the last closed round
  me?: string;
};

const same = (a?: string, b?: string) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

/**
 * Ring of members around the pot. Coins travel from each payer into the pot, the pot travels to the
 * winner when a round closes, the current winner glows, and a shield marks a deposit stepping in.
 */
export default function OrbitRing({ memberCount, members, paidThisRound, currentRound, settledRounds, recipient, lastWinner, covered, me }: Props) {
  const still = useReducedMotion();
  const size = 300;
  const c = size / 2;
  const r = 112;
  const running = currentRound >= 1 && currentRound <= memberCount;
  const paidCount = paidThisRound.filter(Boolean).length;
  const summary = running
    ? `Round ${currentRound} of ${memberCount}. ${paidCount} of ${members.length} members have paid.`
    : currentRound === 0
      ? `Waiting for members: ${members.length} of ${memberCount} have joined.`
      : "All rounds are finished.";

  const at = (i: number) => {
    const angle = (i / memberCount) * 2 * Math.PI - Math.PI / 2;
    return { x: c + r * Math.cos(angle), y: c + r * Math.sin(angle) };
  };
  const winnerSeat = members.findIndex((m) => same(m, lastWinner));

  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={summary} style={{ width: "100%", maxWidth: 320, display: "block", margin: "0 auto" }}>
      <circle cx={c} cy={c} r={r} fill="none" stroke="var(--line)" strokeWidth="2" />
      <text x={c} y={c - 4} textAnchor="middle" fill="var(--text)" fontSize="22" fontFamily="var(--heading), sans-serif">
        {running ? `Round ${currentRound}` : currentRound === 0 ? "Filling" : "Done"}
      </text>
      <text x={c} y={c + 18} textAnchor="middle" fill="var(--text)" fontSize="13" opacity="0.7">
        {running ? `${paidCount}/${members.length} paid` : `${settledRounds}/${memberCount} settled`}
      </text>

      {Array.from({ length: memberCount }, (_, i) => {
        const { x, y } = at(i);
        const joined = i < members.length;
        const wins = running && same(members[i], recipient);
        const paid = joined && Boolean(paidThisRound[i]);
        const shielded = joined && covered.some((a) => same(a, members[i]));
        const label = joined
          ? `${who(members[i], me)}${paid ? ", paid" : ""}${wins ? ", receives this round" : ""}${shielded ? ", deposit covered a missed payment" : ""}`
          : `Seat ${i + 1}, open`;
        return (
          <g key={i}>
            <title>{label}</title>
            {paid && !still && (
              <motion.circle
                r={6}
                fill="var(--highlight)"
                initial={{ cx: x, cy: y, opacity: 0 }}
                animate={{ cx: [x, c], cy: [y, c], opacity: [1, 0] }}
                transition={{ duration: 1.4, delay: (i % 6) * 0.25, repeat: Infinity, repeatDelay: 2.4, ease: "easeIn" }}
              />
            )}
            <motion.circle
              cx={x}
              cy={y}
              r={17}
              fill={paid ? "var(--accent)" : joined ? "var(--surface)" : "none"}
              stroke={wins ? "var(--highlight)" : joined ? "var(--primary)" : "var(--line)"}
              strokeWidth={wins ? 5 : 2}
              strokeDasharray={joined ? undefined : "3 3"}
              initial={false}
              animate={wins && !still ? { strokeOpacity: [1, 0.35, 1] } : { strokeOpacity: 1 }}
              transition={wins && !still ? { duration: 1.8, repeat: Infinity } : { duration: 0 }}
            />
            <text x={x} y={y + 5} textAnchor="middle" fontSize="14" fontWeight="700" fill={paid ? "var(--on-primary)" : "var(--text)"}>
              {paid ? "✓" : i + 1}
            </text>
            {shielded && (
              <motion.text
                x={x + 15}
                y={y - 10}
                textAnchor="middle"
                fontSize="18"
                initial={still ? false : { scale: 2.4, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.6 }}
              >
                🛡️
              </motion.text>
            )}
          </g>
        );
      })}

      {/* keyed by round, so the pot travels once each time a round closes */}
      {winnerSeat >= 0 && !still && (
        <motion.circle
          key={settledRounds}
          r={13}
          fill="var(--highlight)"
          initial={{ cx: c, cy: c, opacity: 1 }}
          animate={{ cx: at(winnerSeat).x, cy: at(winnerSeat).y, opacity: [1, 1, 0] }}
          transition={{ duration: 1.8, ease: "easeInOut" }}
        />
      )}
    </svg>
  );
}
