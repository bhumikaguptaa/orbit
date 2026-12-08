#!/bin/sh
# Copies the contract ABIs and addresses into backend/, so it can be deployed on its own.
set -e
export PATH="$HOME/.foundry/bin:$PATH"
ROOT=$(cd "$(dirname "$0")/.." && pwd)
mkdir -p "$ROOT/backend/abi"
cd "$ROOT/packages/contracts"
forge build -q src
for name in OrbitCircle OrbitCircleFactory OrbitCoin; do
  forge inspect "$name" abi --json > "$ROOT/backend/abi/$name.json"
done
cp "$ROOT/packages/shared/deployment.json" "$ROOT/backend/deployment.json"
