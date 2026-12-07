import { formatEther } from "viem";
import { EXPLORER } from "@/lib/contracts";
import { statusText, type SendState } from "@/lib/useSend";

export type Tracker = { title: string; steps: string[]; index: number; failed: boolean };

/** Step-by-step view of a transaction: what is happening now, what is done, what failed. */
export default function TxTracker({ tracker, state }: { tracker: Tracker | null; state: SendState }) {
  if (!tracker) return null;
  const finished = !tracker.failed && tracker.index >= tracker.steps.length;
  return (
    <div className="card" role="status" aria-live="polite">
      <h2>{tracker.title}</h2>
      <ol className="steps">
        {tracker.steps.map((label, i) => {
          const done = i < tracker.index || finished;
          const active = i === tracker.index && !tracker.failed && !finished;
          const failed = i === tracker.index && tracker.failed;
          return (
            <li key={label} className={done ? "done" : active ? "active" : failed ? "failed" : ""}>
              <span className="dot" aria-hidden="true">{done ? "✓" : failed ? "!" : i + 1}</span>
              <span>
                {label}
                {active && statusText(state) ? <span className="note" style={{ display: "block", textAlign: "left" }}>{statusText(state)}</span> : null}
                {failed && state.message ? <span className="field-error" style={{ display: "block" }}>{state.message}</span> : null}
              </span>
            </li>
          );
        })}
      </ol>
      {state.receipt && (
        <p className="note" style={{ textAlign: "left" }}>
          Confirmed in block #{state.receipt.block.toString()}. Network fee: {Number(formatEther(state.receipt.fee)).toFixed(8)} test ETH.
        </p>
      )}
      {state.hash && (
        <p className="note"><a href={`${EXPLORER}/tx/${state.hash}`} target="_blank" rel="noreferrer">View the last transaction</a></p>
      )}
    </div>
  );
}
