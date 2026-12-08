const UNIT = 1_000_000n; // OrbitCoin has 6 decimals

export function dollarsToUnits(dollars: number): bigint {
  return BigInt(Math.trunc(dollars)) * UNIT;
}

/** 900000000n -> "$900", 12500000n -> "$12.50" */
export function formatUsd(units: bigint): string {
  const whole = units / UNIT;
  const cents = (units % UNIT) / 10_000n;
  const w = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return cents === 0n ? `$${w}` : `$${w}.${cents.toString().padStart(2, "0")}`;
}
