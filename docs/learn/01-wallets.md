# Wallets, in plain language

**What is a wallet?** Not a container for money. Money lives on the blockchain; a wallet is the *key* that proves "this account is mine" and signs requests to move it.

## Two pieces
- **Address**: like an account number. Safe to share. Looks like `0x4F...a91`.
- **Private key**: the secret that signs. Whoever has it controls the account. Never paste it into chat, code or git. (This is why `.env` is gitignored and `.env.example` has blank values.)

## How you sign in to Orbit
**Connect wallet** opens RainbowKit, a menu for picking a wallet you already have, such as MetaMask. Your wallet keeps the private key and asks you to approve each transaction. Orbit never sees the key. If you have no wallet, the **test wallet** makes a throwaway one kept in this browser.

## Testnet
We use **Base Sepolia**, a practice network. Its coins have no value, so mistakes cost nothing. Orbit never touches mainnet in this project.

## Try it
Ask yourself: if someone steals your laptop, what do they get? With a locked wallet, they still need your password. With a pasted private key in a file, they get everything.
