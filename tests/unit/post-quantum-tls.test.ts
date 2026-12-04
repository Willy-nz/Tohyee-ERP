import { describe, expect, it } from "vitest";
import { opensslHasPostQuantumTls, postQuantumTlsAvailable } from "@/lib/security/post-quantum-tls";

describe("post-quantum TLS for the server's outbound calls", () => {
  it("is there from OpenSSL 3.5", () => {
    expect(opensslHasPostQuantumTls("3.5.0")).toBe(true);
    expect(opensslHasPostQuantumTls("3.5.9")).toBe(true);
    expect(opensslHasPostQuantumTls("3.6.1")).toBe(true);
    expect(opensslHasPostQuantumTls("4.0.1+quic")).toBe(true);
  });

  it("isn't there before it, or when the version can't be read", () => {
    expect(opensslHasPostQuantumTls("3.0.16")).toBe(false);
    expect(opensslHasPostQuantumTls("3.4.1")).toBe(false);
    expect(opensslHasPostQuantumTls("1.1.1w")).toBe(false);
    expect(opensslHasPostQuantumTls("")).toBe(false);
    expect(opensslHasPostQuantumTls(undefined)).toBe(false);
  });

  it("the Node the tests run on has it (Tohyee needs Node 22.20 or later)", () => {
    expect(postQuantumTlsAvailable()).toBe(true);
  });
});
