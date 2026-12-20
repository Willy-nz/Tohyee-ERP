import packageJson from "../../../package.json";
import { ConflictError, UnavailableError, ValidationError } from "@/lib/errors";
import { areaHectares, hectaresText, type PaddockGeometry, parseGeometry, type Position } from "@/lib/farming/geometry";

/*
 * Addresses and land parcels from the LINZ Data Service (LZ2-LZ5), asked
 * for by Tohyee's server with the organisation's own key over LINZ's Web
 * Feature Service, as LINZ documents it. Server-only. Tests pass a pretend
 * fetch (setLinzFetchForTests).
 *
 * LINZ's parcels show where titles lie; they aren't for defining legal
 * boundaries, and the answers say so.
 */

export const LINZ_DATA_URL = "https://data.linz.govt.nz";
/** LINZ's layers: NZ Addresses and NZ Primary Parcels. */
export const ADDRESS_LAYER = "layer-105689";
export const PARCEL_LAYER = "layer-50772";
export const LINZ_DATA_ATTRIBUTION = "Sourced from the LINZ Data Service and licensed for reuse under CC BY 4.0. Not for defining legal boundaries.";

const MAX_ANSWER_BYTES = 8 * 1024 * 1024;
export const MAX_ADDRESSES = 20;
export const MAX_PARCELS = 60;
export const MAX_WITHIN_METRES = 3000;

type Fetcher = (url: string, init: RequestInit) => Promise<Response>;
let fetcher: Fetcher | null = null;
export function setLinzFetchForTests(pretend: Fetcher | null): void {
  fetcher = pretend;
}
export function linzFetch(url: string, init: RequestInit): Promise<Response> {
  return (fetcher ?? fetch)(url, init);
}
export function linzUserAgent(): string {
  return `Tohyee/${packageJson.version} (+https://github.com/Willy-nz/Tohyee-ERP)`;
}

