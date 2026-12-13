import { randomUUID } from "node:crypto";
import { writeAuditEvent } from "@/lib/audit";
import type { OrgTx } from "@/lib/db/org-transaction";
import { HttpError, NotFoundError, ValidationError } from "@/lib/errors";
import { parseChartFormat, parseVisualDefaults, SECOND_GROUPING, SECOND_GROUPING_REQUIRED, type ChartFormat, type VisualDefaults } from "@/lib/analytics/chart-format";
import { findTheme } from "@/lib/analytics/themes";
import { parseButton, parseDirectoryItem, parseImage, parseReportItem, parseShape, parseSignoff, type ButtonItem, type DirectoryItem, type ImageItem, type ItemVisual, type ReportItem, type ShapeItem, type SignoffItem } from "@/lib/analytics/items";
import { MAX_RICH_TEXT } from "@/lib/analytics/rich-text";
import { checkDashboardImages } from "@/lib/analytics/images";
import { customThemeId, parseThemeChoice, type ReportTheme } from "@/lib/charts/report-themes";
import { listTables, runBuiltQuery } from "@/lib/analytics/engine";
import { TILE_HEIGHTS, TILE_WIDTHS, type TileHeight, type TileWidth } from "@/lib/analytics/layout";
import { pageForSaving, pagePictureIds, parsePages, reportPages, type ReportPage, tilePage } from "@/lib/analytics/pages";
import { isRangeStyle, parseSlicerExtras, slicerValueFields, type SlicerSetting } from "@/lib/analytics/slicers";
import { parseBookmarks, type Bookmark } from "@/lib/analytics/bookmarks";
import { parsePageFilters, parseTileDates, type TileDates } from "@/lib/analytics/report-filters";
import { DRILLABLE, INTERACTION_MODES, parseDrill, type InteractionMode, type TileDrill } from "@/lib/analytics/report-view";
import {
  buildDistinctValuesSql,
  buildPivotDrillSql,
  buildPivotSql,
  buildTileSql,
  type ColumnInfo,
  type DashboardFilters,
  MAX_PIVOT_DRILL_ROWS,
  MAX_PIVOT_CELLS,
  MAX_ROWS,
  parseFilter,
  parseTileQuery,
  type PivotColumn,
  type PivotDrillResult,
  type PivotDrillSelection,
  type PivotRow,
  type QueryDates,
  type QueryResult,
  quoteIdentifier,
  sourceSql,
  type TileQuery,
  type TrendPoint,
  type Visual,
} from "@/lib/analytics/query";
import { requireAnalytics } from "@/lib/analytics/sources";
import { quickTotal, shareOf } from "@/lib/analytics/quick-calcs";
import { parseParameters, parseSwitches, tileParameters, type NumberParameter, type TileSwitches } from "@/lib/analytics/parameters";
import { modelTables, questionTables, tablesWithModel, type AnalyticsModel } from "@/lib/analytics/model";
import { type DatePreset, isDatePreset, presetRange } from "@/lib/analytics/date-ranges";
import { todayIsoDate } from "@/lib/dates";
import { PaperError, parsePaper, type PaperSettings } from "@/lib/analytics/paper";
import { getOrganisationSettings } from "@/lib/organisations/settings";
import { dashboardVersionDefinition, describeChange, listDashboardVersions, recordDashboardVersion, type DashboardVersion } from "@/lib/analytics/dashboard-history";

/** Analytics dashboards (step 3): tiles of questions about loaded tables. */

export type { TileHeight, TileWidth } from "@/lib/analytics/layout";

/** A chart or table, or a non-data item: text (with values), an image, a shape or a button. */
export type TileVisual = Visual | ItemVisual;

/**
 * Commentary the connected AI wrote in a text tile:
 * "suggested" until a person accepts it, as report commentary is (decision
 * 446). Only the server sets it: the AI's tool writes it, a person's Accept
 * changes it, and an ordinary save carries it over unchanged.
 */
export type TileCommentary = {
  status: "suggested" | "accepted";
  /** How it came, e.g. AI key "Claude". */
  via: string;
  /** The person whose AI wrote it. */
  byEmail: string;
  writtenAt: string;
  /** The report's dates when it was written (null: all time). */
  about: { from: string | null; to: string | null };
  acceptedByEmail?: string;
  acceptedAt?: string;
};

export type Tile = {
  id: string;
  title: string;
  visual: TileVisual;
  width: TileWidth;
  /** Left out: medium. */
  height?: TileHeight;
  /** A text card's question is optional: one total per value, for {Value} in its text. Images, shapes and buttons have none. */
  query: TileQuery | null;
  /** A text card's notes (plain text; blank lines start a new paragraph). */
  text?: string;
  /** "rich": the notes use bold, italic, links, lists and {Value}; left out, plain text as before. */
  textFormat?: "rich";
  /** A text tile the AI wrote as commentary. */
  commentary?: TileCommentary;
  image?: ImageItem;
  /** An accounting report shown on the page. */
  report?: ReportItem;
  shape?: ShapeItem;
  button?: ButtonItem;
  /** A sign-off for a printed report. */
  signoff?: SignoffItem;
  /** The organisation's directory. */
  directory?: DirectoryItem;
  /** How the chart looks; left out, it looks as it always has. */
  format?: ChartFormat;
  /** The report page it's on; left out, the first page. */
  page?: string;
  /** Drill-down levels: the first is what it's grouped by. */
  drill?: TileDrill;
  /** How a click on this tile changes others, by their id; left out, they're filtered. */
  interactions?: Record<string, InteractionMode>;
  /** Its own dates, in place of the report's. */
  dates?: TileDates;
  /** What the reader can switch: one value at a time, or another grouping. */
  switches?: TileSwitches;
};

/** A slicer: its column, and its style, second level, pages and look. */
export type Slicer = SlicerSetting;

export type DashboardSettings = {
  from: string | null;
  to: string | null;
  /** Dates that move with today, e.g. "this financial year"; `from` and `to` are then worked out when it's read. */
  preset: DatePreset | null;
  slicers: Slicer[];
  /** The report's theme: a built-in theme's id or "custom:<id>"; left out, Tohyee's. */
  theme?: string;
  /** Optional report library cover. One of this report's uploaded image IDs. */
  coverImageId?: string;
  /** A default format per chart type for this report; a tile's own settings win. */
  visualDefaults?: VisualDefaults;
  /** The report's pages; left out, one page. */
  pages?: ReportPage[];
  /** Saved views of the report: a page, dates, slicer choices and hidden tiles. */
  bookmarks?: Bookmark[];
  /** What-if parameters: numbers the reader chooses, used as @name in formulas. */
  parameters?: NumberParameter[];
  /** How the report prints; left out, A4 landscape with no contents sheet. */
  paper?: PaperSettings;
};

/** Today and the organisation's balance date, for dates that move. */
export type DateContext = { today: string; yearEndMonth: number };

export async function dateContext(tx: OrgTx): Promise<DateContext> {
  return { today: todayIsoDate(), yearEndMonth: (await getOrganisationSettings(tx)).financialYearEndMonth };
}

export type Dashboard = {
  id: string;
  name: string;
  description: string | null;
  settings: DashboardSettings;
  tiles: Tile[];
  /** The organisation's theme the report uses, when it uses one (read with the report, so report viewers see it too). */
  customTheme?: ReportTheme | null;
  /** Goes up by one with every save; a save names the version it started from. */
  version: number;
  createdByEmail: string;
  createdAt: string;
  updatedByEmail: string;
  updatedAt: string;
};

const VISUALS: TileVisual[] = ["column", "bar", "line", "area", "combo", "pie", "donut", "kpi", "table", "pivot", "text", "waterfall", "funnel", "gauge", "bullet", "scatter", "histogram", "boxplot", "treemap", "heatmap", "calendar", "sankey", "filledmap", "pointmap", "image", "shape", "button", "report", "signoff", "directory"];
/** Charts that can show one total, with no grouping. */
const UNGROUPED: TileVisual[] = ["table", "kpi", "pivot", "gauge", "bullet"];
export const MAX_TILES = 40;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

