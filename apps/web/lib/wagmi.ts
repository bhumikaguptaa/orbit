import { createPublicClient } from "viem";
import { createConfig, http, cookieStorage, createStorage } from "wagmi";
import { baseSepolia } from "wagmi/chains";
import { connectorsForWallets } from "@rainbow-me/rainbowkit";
import { injectedWallet, metaMaskWallet, rainbowWallet, walletConnectWallet } from "@rainbow-me/rainbowkit/wallets";
import { testWallet } from "./testWallet";

// Phone wallets connect through WalletConnect, which needs a free project id from https://cloud.reown.com.
// Without one, only wallets installed in the browser are offered.
const projectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID;

const rainbowConnectors = connectorsForWallets(
  [
    {
      groupName: "Wallets",
      wallets: projectId ? [injectedWallet, metaMaskWallet, rainbowWallet, walletConnectWallet] : [injectedWallet],
    },
  ],
  { appName: "Orbit", projectId: projectId || "unused" },
);

// Testnet only: Base Sepolia (84532). No mainnet chain is configured on purpose.
export const config = createConfig({
  chains: [baseSepolia],
  connectors: [
    ...rainbowConnectors,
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
