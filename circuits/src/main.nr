// "I have at least `min_on_time` on-time payments and none missed",
// without saying which wallet I am.
use poseidon::poseidon::bn254;

// Must match DEPTH in packages/contracts/src/RecordRegistry.sol.
global DEPTH: u32 = 12;

fn root_of(leaf: Field, index: Field, path: [Field; DEPTH]) -> Field {
    let bits: [bool; DEPTH] = index.to_le_bits();
    let mut node = leaf;
    for i in 0..DEPTH {
        node = if !bits[i] {
            bn254::hash_2([node, path[i]])
        } else {
            bn254::hash_2([path[i], node])
        };
    }
    node
}

fn main(
    // private
    salt: Field,
    on_time: u32,
    missed: u32,
    index: Field,
    path: [Field; DEPTH],
    // public
    root: pub Field,
    min_on_time: pub u32,
    challenge: pub Field,
) {
    assert(min_on_time > 0, "minimum must be positive");
    assert(on_time >= min_on_time, "not enough on-time payments");
    assert(missed == 0, "has missed payments");

    let id = bn254::hash_1([salt]);
    let leaf = bn254::hash_3([id, on_time as Field, missed as Field]);
    assert(root_of(leaf, index, path) == root, "record not in the registry");

    // The challenge only needs to be part of the proof, so a proof made for
    // one verifier cannot be passed to another.
    let _ = challenge;
}

#[test]
fn accepts_a_clean_record() {
    let path = [0; DEPTH];
    let leaf = bn254::hash_3([bn254::hash_1([7]), 5, 0]);
    main(7, 5, 0, 0, path, root_of(leaf, 0, path), 3, 1);
}

#[test(should_fail_with = "not enough on-time payments")]
fn rejects_too_few_payments() {
    let path = [0; DEPTH];
    let leaf = bn254::hash_3([bn254::hash_1([7]), 2, 0]);
    main(7, 2, 0, 0, path, root_of(leaf, 0, path), 3, 1);
}

#[test(should_fail_with = "has missed payments")]
fn rejects_a_missed_payment() {
    let path = [0; DEPTH];
    let leaf = bn254::hash_3([bn254::hash_1([7]), 5, 1]);
    main(7, 5, 1, 0, path, root_of(leaf, 0, path), 3, 1);
}

#[test(should_fail_with = "record not in the registry")]
fn rejects_an_invented_count() {
    let path = [0; DEPTH];
    let leaf = bn254::hash_3([bn254::hash_1([7]), 1, 0]);
    main(7, 99, 0, 0, path, root_of(leaf, 0, path), 3, 1);
}