type Row = {
  id: string;
  name: string;
  description: string | null;
  settings: Partial<DashboardSettings>;
  tiles: Tile[];
  version: number;
  created_by_email: string;
  created_at: Date;
  updated_by_email: string;
  updated_at: Date;
};

function toDashboard(row: Row, dates: DateContext): Dashboard {
  const preset = isDatePreset(row.settings.preset) ? row.settings.preset : null;
  const range = preset ? presetRange(preset, dates.today, dates.yearEndMonth) : { from: row.settings.from ?? null, to: row.settings.to ?? null };
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    settings: {
      ...range,
      preset,
      slicers: row.settings.slicers ?? [],
      ...(row.settings.theme ? { theme: row.settings.theme } : {}),
      ...(row.settings.coverImageId ? { coverImageId: row.settings.coverImageId } : {}),
      ...(row.settings.visualDefaults ? { visualDefaults: row.settings.visualDefaults } : {}),
      ...(row.settings.pages?.length ? { pages: row.settings.pages } : {}),
      ...(row.settings.bookmarks?.length ? { bookmarks: row.settings.bookmarks } : {}),
      ...(row.settings.parameters?.length ? { parameters: row.settings.parameters } : {}),
      ...(row.settings.paper ? { paper: row.settings.paper } : {}),
    },
    tiles: row.tiles,
    version: Number(row.version),
    createdByEmail: row.created_by_email,
    createdAt: new Date(row.created_at).toISOString(),
    updatedByEmail: row.updated_by_email,
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

const COLUMNS = "id::text, name, description, settings, tiles, version, created_by_email, created_at, updated_by_email, updated_at";

/**
 * Who's looking: a report viewer sees only the dashboards
 * shared with them; everyone else in the organisation sees them all.
 */
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A stored commentary mark, or nothing when it isn't one (it's dropped, never refused: only the server writes it). */
function parseCommentary(input: unknown): TileCommentary | undefined {
  if (!input || typeof input !== "object" || Array.isArray(input)) return undefined;
  const raw = input as Record<string, unknown>;
  const words = (value: unknown, most: number) => (typeof value === "string" && value.length > 0 && value.length <= most ? value : null);
  const day = (value: unknown) => (typeof value === "string" && ISO_DAY.test(value) ? value : null);
  const via = words(raw.via, 200);
  const byEmail = words(raw.byEmail, 320);
  const writtenAt = words(raw.writtenAt, 40);
  if ((raw.status !== "suggested" && raw.status !== "accepted") || !via || !byEmail || !writtenAt) return undefined;
  const about = raw.about && typeof raw.about === "object" ? (raw.about as Record<string, unknown>) : {};
  const acceptedByEmail = words(raw.acceptedByEmail, 320);
  const acceptedAt = words(raw.acceptedAt, 40);
  return {
    status: raw.status,
    via,
    byEmail,
    writtenAt,
    about: { from: day(about.from), to: day(about.to) },
    ...(raw.status === "accepted" && acceptedByEmail && acceptedAt ? { acceptedByEmail, acceptedAt } : {}),
  };
}

/**
 * An ordinary save can't make, accept or relabel commentary: each
 * tile keeps the mark the saved report has for it, whatever was sent, and a
 * tile that had none gets none.
 */
function carryCommentary(current: Tile[], next: Tile[], throughAi = false): Tile[] {
  const before = new Map(current.flatMap((tile) => (tile.commentary ? [[tile.id, tile] as const] : [])));
  return next.map((tile) => {
    const rest: Tile = { ...tile };
    delete rest.commentary;
    const was = tile.visual === "text" ? before.get(tile.id) : undefined;
    if (!was?.commentary) return rest;
    // Words an AI changes after a person accepted them need checking again.
    const reworded = throughAi && was.commentary.status === "accepted" && (was.text ?? "") !== (tile.text ?? "");
    const mark = was.commentary;
    return { ...rest, commentary: reworded ? { status: "suggested", via: mark.via, byEmail: mark.byEmail, writtenAt: mark.writtenAt, about: mark.about } : mark };
  });
}

export type DashboardReader = { userId: string | null; reportViewer: boolean };

const EVERYONE: DashboardReader = { userId: null, reportViewer: false };

export async function listDashboards(tx: OrgTx, reader: DashboardReader = EVERYONE): Promise<Dashboard[]> {
  const result = reader.reportViewer
    ? await tx.query<Row>(
        `select ${COLUMNS} from analytics_dashboards d
          where exists (select 1 from analytics_dashboard_shares s where s.dashboard_id = d.id and s.user_id = $1)
          order by name, id`,
        [reader.userId ?? ""],
      )
    : await tx.query<Row>(`select ${COLUMNS} from analytics_dashboards order by name, id`);
  const dates = await dateContext(tx);
  return result.rows.map((row) => toDashboard(row, dates));
}

export async function getDashboard(tx: OrgTx, id: string, reader: DashboardReader = EVERYONE): Promise<Dashboard> {
  const dashboardId = /^\d{1,18}$/.test(id) ? id : "0";
  const result = await tx.query<Row>(`select ${COLUMNS} from analytics_dashboards where id = $1`, [dashboardId]);
  // Not shared reads as not found, so dashboards can't be probed.
  if (!result.rows[0]) throw new NotFoundError("That dashboard wasn't found.");
  if (reader.reportViewer) {
    const shared = await tx.query("select 1 from analytics_dashboard_shares where dashboard_id = $1 and user_id = $2", [dashboardId, reader.userId ?? ""]);
    if (shared.rows.length === 0) throw new NotFoundError("That dashboard wasn't found.");
  }
  const read = toDashboard(result.rows[0], await dateContext(tx));
  // A report viewer (a client) sees commentary only once a person has accepted it.
  const dashboard = reader.reportViewer ? { ...read, tiles: read.tiles.filter((tile) => tile.commentary?.status !== "suggested") } : read;
  const custom = customThemeId(dashboard.settings.theme);
  return custom ? { ...dashboard, customTheme: await findTheme(tx, custom) } : dashboard;
}

/** The report viewers a dashboard is shared with (user ids). */
export async function dashboardShares(tx: OrgTx, id: string): Promise<string[]> {
  const dashboard = await getDashboard(tx, id);
  const result = await tx.query<{ user_id: string }>("select user_id from analytics_dashboard_shares where dashboard_id = $1 order by user_id", [dashboard.id]);
  return result.rows.map((row) => row.user_id);
}

/**
 * Shares a dashboard with exactly these people (replacing the list). Only
 * the organisation's report viewers can be chosen; everyone else already
 * sees every dashboard. `reportViewerIds` comes from the core database,
 * looked up before the transaction.
 */
export async function setDashboardShares(tx: OrgTx, id: string, input: unknown, reportViewerIds: ReadonlySet<string>): Promise<string[]> {
  await requireAnalytics(tx);
  const dashboard = await getDashboard(tx, id);
  if (!Array.isArray(input) || input.some((entry) => typeof entry !== "string")) throw new ValidationError("userIds must be a list.");
  const wanted = [...new Set(input as string[])];
  const stranger = wanted.find((userId) => !reportViewerIds.has(userId));
  if (stranger) throw new ValidationError("Dashboards can only be shared with this organisation's report viewers.");
  await tx.query("delete from analytics_dashboard_shares where dashboard_id = $1 and not (user_id = any($2::text[]))", [dashboard.id, wanted]);
  for (const userId of wanted) {
    await tx.query(
      `insert into analytics_dashboard_shares (dashboard_id, user_id, shared_by_email) values ($1, $2, $3)
       on conflict (dashboard_id, user_id) do nothing`,
      [dashboard.id, userId, tx.actor.email],
    );
  }
  await writeAuditEvent(tx, {
    eventType: "analytics.dashboard_shared",
    entityType: "analytics_dashboard",
    entityId: dashboard.id,
    details: { name: dashboard.name, sharedWith: wanted.length },
  });
  return dashboardShares(tx, dashboard.id);
}

