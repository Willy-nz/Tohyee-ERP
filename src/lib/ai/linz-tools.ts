import { type AiTool, type JsonSchema, schema, ToolFileAnswer } from "@/lib/ai/tools";
import { ValidationError } from "@/lib/errors";
import { aerialPhoto, type Colour, fromPixel, LINZ_PHOTO_ATTRIBUTION, MAX_PHOTO_ZOOM, MIN_PHOTO_ZOOM, OUTLINE_COLOUR, PADDOCK_COLOUR, photoFrame, photoInput } from "@/lib/farming/aerial-photo";
import { bounds, GeometryError, type PaddockGeometry, parseGeometry, type Position } from "@/lib/farming/geometry";
import { findAddresses, findParcels, LINZ_DATA_ATTRIBUTION, lonLat, MAX_ADDRESSES, MAX_PARCELS, MAX_WITHIN_METRES } from "@/lib/farming/linz-data";
import { linzKeysForServer, requireBasemapsKey, requireDataKey } from "@/lib/farming/linz-keys";
import { getPaddock, listPaddocks } from "@/lib/farming/paddocks";

/*
 * LINZ for a person's own AI (LZ2-LZ8): finding an address, the land
 * parcels at a place, and an aerial photo of it, so the AI can draw a
 * farm's map with add_paddocks. Tohyee's server asks LINZ with the
 * organisation's own keys; each key is read in a short transaction and
 * LINZ is asked outside it. Nothing from LINZ is kept.
 */

/** A tool that asks LINZ between transactions; `run` does it all in one, for callers with a transaction. */
function stepped(tool: Omit<AiTool, "run" | "runSteps"> & { runSteps: NonNullable<AiTool["runSteps"]> }): AiTool {
  return { ...tool, run: (tx, args, context) => tool.runSteps((work) => work(tx), args, context) };
}

const PLACE: JsonSchema = { type: "array", items: { type: "number" }, minItems: 2, maxItems: 2, description: "[longitude, latitude] in WGS84." };

function shapeGiven(input: unknown): PaddockGeometry {
  try {
    return parseGeometry(input);
  } catch (error) {
    if (error instanceof GeometryError) throw new ValidationError(error.message);
    throw error;
  }
}

const middle = (box: [number, number, number, number]): Position => [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];

