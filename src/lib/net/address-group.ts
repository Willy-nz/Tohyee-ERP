import { ipv6Groups } from "@/lib/analytics/mail-host";

/**
 * What one connection to the internet looks like, for counting tries: an IPv4
 * address, or an IPv6 address's first 64 bits, since one connection usually
 * has a whole /64 to choose from. However it's written, the same address
 * gives the same answer.
 */
export function addressGroup(address: string | null): string {
  const value = (address ?? "").trim().toLowerCase();
  if (!value) return "unknown";
  if (!value.includes(":")) return value;
  const groups = ipv6Groups(value);
  if (!groups) return value;
  // An IPv4 address written as IPv6 counts as that IPv4 address.
  if (groups.slice(0, 5).every((group) => group === 0) && groups[5] === 0xffff) return `${groups[6] >> 8}.${groups[6] & 255}.${groups[7] >> 8}.${groups[7] & 255}`;
  return `${groups.slice(0, 4).map((group) => group.toString(16)).join(":")}::/64`;
}
