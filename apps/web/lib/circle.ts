export const ORDERS = ["Fixed order", "Random draw", "Auction"] as const;
export type Order = (typeof ORDERS)[number];

export type Circle = {
  name: string;
  amount: number; // monthly contribution, whole dollars (mock)
  members: number; // 4 to 20
  position: number; // assigned, never user-chosen
  order: Order;
  collateralBps: number; // 0 to 10000
  code: string;
};

export const MIN_MEMBERS = 4;
export const MAX_MEMBERS = 20;

// Matches docs/INTERFACES.md. In production the contract computes this; the UI only displays it.
export function collateral(c: Pick<Circle, "amount" | "members" | "position" | "collateralBps">) {
  return Math.floor((c.amount * (c.members - c.position) * c.collateralBps) / 10000);
}

export function clamp(n: number, lo: number, hi: number) {
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.trunc(n))) : lo;
}

export function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

export function readCircleRaw() {
  return localStorage.getItem("circle");
}

export function saveCircle(c: Circle) {
  localStorage.setItem("circle", JSON.stringify(c));
  localStorage.removeItem("paid");
  window.dispatchEvent(new Event("storage"));
}
