# Wallets, in plain language

**What is a wallet?** Not a container for money. Money lives on the blockchain; a wallet is the *key* that proves "this account is mine" and signs requests to move it.

## Two pieces
- **Address**: like an account number. Safe to share. Looks like `0x4F...a91`.
- **Private key**: the secret that signs. Whoever has it controls the account. Never paste it into chat, code or git. (This is why `.env` is gitignored and `.env.example` has blank values.)

## Why Orbit uses a Smart Wallet
Classic wallets make you write down a 12-word seed phrase. Lose it and the money is gone; leak it and it's stolen. A **smart wallet** (Coinbase Smart Wallet) uses a *passkey*: Face ID or fingerprint on your phone. That is the "No seed phrase. No password." line on our sign-up screen. The button is connected to the real Coinbase wallet, but it did not work for our account on the test network, so the demo uses a throwaway test wallet kept in the browser (see `docs/DECISIONS.md`, D-011).

## Testnet
We use **Base Sepolia**, a practice network. Its coins have no value, so mistakes cost nothing. Orbit never touches mainnet in this project.

## Try it
Ask yourself: if someone steals your laptop, what do they get? With a passkey, they still need your face. With a pasted private key in a file, they get everything.
