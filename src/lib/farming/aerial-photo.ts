import { ConflictError, UnavailableError, ValidationError } from "@/lib/errors";
import { type PaddockGeometry, type Position, toWorld } from "@/lib/farming/geometry";
import { linzFetch, linzUserAgent } from "@/lib/farming/linz-data";
import { decodePng, encodePng, PngError } from "@/lib/farming/vegetation/png";

/*
 * One aerial photo of a place for a person's own AI to look at (LZ6-LZ8):
 * a square of LINZ Basemaps tiles, fetched by Tohyee's server with the
 * organisation's own Basemaps key (the owner's decision, 3 Dec 2026; the
 * maps people see still load straight from LINZ in their browser), joined
 * into one PNG with shapes drawn over it. Nothing is kept. Server-only.
 */

export const TILE_PIXELS = 256;
export const MIN_PHOTO_ZOOM = 10;
export const MAX_PHOTO_ZOOM = 20;
export const LINZ_PHOTO_ATTRIBUTION = "Aerial photo from LINZ Basemaps (CC BY 4.0, LINZ and its imagery partners).";
const MAX_TILE_BYTES = 2 * 1024 * 1024;
const EARTH_METRES = 40_075_016.686;

export type PhotoFrame = {
  zoom: number;
  /** Tiles along each side, and the top-left tile (XYZ numbering). */
  across: number;
  tileX: number;
  tileY: number;
  widthPx: number;
  heightPx: number;
  west: number;
  south: number;
  east: number;
  north: number;
  metresPerPixel: number;
};

const round7 = (value: number) => Math.round(value * 1e7) / 1e7;

/** Longitude and latitude of a place in the Web Mercator world square (0 to 1 each way). */
export function fromWorld(x: number, y: number): Position {
  return [x * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI];
}

/** The square of whole tiles around a place: the tile holding it in the middle (3 across), or the nearest four (2 across). */
export function photoFrame(centre: Position, zoom: number, across: 2 | 3): PhotoFrame {
  const count = 2 ** zoom;
  const [wx, wy] = toWorld(centre);
  const fx = wx * count;
  const fy = wy * count;
  const start = (value: number) => (across === 3 ? Math.floor(value) - 1 : Math.round(value) - 1);
  const tileX = Math.min(count - across, Math.max(0, start(fx)));
  const tileY = Math.min(count - across, Math.max(0, start(fy)));
  const [west, north] = fromWorld(tileX / count, tileY / count);
  const [east, south] = fromWorld((tileX + across) / count, (tileY + across) / count);
  return {
    zoom,
    across,
    tileX,
    tileY,
    widthPx: across * TILE_PIXELS,
    heightPx: across * TILE_PIXELS,
    west: round7(west),
    south: round7(south),
    east: round7(east),
    north: round7(north),
    metresPerPixel: Math.round(((Math.cos((centre[1] * Math.PI) / 180) * EARTH_METRES) / (TILE_PIXELS * count)) * 100) / 100,
  };
}

/** Where a place falls on the photo, in pixels from its top-left corner (it may be off the photo). */
export function toPixel(frame: PhotoFrame, position: Position): [number, number] {
  const count = 2 ** frame.zoom;
  const [wx, wy] = toWorld(position);
  return [(wx * count - frame.tileX) * TILE_PIXELS, (wy * count - frame.tileY) * TILE_PIXELS];
}

/** The place under a pixel of the photo. */
export function fromPixel(frame: PhotoFrame, x: number, y: number): Position {
  const count = 2 ** frame.zoom;
  const [lon, lat] = fromWorld((frame.tileX + x / TILE_PIXELS) / count, (frame.tileY + y / TILE_PIXELS) / count);
  return [round7(lon), round7(lat)];
}

export type Colour = [number, number, number];
export const PADDOCK_COLOUR: Colour = [255, 221, 0];
export const OUTLINE_COLOUR: Colour = [255, 48, 48];

function dot(pixels: Uint8Array, size: number, x: number, y: number, colour: Colour): void {
  if (x < 0 || y < 0 || x >= size || y >= size) return;
  const at = (y * size + x) * 4;
  pixels[at] = colour[0];
  pixels[at + 1] = colour[1];
  pixels[at + 2] = colour[2];
  pixels[at + 3] = 255;
}

/** A two-pixel line between two places on the picture; the part off the picture is skipped. */
function line(pixels: Uint8Array, size: number, from: [number, number], to: [number, number], colour: Colour): void {
  let [x0, y0] = from.map(Math.round);
  const [x1, y1] = to.map(Math.round);
  // A line that's wholly off one side isn't walked: a shape can be far bigger than the photo.
  if ((x0 < 0 && x1 < 0) || (y0 < 0 && y1 < 0) || (x0 >= size && x1 >= size) || (y0 >= size && y1 >= size)) return;
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let error = dx + dy;
  for (let steps = 0; steps < 200_000; steps += 1) {
    dot(pixels, size, x0, y0, colour);
    dot(pixels, size, x0 + 1, y0, colour);
    dot(pixels, size, x0, y0 + 1, colour);
    if (x0 === x1 && y0 === y1) break;
    const twice = 2 * error;
    if (twice >= dy) {
      error += dy;
      x0 += sx;
    }
    if (twice <= dx) {
      error += dx;
      y0 += sy;
    }
  }
}

