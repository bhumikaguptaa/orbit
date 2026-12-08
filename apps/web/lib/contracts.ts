import { deployment } from "@orbit/shared";
import type { Address } from "viem";

// Base Sepolia (testnet). Addresses come from packages/shared; env vars can override them for local chains.
const ZERO = "0x0000000000000000000000000000000000000000";

export const FACTORY_ADDRESS = (process.env.NEXT_PUBLIC_CIRCLE_FACTORY_ADDRESS || deployment.factory || ZERO) as Address;
export const VERIFIER_ADDRESS = (process.env.NEXT_PUBLIC_VERIFIER_ADDRESS || deployment.verifier || ZERO) as Address;
// OrbitCoin, the demo's play money. Written by scripts/deploy-coin.sh.
export const TOKEN_ADDRESS = (process.env.NEXT_PUBLIC_TOKEN_ADDRESS || deployment.orbitCoin || ZERO) as Address;
export const DEPLOYED = FACTORY_ADDRESS !== ZERO && TOKEN_ADDRESS !== ZERO;

export const EXPLORER = "https://sepolia.basescan.org";
export const EAS_EXPLORER = "https://base-sepolia.easscan.org";

export const ROUND_LENGTHS = [
  { label: "5 minutes (quick test)", seconds: 300 },
  { label: "1 hour (fast demo)", seconds: 3600 },
  { label: "1 day", seconds: 86_400 },
  { label: "30 days (monthly)", seconds: 2_592_000 },
] as const;

export const GRACE_PERIODS = [
  { label: "No grace period", fraction: 0 },
  { label: "A quarter of a round", fraction: 0.25 },
  { label: "Half a round", fraction: 0.5 },
] as const;
