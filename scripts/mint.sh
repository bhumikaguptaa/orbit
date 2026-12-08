#!/bin/sh
# Mints OrbitCoin to any wallet on Base Sepolia.
#   ./scripts/mint.sh 0xWALLET 1000
# Asks for the password of the Foundry keystore "orbit-deploy", which pays the network fee.
# Another keystore: SIGNER="--account orbit-test" ./scripts/mint.sh 0xWALLET 1000
set -e
export PATH="$HOME/.foundry/bin:$PATH"
ROOT=$(cd "$(dirname "$0")/.." && pwd)
RPC=${RPC:-https://sepolia.base.org}
SIGNER=${SIGNER:---account orbit-deploy}
DEPLOYMENT=${DEPLOYMENT:-$ROOT/packages/shared/deployment.json}
TO=${1:?usage: mint.sh 0xWALLET AMOUNT}
AMOUNT=${2:?usage: mint.sh 0xWALLET AMOUNT}
COIN=$(python3 -c "import json,sys;print(json.load(open(sys.argv[1])).get('orbitCoin',''))" "$DEPLOYMENT")
[ -n "$COIN" ] || { echo "OrbitCoin is not deployed yet. Run ./scripts/deploy-coin.sh first."; exit 1; }
TO=$(cast to-check-sum-address "$TO")
UNITS=$(cast parse-units "$AMOUNT" 6)
cast send "$COIN" "mint(address,uint256)" "$TO" "$UNITS" --rpc-url "$RPC" $SIGNER > /dev/null
echo "Minted $AMOUNT ORB to $TO"
echo "Balance: $(cast format-units "$(cast call "$COIN" "balanceOf(address)(uint256)" "$TO" --rpc-url "$RPC" | awk '{print $1}')" 6) ORB"
