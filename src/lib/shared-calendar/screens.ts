import { createHash, randomBytes } from "node:crypto";
import { RequestLimiter } from "@/lib/ai/limits";
import { readJson, route } from "@/lib/api/http";
import { writeAdminAuditEvent } from "@/lib/audit";
import type { AuthContext } from "@/lib/auth/guard";
import { type Role, roleAtLeast } from "@/lib/auth/roles";
import { sessionMetaFrom } from "@/lib/auth/sessions";
import { type OrgTx, withOrganisationTransaction } from "@/lib/db/org-transaction";
import { coreQuery, withCoreTransaction } from "@/lib/db/transactions";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { getMembership } from "@/lib/organisations/registry";
import { loadMemberNames } from "@/lib/people/names";
import { requireBoolean, requireId, requireString } from "@/lib/validation";

/*
 * Calendar screens (SC7-SC9): a key for something that shows the shared
 * calendar without anyone signed in, such as a screen on a kitchen wall. It
 * works only on /api/screens, reaches the calendar and a few counts, and acts
 * as the person who made it while they're still a member.
 */

const PREFIX = "tohyee_screen_";
const KEY_PATTERN = /^Bearer\s+(tohyee_screen_[A-Za-z0-9_-]{43})\s*$/i;
export const MAX_SCREENS = 10;
const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");

export type CalendarScreen = { id: string; name: string; canChange: boolean; createdAt: string; lastUsedAt: string | null; revokedAt: string | null };
type Row = { id: string; name: string; can_change: boolean; created_at: string; last_used_at: string | null; revoked_at: string | null };
const COLUMNS = "id::text, name, can_change, created_at, last_used_at, revoked_at";
const iso = (value: string | null) => (value ? new Date(value).toISOString() : null);
const toScreen = (row: Row): CalendarScreen => ({ id: row.id, name: row.name, canChange: row.can_change, createdAt: iso(row.created_at)!, lastUsedAt: iso(row.last_used_at), revokedAt: iso(row.revoked_at) });

/** The signed-in person's own screens for one organisation, newest first. */
export async function listScreens(auth: AuthContext, organisationId: string): Promise<CalendarScreen[]> {
  const found = await coreQuery<Row>(`select ${COLUMNS} from calendar_screen_keys where organisation_id = $1 and user_id = $2 order by revoked_at is not null, id desc`, [organisationId, auth.user.id]);
  return found.rows.map(toScreen);
}

/** Makes a screen's key (SC7), shown once. */
export async function createScreen(auth: AuthContext, organisationId: string, input: { name: unknown; canChange: unknown; role: Role }): Promise<{ key: string; screen: CalendarScreen }> {
  const name = requireString(input.name, "Name", { maxLength: 60 });
  const canChange = requireBoolean(input.canChange, "canChange");
  if (!roleAtLeast(input.role, "bookkeeper")) throw new ForbiddenError("Setting up a calendar screen needs the bookkeeper role or higher.");
  const key = `${PREFIX}${randomBytes(32).toString("base64url")}`;
  const screen = await withCoreTransaction(async (client) => {
    await client.query("select pg_advisory_xact_lock(hashtext($1))", [`calendar-screens:${organisationId}:${auth.user.id}`]);
    const active = await client.query<{ n: number }>("select count(*)::int as n from calendar_screen_keys where organisation_id = $1 and user_id = $2 and revoked_at is null", [organisationId, auth.user.id]);
    if (active.rows[0].n >= MAX_SCREENS) throw new ConflictError(`You already have ${MAX_SCREENS} calendar screens. Stop one you no longer use first.`);
    const inserted = await client.query<Row>(
      `insert into calendar_screen_keys (user_id, organisation_id, name, token_hash, can_change, created_by_email) values ($1, $2, $3, $4, $5, $6) returning ${COLUMNS}`,
      [auth.user.id, organisationId, name, hashKey(key), canChange, auth.user.email],
    );
    await writeAdminAuditEvent(client, { userId: auth.user.id, email: auth.user.email }, { eventType: "calendar_screen.created", entityType: "organisation", entityId: organisationId, details: { screenId: inserted.rows[0].id, name, canChange } });
    return toScreen(inserted.rows[0]);
  });
  return { key, screen };
}

