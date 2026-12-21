import { keccak256, toBytes, concat } from "viem";

/** Leaf = keccak256(utf8 bytes of the record's canonical JSON). */
export const leafOf = (json) => keccak256(toBytes(json));

/** Commutative pair hash (sorted), same as OpenZeppelin MerkleProof. Odd node is carried up. */
const pair = (a, b) => (a.toLowerCase() < b.toLowerCase() ? keccak256(concat([a, b])) : keccak256(concat([b, a])));

export function rootOf(leaves) {
  if (!leaves.length) return null;
  let level = leaves;
  while (level.length > 1) {
    const next = [];
    for (let i = 0; i < level.length; i += 2) next.push(i + 1 < level.length ? pair(level[i], level[i + 1]) : level[i]);
    level = next;
  }
  return level[0];
}

export function proofOf(leaves, index) {
  const proof = [];
  let level = leaves;
  let i = index;
  while (level.length > 1) {
    const sib = i % 2 ? i - 1 : i + 1;
    if (sib < level.length) proof.push(level[sib]);
    const next = [];
    for (let k = 0; k < level.length; k += 2) next.push(k + 1 < level.length ? pair(level[k], level[k + 1]) : level[k]);
    level = next;
    i = Math.floor(i / 2);
  }
  return proof;
}

export const verify = (leaf, proof, root) => proof.reduce((h, p) => pair(h, p), leaf).toLowerCase() === root.toLowerCase();
