import { createConnector } from "wagmi";
import { createPublicClient, createWalletClient, http, toHex, type Address, type Hex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { baseSepolia } from "viem/chains";

// A throwaway wallet for testing on Base Sepolia only. Its key lives in this browser's localStorage,
// so it must never hold anything of value. Used when the Coinbase Smart Wallet is not working.
const KEY = "orbit-test-wallet-key";
const rpc = process.env.NEXT_PUBLIC_BASE_SEPOLIA_RPC_URL || undefined;

export const TEST_WALLET_ID = "orbitTestWallet";

function account() {
  let k = localStorage.getItem(KEY) as Hex | null;
  if (!k) {
    k = generatePrivateKey();
    localStorage.setItem(KEY, k);
  }
  return privateKeyToAccount(k);
}

type Tx = { to?: Address; data?: Hex; value?: Hex; gas?: Hex };

const provider = {
  async request({ method, params }: { method: string; params?: unknown }) {
    const acct = account();
    const p = (params ?? []) as unknown[];
    switch (method) {
      case "eth_requestAccounts":
      case "eth_accounts":
        return [acct.address];
      case "eth_chainId":
        return toHex(baseSepolia.id);
      case "wallet_switchEthereumChain":
        return null;
      case "eth_sendTransaction": {
        const tx = p[0] as Tx;
        const wallet = createWalletClient({ account: acct, chain: baseSepolia, transport: http(rpc) });
        return wallet.sendTransaction({
          to: tx.to,
          data: tx.data,
          value: tx.value ? BigInt(tx.value) : undefined,
          gas: tx.gas ? BigInt(tx.gas) : undefined,
        });
      }
      case "personal_sign":
        return acct.signMessage({ message: { raw: p[0] as Hex } });
      default: {
        const pub = createPublicClient({ chain: baseSepolia, transport: http(rpc) });
        return pub.request({ method, params } as never);
      }
    }
  },
  on() {},
  removeListener() {},
};

export function testWallet() {
  return createConnector((() => ({
    id: TEST_WALLET_ID,
    name: "Orbit test wallet",
    type: TEST_WALLET_ID,
    async setup() {},
    async connect() {
      return { accounts: [account().address], chainId: baseSepolia.id };
    },
    async disconnect() {},
    async getAccounts() {
      return [account().address];
    },
    async getChainId() {
      return baseSepolia.id;
    },
    async isAuthorized() {
      return Boolean(localStorage.getItem(KEY));
    },
    async getProvider() {
      return provider;
    },
    onAccountsChanged() {},
    onChainChanged() {},
    onDisconnect() {},
  })) as never);
}
