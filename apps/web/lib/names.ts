const ADJECTIVES = ["Amber", "Brave", "Calm", "Clever", "Cosmic", "Gentle", "Golden", "Happy", "Lucky", "Mellow", "Noble", "Quiet", "Rapid", "Sunny", "Swift", "Witty"];
const ANIMALS = ["Otter", "Falcon", "Panda", "Fox", "Heron", "Koala", "Lynx", "Orca", "Puffin", "Quokka", "Raven", "Seal", "Tiger", "Wolf", "Yak", "Zebra"];

/** A friendly, stable nickname for an address, e.g. "Amber Fox". The same address always gives the same name. */
export function nickname(address: string): string {
  let h = 2166136261; // FNV-1a
  for (const ch of address.toLowerCase()) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return `${ADJECTIVES[h % ADJECTIVES.length]} ${ANIMALS[(h >>> 8) % ANIMALS.length]}`;
}