/**
 * The dashboard filters a reader may use. Report viewers can only slice by
 * the dashboard's own slicers, so they can't ask about other columns.
 */
export function allowedFilters(dashboard: Dashboard, filters: DashboardFilters, reader: DashboardReader): DashboardFilters {
  if (!reader.reportViewer) return filters;
  // A hierarchy slicer's second level too; range slicers go through `rangeFilters`.
  const slicerFields = slicerValueFields(dashboard.settings.slicers);
  const values = Object.fromEntries(Object.entries(filters.values ?? {}).filter(([field]) => slicerFields.has(field)));
  return { from: filters.from, to: filters.to, values };
}

function parseSettings(input: unknown, tables: Map<string, ColumnInfo[]>): DashboardSettings {
  const raw = (input ?? {}) as Record<string, unknown>;
  const date = (value: unknown, label: string) => {
    if (value === undefined || value === null || value === "") return null;
    if (typeof value !== "string" || !DATE.test(value)) throw new ValidationError(`${label} is YYYY-MM-DD.`);
    return value;
  };
  const pages = parsePages(raw.pages);
  const pageIds = new Set(reportPages(pages).map((page) => page.id));
  const slicers = (Array.isArray(raw.slicers) ? raw.slicers : []).map((entry, index): Slicer => {
    const slicer = (entry ?? {}) as Record<string, unknown>;
    const table = String(slicer.table ?? "");
    const field = String(slicer.field ?? "");
    const column = tables.get(table)?.find((entry) => entry.name === field);
    if (!column) {
      throw new ValidationError(`Slicer ${index + 1}: there's no column ${field} in ${table}.`);
    }
    const label = typeof slicer.label === "string" && slicer.label.trim() ? slicer.label.trim().slice(0, 60) : field;
    const columns = new Map(tables.get(table)!.map((entry) => [entry.name, entry.type]));
    return { table, field, label, ...parseSlicerExtras(slicer, column.type, columns, pageIds, label) };
  });
  // Each page's own filters, checked against the tables.
  const pagesWithFilters = pages?.map((page, index) => {
    const filters = parsePageFilters(((raw.pages as unknown[])[index] as Record<string, unknown>)?.filters, tables, parseFilter, page.name);
    return filters ? { ...page, filters } : page;
  });
  if (slicers.length > 6) throw new ValidationError("A dashboard can have up to 6 slicers.");
  if (raw.preset !== undefined && raw.preset !== null && raw.preset !== "" && !isDatePreset(raw.preset)) {
    throw new ValidationError("Choose dates from the list.");
  }
  const preset = isDatePreset(raw.preset) ? raw.preset : null;
  const theme = parseThemeChoice(raw.theme);
  const visualDefaults = parseVisualDefaults(raw.visualDefaults);
  if (raw.coverImageId != null && raw.coverImageId !== "" && (typeof raw.coverImageId !== "string" || !/^\d{1,18}$/.test(raw.coverImageId))) throw new ValidationError("Choose a picture uploaded to this report for its cover.");
  const coverImageId = typeof raw.coverImageId === "string" && raw.coverImageId !== "" ? raw.coverImageId : undefined;
  // Bookmarks keep only the report's own slicers' choices; hidden tiles are checked with the tiles.
  const bookmarks = parseBookmarks(raw.bookmarks, {
    pageIds,
    tileIds: new Set(Array.isArray(raw.bookmarks) ? raw.bookmarks.flatMap((entry) => (Array.isArray((entry as { state?: { hidden?: unknown } })?.state?.hidden) ? ((entry as { state: { hidden: unknown[] } }).state.hidden.map(String)) : [])) : []),
    valueFields: slicerValueFields(slicers),
    rangeFields: new Set(slicers.filter((slicer) => isRangeStyle(slicer.style)).map((slicer) => slicer.field)),
  });
  const parameters = parseParameters(raw.parameters);
  let paper: PaperSettings | undefined;
  try {
    paper = parsePaper(raw.paper);
  } catch (caught) {
    if (caught instanceof PaperError) throw new ValidationError(caught.message);
    throw caught;
  }
  return {
    from: date(raw.from, "From"),
    to: date(raw.to, "To"),
    preset,
    slicers,
    ...(theme ? { theme } : {}),
    ...(coverImageId ? { coverImageId } : {}),
    ...(visualDefaults ? { visualDefaults } : {}),
    ...(pagesWithFilters ? { pages: pagesWithFilters } : {}),
    ...(bookmarks ? { bookmarks } : {}),
    ...(parameters ? { parameters } : {}),
    ...(paper ? { paper } : {}),
  };
}

/** Every @name a tile's formulas use is one of the report's parameters. */
function checkParameters(settings: DashboardSettings, tiles: Tile[]): void {
  const names = new Set((settings.parameters ?? []).map((parameter) => parameter.name));
  for (const tile of tiles) {
    const missing = tileParameters(tile.query).find((name) => !names.has(name));
    if (missing) throw new ValidationError(`${tile.title}: uses @${missing}; add a parameter called ${missing} to the report first.`);
  }
}

/** A bookmark's hidden tiles are the report's own. */
function keepTileBookmarks(settings: DashboardSettings, tiles: Tile[]): DashboardSettings {
  if (!settings.bookmarks) return settings;
  const ids = new Set(tiles.map((tile) => tile.id));
  return {
    ...settings,
    bookmarks: settings.bookmarks.map((bookmark) => {
      const hidden = (bookmark.state.hidden ?? []).filter((id) => ids.has(id));
      const state = { ...bookmark.state };
      delete state.hidden;
      return { ...bookmark, state: hidden.length ? { ...state, hidden } : state };
    }),
  };
}

/** A report can only use one of the organisation's themes that exists. */
async function checkTheme(tx: OrgTx, settings: DashboardSettings): Promise<void> {
  const custom = customThemeId(settings.theme);
  if (custom && !(await findTheme(tx, custom))) throw new ValidationError("That theme wasn't found. Choose another.");
}