/** Words for a LINZ filter: letters, numbers and the punctuation an address or title has. Anything else is refused, not passed on. */
export function filterWords(input: unknown, label: string, maxLength = 100): string {
  if (typeof input !== "string" || !input.trim()) throw new ValidationError(`${label} is needed.`);
  const text = input.trim().replace(/\s+/g, " ");
  if (text.length > maxLength) throw new ValidationError(`${label} can be at most ${maxLength} characters.`);
  if (!/^[\p{L}\p{N} ,.'/\-]+$/u.test(text)) throw new ValidationError(`${label} can have letters, numbers, spaces and , . ' / - only.`);
  return text.replace(/'/g, "''");
}

export function lonLat(input: unknown, label: string): Position {
  if (!Array.isArray(input) || input.length !== 2 || typeof input[0] !== "number" || typeof input[1] !== "number" || !Number.isFinite(input[0]) || !Number.isFinite(input[1])) throw new ValidationError(`${label} must be [longitude, latitude].`);
  const [lon, lat] = input;
  if (lon < -180 || lon > 180 || lat < -90 || lat > 90) throw new ValidationError(`${label} must be [longitude, latitude]: longitude -180 to 180, latitude -90 to 90.`);
  return [lon, lat];
}

/** A request to LINZ's Web Feature Service (version 2.0.0, answers as GeoJSON in longitude and latitude). The key is part of the address, as LINZ has it. */
export function wfsUrl(key: string, layer: string, filter: string, count: number): string {
  const query = new URLSearchParams({ service: "WFS", version: "2.0.0", request: "GetFeature", typeNames: layer, outputFormat: "json", SRSName: "EPSG:4326", count: String(count), cql_filter: filter });
  return `${LINZ_DATA_URL}/services;key=${encodeURIComponent(key)}/wfs?${query.toString()}`;
}

/** LINZ's filters take a point as latitude then longitude in this version of the service. */
const point = ([lon, lat]: Position) => `POINT(${lat} ${lon})`;

export function addressFilter(words: string): string {
  return `full_address ILIKE '%${words}%'`;
}

export function parcelFilter(input: { at?: Position; withinMetres?: number; title?: string }): string {
  if (input.title) return `titles ILIKE '%${input.title}%'`;
  if (!input.at) throw new ValidationError("Give a place ([longitude, latitude]) or a title number.");
  return input.withinMetres ? `DWithin(shape,${point(input.at)},${input.withinMetres},meters)` : `Intersects(shape,${point(input.at)})`;
}

/**
 * A pair from LINZ as [longitude, latitude]. In New Zealand a longitude is
 * always further from zero than 90 and a latitude never is, so a pair that
 * arrives the other way round is told apart and turned.
 */
export function asLonLat(pair: unknown): Position | null {
  if (!Array.isArray(pair) || typeof pair[0] !== "number" || typeof pair[1] !== "number") return null;
  const [a, b] = pair as [number, number];
  const turned: Position = Math.abs(a) <= 90 && Math.abs(b) > 90 ? [b, a] : [a, b];
  return [Math.round(turned[0] * 1e7) / 1e7, Math.round(turned[1] * 1e7) / 1e7];
}

function ringsOf(raw: unknown): Position[][] | null {
  if (!Array.isArray(raw)) return null;
  const rings: Position[][] = [];
  for (const ring of raw) {
    if (!Array.isArray(ring)) return null;
    const points = ring.map(asLonLat);
    if (points.some((entry) => entry === null)) return null;
    rings.push(points as Position[]);
  }
  return rings;
}

/** A parcel's shape as Tohyee keeps shapes, or why it can't be used as one. */
export function parcelShape(geometry: unknown): { geometry: PaddockGeometry | null; problem: string | null } {
  const value = geometry as { type?: unknown; coordinates?: unknown } | null;
  let turned: unknown = null;
  if (value?.type === "Polygon") {
    const rings = ringsOf(value.coordinates);
    turned = rings ? { type: "Polygon", coordinates: rings } : null;
  } else if (value?.type === "MultiPolygon" && Array.isArray(value.coordinates)) {
    const parts = value.coordinates.map(ringsOf);
    turned = parts.every((part) => part !== null) ? { type: "MultiPolygon", coordinates: parts } : null;
  }
  if (!turned) return { geometry: null, problem: "LINZ sent no shape Tohyee can read for this parcel." };
  try {
    return { geometry: parseGeometry(turned), problem: null };
  } catch (error) {
    return { geometry: null, problem: error instanceof Error ? error.message : "The shape couldn't be read." };
  }
}

export type LinzAddress = { addressId: string | null; address: string; locality: string | null; town: string | null; at: Position | null };
export type LinzParcel = {
  parcelId: string | null;
  appellation: string | null;
  intent: string | null;
  landDistrict: string | null;
  titles: string | null;
  /** Measured from the shape, as a paddock's mapped area is. */
  hectares: string | null;
  geometry: PaddockGeometry | null;
  problem: string | null;
};

const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : typeof value === "number" ? String(value) : null);

type Feature = { id?: unknown; geometry?: unknown; properties?: Record<string, unknown> | null };

export function addressesFrom(collection: unknown): LinzAddress[] {
  const features = (collection as { features?: unknown } | null)?.features;
  if (!Array.isArray(features)) throw new UnavailableError("LINZ's answer wasn't a list of addresses.");
  return (features as Feature[]).map((feature) => {
    const properties = feature.properties ?? {};
    const geometry = feature.geometry as { type?: unknown; coordinates?: unknown } | null;
    return {
      addressId: text(properties.address_id),
      address: text(properties.full_address) ?? "(no address)",
      locality: text(properties.suburb_locality),
      town: text(properties.town_city),
      at: geometry?.type === "Point" ? asLonLat(geometry.coordinates) : null,
    };
  });
}

export function parcelsFrom(collection: unknown): LinzParcel[] {
  const features = (collection as { features?: unknown } | null)?.features;
  if (!Array.isArray(features)) throw new UnavailableError("LINZ's answer wasn't a list of parcels.");
  return (features as Feature[]).map((feature) => {
    const properties = feature.properties ?? {};
    const shape = parcelShape(feature.geometry);
    return {
      parcelId: text(properties.id) ?? text(feature.id),
      appellation: text(properties.appellation),
      intent: text(properties.parcel_intent),
      landDistrict: text(properties.land_district),
      titles: text(properties.titles),
      hectares: shape.geometry ? hectaresText(areaHectares(shape.geometry)) : null,
      geometry: shape.geometry,
      problem: shape.problem,
    };
  });
}

const MAX_REASON_LENGTH = 300;

/**
 * LINZ's own words for turning a request down, safe to show and to log: the
 * exception text of its report (or a JSON message, or the page's words), with
 * the key taken out wherever it appears, plain characters only, and cut short.
 * Null when there's nothing to read.
 */
export function linzRefusalReason(body: string, key: string): string | null {
  const raw = body.slice(0, 20_000);
  const fromReport = [...raw.matchAll(/<(?:\w+:)?ExceptionText[^>]*>([\s\S]*?)<\/(?:\w+:)?ExceptionText>/g)].map((match) => match[1]).join(" ");
  let words = fromReport;
  if (!words) {
    try {
      const parsed = JSON.parse(raw) as { message?: unknown; error?: unknown; detail?: unknown } | null;
      const said = [parsed?.message, parsed?.detail, parsed?.error].find((entry) => typeof entry === "string" && entry.trim());
      words = typeof said === "string" ? said : "";
    } catch {
      words = raw.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]*>/g, " ");
    }
  }
  const plain = words
    .replace(/<!\[CDATA\[|\]\]>/g, " ")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, "&")
    .split(key).join("(key)")
    .replace(/([;?&]key=)(?!\(key\))[^\s/&;"')]+/gi, "$1(key)")
    .replace(/[^\x20-\x7e]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!plain) return null;
  return plain.length > MAX_REASON_LENGTH ? `${plain.slice(0, MAX_REASON_LENGTH - 15).trimEnd()}…` : plain;
}

async function ask(key: string, layer: string, filter: string, count: number): Promise<unknown> {
  let response: Response;
  try {
    response = await linzFetch(wfsUrl(key, layer, filter, count), { headers: { accept: "application/json", "user-agent": linzUserAgent() }, signal: AbortSignal.timeout(30_000), redirect: "error" });
  } catch {
    throw new UnavailableError("The LINZ Data Service couldn't be reached.");
  }
  if (response.status === 401 || response.status === 403) throw new ConflictError("LINZ refused the Data Service key. An owner or admin checks it on the farm Map, under Aerial photos.");
  if (response.status === 429) throw new UnavailableError("LINZ says too many requests have been made with this key. Try again later.");
  if (!response.ok) {
    // A request LINZ turns down says why in its answer. Without that, a wrong
    // layer, property or filter can't be told apart from outside the server.
    const reason = response.status === 400 ? linzRefusalReason(await response.text().catch(() => ""), key) : null;
    if (reason) console.warn(`[tohyee] LINZ turned down a ${layer} request (400): ${reason}`);
    throw new UnavailableError(`The LINZ Data Service answered ${response.status}.${reason ? ` LINZ's reason: "${reason}"` : ""}`);
  }
  const body = await response.text();
  if (body.length > MAX_ANSWER_BYTES) throw new UnavailableError("LINZ's answer was bigger than expected. Ask for a smaller area.");
  try {
    return JSON.parse(body);
  } catch {
    // The key isn't repeated: LINZ's own words could carry anything.
    throw new UnavailableError("LINZ's answer wasn't the list expected. The key may be wrong, or the service may have changed.");
  }
}

export async function findAddresses(key: string, words: unknown): Promise<LinzAddress[]> {
  return addressesFrom(await ask(key, ADDRESS_LAYER, addressFilter(filterWords(words, "The address")), MAX_ADDRESSES));
}

export async function findParcels(key: string, input: { at?: unknown; withinMetres?: unknown; title?: unknown }): Promise<LinzParcel[]> {
  const title = input.title === undefined || input.title === null || input.title === "" ? undefined : filterWords(input.title, "The title number", 40);
  const at = input.at === undefined || input.at === null ? undefined : lonLat(input.at, "The place");
  let withinMetres: number | undefined;
  if (input.withinMetres !== undefined && input.withinMetres !== null) {
    if (typeof input.withinMetres !== "number" || !Number.isInteger(input.withinMetres) || input.withinMetres < 1 || input.withinMetres > MAX_WITHIN_METRES) throw new ValidationError(`withinMetres is a whole number from 1 to ${MAX_WITHIN_METRES.toLocaleString("en-NZ")}.`);
    withinMetres = input.withinMetres;
  }
  return parcelsFrom(await ask(key, PARCEL_LAYER, parcelFilter({ at, withinMetres, title }), MAX_PARCELS));
}
