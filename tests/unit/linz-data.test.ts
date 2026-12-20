import { afterEach, describe, expect, it, vi } from "vitest";
import { ADDRESS_LAYER, addressesFrom, addressFilter, asLonLat, filterWords, findAddresses, findParcels, linzRefusalReason, PARCEL_LAYER, parcelFilter, parcelsFrom, setLinzFetchForTests, wfsUrl } from "@/lib/farming/linz-data";

/** LINZ addresses and parcels (LZ2-LZ5 in docs/ACCOUNTING-EXAMPLES.md). A pretend LINZ with a made-up key and made-up land. */

const KEY = "0123456789abcdef0123456789abcdef";
const SQUARE = [[169.8, -46.18], [169.801, -46.18], [169.801, -46.181], [169.8, -46.181], [169.8, -46.18]];
const reply = (body: unknown, status = 200) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });

describe("LINZ addresses and parcels", () => {
  afterEach(() => setLinzFetchForTests(null));

  it("LZ2 asks LINZ's address list for the words, and gives each match's place", async () => {
    const asked: string[] = [];
    setLinzFetchForTests(async (url) => {
      asked.push(url);
      return reply({ features: [{ properties: { address_id: 2001234, full_address: "405 Example Burn Road, Sampleton", suburb_locality: "Sampleton", town_city: null }, geometry: { type: "Point", coordinates: [167.6543211, -46.1234567] } }] });
    });
    expect(await findAddresses(KEY, "405  Example Burn Road")).toEqual([{ addressId: "2001234", address: "405 Example Burn Road, Sampleton", locality: "Sampleton", town: null, at: [167.6543211, -46.1234567] }]);
    const url = new URL(asked[0]);
    expect(url.origin + url.pathname).toBe(`https://data.linz.govt.nz/services;key=${KEY}/wfs`);
    expect(Object.fromEntries(url.searchParams)).toEqual({ service: "WFS", version: "2.0.0", request: "GetFeature", typeNames: ADDRESS_LAYER, outputFormat: "json", SRSName: "EPSG:4326", count: "20", cql_filter: "full_address ILIKE '%405 Example Burn Road%'" });
  });

  it("LZ2 only an address's own characters go into a filter", () => {
    expect(filterWords("12 O'Neill Road", "The address")).toBe("12 O''Neill Road");
    expect(addressFilter(filterWords("3/12 Te Houka Road, Balclutha", "The address"))).toBe("full_address ILIKE '%3/12 Te Houka Road, Balclutha%'");
    expect(() => filterWords("x%' OR 1=1 --", "The address")).toThrow("letters, numbers, spaces");
    expect(() => filterWords("  ", "The address")).toThrow("The address is needed");
    expect(() => filterWords("a".repeat(101), "The address")).toThrow("at most 100");
  });

  it("LZ3 parcels at a place, near it, or on a title", () => {
    expect(parcelFilter({ at: [169.8005, -46.1805] })).toBe("Intersects(shape,POINT(-46.1805 169.8005))");
    expect(parcelFilter({ at: [169.8005, -46.1805], withinMetres: 500 })).toBe("DWithin(shape,POINT(-46.1805 169.8005),500,meters)");
    expect(parcelFilter({ title: "OT19C/115" })).toBe("titles ILIKE '%OT19C/115%'");
    expect(() => parcelFilter({})).toThrow("Give a place");
    expect(wfsUrl(KEY, PARCEL_LAYER, "x", 60)).toContain("typeNames=layer-50772");
  });

  it("LZ4 a parcel comes back with its legal description, titles, area and a shape Tohyee can keep, whichever way round LINZ sends the pairs", async () => {
    const turned = SQUARE.map(([lon, lat]) => [lat, lon]);
    setLinzFetchForTests(async () =>
      reply({
        features: [
          { id: "layer-50772.4455667", properties: { id: 4455667, appellation: "Lot 2 DP 12345", parcel_intent: "Fee Simple Title", land_district: "Otago", titles: "OT19C/115" }, geometry: { type: "Polygon", coordinates: [SQUARE] } },
          { properties: { id: 4455668, appellation: "Lot 3 DP 12345" }, geometry: { type: "MultiPolygon", coordinates: [[turned]] } },
          { properties: { id: 4455669, appellation: "Section 9" }, geometry: { type: "Polygon", coordinates: [SQUARE.slice(0, 4)] } },
        ],
      }),
    );
    const parcels = await findParcels(KEY, { at: [169.8005, -46.1805], withinMetres: 200 });
    expect(parcels[0]).toEqual({ parcelId: "4455667", appellation: "Lot 2 DP 12345", intent: "Fee Simple Title", landDistrict: "Otago", titles: "OT19C/115", hectares: "0.86", geometry: { type: "Polygon", coordinates: [SQUARE] }, problem: null });
    expect(parcels[1]).toMatchObject({ hectares: "0.86", geometry: { type: "MultiPolygon", coordinates: [[SQUARE]] } });
    expect(parcels[2]).toMatchObject({ appellation: "Section 9", geometry: null, hectares: null, problem: expect.stringContaining("isn't closed") });
    expect(asLonLat([-46.18, 169.8])).toEqual([169.8, -46.18]);
    expect(asLonLat([-176.5, -43.9])).toEqual([-176.5, -43.9]);
    await expect(findParcels(KEY, { at: [200, -46] })).rejects.toThrow("longitude -180 to 180");
    await expect(findParcels(KEY, { at: [169.8, -46.18], withinMetres: 5000 })).rejects.toThrow("1 to 3,000");
  });

  it("LZ5 what LINZ says when it won't answer is put plainly, without the key", async () => {
    setLinzFetchForTests(async () => reply("no", 403));
    await expect(findAddresses(KEY, "405 Example Burn Road")).rejects.toThrow("LINZ refused the Data Service key");
    setLinzFetchForTests(async () => reply("slow down", 429));
    await expect(findAddresses(KEY, "405 Example Burn Road")).rejects.toThrow("too many requests");
    setLinzFetchForTests(async () => reply(`<html>bad key ${KEY}</html>`));
    await expect(findAddresses(KEY, "405 Example Burn Road")).rejects.toThrow(/^LINZ's answer wasn't the list expected\. The key may be wrong, or the service may have changed\.$/);
    setLinzFetchForTests(async () => {
      throw new Error("offline");
    });
    await expect(findAddresses(KEY, "405 Example Burn Road")).rejects.toThrow("couldn't be reached");
  });

  it("LZ5 a request LINZ turns down (400) gives LINZ's reason, without the key, and notes it on the server", async () => {
    const noted = vi.spyOn(console, "warn").mockImplementation(() => {});
    const report = `<?xml version="1.0"?><ows:ExceptionReport xmlns:ows="http://www.opengis.net/ows/1.1"><ows:Exception exceptionCode="InvalidParameterValue" locator="cql_filter"><ows:ExceptionText>Could not parse CQL filter list.\n  Illegal property name: full_address (asked with key=${KEY} at /services;key=${KEY}/wfs)</ows:ExceptionText></ows:Exception></ows:ExceptionReport>`;
    setLinzFetchForTests(async () => reply(report, 400));
    const refused = await findAddresses(KEY, "405 Example Burn Road").catch((error: Error) => error.message);
    expect(refused).toBe('The LINZ Data Service answered 400. LINZ\'s reason: "Could not parse CQL filter list. Illegal property name: full_address (asked with key=(key) at /services;key=(key)/wfs)"');
    expect(refused).not.toContain(KEY);
    expect(noted).toHaveBeenCalledTimes(1);
    expect(String(noted.mock.calls[0][0])).toContain("Illegal property name: full_address");
    expect(JSON.stringify(noted.mock.calls)).not.toContain(KEY);
    // No reason LINZ can be read from: the answer is as before.
    setLinzFetchForTests(async () => reply("", 400));
    await expect(findAddresses(KEY, "405 Example Burn Road")).rejects.toThrow(/^The LINZ Data Service answered 400\.$/);
    noted.mockRestore();

    expect(linzRefusalReason('{"error":"bad","message":"Unknown layer"}', KEY)).toBe("Unknown layer");
    expect(linzRefusalReason("<html><body><h1>Bad Request</h1><p>Nothing here</p></body></html>", KEY)).toBe("Bad Request Nothing here");
    // Only plain words are kept, and not many of them.
    expect(linzRefusalReason(`<ows:ExceptionText>odd \u0007\u202e chars ${"x".repeat(600)}</ows:ExceptionText>`, KEY)).toMatch(/^odd chars x{275}…$/);
    expect(linzRefusalReason("   ", KEY)).toBeNull();
  });

  it("LZ5 other answers that aren't a list", () => {
    expect(() => addressesFrom({})).toThrow("wasn't a list of addresses");
    expect(() => parcelsFrom(null)).toThrow("wasn't a list of parcels");
  });
});
