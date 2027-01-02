import { describe, expect, it } from "vitest";
import { type KitOrder, lineKind, waitingKits } from "@/lib/marketing/kit-rules";

const KIT = "Impression Kit only (no jewellery included) - Yes please";
const order = (name: string, on: string, customer: string, descriptions: string[], contactId: string | null = customer): KitOrder => ({ connectionId: "1", orderId: name, orderName: name, on, contactId, customer, lines: descriptions.map((description) => ({ description, quantity: "1" })) });

describe("Kits to follow up (MKT50)", () => {
  it("tells a kit from a piece and from what goes with either", () => {
    const none = new Map();
    for (const kit of [KIT, "Impression kit - shipment 1"]) expect(lineKind(kit, none), kit).toBe("kit");
    for (const piece of ["Silver Necklace (impression kit included) - Round / 45cm", "Heart pendant (no chain) + impression kit", "Round pendant and impression kit (no chain)", "Organic band ring", "3 silver pendants on 55cm chain"]) expect(lineKind(piece, none), piece).toBe("piece");
    for (const extra of ["Extra putty", "Gift voucher - $50", "Postage extra putty", "50cm chain", "Add a birthstone - May"]) expect(lineKind(extra, none), extra).toBe("extra");
    expect(lineKind("Starter box", new Map([["starter box", "kit"]]))).toBe("kit");
  });

  it("lists kit-only orders with no piece since", () => {
    const orders = [
      order("#1", "2026-01-01", "Ana Reid", [KIT]), order("#2", "2026-02-01", "Ana Reid", ["Silver ring"]),
      order("#3", "2026-02-02", "Ben Hill", [KIT, "Extra putty"]), order("#4", "2026-03-01", "Cleo Hill", ["Silver ring"]),
      order("#5", "2026-03-02", "Dee", [KIT, "Silver ring"]),
      order("#6", "2026-03-03", "Eve Moss", ["Gold ring"]), order("#7", "2026-04-01", "Eve Moss", [KIT]),
      order("#8", "2026-04-02", "Sam Owner", [KIT]),
      order("#9", "2026-04-03", "Fay", [KIT], null), order("#10", "2026-04-04", "Fay", ["Silver ring"], null),
    ];
    expect(waitingKits(orders, new Map(), ["sam  OWNER"]).map(({ orderName, before, maybe }) => [orderName, before, maybe])).toEqual([
      ["#9", null, []],
      ["#7", "#6", []],
      ["#3", null, [{ orderName: "#4", customer: "Cleo Hill" }]],
    ]);
  });
});
