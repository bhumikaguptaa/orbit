import { createPublicClient } from "viem";
import { createConfig, http, cookieStorage, createStorage } from "wagmi";
import { baseSepolia } from "wagmi/chains";
import { coinbaseWallet } from "wagmi/connectors";
import { testWallet } from "./testWallet";

// Testnet only: Base Sepolia (84532). No mainnet chain is configured on purpose.
export const config = createConfig({
  chains: [baseSepolia],
  connectors: [
    coinbaseWallet({
      appName: "Orbit",
      preference: { options: "smartWalletOnly" }, // passkey (Face ID / fingerprint), no seed phrase
    }),
    testWallet(), // testnet-only fallback, see lib/testWallet.ts
  ],
  transports: {
    [baseSepolia.id]: http(process.env.NEXT_PUBLIC_BASE_SEPOLIA_RPC_URL),
  },
  storage: createStorage({ storage: cookieStorage }),
  ssr: true,
});

// Event history only. The default Base Sepolia server returns at most 200 blocks (about 7 minutes)
// per request; this free public one allows 50,000. A custom RPC URL, if set, is used instead.
export const historyClient = createPublicClient({
  chain: baseSepolia,
  transport: http(process.env.NEXT_PUBLIC_BASE_SEPOLIA_RPC_URL || "https://base-sepolia-rpc.publicnode.com"),
});
