import type { Address } from "viem";

// Base Sepolia (testnet). Public addresses, safe to commit; env vars can override them.
export const FACTORY_ADDRESS = (process.env.NEXT_PUBLIC_CIRCLE_FACTORY_ADDRESS ||
  "0xb9FEe8bA5cdAa2eAc32A01c5b6E9e6172e35Ea45") as Address;

// Circle's test USDC on Base Sepolia (6 decimals). Free from Circle's faucet.
export const USDC_ADDRESS = (process.env.NEXT_PUBLIC_USDC_ADDRESS ||
  "0x036CbD53842c5426634e7929541eC2318f3dCF7e") as Address;

// Checks private proofs. Empty until the contracts with the record registry are deployed;
// the app then offers only the public record link.
export const VERIFIER_ADDRESS = (process.env.NEXT_PUBLIC_VERIFIER_ADDRESS || "") as Address | "";

export const EXPLORER = "https://sepolia.basescan.org";

export const ROUND_LENGTHS = [
  { label: "1 hour (fast demo)", seconds: 3600 },
  { label: "1 day", seconds: 86_400 },
  { label: "30 days (monthly)", seconds: 2_592_000 },
] as const;

/** Facts about the factory deployment, shown on /demo. Update together with the address after a redeploy. */
export const DEPLOYMENT = {
  factory: "0xb9FEe8bA5cdAa2eAc32A01c5b6E9e6172e35Ea45",
  tx: "0x77bea2d6d6fa62c42b46e6533c7191a9cd8c04c9bee353d48ed5342016ea3f08",
  sourcify: "https://repo.sourcify.dev/84532/0xb9FEe8bA5cdAa2eAc32A01c5b6E9e6172e35Ea45",
  // False when the deployed copy is older than the source; /demo then shows a warning.
  hasJoinWindowFix: true,
};
