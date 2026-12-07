import { EXPLORER } from "@/lib/contracts";
import { statusText, type SendState } from "@/lib/useSend";

export default function TxNote({ state }: { state: SendState }) {
  const text = statusText(state);
  return (
    <>
      {text && <p role={state.status === "error" ? "alert" : "status"} className="note">{text}</p>}
      {state.status === "done" && state.hash && (
        <p className="note"><a href={`${EXPLORER}/tx/${state.hash}`} target="_blank" rel="noreferrer">View transaction</a></p>
      )}
    </>
  );
}
