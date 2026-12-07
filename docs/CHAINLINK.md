# Turning on Chainlink (optional, owner's steps)

Both are built and tested. Both need free **test LINK** from https://faucets.chain.link (Base Sepolia).

## Random draw (VRF)
Deploying creates the subscription and adds the randomizer to it. Only funding is left. Get test LINK into your deploy wallet, then from `packages/contracts`:
```
SUB=$(python3 -c "import json;print(json.load(open('../shared/deployment.json'))['vrfSubscriptionId'])")
~/.foundry/bin/cast send 0xE4aB69C077896252FAFBD49EFD26B5D171A32410 "transferAndCall(address,uint256,bytes)" \
  0x5C210eF41CD1a72de73bF76eC39637bB0d3d7BEE 5000000000000000000 $(~/.foundry/bin/cast abi-encode "f(uint256)" $SUB) \
  --rpc-url https://sepolia.base.org --account orbit-deploy
```
(5 LINK.) Until then a random circle waits for its draw.

## Automation
For each circle you want closed automatically: https://automation.chain.link, choose Base Sepolia, "Register new upkeep", "Custom logic", paste the circle's address, gas limit 2,000,000 (8 people or fewer), fund with a few test LINK. Needs a browser wallet. Without it, anyone presses "Close round".

Not yet tried on the live network: a real VRF answer and a real Automation upkeep.
