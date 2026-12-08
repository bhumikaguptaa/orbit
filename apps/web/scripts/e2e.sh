#!/bin/sh
# Browser end-to-end test on a local chain: four people create, join, pay, miss, close, share and verify.
# Set CHROME=/path/to/chrome when it is not in the default macOS location.
# Needs: Foundry (anvil, cast), Google Chrome, and playwright-core installed somewhere:
#   mkdir -p /tmp/pw && cd /tmp/pw && npm init -y && npm i playwright-core
#   PW_DIR=/tmp/pw ./scripts/e2e.sh
set -e
export PATH="$HOME/.foundry/bin:$PATH"
cd "$(dirname "$0")/.."
PW_DIR=${PW_DIR:?set PW_DIR to the folder where playwright-core is installed}
OUT=${SHOTS:-/tmp/orbit-e2e-shots}; mkdir -p "$OUT"
(cd ../../packages/contracts && forge build -q)
anvil --chain-id 84532 --silent > /dev/null 2>&1 &
ANVIL=$!
trap 'kill $ANVIL $NEXT 2>/dev/null; pkill -f "next dev -p 3100" 2>/dev/null' EXIT
sleep 5
# Real Base Sepolia has Multicall3 at this address; a fresh local chain does not.
cast rpc anvil_setCode 0xcA11bde05977b3631167028862bE2a173976CA11 "$(cast code 0xcA11bde05977b3631167028862bE2a173976CA11 --rpc-url https://sepolia.base.org)" --rpc-url http://127.0.0.1:8545 > /dev/null
ADDRS=$(node scripts/deploy-local.ts 2>/dev/null | tail -1)
USDC=$(echo "$ADDRS" | python3 -c "import json,sys;print(json.load(sys.stdin)['usdc'])")
FACTORY=$(echo "$ADDRS" | python3 -c "import json,sys;print(json.load(sys.stdin)['factory'])")
VERIFIER=$(echo "$ADDRS" | python3 -c "import json,sys;print(json.load(sys.stdin)['verifier'])")
NEXT_PUBLIC_VERIFIER_ADDRESS=$VERIFIER NEXT_PUBLIC_LOCAL_DEMO=1 NEXT_DIST_DIR=.next-e2e NEXT_PUBLIC_BASE_SEPOLIA_RPC_URL=http://127.0.0.1:8545 NEXT_PUBLIC_TOKEN_ADDRESS=$USDC NEXT_PUBLIC_CIRCLE_FACTORY_ADDRESS=$FACTORY \
  npx next dev -p 3100 > "$OUT/next.log" 2>&1 &
NEXT=$!
for i in $(seq 1 40); do curl -s -o /dev/null http://localhost:3100 && break; sleep 2; done
PW_PATH="$PW_DIR/node_modules/playwright-core/index.mjs" ADDRS="$ADDRS" SHOTS="$OUT" APP=http://localhost:3100 node scripts/e2e-local.ts
echo "Screenshots in $OUT"
