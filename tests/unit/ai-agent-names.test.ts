import { describe, expect, it } from "vitest";
import { agentAddress, agentDisplayName, agentNameFrom, agentSlug } from "@/lib/ai/agent-names";

/** AGT1: how an AI agent account is named and labelled. */
describe("agent account names", () => {
  it("tidies a key's or app's name into an agent account's", () => {
    expect(agentNameFrom("  Claude   on my\tlaptop ")).toBe("Claude on my laptop");
    expect(agentNameFrom("x".repeat(60))).toHaveLength(40);
    expect(agentNameFrom(" \n ")).toBeNull();
  });

  it("shows whose it is, within 100 characters", () => {
    expect(agentDisplayName("Claude", "Wiremu Kelly")).toBe("Claude (AI agent of Wiremu Kelly)");
    const long = agentDisplayName("C".repeat(40), "W".repeat(100));
    expect(long).toHaveLength(100);
    expect(long.startsWith(`${"C".repeat(40)} (AI agent of W`)).toBe(true);
    expect(long.endsWith("…)")).toBe(true);
  });

  it("makes the address-shaped label from its person's address", () => {
    expect(agentSlug("Claude on my laptop!")).toBe("claude-on-my-laptop");
    expect(agentSlug("日本")).toBe("agent");
    expect(agentAddress("wiremu@example.co.nz", "Claude")).toBe("wiremu+claude@example.co.nz");
    expect(agentAddress("wiremu@example.co.nz", "Claude", 2)).toBe("wiremu+claude-2@example.co.nz");
    expect(agentAddress("wiremu+farm@example.co.nz", "Bank coding")).toBe("wiremu+farm+bank-coding@example.co.nz");
    expect(agentAddress(`${"w".repeat(240)}@example.co.nz`, "Claude")).toBeNull();
  });
});
