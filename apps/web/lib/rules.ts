export const MIN_MEMBERS = 4;
export const MAX_MEMBERS = 20;

/**
 * Mirror of OrbitCircle.collateralFor, used only to preview rules before a circle exists.
 * contribution * max(position - 1, members - position) * bps / 10000. The contract is the source of truth.
 */
export function collateralFor(contribution: bigint, members: number, position: number, bps: number): bigint {
  const before = position - 1;
  const afterTurn = members - position;
  const worst = BigInt(before > afterTurn ? before : afterTurn);
  return (contribution * worst * BigInt(bps)) / 10_000n;
}

export function clamp(n: number, lo: number, hi: number) {
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.trunc(n))) : lo;
}
