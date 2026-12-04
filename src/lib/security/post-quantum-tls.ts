/*
 * Whether this server's own outbound TLS (bank feeds, sales platforms,
 * GitHub and the rest) can agree keys with the hybrid post-quantum key
 * exchange (X25519MLKEM768). Node does this through the OpenSSL it bundles:
 * OpenSSL 3.5 added it and prefers it by default, which is Node 22.20 and
 * later. The other side still has to offer it, so "can" is all this says.
 */

/** True for an OpenSSL version string of 3.5 or later, e.g. "3.5.9" or "4.0.1+quic". */
export function opensslHasPostQuantumTls(version: string | undefined): boolean {
  const match = /^(\d+)\.(\d+)/.exec(version ?? "");
  if (!match) return false;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  return major > 3 || (major === 3 && minor >= 5);
}

export function postQuantumTlsAvailable(): boolean {
  return opensslHasPostQuantumTls(process.versions.openssl);
}
