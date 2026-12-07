// Written by the contracts side (scripts/gen-abi.sh and scripts/sync-deployment.py), read by the app.
import deployment from "./deployment.json" with { type: "json" };

export { orbitCircleAbi } from "./abi/OrbitCircle.ts";
export { orbitCircleFactoryAbi } from "./abi/OrbitCircleFactory.ts";
export { recordRegistryAbi } from "./abi/RecordRegistry.ts";
export { orderRandomizerAbi } from "./abi/OrderRandomizer.ts";
export { proofVerifierAbi } from "./abi/ProofVerifier.ts";
export { deployment };

// Base Sepolia contracts Orbit uses but did not deploy.
export const EXTERNAL = {
  usdc: "0x036CbD53842c5426634e7929541eC2318f3dCF7e", // Circle's test USDC
  eas: "0x4200000000000000000000000000000000000021",
  schemaRegistry: "0x4200000000000000000000000000000000000020",
  vrfCoordinator: "0x5C210eF41CD1a72de73bF76eC39637bB0d3d7BEE",
  link: "0xE4aB69C077896252FAFBD49EFD26B5D171A32410",
} as const;

export const ORDER_MODE = { fixed: 0, random: 1, auction: 2 } as const;