function parseTiles(input: unknown, tables: Map<string, ColumnInfo[]>, pages?: ReportPage[], bookmarks?: Bookmark[]): Tile[] {
  // What a button may open: one of the report's pages or bookmarks.
  const targets = { pages: new Set(reportPages(pages).map((page) => page.id)), bookmarks: new Set((bookmarks ?? []).map((bookmark) => bookmark.id)) };
  if (!Array.isArray(input)) throw new ValidationError("tiles must be a list.");
  if (input.length > MAX_TILES) throw new ValidationError(`A dashboard can have up to ${MAX_TILES} charts, tables and text cards.`);
  const seen = new Set<string>();
  // Each tile on its page: a page that isn't the report's puts it on the first.
  const parsed = input.map((entry, index) => {
    const tile = parseTile(entry, index);
    const page = pageForSaving((entry as Record<string, unknown> | null)?.page, pages);
    return page ? { ...tile, page } : tile;
  });
  // Interactions name the report's other tiles; any other id is dropped.
  const ids = new Set(parsed.map((tile) => tile.id));
  return parsed.map((tile, index) => {
    const raw = (input[index] as Record<string, unknown> | null)?.interactions;
    if (!raw || typeof raw !== "object" || Array.isArray(raw) || !DRILLABLE.includes(tile.visual as string)) return tile;
    const entries = Object.entries(raw as Record<string, unknown>).filter(([id, mode]) => id !== tile.id && ids.has(id) && mode !== "filter");
    for (const [, mode] of entries) if (!INTERACTION_MODES.includes(mode as InteractionMode)) throw new ValidationError(`${tile.title}: choose how a click changes each other tile.`);
    return entries.length ? { ...tile, interactions: Object.fromEntries(entries) as Record<string, InteractionMode> } : tile;
  });

  function parseTile(entry: unknown, index: number): Tile {
    const tile = (entry ?? {}) as Record<string, unknown>;
    const title = typeof tile.title === "string" && tile.title.trim() ? tile.title.trim().slice(0, 100) : `Tile ${index + 1}`;
    const visual = tile.visual as TileVisual;
    if (!VISUALS.includes(visual)) throw new ValidationError(`${title}: choose how to show it.`);
    // Each tile keeps its id (pins point at it); a copy with the same id gets a new one.
    const given = typeof tile.id === "string" && /^[a-z0-9-]{1,40}$/.test(tile.id) ? tile.id : null;
    const id = given && !seen.has(given) ? given : randomUUID();
    seen.add(id);
    const width: TileWidth = TILE_WIDTHS.includes(tile.width as TileWidth) ? (tile.width as TileWidth) : "half";
    const height = TILE_HEIGHTS.includes(tile.height as TileHeight) && tile.height !== "medium" ? (tile.height as TileHeight) : undefined;
    const what = title;
    if (visual === "text") {
      if (tile.text !== undefined && tile.text !== null && typeof tile.text !== "string") throw new ValidationError(`${title}: the notes should be text.`);
      const text = typeof tile.text === "string" ? tile.text.replace(/\r\n/g, "\n").trim() : "";
      const rich = tile.textFormat === "rich";
      const most = rich ? MAX_RICH_TEXT : 2000;
      if (text.length > most) throw new ValidationError(`${title}: the notes can be up to ${most.toLocaleString("en-NZ")} characters.`);
      // Values for {Value} in rich text: one total each, no grouping.
      let query: TileQuery | null = null;
      if (rich && tile.query !== undefined && tile.query !== null) {
        try {
          query = parseTileQuery(tile.query, tables);
        } catch (error) {
          throw new ValidationError(`${title}: ${error instanceof Error ? error.message : String(error)}`);
        }
        if (query.groupBy || query.pivot || query.breakdown) throw new ValidationError(`${title}: values in text are one total each, so they can't be grouped.`);
        if (query.measures.some((measure) => measure.compare)) throw new ValidationError(`${title}: values in text can't compare with another period yet.`);
      }
      let format: ChartFormat | undefined;
      try {
        format = parseChartFormat(tile.format);
      } catch (error) {
        throw new ValidationError(`${title}: ${error instanceof Error ? error.message : String(error)}`);
      }
      const commentary = parseCommentary(tile.commentary);
      return { id, title, visual, width, query, ...(text ? { text } : {}), ...(rich ? { textFormat: "rich" as const } : {}), ...(format ? { format } : {}), ...(commentary ? { commentary } : {}) };
    }
    if (visual === "report") {
      // A statement reads best across the page; its height is its own.
      const wide: TileWidth = TILE_WIDTHS.includes(tile.width as TileWidth) ? (tile.width as TileWidth) : "full";
      return { id, title, visual, width: wide, query: null, report: parseReportItem(tile.report, what) };
    }
    if (visual === "signoff") {
      // Signatures read best across the page; its height is its own.
      const wide: TileWidth = TILE_WIDTHS.includes(tile.width as TileWidth) ? (tile.width as TileWidth) : "full";
      return { id, title, visual, width: wide, query: null, signoff: parseSignoff(tile.signoff, what) };
    }
    if (visual === "directory") {
      const wide: TileWidth = TILE_WIDTHS.includes(tile.width as TileWidth) ? (tile.width as TileWidth) : "full";
      return { id, title, visual, width: wide, query: null, directory: parseDirectoryItem(tile.directory, what) };
    }
    if (visual === "image" || visual === "shape" || visual === "button") {
      let format: ChartFormat | undefined;
      try {
        format = parseChartFormat(tile.format);
      } catch (error) {
        throw new ValidationError(`${title}: ${error instanceof Error ? error.message : String(error)}`);
      }
      const item =
        visual === "image" ? { image: parseImage(tile.image, what) } : visual === "shape" ? { shape: parseShape(tile.shape, what) } : { button: parseButton(tile.button, what, targets) };
      return { id, title, visual, width, ...(height ? { height } : {}), query: null, ...item, ...(format ? { format } : {}) };
    }
    let query: TileQuery;
    try {
      query = parseTileQuery(tile.query, tables);
    } catch (error) {
      throw new ValidationError(`${title}: ${error instanceof Error ? error.message : String(error)}`);
    }
    if (visual === "pivot" && !query.pivot) throw new ValidationError(`${title}: choose at least one pivot row field.`);
    if (visual !== "pivot" && query.pivot) throw new ValidationError(`${title}: pivot fields can only be used with a pivot table.`);
    if (!UNGROUPED.includes(visual) && !query.groupBy) throw new ValidationError(`${title}: a chart needs something to group by.`);
    if ((visual === "pie" || visual === "donut") && query.measures.length !== 1) throw new ValidationError(`${title}: a pie shows one value.`);
    // .
    if ((visual === "waterfall" || visual === "funnel") && query.measures.length !== 1) throw new ValidationError(`${title}: a ${visual} shows one value.`);
    if (visual === "gauge" && query.groupBy) throw new ValidationError(`${title}: a gauge shows one total, so it can't be grouped.`);
    if ((visual === "gauge" || visual === "bullet") && query.measures.length > 2) throw new ValidationError(`${title}: a ${visual === "gauge" ? "gauge" : "bullet chart"} shows a value and, if you like, a target: up to two values.`);
    if (query.breakdown && !SECOND_GROUPING[visual]) throw new ValidationError(`${title}: this chart type doesn't use a second grouping.`);
    if (visual === "scatter" && (query.measures.length < 2 || query.measures.length > 3)) throw new ValidationError(`${title}: a scatter chart needs two values (across and up), and a third for bubble sizes.`);
    if (SECOND_GROUPING_REQUIRED.includes(visual) && !query.breakdown) throw new ValidationError(`${title}: choose ${visual === "sankey" ? "what each group flows to" : "what goes down the side"}.`);
    if (["treemap", "heatmap", "calendar", "sankey"].includes(visual) && query.measures.length !== 1) throw new ValidationError(`${title}: this chart type shows one value.`);
    if (visual === "calendar" && query.groupBy?.grain !== "day") throw new ValidationError(`${title}: a calendar heat map is grouped by a date, by day.`);
    if (["treemap", "heatmap", "calendar", "sankey"].includes(visual) && query.measures.some((measure) => measure.compare)) throw new ValidationError(`${title}: this chart type can't compare with last year.`);
    // Maps: a filled map colours each area by one value; a map with points needs a latitude and a longitude, and a third value sizes the points.
    if (visual === "filledmap" && query.measures.length !== 1) throw new ValidationError(`${title}: a filled map shows one value for each region or district.`);
    if (visual === "pointmap" && (query.measures.length < 2 || query.measures.length > 3)) throw new ValidationError(`${title}: a map with points needs a latitude and a longitude, and a third value to size the points.`);
    if ((visual === "filledmap" || visual === "pointmap") && query.measures.some((measure) => measure.compare)) throw new ValidationError(`${title}: a map can't compare with last year.`);
    if ((visual === "histogram" || visual === "boxplot") && query.measures.length !== 1) throw new ValidationError(`${title}: a ${visual === "histogram" ? "histogram" : "box plot"} shows the spread of one value.`);
    if (["scatter", "histogram", "boxplot"].includes(visual) && query.measures.some((measure) => measure.compare)) throw new ValidationError(`${title}: this chart type can't compare with last year.`);
    if ((visual === "gauge" || visual === "bullet") && query.measures.some((measure) => measure.compare)) throw new ValidationError(`${title}: a ${visual === "gauge" ? "gauge" : "bullet chart"} compares with its target, not last year or the previous period.`);
    let format: ChartFormat | undefined;
    try {
      format = parseChartFormat(tile.format);
    } catch (error) {
      throw new ValidationError(`${title}: ${error instanceof Error ? error.message : String(error)}`);
    }
    let drill: TileDrill | undefined;
    if (tile.drill !== undefined && tile.drill !== null) {
      if (!DRILLABLE.includes(visual as string)) throw new ValidationError(`${title}: this chart type can't be drilled down.`);
      if (query.breakdown) throw new ValidationError(`${title}: a chart with a second grouping can't be drilled down.`);
      const types = new Map((tables.get(query.table) ?? []).map((column) => [column.name, column.type]));
      drill = parseDrill(tile.drill, query.groupBy, (field) => (types.has(field) ? isDateType(types.get(field)!) : undefined), title);
    }
    const dates = query.dateField ? parseTileDates(tile.dates, title) : undefined;
    const switches = parseSwitches(tile.switches, query, tables.get(query.table) ?? [], { title, drill: Boolean(drill), visual });
    return {
      id,
      title,
      visual,
      width,
      ...(height ? { height } : {}),
      query,
      ...(format ? { format } : {}),
      ...(drill ? { drill } : {}),
      ...(dates ? { dates } : {}),
      ...(switches ? { switches } : {}),
    };
  }
}