/** Stops one of the signed-in person's own screens (SC9). Stopping twice is fine. */
export async function revokeScreen(auth: AuthContext, organisationId: string, idInput: unknown): Promise<CalendarScreen> {
  const id = requireId(idInput, "screenId");
  return withCoreTransaction(async (client) => {
    const found = await client.query<Row>(`select ${COLUMNS} from calendar_screen_keys where id = $1 and organisation_id = $2 and user_id = $3 for update`, [id, organisationId, auth.user.id]);
    const row = found.rows[0];
    if (!row) throw new NotFoundError("Calendar screen not found.");
    if (row.revoked_at) return toScreen(row);
    const updated = await client.query<Row>(`update calendar_screen_keys set revoked_at = now() where id = $1 returning ${COLUMNS}`, [id]);
    await writeAdminAuditEvent(client, { userId: auth.user.id, email: auth.user.email }, { eventType: "calendar_screen.revoked", entityType: "organisation", entityId: organisationId, details: { screenId: id, name: row.name } });
    return toScreen(updated.rows[0]);
  });
}

async function authenticateScreen(header: string | null) {
  const key = KEY_PATTERN.exec(header ?? "")?.[1];
  if (!key) return null;
  const found = await coreQuery<{ id: string; name: string; can_change: boolean; organisation_id: string; user_id: string; email: string }>(
    `select k.id::text, k.name, k.can_change, k.organisation_id, k.user_id, u.email
       from calendar_screen_keys k join users u on u.id = k.user_id
      where k.token_hash = $1 and k.revoked_at is null and u.is_active`,
    [hashKey(key)],
  );
  const row = found.rows[0];
  if (!row) return null;
  const membership = await getMembership(row.organisation_id, row.user_id);
  if (!membership || !membership.organisation.isActive || !roleAtLeast(membership.role, "viewer")) return null;
  await coreQuery("update calendar_screen_keys set last_used_at = now() where id = $1 and (last_used_at is null or last_used_at < now() - interval '1 minute')", [row.id]);
  return { ...row, membership };
}

const perScreen = new RequestLimiter(120);
const wrongKeys = new RequestLimiter(30);
const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers } });
const slowDown = () => reply({ error: "Too many requests. Wait a minute and try again.", code: "rate_limited" }, 429, { "retry-after": "60" });

type Context = { params: Promise<Record<string, string>> };
type Work = (tx: OrgTx, input: { url: URL; body: Record<string, unknown>; params: Record<string, string>; organisationName: string; canChange: boolean }) => Promise<unknown>;

/**
 * An endpoint for a calendar screen (SC7, SC8). Only its own key lets it in;
 * cookies are never read. Looking runs in a read-only transaction, and
 * changing needs a key made to allow it.
 */
export function screenEndpoint(work: Work, options: { writes?: boolean; status?: number } = {}) {
  return route<Context>(async (request, context) => {
    const address = sessionMetaFrom(request).ipAddress;
    if (address && wrongKeys.spent(address)) return slowDown();
    const screen = await authenticateScreen(request.headers.get("authorization"));
    if (!screen) {
      if (address && !wrongKeys.take(address)) return slowDown();
      return reply({ error: "This needs a calendar screen's key. Make one under Shared calendar, Screens.", code: "unauthorized" }, 401);
    }
    if (!perScreen.take(`screen-${screen.id}`)) return slowDown();
    if (options.writes && !screen.can_change) return reply({ error: "This screen can only look at the calendar.", code: "forbidden" }, 403);
    const body = request.method === "POST" || request.method === "PATCH" ? await readJson(request) : {};
    const params = context?.params ? await context.params : {};
    const { organisation, role } = screen.membership;
    const people = await loadMemberNames(organisation.id);
    const result = await withOrganisationTransaction(
      organisation,
      { userId: screen.user_id, email: screen.email, via: `calendar screen "${screen.name}"`, role },
      (tx) => work(tx, { url: new URL(request.url), body, params, organisationName: organisation.displayName, canChange: screen.can_change && roleAtLeast(role, "bookkeeper") }),
      { people, readOnly: !options.writes },
    );
    return reply(result, options.status ?? 200);
  });
}
