import type { Address } from "viem";
import { who } from "@/lib/feed";

type Props = {
  memberCount: number;
  members: Address[];
  paidThisRound: boolean[];
  currentRound: number; // 0 = not started, > memberCount = finished
  settledRounds: number;
  me?: string;
};

/** Ring of members. The recipient this round has a thick gold ring; a check mark means paid. */
export default function OrbitRing({ memberCount, members, paidThisRound, currentRound, settledRounds, me }: Props) {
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
        const angle = (i / memberCount) * 2 * Math.PI - Math.PI / 2;
        const x = c + r * Math.cos(angle);
        const y = c + r * Math.sin(angle);
        const joined = i < members.length;
        const isRecipient = running && i + 1 === currentRound;
        const done = i + 1 <= settledRounds;
        const paid = joined && Boolean(paidThisRound[i]);
        return (
          <g key={i}>
            <title>
              {joined ? `${who(members[i], me)}, position ${i + 1}${paid ? ", paid" : ""}${isRecipient ? ", receives this round" : ""}` : `Position ${i + 1}, open`}
            </title>
            {paid && (
              <circle
                className="coin"
                cx={x}
                cy={y}
                r={5}
                style={{ "--dx": `${c - x}px`, "--dy": `${c - y}px`, animationDelay: `${(i % 6) * 0.4}s` } as React.CSSProperties}
              />
            )}
            <circle
              className={isRecipient ? "recipient-ring" : undefined}
              cx={x}
              cy={y}
              r={17}
              fill={paid ? "var(--accent)" : joined ? "var(--surface)" : "none"}
              stroke={isRecipient ? "var(--highlight)" : joined ? "var(--primary)" : "var(--line)"}
              strokeWidth={isRecipient ? 5 : 2}
              strokeDasharray={joined ? undefined : "3 3"}
              opacity={done ? 0.55 : 1}
            />
            <text x={x} y={y + 5} textAnchor="middle" fontSize="14" fontWeight="700" fill={paid ? "var(--on-primary)" : "var(--text)"}>
              {paid ? "✓" : i + 1}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
