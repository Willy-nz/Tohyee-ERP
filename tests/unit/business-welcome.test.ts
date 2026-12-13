import { expect, it } from "vitest";
import { greetingFor } from "@/components/use-greeting";
import { claimResults } from "@/lib/expense-claims/list-view";
import { brandPalette, contrast, navigationColour } from "@/lib/organisations/brand-colour";

it("greets the signed-in person using local time without exposing email addresses", () => {
  expect(greetingFor("  William Kelly ", 5)).toBe("Good morning, William");
  expect(greetingFor("Māia", 11)).toBe("Good morning, Māia");
  expect(greetingFor("Māia", 12)).toBe("Good afternoon, Māia");
  expect(greetingFor("William Kelly", 18)).toBe("Good evening, William");
  expect(greetingFor("test@example.org", 23)).toBe("Good evening");
  expect(greetingFor(" ", 1)).toBe("Good evening");
});

it("navigation ink and white accent labels remain readable with bright and dark brands", () => {
  for (const hex of [null, "#ffffff", "#ffff00", "#001133", "#992475", "#2455ce"]) {
    expect(contrast(navigationColour(hex), "#1a1a2e")).toBeGreaterThanOrEqual(6);
    expect(contrast(brandPalette(hex).light, "#ffffff")).toBeGreaterThanOrEqual(4.5);
  }
});

it("orders recent claims by change time without changing table order or searching other filters", () => {
  const claims = Array.from({ length: 8 }, (_, i) => ({
    reference: "CLAIM-" + i, claimantEmail: "test@example.org", claimantName: "Māia",
    description: i === 1 ? "Travel" : null, total: i === 2 ? "45.50" : "1.00",
    updatedAt: `2026-12-0${i + 1}T00:00:00Z`,
  }));
  const { recent, matches } = claimResults(claims, "");
  expect(recent).toEqual(claims.slice(2).reverse());
  expect(matches[0].reference).toBe("CLAIM-0");
  expect(claimResults(claims, " travel ")).toEqual({ matches: [claims[1]], recent: [] });
  expect(claimResults(claims, "45.50").matches).toEqual([claims[2]]);
  expect(claimResults(claims, "MĀIA").matches).toHaveLength(8);
  expect(claimResults(claims.slice(3), "Claim-1").matches).toHaveLength(0);
});
