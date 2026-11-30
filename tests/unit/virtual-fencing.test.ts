import { describe, expect, it } from "vitest";
import { compareVersions, newestChangelogEntry, openpastureVersionCheck, TESTED_OPENPASTURE } from "@/lib/virtual-fencing/compat";
import { parseAlert, parseCollar, parseOpenpastureAddress, parseOpenpastureToken, parseState } from "@/lib/virtual-fencing/openpasture";
import { sendState } from "@/lib/virtual-fencing/service";

/** Examples VF1, VF3, VF5 and VF8 in docs/ACCOUNTING-EXAMPLES.md (following common practice, not yet reviewed). */
describe("virtual fencing", () => {
  it("VF1 keeps openpasture's address as a host and port, local addresses included", () => {
    expect(parseOpenpastureAddress("192.168.1.20:7878")).toBe("http://192.168.1.20:7878");
    expect(parseOpenpastureAddress(" http://127.0.0.1:7878/ ")).toBe("http://127.0.0.1:7878");
    expect(parseOpenpastureAddress("https://pasture.example.nz")).toBe("https://pasture.example.nz");
    expect(() => parseOpenpastureAddress("")).toThrow("Type openpasture's address");
    expect(() => parseOpenpastureAddress("ftp://192.168.1.20")).toThrow("http:// or https://");
    expect(() => parseOpenpastureAddress("http://me:secret@192.168.1.20:7878")).toThrow("user name and password");
    expect(() => parseOpenpastureAddress("http://192.168.1.20:7878/api")).toThrow("without a path");
    expect(() => parseOpenpastureAddress("http://192.168.1.20:7878/?x=1")).toThrow("after ? or #");
    expect(() => parseOpenpastureAddress("http://169.254.169.254")).toThrow("can't be openpasture's");
    expect(() => parseOpenpastureAddress("http://[fe80::1]:7878")).toThrow("can't be openpasture's");
    expect(parseOpenpastureToken(" 40fd97146ec04c6015ac52af433c9771 ")).toBe("40fd97146ec04c6015ac52af433c9771");
    expect(parseOpenpastureToken("opu_01ABC")).toBe("opu_01ABC");
    expect(() => parseOpenpastureToken("has spaces in it")).toThrow("doesn't look like");
    expect(() => parseOpenpastureToken("")).toThrow("openpasture token prints it");
  });

  it("VF3 reads collars and alerts as openpasture 0.2.2 sends them, and drops what isn't documented", () => {
    // As openpasture 0.2.2 answered with its collar simulator, 30 Nov 2026.
    const collar = parseCollar({
      id: "col_01M8N723R2FYJVRA640P09K5TH",
      name: "101",
      herd_id: "herd_01M8N70DTW0TS44D2K12593FF4",
      animal_id: "ani_01M8N723R3C7S7QFYKKA8930FE",
      last_seen: "2026-11-30T03:22:44.617Z",
      battery: 0.825,
      state: "unknown",
      last_fix: { at: "2026-11-30T03:22:44Z", point: [169.8999296, -46.2000448], accuracy_m: 3.3, sats: 9 },
      fw: "0.2.0",
      caps: ["holes", "slots"],
    });
    expect(collar).toEqual({
      id: "col_01M8N723R2FYJVRA640P09K5TH",
      name: "101",
      herdId: "herd_01M8N70DTW0TS44D2K12593FF4",
      lastSeen: "2026-11-30T03:22:44.617Z",
      battery: 0.825,
      state: "unknown",
      point: [169.8999296, -46.2000448],
      firmware: "0.2.0",
      simulated: false,
      parked: false,
    });
    expect(parseCollar({ id: "../../etc", name: "x" })).toBeNull();
    expect(parseCollar({ id: "col_1", state: "exploded", battery: 7, last_fix: { point: [500, 0] }, parked_at: "2026-11-30T00:00:00Z" })).toMatchObject({
      name: "col_1",
      state: "unknown",
      battery: null,
      point: null,
      parked: true,
    });
    expect(parseAlert({ id: "alr_1", kind: "outside", severity: "critical", status: "open", title: "101 outside P3", opened_at: "2026-11-30T03:00:00Z" })).toEqual({
      id: "alr_1",
      kind: "outside",
      severity: "critical",
      status: "open",
      herdId: null,
      title: "101 outside P3",
      openedAt: "2026-11-30T03:00:00.000Z",
    });
    expect(parseAlert({ id: "alr_2", status: "resolved", title: "done" })).toBeNull();
    const state = parseState({
      farm: { id: "farm_1", name: "Test farm" },
      herds: [{ id: "herd_1", name: "Milkers", species: "cattle", count: 120, paddock_id: "pad_1" }, { name: "no id" }],
      paddocks: [{ id: "pad_1", name: "P1", area_ha: 3.432, status: "resting" }],
      settings: { server: { app_token: "never read" } },
    });
    expect(state).toEqual({
      farmName: "Test farm",
      herds: [{ id: "herd_1", name: "Milkers", species: "cattle", count: 120, paddockId: "pad_1" }],
      paddocks: [{ id: "pad_1", name: "P1", areaHa: 3.432, status: "resting" }],
    });
    expect(JSON.stringify(state)).not.toContain("never read");
  });

  it("VF4-VF6 says where each paddock stands against openpasture", () => {
    const shape = { type: "Polygon" as const, coordinates: [[[170, -46], [170.01, -46], [170.01, -46.01], [170, -46]]] as [number, number][][] };
    const paddock = { name: "7", boundary_id: "3", geometry: shape, remote_id: null, sent_boundary_id: null, sent_name: null };
    expect(sendState(paddock, null)).toBe("not_sent");
    expect(sendState({ ...paddock, boundary_id: null, geometry: null }, null)).toBe("no_shape");
    expect(sendState({ ...paddock, geometry: { type: "MultiPolygon", coordinates: [shape.coordinates, shape.coordinates] } }, null)).toBe("pieces");
    const sent = { ...paddock, remote_id: "pad_7", sent_boundary_id: "3", sent_name: "7" };
    expect(sendState(sent, new Set(["pad_7"]))).toBe("sent");
    expect(sendState(sent, null)).toBe("sent");
    expect(sendState({ ...sent, boundary_id: "4" }, null)).toBe("changed");
    expect(sendState({ ...sent, name: "7A" }, null)).toBe("changed");
    expect(sendState(sent, new Set(["pad_8"]))).toBe("missing");
  });

  it("VF8 compares openpasture's version with the one Tohyee was checked with", () => {
    expect(compareVersions("0.2.2", "0.2.2")).toBe(0);
    expect(compareVersions("v0.10.0", "0.2.2")).toBe(1);
    expect(compareVersions("0.2.1", "0.2.2")).toBe(-1);
    expect(compareVersions("mobile-v0.10.0-test", "0.2.2")).toBeNull();
    expect(openpastureVersionCheck(TESTED_OPENPASTURE).state).toBe("tested");
    expect(openpastureVersionCheck("0.3.0", "0.2.2")).toEqual({
      state: "newer",
      text: "openpasture 0.3.0 is newer than 0.2.2, the version Tohyee has been checked with. Reading should still work; a Tohyee update that has been checked with it is on its way.",
    });
    expect(openpastureVersionCheck("0.1.0", "0.2.2").state).toBe("older");
    expect(openpastureVersionCheck(null, "0.2.2").state).toBe("unknown");
    expect(newestChangelogEntry("# Protocol changelog\n\nWords.\n\n## 2026-11-03\n\n### Auto shut-off\n\n## 2026-11-01\n")).toBe("2026-11-03");
    expect(newestChangelogEntry("# Nothing dated")).toBeNull();
  });
});
