import type { LobbyView } from "@/lib/lobby";

const MARK = { waiting: "…", done: "✓", failed: "✕" } as const;
const CLASS = { waiting: "active", done: "done", failed: "failed" } as const;

/** Each transaction as waiting, done or failed, newest first. */
export default function Activity({ items }: { items: LobbyView["activity"] }) {
  if (!items.length) return null;
  return (
    <div className="card">
      <h2>What is happening</h2>
      <ul className="steps" aria-live="polite">
        {[...items].reverse().map((a, i) => (
          <li key={items.length - i} className={CLASS[a.state]}>
            <span className="dot" aria-hidden="true">{MARK[a.state]}</span>
            <span>{a.text} <span className="note">({a.state})</span></span>
          </li>
        ))}
      </ul>
    </div>
  );
}