function isDateType(type: string): boolean {
  return type === "DATE" || type.startsWith("TIMESTAMP");
}

function parseName(input: unknown): string {
  if (typeof input !== "string" || !input.trim() || input.trim().length > 100) throw new ValidationError("Give the dashboard a name (up to 100 characters).");
  return input.trim();
}

function parseDescription(input: unknown): string | null {
  if (input === undefined || input === null || input === "") return null;
  if (typeof input !== "string" || input.length > 500) throw new ValidationError("The description can be up to 500 characters.");
  return input.trim() || null;
}

export async function createDashboard(tx: OrgTx, input: Record<string, unknown>): Promise<Dashboard> {
  await requireAnalytics(tx);
  const tables = await tablesWithModel(tx);
  const name = parseName(input.name);
  const settings = parseSettings(input.settings, tables);
  await checkTheme(tx, settings);
  // A new report has no commentary: the AI adds it to a saved report with its own tool.
  const tiles = carryCommentary([], parseTiles(input.tiles ?? [], tables, settings.pages, settings.bookmarks));
  checkParameters(settings, tiles);
  // An image is uploaded to a report that's already saved.
  if (tiles.some((tile) => tile.visual === "image") || pagePictureIds(settings.pages).length || settings.coverImageId) throw new ValidationError("Save the report first, then add images to it.");
  await checkPlacedReports(tx, tiles, []);
  const result = await tx.query<{ id: string }>(
    `insert into analytics_dashboards (name, description, settings, tiles, created_by_email, updated_by_email)
     values ($1, $2, $3::jsonb, $4::jsonb, $5, $5) returning id::text`,
    [
      name,
      parseDescription(input.description),
      JSON.stringify(keepTileBookmarks(settings, tiles)),
      JSON.stringify(tiles),
      tx.actor.email,
    ],
  );
  const id = result.rows[0].id;
  await writeAuditEvent(tx, { eventType: "analytics.dashboard_created", entityType: "analytics_dashboard", entityId: id, details: { name } });
  // The first version in the report's edit history.
  await recordDashboardVersion(tx, id, describeChange(null, { name, description: null, settings, tiles }));
  return getDashboard(tx, id);
}

/**
 * Checks a report's settings and tiles as a save would, saving nothing
 *: the AI's tools use it to find a tile's mistakes before running it.
 */
export async function checkDashboardDraft(tx: OrgTx, input: { settings: unknown; tiles: unknown }): Promise<{ settings: DashboardSettings; tiles: Tile[] }> {
  await requireAnalytics(tx);
  const tables = await tablesWithModel(tx);
  const settings = parseSettings(input.settings, tables);
  const tiles = parseTiles(input.tiles, tables, settings.pages, settings.bookmarks);
  checkParameters(settings, tiles);
  return { settings, tiles };
}

/**
 * Someone else saved the report after this save's starting version
 *. The response carries who and when, so the editor can say
 * so and offer Reload or Save a copy; nothing was changed.
 */
export class DashboardConflictError extends HttpError {
  constructor(current: Dashboard) {
    super(
      409,
      "dashboard_conflict",
      `${current.updatedByEmail} saved this report after you started changing it. Your changes haven't been saved, and they're still here: reload to see theirs, or save yours as a copy.`,
      { version: current.version, updatedByEmail: current.updatedByEmail, updatedAt: current.updatedAt },
    );
  }
}

function parseExpectedVersion(input: unknown): number | null {
  if (input === undefined || input === null) return null;
  if (typeof input !== "number" || !Number.isInteger(input) || input < 1) throw new ValidationError("expectedVersion is a whole number.");
  return input;
}

/**
 * Saves changes to a report. With `expectedVersion` (the editor always sends
 * it) the save only goes ahead if nobody has saved since that version; the
 * check is in the update itself, so two saves at the same moment can't both
 * win. Without it the save replaces what's there, as before.
 */
export async function updateDashboard(
  tx: OrgTx,
  id: string,
  input: Record<string, unknown>,
  /** `commentary: "as_given"` is for the server's own commentary changes (the AI's tool, Accept, a version put back); anything else carries the saved marks over. */
  options: { change?: string; commentary?: "as_given" } = {},
): Promise<Dashboard> {
  await requireAnalytics(tx);
  const expectedVersion = parseExpectedVersion(input.expectedVersion);
  const current = await getDashboard(tx, id);
  if (expectedVersion !== null && expectedVersion !== current.version) throw new DashboardConflictError(current);
  const tables = await tablesWithModel(tx);
  const name = input.name === undefined ? current.name : parseName(input.name);
  const description = input.description === undefined ? current.description : parseDescription(input.description);
  const settings = input.settings === undefined ? current.settings : parseSettings(input.settings, tables);
  if (input.settings !== undefined && settings.theme !== current.settings.theme) await checkTheme(tx, settings);
  // Tiles are checked against the tables as they are now only when they're changed.
  const parsed = input.tiles === undefined ? current.tiles : parseTiles(input.tiles, tables, settings.pages, settings.bookmarks);
  const tiles = input.tiles === undefined || options.commentary === "as_given" ? parsed : carryCommentary(current.tiles, parsed, Boolean(tx.actor.via));
  if (input.tiles !== undefined || input.settings !== undefined) checkParameters(settings, tiles);
  // Images must be this report's own; ones no tile uses any more are removed.
  if (input.tiles !== undefined || input.settings !== undefined) await checkDashboardImages(tx, current.id, tiles, pagePictureIds(settings.pages), settings.coverImageId);
  if (input.tiles !== undefined) await checkPlacedReports(tx, tiles, current.tiles);
  const updated = await tx.query(
    `update analytics_dashboards set name = $2, description = $3, settings = $4::jsonb, tiles = $5::jsonb,
            updated_by_email = $6, updated_at = now(), version = version + 1 where id = $1 and version = $7`,
    [current.id, name, description, JSON.stringify(keepTileBookmarks(settings, tiles)), JSON.stringify(tiles), tx.actor.email, current.version],
  );
  // Another save got in between reading and writing.
  if (updated.rowCount === 0) throw new DashboardConflictError(await getDashboard(tx, current.id));
  await writeAuditEvent(tx, {
    eventType: "analytics.dashboard_updated",
    entityType: "analytics_dashboard",
    entityId: current.id,
    details: { name, tiles: tiles.length, version: current.version + 1 },
  });
  // Every save is in the report's edit history, marked when it came through an AI.
  const savedSettings = input.settings === undefined ? current.settings : settings;
  await recordDashboardVersion(tx, current.id, options.change ?? describeChange(current, { name, description, settings: savedSettings, tiles }));
  return getDashboard(tx, current.id);
}

/** A report's edit history, newest first, for anyone who can open the report. */
export async function dashboardHistory(tx: OrgTx, id: string, reader: DashboardReader = EVERYONE): Promise<{ version: number; versions: DashboardVersion[] }> {
  await requireAnalytics(tx);
  const dashboard = await getDashboard(tx, id, reader);
  return { version: dashboard.version, versions: await listDashboardVersions(tx, dashboard.id, dashboard.version) };
}

