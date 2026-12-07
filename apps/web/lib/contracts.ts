import type { Address } from "viem";

// Base Sepolia (testnet). Public addresses, safe to commit; env vars can override them.
export const FACTORY_ADDRESS = (process.env.NEXT_PUBLIC_CIRCLE_FACTORY_ADDRESS ||
  "0x61eb7f6cE0d9C6b68c5aFc01B0396fF932B3eaDf") as Address;

// Circle's test USDC on Base Sepolia (6 decimals). Free from Circle's faucet.
export const USDC_ADDRESS = (process.env.NEXT_PUBLIC_USDC_ADDRESS ||
  "0x036CbD53842c5426634e7929541eC2318f3dCF7e") as Address;

export const EXPLORER = "https://sepolia.basescan.org";

export const ROUND_LENGTHS = [
  { label: "1 hour (fast demo)", seconds: 3600 },
  { label: "1 day", seconds: 86_400 },
  { label: "30 days (monthly)", seconds: 2_592_000 },
] as const;
