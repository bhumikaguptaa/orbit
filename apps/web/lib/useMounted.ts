"use client";
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** False on the server and during hydration, true afterwards. Keeps server and first browser render identical. */
export function useMounted() {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
