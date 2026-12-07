export const MIN_MEMBERS = 4;
export const MAX_MEMBERS = 20;

/**
 * Mirror of OrbitCircle.collateralFor, used only to preview rules before a circle exists.
 * Fixed order: contribution * max(position - 1, members - position) * bps / 10000.
 * Random or auction (turn unknown when joining): contribution * (members - 1) * bps / 10000.
 */
export function collateralFor(contribution: bigint, members: number, position: number, bps: number, fixedOrder = true): bigint {
  const worst = fixedOrder ? Math.max(position - 1, members - position) : members - 1;
  return (contribution * BigInt(worst) * BigInt(bps)) / 10_000n;
}

export function clamp(n: number, lo: number, hi: number) {
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.trunc(n))) : lo;
}
