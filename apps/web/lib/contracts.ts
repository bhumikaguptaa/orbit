import type { Address } from "viem";

// Base Sepolia (testnet). Public addresses, safe to commit; env vars can override them.
export const FACTORY_ADDRESS = (process.env.NEXT_PUBLIC_CIRCLE_FACTORY_ADDRESS ||
  "0x490C0Bd385FdBcC771D952B159337C2022b299e4") as Address;

// Circle's test USDC on Base Sepolia (6 decimals). Free from Circle's faucet.
export const USDC_ADDRESS = (process.env.NEXT_PUBLIC_USDC_ADDRESS ||
  "0x036CbD53842c5426634e7929541eC2318f3dCF7e") as Address;

// Checks private proofs (the generated HonkVerifier).
export const VERIFIER_ADDRESS = (process.env.NEXT_PUBLIC_VERIFIER_ADDRESS ||
  "0x3124B5aC2d2a131d2aBc1E108Fa5522D6Cb94fc0") as Address;

export const EXPLORER = "https://sepolia.basescan.org";

export const ROUND_LENGTHS = [
  { label: "1 hour (fast demo)", seconds: 3600 },
  { label: "1 day", seconds: 86_400 },
  { label: "30 days (monthly)", seconds: 2_592_000 },
] as const;

/** Facts about the factory deployment, shown on /demo. Update together with the address after a redeploy. */
export const DEPLOYMENT = {
  factory: "0x490C0Bd385FdBcC771D952B159337C2022b299e4",
  tx: "0xc7375ac6242b862525795fa237e3f205c38114d0ff0b7658f17dfe6b989fb564",
  sourcify: "https://repo.sourcify.dev/84532/0x490C0Bd385FdBcC771D952B159337C2022b299e4",
  // False when the deployed copy is older than the source; /demo then shows a warning.
  hasJoinWindowFix: true,
};
