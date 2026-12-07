"use client";
import { useState } from "react";
import { usePublicClient, useWriteContract } from "wagmi";

export type SendState = { status: "idle" | "wallet" | "confirming" | "done" | "error"; message?: string; hash?: `0x${string}` };

function friendly(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  if (/reject|denied|cancel/i.test(msg)) return "You cancelled in your wallet. Nothing was charged.";
  const m = msg.match(/reverted with the following reason:\s*(.+)/i);
  if (m) return `The circle refused this: ${m[1].split("\n")[0]}`;
  return "That did not go through. Nothing was charged. Try again.";
}

/** Sends a contract write, waits for it to confirm, and reports a plain-language state. */
export function useSend() {
  const { mutateAsync } = useWriteContract();
  const client = usePublicClient();
  const [state, setState] = useState<SendState>({ status: "idle" });

  async function send(params: Parameters<typeof mutateAsync>[0]): Promise<`0x${string}` | undefined> {
    try {
      setState({ status: "wallet" });
      const hash = await mutateAsync(params);
      setState({ status: "confirming", hash });
      const receipt = await client?.waitForTransactionReceipt({ hash });
      if (receipt && receipt.status !== "success") throw new Error("reverted with the following reason: transaction failed");
      setState({ status: "done", hash });
      return hash;
    } catch (e) {
      setState({ status: "error", message: friendly(e) });
      return undefined;
    }
  }

  return { state, send, busy: state.status === "wallet" || state.status === "confirming" };
}

export function statusText(s: SendState) {
  if (s.status === "wallet") return "Confirm in your wallet...";
  if (s.status === "confirming") return "Waiting for the network to confirm...";
  if (s.status === "error") return s.message ?? "";
  return "";
}
