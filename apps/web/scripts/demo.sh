#!/bin/sh
# Local demo mode: a private test chain on this laptop. No faucets, and rounds can be skipped forward.
#   ./scripts/demo.sh start          start chain + app on http://localhost:3100 (leave it running; Ctrl+C stops)
#   ./scripts/demo.sh fund 0xADDR    give a test wallet test ETH and $10,000 test USDC
#   ./scripts/demo.sh skip           jump one hour forward, so a 1-hour round can be closed
set -e
export PATH="$HOME/.foundry/bin:$PATH"
cd "$(dirname "$0")/.."
RPC=http://127.0.0.1:8545
STATE=.next-demo-addresses.json
# Anvil's first well-known key. Public, local only, never use it anywhere else.
KEY=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80

case "$1" in
  start)
    (cd ../../packages/contracts && forge build -q)
    anvil --chain-id 84532 --silent > /dev/null 2>&1 &
    trap "kill $! 2>/dev/null" EXIT
    sleep 5
    cast rpc anvil_setCode 0xcA11bde05977b3631167028862bE2a173976CA11 "$(cast code 0xcA11bde05977b3631167028862bE2a173976CA11 --rpc-url https://sepolia.base.org)" --rpc-url $RPC > /dev/null
    node scripts/deploy-local.ts 2>/dev/null | tail -1 > $STATE
    USDC=$(python3 -c "import json;print(json.load(open('$STATE'))['usdc'])")
    FACTORY=$(python3 -c "import json;print(json.load(open('$STATE'))['factory'])")
    VERIFIER=$(python3 -c "import json;print(json.load(open('$STATE'))['verifier'])")
    echo "Open http://localhost:3100 (LOCAL demo chain, not Base Sepolia)"
    NEXT_PUBLIC_VERIFIER_ADDRESS=$VERIFIER NEXT_PUBLIC_LOCAL_DEMO=1 NEXT_DIST_DIR=.next-demo NEXT_PUBLIC_BASE_SEPOLIA_RPC_URL=$RPC NEXT_PUBLIC_TOKEN_ADDRESS=$USDC NEXT_PUBLIC_CIRCLE_FACTORY_ADDRESS=$FACTORY npx next dev -p 3100
    ;;
  fund)
    ADDR=${2:?usage: demo.sh fund 0xADDRESS}
    USDC=$(python3 -c "import json;print(json.load(open('$STATE'))['usdc'])")
    cast rpc anvil_setBalance "$ADDR" 0x56BC75E2D63100000 --rpc-url $RPC > /dev/null
    cast send "$USDC" "mint(address,uint256)" "$ADDR" 10000000000 --private-key $KEY --rpc-url $RPC > /dev/null
    echo "Funded $ADDR"
    ;;
  skip)
    cast rpc evm_increaseTime 3600 --rpc-url $RPC > /dev/null
    cast rpc evm_mine --rpc-url $RPC > /dev/null
    echo "Skipped one hour"
    ;;
  *)
    echo "usage: demo.sh start | fund 0xADDRESS | skip"; exit 1 ;;
esac
