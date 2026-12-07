export const PROOF_LEVELS = [1, 3, 6, 12, 24, 36] as const;

export function parseMin(text: string | null | undefined): number {
  const n = Number(text);
  return Number.isInteger(n) && n >= 1 && n <= 1000 ? n : 1;
}
