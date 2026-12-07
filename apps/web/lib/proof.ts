export const PROOF_LEVELS = [1, 3, 6, 12, 24, 36] as const;

/** "N+ on-time payments, 0 defaults" check used by the verifier. */
export function meetsProof(onTime: number, defaults: number, min: number) {
  return defaults === 0 && onTime >= min;
}

export function parseMin(text: string | null | undefined): number {
  const n = Number(text);
  return Number.isInteger(n) && n >= 1 && n <= 1000 ? n : 1;
}