/**
 * Puts an earlier version of a report back: a new save with
 * that version's name, description, settings and tiles, checked as any save
 * is, so it's in the history too and can itself be undone.
 */
export async function restoreDashboardVersion(tx: OrgTx, id: string, input: Record<string, unknown>): Promise<Dashboard> {
  await requireAnalytics(tx);
  const version = Number(input.version);
  if (!Number.isInteger(version) || version < 1) throw new ValidationError("Choose a version to put back.");
  const current = await getDashboard(tx, id);
  if (version === current.version) throw new ValidationError("That's the version the report has now.");
  const old = await dashboardVersionDefinition(tx, current.id, version);
  if (!old) throw new NotFoundError("That version isn't kept any more.");
  return updateDashboard(
    tx,
    current.id,
    { expectedVersion: input.expectedVersion, name: old.name, description: old.description, settings: old.settings, tiles: old.tiles },
    // A version's commentary marks were the server's own, so they come back as they were.
    { change: `Put back version ${version}`, commentary: "as_given" },
  );
}

/**
 * An accounting report newly placed on a page has to be one of this
 * organisation's custom reports, and not archived. One already there is
 * left alone, so a report archived later doesn't stop the page being saved:
 * its tile says it's gone.
 */
async function checkPlacedReports(tx: OrgTx, tiles: Tile[], before: Tile[]): Promise<void> {
  const already = new Set(before.flatMap((tile) => (tile.visual === "report" && tile.report ? [`${tile.id}:${tile.report.id}`] : [])));
  const placed = tiles.filter((tile) => tile.visual === "report" && tile.report && !already.has(`${tile.id}:${tile.report.id}`));
  if (placed.length === 0) return;
  const found = await tx.query<{ id: string }>("select id::text from custom_reports where id = any($1::bigint[]) and archived_at is null", [placed.map((tile) => tile.report!.id)]);
  const known = new Set(found.rows.map((row) => row.id));
  const missing = placed.find((tile) => !known.has(tile.report!.id));
  if (missing) throw new ValidationError(`${missing.title}: that report isn't in Reports any more. Choose another.`);
}

export const MAX_COMMENTARY_TILES = 12;

/**
 * Adds commentary the connected AI wrote: a text tile marked
 * "suggested", placed after the tile it's about (or at the end of a page).
 * `via` is how the AI is connected, e.g. AI key "Claude".
 */
export async function suggestCommentary(
  tx: OrgTx,
  id: string,
  input: { text: unknown; title?: unknown; aboutTileId?: unknown; page?: unknown; width?: unknown; expectedVersion?: unknown },
  via: string,
): Promise<{ dashboard: Dashboard; tileId: string }> {
  await requireAnalytics(tx);
  const current = await getDashboard(tx, id);
  if (typeof input.text !== "string" || !input.text.trim()) throw new ValidationError("Write the commentary.");
  if (current.tiles.filter((tile) => tile.commentary).length >= MAX_COMMENTARY_TILES) {
    throw new ValidationError(`A report can have up to ${MAX_COMMENTARY_TILES} commentary boxes. A person can remove one in Tohyee first.`);
  }
  const about = input.aboutTileId == null || input.aboutTileId === "" ? null : current.tiles.find((tile) => tile.id === input.aboutTileId);
  if (about === undefined) throw new ValidationError("aboutTileId isn't a tile of this report.");
  const pages = reportPages(current.settings.pages);
  const page = about ? tilePage(about, current.settings.pages) : typeof input.page === "string" && input.page ? input.page : pages[0].id;
  if (!pages.some((entry) => entry.id === page)) throw new ValidationError("That page isn't in this report.");
  const tileId = `commentary-${randomUUID().slice(0, 8)}`;
  const tile = {
    id: tileId,
    title: typeof input.title === "string" && input.title.trim() ? input.title.trim() : about ? `Commentary: ${about.title}` : "Commentary",
    visual: "text",
    width: TILE_WIDTHS.includes(input.width as TileWidth) ? input.width : about && about.width !== "full" ? about.width : "full",
    text: input.text,
    textFormat: "rich",
    ...(page !== pages[0].id ? { page } : {}),
    commentary: {
      status: "suggested",
      via,
      byEmail: tx.actor.email,
      writtenAt: new Date().toISOString(),
      about: { from: current.settings.from, to: current.settings.to },
    } satisfies TileCommentary,
  };
  const at = about ? current.tiles.indexOf(about) + 1 : current.tiles.length;
  const tiles: unknown[] = [...current.tiles.slice(0, at), tile, ...current.tiles.slice(at)];
  const dashboard = await updateDashboard(
    tx,
    current.id,
    { expectedVersion: input.expectedVersion, tiles },
    { change: about ? `Suggested commentary on ${about.title}` : "Suggested commentary", commentary: "as_given" },
  );
  return { dashboard, tileId };
}

/** A person accepts the AI's commentary (it then shows to report viewers too), or removes it. */
export async function decideCommentary(tx: OrgTx, id: string, tileId: string, input: { action?: unknown; expectedVersion?: unknown }): Promise<Dashboard> {
  await requireAnalytics(tx);
  if (input.action !== "accept" && input.action !== "remove") throw new ValidationError("Choose Accept or Remove.");
  const current = await getDashboard(tx, id);
  const tile = current.tiles.find((entry) => entry.id === tileId);
  if (!tile?.commentary) throw new NotFoundError("That commentary isn't in this report any more.");
  if (input.action === "accept" && tile.commentary.status === "accepted") return current;
  const tiles =
    input.action === "remove"
      ? current.tiles.filter((entry) => entry.id !== tileId)
      : current.tiles.map((entry) =>
          entry.id === tileId ? { ...entry, commentary: { ...tile.commentary!, status: "accepted" as const, acceptedByEmail: tx.actor.email, acceptedAt: new Date().toISOString() } } : entry,
        );
  return updateDashboard(
    tx,
    current.id,
    { expectedVersion: input.expectedVersion, tiles },
    { change: `${input.action === "accept" ? "Accepted" : "Removed"} the AI's commentary ${tile.title}`, commentary: "as_given" },
  );
}

/** A dashboard tile's saved question, for reading the dashboard (what report viewers can run). */
export function tileOf(dashboard: Dashboard, tileId: unknown): Tile {
  const tile = dashboard.tiles.find((entry) => entry.id === tileId);
  if (!tile) throw new NotFoundError("That tile wasn't found.");
  return tile;
}

export async function deleteDashboard(tx: OrgTx, id: string): Promise<void> {
  await requireAnalytics(tx);
  const current = await getDashboard(tx, id);
  await tx.query("delete from analytics_dashboards where id = $1", [current.id]);
  await writeAuditEvent(tx, { eventType: "analytics.dashboard_deleted", entityType: "analytics_dashboard", entityId: current.id, details: { name: current.name } });
}

