import { describe, expect, it } from "vitest";
import { ActiveOrganisations, type ConnectedOrganisation, findOrganisation } from "@/lib/ai/mcp-organisations";

const org = (id: string, displayName: string) => ({ identity: { membership: { organisation: { id, displayName } } } }) as unknown as ConnectedOrganisation;

describe("choosing an organisation in a chat", () => {
  it("finds by id, or by a name only one organisation has", () => {
    const list = [org("kfs", "Kelly Farm South"), org("gbj", "Glimmers By Jess"), org("a", "Same"), org("b", "Same")];
    expect(findOrganisation(list, "gbj")).toBe(list[1]);
    expect(findOrganisation(list, "  kelly farm SOUTH ")).toBe(list[0]);
    expect(findOrganisation(list, "Same")).toBeNull();
    expect(findOrganisation(list, "")).toBeNull();
    expect(findOrganisation(list, 7)).toBeNull();
  });

  it("remembers a choice per session, for the sign-in that made it, for a day", () => {
    let now = 0;
    const active = new ActiveOrganisations(5000, 1000, () => now);
    expect(active.get("me:connection:g", "s1")).toBeNull();
    active.set("me:connection:g", "s1", "kfs");
    expect(active.get("me:connection:g", "s1")).toBe("kfs");
    expect(active.get("me:connection:g", null)).toBeNull();
    // Someone else's session id: unknown, and can't be taken over.
    expect(active.get("them:connection:h", "s1")).toBeNull();
    active.set("them:connection:h", "s1", "gbj");
    expect(active.get("me:connection:g", "s1")).toBe("kfs");
    now = 2000;
    expect(active.get("me:connection:g", "s1")).toBeNull();
  });
});
