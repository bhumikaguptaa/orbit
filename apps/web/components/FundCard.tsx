"use client";
import { useState } from "react";
import { erc20Abi, formatEther } from "viem";
import { useBalance, useConnection, useReadContract } from "wagmi";
import { USDC_ADDRESS } from "@/lib/contracts";
import { TEST_WALLET_ID } from "@/lib/testWallet";
import { formatUsd } from "@/lib/money";
import { useMounted } from "@/lib/useMounted";

/** Shown only for the test wallet: its address, balances, and where to get free test funds. */
export default function FundCard() {
  const { address, connector } = useConnection();
  const mounted = useMounted();
  const [copied, setCopied] = useState(false);
  const eth = useBalance({ address, query: { refetchInterval: 8000 } });
  const usdc = useReadContract({ address: USDC_ADDRESS, abi: erc20Abi, functionName: "balanceOf", args: address ? [address] : undefined, query: { enabled: !!address, refetchInterval: 8000 } });

  if (!mounted || !address || connector?.id !== TEST_WALLET_ID) return null;
  const ethValue = eth.data ? Number(formatEther(eth.data.value)) : 0;

  return (
    <div className="card narrow">
      <h2>Fund your test wallet</h2>
      <p className="note" style={{ wordBreak: "break-all" }}>{address}</p>
      <button className="secondary" onClick={async () => { await navigator.clipboard.writeText(address); setCopied(true); }}>
        {copied ? "Copied" : "Copy address"}
      </button>
      <div className="row"><span>Test ETH (pays network fees)</span><b>{ethValue.toFixed(5)}</b></div>
      <div className="row"><span>Test USDC</span><b>{usdc.data !== undefined ? formatUsd(usdc.data) : "..."}</b></div>
      <p>1. Send free Base Sepolia ETH to this address from a faucet (Coinbase Developer Platform or thirdweb). A tiny amount is enough.</p>
      <p>2. Get free test USDC from <a href="https://faucet.circle.com" target="_blank" rel="noreferrer">Circle&apos;s faucet</a>, choosing Base Sepolia.</p>
      <p className="note">This wallet lives in this browser only. Never put real money in it.</p>
    </div>
  );
}
