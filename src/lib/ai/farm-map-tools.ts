import { type AiTool, DATE, type JsonSchema, schema } from "@/lib/ai/tools";
import type { OrgTx } from "@/lib/db/org-transaction";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { requireBooks } from "@/lib/farming/animals";
import { addMapAsset } from "@/lib/farming/map-assets";
import { ASSET_KINDS } from "@/lib/farming/map-assets-rules";
import { addPaddock, listFarms, type Paddock, saveFarm, setBoundary, updatePaddock } from "@/lib/farming/paddocks";

/*
 * AI tools that set up a farm's map (AIM1-AIM7): renaming a farm, adding
 * paddocks, renaming one or changing its effective area, giving it a
 * boundary, and adding map assets (troughs, gates, fences and the like). Each calls the service its
 * screen calls, so the same rules, farm access and history apply.
 *
 * Paddocks are at "Make and post": plans, stocking and costs per hectare
 * rest on their areas, and the screens keep them for bookkeepers and up.
 * Map assets are at "Make drafts": they're notes on the map and change no
 * figure. Splitting, merging and removing stay with a person.
 */

const MAX_PADDOCKS = 200;
const AI_BOUNDARY_SOURCE = "Given by the AI";

const FARM_ID: JsonSchema = { type: "string", description: "The farm, from list_farms_and_paddocks. Leave out when there's only one." };
const PADDOCK: JsonSchema = { type: "string", description: "The paddock's id, from list_farms_and_paddocks." };
const HECTARES: JsonSchema = { type: "string", description: "Effective (grazed) hectares, a decimal to two places, e.g. \"12.50\"." };
const GEOMETRY: JsonSchema = {
  type: "object",
  description:
    "The boundary as a GeoJSON Polygon or MultiPolygon: coordinates are [longitude, latitude] in WGS84 (not NZTM), and each ring's last point repeats its first. Give a shape that came from somewhere: a mapping file, coordinates the person gave, a LINZ parcel (linz_find_parcels), or one you traced on an aerial photo (get_aerial_photo, checked by drawing it back as its outline). Say which in source. Never make one up.",
};
const SOURCE: JsonSchema = { type: "string", maxLength: 200, description: "Where the shape came from, e.g. \"From the farm map file emailed 3 Dec 2026\", \"LINZ parcel Lot 2 DP 12345\" or \"Traced by the AI from the aerial photo: check it\"." };
const POSITION: JsonSchema = { type: "array", items: { type: "number" }, minItems: 2, maxItems: 2, description: "[longitude, latitude] in WGS84." };

async function farmFor(tx: OrgTx, farmId: unknown): Promise<string> {
  if (farmId !== undefined && farmId !== null && farmId !== "") return String(farmId);
  const farms = (await listFarms(tx)).filter((farm) => farm.isActive);
  if (farms.length === 1) return farms[0].id;
  if (farms.length === 0) throw new ValidationError("There are no farms yet.");
  throw new ValidationError(`There are ${farms.length} farms: give farmId (list_farms_and_paddocks lists them).`);
}

const source = (given: unknown): string => (typeof given === "string" && given.trim() ? given.trim() : AI_BOUNDARY_SOURCE);

/** A paddock without its points: the shape can run to thousands of them, and get_paddock gives it. */
function brief(paddock: Paddock) {
  return {
    id: paddock.id,
    farmId: paddock.farmId,
    name: paddock.name,
    effectiveHa: paddock.effectiveHa,
    mappedHa: paddock.mappedHa,
    boundarySource: paddock.boundarySource,
    status: paddock.status,
    createdOn: paddock.createdOn,
  };
}

