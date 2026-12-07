// Builds the zero-knowledge proof in the browser. Loaded only when someone makes a proof.
import circuit from "./circuit.json";

export type CircuitInputs = {
  salt: string;
  on_time: string;
  missed: string;
  index: string;
  path: string[];
  root: string;
  min_on_time: string;
  challenge: string;
};

export async function buildProof(inputs: CircuitInputs): Promise<Uint8Array> {
  const [{ Noir }, { Barretenberg, UltraHonkBackend }] = await Promise.all([
    import("@noir-lang/noir_js"),
    import("@aztec-foundation/bb.js"),
  ]);
  const { witness } = await new Noir(circuit as never).execute(inputs);
  // One thread: more would need cross-origin isolation, which breaks wallet popups.
  const api = await Barretenberg.new({ threads: 1 });
  try {
    const { proof } = await new UltraHonkBackend(circuit.bytecode, api).generateProof(witness, { verifierTarget: "evm" });
    return proof;
  } finally {
    await api.destroy();
  }
}