/** Works out one tile's answer. Run outside any PostgreSQL transaction. */
export async function runTile(
  organisationId: string,
  query: unknown,
  filters: DashboardFilters = {},
  /** `totals`: work out the whole answer as one total too, for a table's totals row. `fields`: the organisation's calculated fields. */
  options: { totals?: boolean; model?: AnalyticsModel } = {},
): Promise<QueryResult> {
  // Calculated fields and the relationships this question uses, checked on the data.
  const prepared = await questionTables(organisationId, await listTables(organisationId), options.model, query);
  const tables = prepared.tables;
  const parsed = parseTileQuery(query, tables);
  if (parsed.pivot) {
    const built = buildPivotSql(parsed, tables.get(parsed.table)!, filters);
    const counts = await runBuiltQuery(organisationId, built.countSql, built.params);
    const rowCount = BigInt(counts[0]?.row_groups ?? "0");
    const columnCount = built.hasColumn ? BigInt(counts[0]?.column_groups ?? "0") + BigInt(1) : BigInt(1);
    if (rowCount * columnCount * BigInt(built.measures.length) > BigInt(MAX_PIVOT_CELLS)) {
      throw new ValidationError("Too many rows and columns; filter or group further");
    }
    const grouped = await runBuiltQuery(organisationId, built.sql, built.params);
    const levels = built.columnFields.length;
    // How far down the column fields a result goes (0: the grand total column), and its values.
    const columnDepth = (row: Record<string, string | null>) =>
      built.columnFields.filter((_field, index) => row[index === 0 ? "gc" : `gc_${index}`] === "0").length;
    const columnPath = (row: Record<string, string | null>) =>
      built.columnFields.slice(0, columnDepth(row)).map((_field, index) => row[index === 0 ? "pivot_column" : `pivot_column_${index}`] ?? null);
    // The grand total row has every column (and column subtotal), already in column order.
    const grandRows = built.hasColumn ? grouped.filter((row) => built.rowFields.every((_field, index) => row[`g${index}`] === "1") && columnDepth(row) > 0) : [];
    const paths = grandRows.map(columnPath);
    const pathKeys = paths.map((path) => JSON.stringify(path));
    // The outermost column field's values, in order.
    const columnValues = paths.filter((path) => path.length === levels).map((path) => path[0]).filter((value, index, all) => all.indexOf(value) === index);
    const columns: PivotColumn[] = built.hasColumn
      ? [
          ...paths.flatMap((path, pathIndex) =>
            built.measures.map((measure, measureIndex) => ({
              key: `c${pathIndex}_m${measureIndex}`,
              label: path[path.length - 1] ?? "(blank)",
              pivotValue: path[0] ?? null,
              measure,
              total: false,
              ...(levels > 1 ? { path, ...(path.length < levels ? { subtotal: true } : {}) } : {}),
            })),
          ),
          ...built.measures.map((measure, measureIndex) => ({
            key: `total_m${measureIndex}`,
            label: "Grand total",
            pivotValue: null,
            measure,
            total: true,
          })),
        ]
      : built.measures.map((measure) => ({ key: measure.key, label: measure.label, pivotValue: null, measure, total: false }));
    const rows = new Map<string, PivotRow>();
    const mixedLabels = new Set<string>();
    for (const result of grouped) {
      const dimensions = built.rowFields.map((_field, index) => result[`r${index}`] ?? null);
      const depth = built.rowFields.filter((_field, index) => result[`g${index}`] === "0").length;
      const kind = depth === 0 ? "grand_total" : depth < built.rowFields.length ? "subtotal" : "detail";
      const key = JSON.stringify([depth, dimensions.slice(0, depth)]);
      let row = rows.get(key);
      if (!row) {
        row = { key, kind, depth, dimensions, cells: {} };
        rows.set(key, row);
      }
      const at = built.hasColumn && columnDepth(result) > 0 ? pathKeys.indexOf(JSON.stringify(columnPath(result))) : -1;
      for (let index = 0; index < built.measures.length; index += 1) {
        const measure = built.measures[index];
        const cellKey = built.hasColumn ? (at < 0 ? `total_m${index}` : `c${at}_m${index}`) : measure.key;
        // Amounts in more than one currency aren't added together.
        const mixed = Number(result[`m${index}_ccy`] ?? 0) > 1;
        if (mixed) mixedLabels.add(measure.label);
        row.cells[cellKey] = mixed ? null : result[`m${index}`];
      }
    }
    pivotShares(parsed, [...rows.values()], built.hasColumn);
    const notes = [...prepared.notes, ...mixedCurrencyNotes([...mixedLabels])];
    return {
      columns: [...built.rowFields, ...built.measures],
      rows: [],
      truncated: false,
      pivot: {
        rowFields: built.rowFields,
        columnField: built.columnField,
        ...(levels > 1 ? { columnFields: built.columnFields } : {}),
        columnValues,
        columns,
        rows: [...rows.values()],
      },
      ...(notes.length ? { notes } : {}),
    };
  }
  const built = buildTileSql(parsed, tables.get(parsed.table)!, filters);
  const answer = await runBuiltQuery(organisationId, built.sql, built.params);
  const mixed = new Set<string>();
  // The sort column only orders the groups.
  const rows = blankMixedCurrencies(answer, built.columns, mixed).map((row) => {
    if (!("_tohyee_sort" in row)) return row;
    const { _tohyee_sort: _sort, ...rest } = row;
    void _sort;
    return rest;
  });
  const result: QueryResult = { columns: built.columns, rows: rows.slice(0, MAX_ROWS), truncated: rows.length > MAX_ROWS };
  if (parsed.sparkline && parsed.dateField) result.trend = await runTrend(organisationId, parsed, tables.get(parsed.table)!, filters);
  // A table's totals row: every row worked out again as one total, so a calculated value
  // or an average is worked out from the totals. Only when every group is shown (no Top N, not cut short).
  if (options.totals && parsed.groupBy && !parsed.limit && !result.truncated) {
    const whole = buildTileSql({ ...parsed, groupBy: null, sort: { by: "category", direction: "asc" }, limit: null, sparkline: undefined }, tables.get(parsed.table)!, filters);
    const [totals] = blankMixedCurrencies(await runBuiltQuery(organisationId, whole.sql, whole.params), whole.columns, mixed);
    // A quick calculation's total: a share is 100%, a running total the value's total, the rest none.
    if (totals) {
      parsed.measures.forEach((measure, index) => {
        if (measure.quick) totals[`m${index}`] = quickTotal(measure.quick, totals[`m${index}`] ?? null);
      });
      result.totals = totals;
    }
  }
  const notes = [...prepared.notes, ...mixedCurrencyNotes([...mixed])];
  if (notes.length) result.notes = notes;
  return result;
}

/**
 * A pivot's shares, worked out exactly from its cells: of the
 * grand total, of the row's total across the columns, or of the column's
 * grand total. Every subtotal and total is a share of the same whole, so the
 * grand total is 100%.
 */
function pivotShares(query: TileQuery, rows: PivotRow[], hasColumn: boolean): void {
  const grand = rows.find((row) => row.kind === "grand_total");
  query.measures.forEach((measure, index) => {
    const kind = measure.quick?.kind;
    if (kind !== "percent_of_total" && kind !== "percent_of_row" && kind !== "percent_of_column") return;
    const totalKey = hasColumn ? `total_m${index}` : `m${index}`;
    const own = (key: string) => key === `m${index}` || key === `total_m${index}` || key.endsWith(`_m${index}`);
    const original = new Map(rows.map((row) => [row, { ...row.cells }]));
    const grandCells = grand ? original.get(grand)! : {};
    for (const row of rows) {
      const cells = original.get(row)!;
      for (const key of Object.keys(cells)) {
        if (!own(key)) continue;
        const whole = kind === "percent_of_total" ? grandCells[totalKey] : kind === "percent_of_row" ? cells[totalKey] : grandCells[key];
        row.cells[key] = shareOf(cells[key], whole);
      }
    }
  });
}

/**
 * Leaves a value blank where its rows are in more than one currency
 *, noting which values those were, and drops the counts of
 * currencies the query added.
 */
function blankMixedCurrencies(rows: Array<Record<string, string | null>>, columns: QueryResult["columns"], mixed: Set<string>): Array<Record<string, string | null>> {
  return rows.map((row) => {
    const clean: Record<string, string | null> = {};
    for (const [key, value] of Object.entries(row)) {
      if (key.endsWith("_ccy")) continue;
      const count = row[`${key}_ccy`];
      if (count !== undefined && Number(count ?? 0) > 1) {
        clean[key] = null;
        mixed.add(columns.find((column) => column.key === key)?.label ?? key);
      } else {
        clean[key] = value;
      }
    }
    return clean;
  });
}