export const FARM_MAP_TOOLS: AiTool[] = [
  {
    name: "update_farm",
    title: "Rename a farm or change its notes",
    description: "Renames a farm or changes its notes, as Rename does on the farm. Its paddocks, stock and history stay with it. Only what you give changes. Adding and archiving farms stay with a person. Bookkeepers and up.",
    level: "post",
    inputSchema: schema({ farmId: { type: "string", description: "The farm, from list_farms_and_paddocks." }, name: { type: "string", maxLength: 100 }, notes: { type: ["string", "null"], maxLength: 1000, description: "null clears them." } }, ["farmId"]),
    run: async (tx, args) => {
      requireBooks(tx, "Changing a farm");
      if (args.name === undefined && args.notes === undefined) throw new ValidationError("Give a name or notes to change.");
      const farm = (await listFarms(tx)).find((row) => row.id === String(args.farmId));
      if (!farm) throw new NotFoundError("Farm not found.");
      const farms = await saveFarm(tx, { id: farm.id, name: args.name ?? farm.name, ...(args.notes !== undefined ? { notes: args.notes } : {}) });
      return { farm: farms.find((row) => row.id === farm.id) };
    },
  },
  {
    name: "add_paddocks",
    title: "Add paddocks to a farm",
    description:
      `Adds one or more paddocks to a farm, as Paddocks › Add does: each with its name, and optionally its effective hectares and its boundary. All of them are added, or none: a name the farm already has, or a shape that isn't valid, refuses the lot and says which. Use the names and areas the person or their papers give (a soil report, a farm map); leave out an area you don't have rather than guessing. At most ${MAX_PADDOCKS} at a time. Bookkeepers and up.`,
    level: "post",
    inputSchema: schema(
      {
        farmId: FARM_ID,
        paddocks: {
          type: "array",
          minItems: 1,
          maxItems: MAX_PADDOCKS,
          items: {
            type: "object",
            properties: { name: { type: "string", maxLength: 60 }, effectiveHa: HECTARES, geometry: GEOMETRY },
            required: ["name"],
          },
        },
        onDate: { ...DATE, description: "The day the paddocks start from (YYYY-MM-DD). Default today." },
        source: SOURCE,
      },
      ["paddocks"],
    ),
    run: async (tx, args) => {
      requireBooks(tx, "Adding paddocks");
      const farmId = await farmFor(tx, args.farmId);
      if (!Array.isArray(args.paddocks) || args.paddocks.length === 0) throw new ValidationError("Give at least one paddock.");
      if (args.paddocks.length > MAX_PADDOCKS) throw new ValidationError(`At most ${MAX_PADDOCKS} paddocks at a time.`);
      const added = [];
      for (const raw of args.paddocks as Array<Record<string, unknown> | null>) {
        const paddock = raw ?? {};
        added.push(
          await addPaddock(tx, {
            farmId,
            name: paddock.name,
            effectiveHa: paddock.effectiveHa,
            geometry: paddock.geometry,
            onDate: args.onDate,
            ...(paddock.geometry ? { source: source(args.source) } : {}),
          }),
        );
      }
      return { paddocks: added.map(brief) };
    },
  },
  {
    name: "update_paddock",
    title: "Rename a paddock or change its area",
    description: "Renames a paddock or changes its effective hectares, as Edit does on the paddock. Its history stays with it. Only what you give changes. Bookkeepers and up.",
    level: "post",
    inputSchema: schema({ paddockId: PADDOCK, name: { type: "string", maxLength: 60 }, effectiveHa: HECTARES }, ["paddockId"]),
    run: async (tx, args) => {
      requireBooks(tx, "Changing a paddock");
      if (args.name === undefined && args.effectiveHa === undefined) throw new ValidationError("Give a name or an effective area to change.");
      return { paddock: brief(await updatePaddock(tx, args.paddockId, { name: args.name, effectiveHa: args.effectiveHa })) };
    },
  },
  {
    name: "set_paddock_boundary",
    title: "Give a paddock its boundary",
    description:
      "Saves a new version of a paddock's boundary, as drawing it on the map does; earlier versions are kept, and the mapped hectares are measured from the shape. The paddock's effective hectares don't change: use update_paddock for that. Bookkeepers and up.",
    level: "post",
    inputSchema: schema({ paddockId: PADDOCK, geometry: GEOMETRY, source: SOURCE }, ["paddockId", "geometry"]),
    run: async (tx, args) => {
      requireBooks(tx, "Changing a paddock's boundary");
      const paddock = await setBoundary(tx, args.paddockId, { geometry: args.geometry, source: source(args.source) });
      return { paddock: brief(paddock), boundaryVersions: paddock.boundaries.length };
    },
  },
  {
    name: "add_farm_map_asset",
    title: "Add a trough, gate, fence or the like to a farm's map",
    description:
      "Adds something to a farm's map besides paddocks, as the map's Add does: a point (trough, gate, water point, shed, bore, tank, yards, culvert) with `point`, or a line (fence, water pipe, race, drain) with `line` (2 to 500 points). Check list_farm_map_assets first so the same thing isn't added twice. Only give a place that came from the person or a real source: never guess one.",
    level: "draft",
    inputSchema: schema(
      {
        farmId: FARM_ID,
        kind: { type: "string", enum: [...ASSET_KINDS] },
        name: { type: "string", maxLength: 100 },
        note: { type: "string", maxLength: 500 },
        point: POSITION,
        line: { type: "array", items: POSITION, minItems: 2, maxItems: 500 },
      },
      ["kind", "name"],
    ),
    run: async (tx, args) => ({ asset: await addMapAsset(tx, { farmId: await farmFor(tx, args.farmId), kind: args.kind, name: args.name, note: args.note, point: args.point, line: args.line }) }),
  },
];
