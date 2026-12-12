import { describe, expect, it } from "vitest";
import { aiActorName } from "@/lib/ai/actor-label";
import { aiKeyVia } from "@/lib/ai/tokens";

/**
 * The audit history shows a person's name as the actor, with a muted "via …"
 * note underneath for anything a key or connection did. For an AI's own
 * actions that reads backwards (Jess did nothing; her AI did, because she
 * authorised it to) — aiActorName pulls the AI's own name back out of
 * aiKeyVia's string so record-extras.tsx can show it as the actor instead,
 * with "authorised by {person}" as the note.
 */
describe("aiActorName", () => {
  it("names the AI for a key or connection's own action", () => {
    expect(aiActorName(aiKeyVia({ kind: "key", tokenName: "Bank coding" }))).toBe("Bank coding");
    expect(aiActorName(aiKeyVia({ kind: "connection", tokenName: "Claude" }))).toBe("Claude");
  });

  it("is null for a person's own action, with or without a via note", () => {
    expect(aiActorName(null)).toBeNull();
    expect(aiActorName("signing link")).toBeNull();
    expect(aiActorName("mailbox")).toBeNull();
  });

  it("is null once a person has approved an AI's held action, so the approver shows as the actor", () => {
    const askedFor = aiKeyVia({ kind: "connection", tokenName: "Claude" });
    expect(aiActorName(`${askedFor}, approved in Tohyee`)).toBeNull();
  });
});