export const LINZ_TOOLS: AiTool[] = [
  stepped({
    name: "linz_find_address",
    title: "Find an address with LINZ",
    description: `Looks up a New Zealand street address in LINZ's address list (with the organisation's own LINZ Data Service key) and gives up to ${MAX_ADDRESSES} matches, each with where it is ([longitude, latitude]). Give the number and road, and the locality if you have it, e.g. "405 Grove Burn Road". Use the place with linz_find_parcels or get_aerial_photo. Rural addresses mark the gateway or house, not the whole farm.`,
    level: "read",
    inputSchema: schema({ address: { type: "string", maxLength: 100 } }, ["address"]),
    async runSteps(run, args) {
      const key = requireDataKey((await run((tx) => linzKeysForServer(tx))).dataKey);
      return { addresses: await findAddresses(key, args.address), attribution: LINZ_DATA_ATTRIBUTION };
    },
  }),
  stepped({
    name: "linz_find_parcels",
    title: "Find land parcels with LINZ",
    description:
      `The land parcels (surveyed sections that titles are made of) at a place, within some metres of it (up to ${MAX_WITHIN_METRES.toLocaleString("en-NZ")}), or on a title number, from LINZ: each with its legal description, titles, hectares and shape as GeoJSON in [longitude, latitude], up to ${MAX_PARCELS}. A farm is usually several parcels, and LINZ doesn't say who owns them: check with the person which are theirs (their titles or rates notices say) before using any. Parcels are legal boundaries, not paddocks. A shape can be saved with add_paddocks or set_paddock_boundary, with source "LINZ parcel <its legal description>". Say they came from LINZ and aren't for defining legal boundaries.`,
    level: "read",
    inputSchema: schema({ at: PLACE, withinMetres: { type: "integer", minimum: 1, maximum: MAX_WITHIN_METRES }, title: { type: "string", maxLength: 40, description: "A title number, e.g. OT19C/115." } }),
    async runSteps(run, args) {
      if (args.at === undefined && !args.title) throw new ValidationError("Give a place (at) or a title number.");
      const key = requireDataKey((await run((tx) => linzKeysForServer(tx))).dataKey);
      const parcels = await findParcels(key, { at: args.at, withinMetres: args.withinMetres, title: args.title });
      return { parcels, attribution: LINZ_DATA_ATTRIBUTION };
    },
  }),
  stepped({
    name: "get_aerial_photo",
    title: "Look at an aerial photo of a place",
    description:
      `One aerial photo from LINZ (with the organisation's aerial photo key), north up, as a picture: the square of map tiles around a place, a paddock or a farm's mapped paddocks. zoom ${MIN_PHOTO_ZOOM} to ${MAX_PHOTO_ZOOM} (default 16: about 1.2 km across in Otago and Southland at 3 tiles; each step up halves that); across 2 or 3 tiles (512 or 768 pixels). The answer gives the photo's west, south, east and north edges and metres per pixel, and "corners" with the place under each corner: a pixel's longitude runs evenly from west to east, and its latitude near enough evenly from north to south. With farmId or paddockId the farm's paddocks are drawn in yellow; a shape you give as outline is drawn in red, so you can check a boundary you've traced before saving it. Photos can be a few years old, and fences, hedges and tracks are easy to mistake for each other: a boundary you trace is a first draft. Save it with source "Traced by the AI from the aerial photo: check it" and tell the person to check it on the map.`,
    level: "read",
    inputSchema: schema({
      centre: PLACE,
      farmId: { type: "string", description: "A farm, from list_farms_and_paddocks: its paddocks are drawn, and the photo is centred on them when no centre is given." },
      paddockId: { type: "string", description: "A paddock, from list_farms_and_paddocks: the photo is centred on it." },
      zoom: { type: "integer", minimum: MIN_PHOTO_ZOOM, maximum: MAX_PHOTO_ZOOM },
      across: { type: "integer", enum: [2, 3] },
      outline: { type: "object", description: "A GeoJSON Polygon or MultiPolygon in [longitude, latitude] to draw in red." },
    }),
    async runSteps(run, args) {
      const { zoom, across } = photoInput(args);
      const outline = args.outline === undefined || args.outline === null ? null : shapeGiven(args.outline);
      const given = args.centre === undefined || args.centre === null ? null : lonLat(args.centre, "centre");
      const facts = await run(async (tx) => {
        const key = requireBasemapsKey((await linzKeysForServer(tx)).basemapsKey);
        const paddock = args.paddockId ? await getPaddock(tx, args.paddockId) : null;
        const farmId = args.farmId ? String(args.farmId) : (paddock?.farmId ?? null);
        const paddocks = farmId ? (await listPaddocks(tx, { farmId })).filter((entry) => entry.status === "active" && entry.geometry) : [];
        return { key, paddock, paddocks: paddocks.map((entry) => ({ id: entry.id, name: entry.name, geometry: entry.geometry as PaddockGeometry })) };
      });
      let centre = given;
      if (!centre && facts.paddock) {
        if (!facts.paddock.geometry) throw new ValidationError(`${facts.paddock.name} has no boundary yet, so there's nowhere to centre the photo: give centre.`);
        centre = middle(bounds([facts.paddock.geometry])!);
      }
      if (!centre && outline) centre = middle(bounds([outline])!);
      if (!centre && facts.paddocks.length) centre = middle(bounds(facts.paddocks.map((entry) => entry.geometry))!);
      if (!centre) throw new ValidationError("Give centre ([longitude, latitude]), a paddock with a boundary, or a farm with mapped paddocks. linz_find_address gives an address's place.");
      const frame = photoFrame(centre, zoom, across);
      const shapes: Array<{ geometry: PaddockGeometry; colour: Colour }> = facts.paddocks.map((entry) => ({ geometry: entry.geometry, colour: PADDOCK_COLOUR }));
      if (outline) shapes.push({ geometry: outline, colour: OUTLINE_COLOUR });
      const photo = await aerialPhoto(facts.key, frame, shapes);
      const answer = {
        photo: {
          zoom: frame.zoom,
          widthPx: frame.widthPx,
          heightPx: frame.heightPx,
          west: frame.west,
          south: frame.south,
          east: frame.east,
          north: frame.north,
          metresPerPixel: frame.metresPerPixel,
          corners: { topLeft: fromPixel(frame, 0, 0), topRight: fromPixel(frame, frame.widthPx, 0), bottomLeft: fromPixel(frame, 0, frame.heightPx), bottomRight: fromPixel(frame, frame.widthPx, frame.heightPx) },
          centre: fromPixel(frame, frame.widthPx / 2, frame.heightPx / 2),
          ...(photo.missingTiles ? { note: `LINZ has no photo for ${photo.missingTiles} of the ${across * across} tiles: they're grey.` } : {}),
        },
        drawn: { paddocksInYellow: facts.paddocks.map((entry) => entry.name), outlineInRed: outline !== null },
        attribution: LINZ_PHOTO_ATTRIBUTION,
      };
      return new ToolFileAnswer(answer, { uri: `tohyee://aerial-photo/${frame.zoom}/${frame.tileX}/${frame.tileY}/${across}.png`, fileName: `aerial-${frame.zoom}-${frame.tileX}-${frame.tileY}.png`, contentType: "image/png", content: photo.png });
    },
  }),
];