function mixedCurrencyNotes(labels: string[]): string[] {
  return labels.map(
    (label) =>
      `${label} has amounts in more than one currency, so they aren't added together: it's blank where they'd mix. Group or filter by the currency, or use the amount in the organisation's currency.`,
  );
}

/** A key figure's first value by month, the latest 24 months in the dashboard's dates, oldest first. */
async function runTrend(organisationId: string, query: TileQuery, columns: ColumnInfo[], filters: DashboardFilters): Promise<TrendPoint[]> {
  const built = buildTileSql(
    {
      ...query,
      groupBy: { field: query.dateField!, grain: "month" },
      measures: [{ ...query.measures[0], compare: undefined }],
      sort: { by: "category", direction: "desc" },
      limit: 24,
      sparkline: undefined,
    },
    columns,
    filters,
  );
  const rows = await runBuiltQuery(organisationId, built.sql, built.params);
  return rows.map((row) => ({ month: row.category ?? "", value: row.m0 ?? null })).reverse();
}

/** Drill into only the fields used by a saved pivot tile, never the source table itself. */
export async function runPivotDrilldown(
  organisationId: string,
  query: unknown,
  filters: DashboardFilters,
  selection: unknown,
  model?: AnalyticsModel,
): Promise<PivotDrillResult> {
  if (!selection || typeof selection !== "object" || Array.isArray(selection)) throw new ValidationError("That pivot cell can't be opened.");
  const { tables } = await questionTables(organisationId, await listTables(organisationId), model, query);
  const parsed = parseTileQuery(query, tables);
  const built = buildPivotDrillSql(parsed, tables.get(parsed.table)!, filters, selection as PivotDrillSelection);
  const rows = await runBuiltQuery(organisationId, built.sql, built.params);
  return { columns: built.columns, rows: rows.slice(0, MAX_PIVOT_DRILL_ROWS), truncated: rows.length > MAX_PIVOT_DRILL_ROWS };
}

/** The values a slicer offers: up to 500 distinct values of a column, sorted. */
export async function sliceValues(organisationId: string, table: string, field: string, model?: AnalyticsModel): Promise<string[]> {
  return (await columnValues(organisationId, table, field, model)).values;
}

/** A column's values (up to 500, for slicers and "is one of" filters) and its type, so true/false can show as Yes/No. */
export async function columnValues(organisationId: string, table: string, field: string, model?: AnalyticsModel, search = ""): Promise<{ values: string[]; type: string }> {
  const { tables } = await questionTables(organisationId, await listTables(organisationId), model, { table, groupBy: { field } });
  const column = tables.get(table)?.find((entry) => entry.name === field);
  if (!column) throw new ValidationError(`There's no column ${field} in ${table}.`);
  const rows = await runBuiltQuery(
    organisationId,
    `select distinct cast(${quoteIdentifier(field)} as VARCHAR) as value from ${sourceSql(table, tables.get(table)!)} where ${quoteIdentifier(field)} is not null${search ? ` and contains(lower(cast(${quoteIdentifier(field)} as VARCHAR)), lower($1))` : ""} order by 1 limit 500`,
    search ? [search] : [],
  );
  return { values: rows.map((row) => row.value ?? ""), type: column.type };
}

/**
 * A slicer's values for a report viewer: only values
 * the report's own tiles can show, i.e. the distinct values of the field in
 * the rows each tile on a table with that field reads, after the tile's own
 * filters. Listing the whole table's values would name rows the tiles
 * leave out. Dates aren't applied: the viewer can change them anyway.
 */
export async function slicerValuesFor(
  organisationId: string,
  dashboard: Dashboard,
  field: string,
  dates: QueryDates,
  /** Tables this person can't read (farm tables): their tiles are left out. */
  skip: ReadonlySet<string> = new Set(),
  model?: AnalyticsModel,
  search = "",
): Promise<{ values: string[]; type: string }> {
  const base = await listTables(organisationId);
  const found = new Set<string>();
  let type = "VARCHAR";
  for (const tile of dashboard.tiles) {
    if (!tile.query || skip.has(tile.query.table)) continue;
    let columns: ColumnInfo[] | undefined;
    try {
      columns = (await questionTables(organisationId, base, model, { ...tile.query, slicer: field })).tables.get(tile.query.table);
    } catch {
      continue;
    }
    const column = columns?.find((entry) => entry.name === field);
    if (!columns || !column) continue;
    type = column.type;
    let rows: Array<Record<string, string | null>>;
    try {
      const built = buildDistinctValuesSql(tile.query, columns, field, { dates }, search);
      rows = await runBuiltQuery(organisationId, built.sql, built.params);
    } catch {
      // A tile whose filters no longer fit its table can't show anything either.
      continue;
    }
    for (const row of rows) {
      if (row.value !== null && row.value !== undefined) found.add(row.value);
    }
  }
  return { values: [...found].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).slice(0, 500), type };
}

/**
 * A hierarchy slicer's pairs: each value of its column with
 * the values of its second level under it (up to 1,000 pairs). With
 * `tiles` (a report viewer's), only pairs in the rows those tiles read,
 * after their own filters, so the list never names rows the report leaves
 * out.
 */
export async function slicerPairs(organisationId: string, table: string, field: string, child: string, tiles?: Tile[], dates?: QueryDates, model?: AnalyticsModel): Promise<Array<[string, string]>> {
  const base = await listTables(organisationId);
  const tablesFor = async (query: TileQuery) => (await questionTables(organisationId, base, model, { ...query, slicer: [field, child] })).tables;
  const found = new Map<string, [string, string]>();
  const ask = async (query: TileQuery, columns: ColumnInfo[]) => {
    const pairs: TileQuery = { ...query, groupBy: { field }, breakdown: { field: child }, pivot: null, measures: [{ label: "Rows", aggregate: "count" }], sort: { by: "category", direction: "asc" }, limit: null, sparkline: undefined };
    const built = buildTileSql(pairs, columns, dates ? { dates } : {});
    for (const row of await runBuiltQuery(organisationId, built.sql, built.params)) {
      if (row.category === null || row.breakdown === null || row.category === undefined || row.breakdown === undefined) continue;
      found.set(JSON.stringify([row.category, row.breakdown]), [String(row.category), String(row.breakdown)]);
      if (found.size >= 1000) return;
    }
  };
  if (!tiles) {
    const columns = (await tablesFor({ table } as TileQuery)).get(table);
    if (!columns?.some((column) => column.name === field) || !columns.some((column) => column.name === child)) throw new ValidationError(`There's no column ${field} or ${child} in ${table}.`);
    await ask({ table, groupBy: null, measures: [], filters: [], dateField: null, sort: { by: "category", direction: "asc" }, limit: null }, columns);
  } else {
    for (const tile of tiles) {
      let columns: ColumnInfo[] | undefined;
      try {
        columns = tile.query ? (await tablesFor(tile.query)).get(tile.query.table) : undefined;
      } catch {
        continue;
      }
      if (!tile.query || !columns?.some((column) => column.name === field) || !columns.some((column) => column.name === child)) continue;
      try {
        await ask(tile.query, columns);
      } catch {
        // A tile whose filters no longer fit its table can't show anything either.
      }
    }
  }
  return [...found.values()].sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : 1) : a[0] < b[0] ? -1 : 1));
}

/** The loaded tables and their columns, for building tiles. */
export async function describeTables(organisationId: string, model?: AnalyticsModel): Promise<Array<{ name: string; columns: Array<ColumnInfo & { calculated?: true; related?: string }> }>> {
  const tables = modelTables(await listTables(organisationId), model);
  // A calculated field is marked, never sent with its SQL; a related table's field names its table.
  return [...tables.entries()].map(([name, columns]) => ({
    name,
    columns: columns.map((column) => {
      const related = (column as { related?: { dimension: string } }).related;
      const settings = column.settings ? { settings: column.settings } : {};
      return column.expression ? { name: column.name, type: column.type, calculated: true as const, ...settings } : related ? { name: column.name, type: column.type, related: related.dimension, ...settings } : column;
    }),
  }));
}
