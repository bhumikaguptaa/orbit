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