/** Draws a shape's outlines (and holes) over the picture. */
export function drawShape(pixels: Uint8Array, frame: PhotoFrame, geometry: PaddockGeometry, colour: Colour): void {
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  for (const polygon of polygons) {
    for (const ring of polygon) {
      for (let index = 0; index + 1 < ring.length; index += 1) line(pixels, frame.widthPx, toPixel(frame, ring[index]), toPixel(frame, ring[index + 1]), colour);
    }
  }
}

/** Puts one tile's pixels (RGB or RGBA, 256 or 512 square) into the picture at its place. Grey where LINZ has no photo. */
export function placeTile(pixels: Uint8Array, frame: PhotoFrame, column: number, row: number, png: Uint8Array | null): void {
  const size = frame.widthPx;
  if (!png) {
    for (let y = 0; y < TILE_PIXELS; y += 1) for (let x = 0; x < TILE_PIXELS; x += 1) dot(pixels, size, column * TILE_PIXELS + x, row * TILE_PIXELS + y, [128, 128, 128]);
    return;
  }
  const tile = decodePng(png, { maxPixels: 1024 * 1024 });
  const step = tile.width / TILE_PIXELS;
  if (tile.width !== tile.height || (step !== 1 && step !== 2) || tile.bitDepth !== 8 || tile.channels < 3) throw new PngError("That isn't a map tile Tohyee reads.");
  for (let y = 0; y < TILE_PIXELS; y += 1) {
    for (let x = 0; x < TILE_PIXELS; x += 1) {
      const from = (y * step * tile.width + x * step) * tile.channels;
      dot(pixels, size, column * TILE_PIXELS + x, row * TILE_PIXELS + y, [tile.data[from], tile.data[from + 1], tile.data[from + 2]]);
    }
  }
}

export function aerialTilePngUrl(tile: { z: number; x: number; y: number }, key: string): string {
  return `https://basemaps.linz.govt.nz/v1/tiles/aerial/3857/${tile.z}/${tile.x}/${tile.y}.png?api=${encodeURIComponent(key)}`;
}

async function fetchTile(tile: { z: number; x: number; y: number }, key: string): Promise<Uint8Array | null> {
  let response: Response;
  try {
    response = await linzFetch(aerialTilePngUrl(tile, key), { headers: { accept: "image/png", "user-agent": linzUserAgent() }, signal: AbortSignal.timeout(20_000), redirect: "error" });
  } catch {
    throw new UnavailableError("LINZ Basemaps couldn't be reached for the aerial photo.");
  }
  // LINZ answers 204 or 404 where it has no photo.
  if (response.status === 204 || response.status === 404) return null;
  if (response.status === 400 || response.status === 401 || response.status === 403) throw new ConflictError("LINZ refused the aerial photo key: it has probably run out (standard keys last 90 days). An owner or admin gets a new one on the farm Map, under Aerial photos.");
  if (response.status === 429) throw new UnavailableError("LINZ says too many photos have been asked for with this key. Try again later.");
  if (!response.ok) throw new UnavailableError(`LINZ Basemaps answered ${response.status}.`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length > MAX_TILE_BYTES) throw new UnavailableError("LINZ's photo was bigger than expected.");
  return bytes.length ? bytes : null;
}

export function photoInput(input: { zoom?: unknown; across?: unknown }): { zoom: number; across: 2 | 3 } {
  const zoom = input.zoom === undefined || input.zoom === null ? 16 : input.zoom;
  if (typeof zoom !== "number" || !Number.isInteger(zoom) || zoom < MIN_PHOTO_ZOOM || zoom > MAX_PHOTO_ZOOM) throw new ValidationError(`zoom is a whole number from ${MIN_PHOTO_ZOOM} to ${MAX_PHOTO_ZOOM}.`);
  const across = input.across === undefined || input.across === null ? 3 : input.across;
  if (across !== 2 && across !== 3) throw new ValidationError("across is 2 or 3 (tiles along each side).");
  return { zoom, across };
}

/** Fetches the tiles for a frame, joins them and draws the shapes over them. */
export async function aerialPhoto(key: string, frame: PhotoFrame, shapes: ReadonlyArray<{ geometry: PaddockGeometry; colour: Colour }>): Promise<{ png: Buffer; missingTiles: number }> {
  const places = Array.from({ length: frame.across * frame.across }, (_, index) => ({ column: index % frame.across, row: Math.floor(index / frame.across) }));
  const tiles = await Promise.all(places.map((place) => fetchTile({ z: frame.zoom, x: frame.tileX + place.column, y: frame.tileY + place.row }, key)));
  const pixels = new Uint8Array(frame.widthPx * frame.heightPx * 4);
  try {
    places.forEach((place, index) => placeTile(pixels, frame, place.column, place.row, tiles[index]));
  } catch (error) {
    if (error instanceof PngError) throw new UnavailableError("LINZ sent the photo as a kind of picture Tohyee can't read.");
    throw error;
  }
  for (const shape of shapes) drawShape(pixels, frame, shape.geometry, shape.colour);
  return { png: encodePng(frame.widthPx, frame.heightPx, pixels), missingTiles: tiles.filter((tile) => tile === null).length };
}
