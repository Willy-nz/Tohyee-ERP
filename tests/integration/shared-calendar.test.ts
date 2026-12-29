import { afterAll, beforeAll, expect, it } from "vitest";
import * as eventsRoute from "@/app/api/calendar/events/route";
import * as eventRoute from "@/app/api/calendar/events/[eventId]/route";
import * as screensRoute from "@/app/api/calendar/screens/route";
import * as revokeRoute from "@/app/api/calendar/screens/[screenId]/revoke/route";
import * as screenCalendarRoute from "@/app/api/screens/v1/calendar/route";
import * as screenEventRoute from "@/app/api/screens/v1/calendar/[eventId]/route";
import * as screenSummaryRoute from "@/app/api/screens/v1/summary/route";
import type { SessionUser } from "@/lib/auth/sessions";
import { coreQuery, withCoreTransaction } from "@/lib/db/transactions";
import { revokeUserAiKeys } from "@/lib/auth/user-keys";
import { todayIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { jobOnScreen } from "@/lib/workshop/board";
import { addJob, updateJobSettings } from "@/lib/workshop/jobs";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "calendar-co";
const OTHER = "calendar-other";
type Json = Record<string, unknown>;
type Handler = (request: Request, context: { params: Promise<never> }) => Promise<Response>;

/** The shared calendar and its screens (SC1-SC10; not yet reviewed). */
describeWithDatabase("the shared calendar", () => {
  let server: TestServer;
  let owner: SessionUser;
  let viewer: SessionUser;
  let worker: SessionUser;
  const as = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(ORG, { userId: owner.id, email: owner.email, role: "owner" }, work);

  async function call(handler: unknown, user: SessionUser, path: string, options: { method?: string; body?: Json; params?: Json } = {}) {
    const response = await (handler as Handler)(apiRequest(path, { method: options.method ?? "GET", cookie: await sessionCookieFor(user), body: options.body }), { params: Promise.resolve((options.params ?? {}) as never) });
    return { status: response.status, body: (await response.json()) as Json };
  }
  async function screen(handler: unknown, key: string | null, path: string, options: { method?: string; body?: Json; params?: Json; cookie?: string } = {}) {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (key) headers.authorization = `Bearer ${key}`;
    if (options.cookie) headers.cookie = options.cookie;
    const response = await (handler as Handler)(new Request(`http://tohyee.test${path}`, { method: options.method ?? "GET", headers, body: options.body ? JSON.stringify(options.body) : undefined }), { params: Promise.resolve((options.params ?? {}) as never) });
    return { status: response.status, body: (await response.json()) as Json };
  }
  let made = 0;
  const add = (user: SessionUser, body: Json) => call(eventsRoute.POST, user, "/api/calendar/events", { method: "POST", body: { organisationId: ORG, idempotencyKey: `event-key-${++made}`, label: "family", ...body } });
  const list = async (user: SessionUser, from: string, to: string) => (await call(eventsRoute.GET, user, `/api/calendar/events?organisationId=${ORG}&from=${from}&to=${to}`)).body as { events: Array<Json>; due: Array<Json> };
  const makeScreen = async (user: SessionUser, name: string, canChange = true) => call(screensRoute.POST, user, "/api/calendar/screens", { method: "POST", body: { organisationId: ORG, name, canChange } });

  beforeAll(async () => {
    server = await startTestServer();
    owner = await createTestUser("calendar-owner@example.com", { serverAdmin: true });
    viewer = await createTestUser("calendar-viewer@example.com");
    worker = await createTestUser("calendar-worker@example.com");
    await createTestOrganisation(owner, ORG);
    await createTestOrganisation(owner, OTHER);
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'viewer'), ($1, $3, 'farm_worker')", [ORG, viewer.id, worker.id]);
  });
  afterAll(async () => {
    await server?.teardown();
  });

  it("SC1 everyone sees family and business events; viewers can't change them and farm staff can't look", async () => {
    const event = await add(owner, { title: "Swimming", date: "2027-01-05", startTime: "15:30", endTime: "16:00" });
    expect(event.status).toBe(201);
    await add(owner, { title: "Market stall", label: "business", date: "2027-01-05" });
    expect((await list(viewer, "2027-01-04", "2027-01-10")).events.map((entry) => [entry.title, entry.label])).toEqual([["Market stall", "business"], ["Swimming", "family"]]);
    expect((await add(viewer, { title: "No", date: "2027-01-05" })).status).toBe(403);
    expect((await call(eventsRoute.GET, worker, `/api/calendar/events?organisationId=${ORG}&from=2027-01-04&to=2027-01-10`)).status).toBe(403);
  });

  it("SC1 the same key adds an event once, and refuses a different one", async () => {
    const body = { organisationId: ORG, idempotencyKey: "same-key-1", label: "family", title: "Dentist", date: "2027-02-01" };
    const post = (change: Json = {}) => call(eventsRoute.POST, owner, "/api/calendar/events", { method: "POST", body: { ...body, ...change } });
    expect(((await post()).body.event as Json).id).toBe(((await post()).body.event as Json).id);
    expect((await post({ title: "Doctor" })).status).toBe(409);
    expect((await list(owner, "2027-02-01", "2027-02-01")).events).toHaveLength(1);
  });

  it("SC2 refuses dates and times that can't be", async () => {
    for (const bad of [{ date: "2027-02-30" }, { date: "2027-02-02", endDate: "2027-02-01" }, { date: "2027-02-02", endTime: "10:00" }, { date: "2027-02-02", startTime: "10:00", endTime: "09:00" }, { date: "2027-02-02", startTime: "25:00" }, { date: "2027-02-02", label: "secret" }, { date: "2027-02-02", title: " " }]) {
      expect((await add(owner, { title: "Bad", ...bad })).status, JSON.stringify(bad)).toBe(400);
    }
  });

  it("SC4, SC6 changes and removes; a stale change is refused; one date of a repeat can go", async () => {
    const event = (await add(owner, { title: "Bins", date: "2027-03-02", repeat: "weekly" })).body.event as Json;
    const patch = (version: unknown, change: Json) => call(eventRoute.PATCH, owner, "/api/calendar/events/x", { method: "PATCH", body: { organisationId: ORG, version, ...change }, params: { eventId: event.id } });
    const remove = (query: string) => call(eventRoute.DELETE, owner, `/api/calendar/events/x?organisationId=${ORG}&${query}`, { method: "DELETE", params: { eventId: event.id } });
    const changed = (await patch(1, { title: "Bins and recycling" })).body.event as Json;
    expect([changed.version, changed.repeat]).toEqual([2, "weekly"]);
    expect((await patch(1, { title: "Old screen" })).status).toBe(409);
    expect((await remove("version=2&onDate=2027-03-10")).status).toBe(400);
    expect((await remove("version=2&onDate=2027-03-09")).status).toBe(200);
    expect((await list(owner, "2027-03-01", "2027-03-17")).events.map((entry) => entry.date)).toEqual(["2027-03-02", "2027-03-16"]);
    expect((await remove("version=3")).status).toBe(200);
    expect((await list(owner, "2027-03-01", "2027-03-31")).events).toEqual([]);
    expect((await patch(4, { title: "Gone" })).status).toBe(404);
  });

  it("SC5, SC8 shows Workshop due days: jobs here, only how many on a screen", async () => {
    const today = todayIsoDate();
    expect((await list(owner, today, today)).due).toEqual([]);
    await as((tx) => updateJobSettings(tx, { enabled: true }));
    await as((tx) => addJob(tx, { description: "Necklace for Mrs Private", promisedOn: today }));
    expect((await list(owner, today, today)).due).toMatchObject([{ date: today, title: "Necklace for Mrs Private" }]);
    const key = (await makeScreen(owner, "Hall", false)).body.key as string;
    const calendar = await screen(screenCalendarRoute.GET, key, `/api/screens/v1/calendar?from=${today}&to=${today}`);
    expect(calendar.body.jobsDue).toEqual({ [today]: 1 });
    const summary = await screen(screenSummaryRoute.GET, key, "/api/screens/v1/summary");
    expect(summary.body).toMatchObject({ ordersToSend: 0, workshop: { open: 1, dueToday: 1, late: 0 } });
    expect(JSON.stringify([calendar.body, summary.body])).not.toContain("Private");
    // SC10: a job typed in by hand only says what kind it is.
    expect(summary.body).toMatchObject({ workshop: { stages: [{ jobs: 1 }], next: [{ what: "Piece", dueOn: today }] } });
    expect(Object.keys((summary.body.workshop as { next: Json[] }).next[0]).sort()).toEqual(["dueOn", "level", "waiting", "what"]);
  });

  it("SC10 says the shop's product name, unless the customer's name is in it", () => {
    const job = { source: "order", kind: "piece", metal: "sterling silver", contactName: "Ana Made-Up", description: "Paw pendant - Sterling silver" } as const;
    expect(jobOnScreen(job)).toBe("Paw pendant - Sterling silver");
    expect(jobOnScreen({ ...job, description: "Paw pendant for ANA" })).toBe("Piece, sterling silver");
    expect(jobOnScreen({ ...job, source: "typed" })).toBe("Piece, sterling silver");
    expect(jobOnScreen({ ...job, source: "ai", kind: "kit", metal: null })).toBe("Kit");
    expect(jobOnScreen({ ...job, contactName: null })).toBe("Paw pendant - Sterling silver");
  });

  it("SC6, SC7 a screen and Tohyee change the same calendar, and history says which screen", async () => {
    const answer = await makeScreen(owner, "Kitchen");
    const key = answer.body.key as string;
    expect(key).toMatch(/^tohyee_screen_/);
    const listed = await call(screensRoute.GET, owner, `/api/calendar/screens?organisationId=${ORG}`);
    expect(JSON.stringify(listed.body)).not.toContain(key);
    const added = (await screen(screenCalendarRoute.POST, key, "/api/screens/v1/calendar", { method: "POST", body: { idempotencyKey: "from-kitchen-1", title: "Pick up milk", label: "family", date: "2027-04-01" } })).body.event as Json;
    expect((await list(viewer, "2027-04-01", "2027-04-01")).events.map((entry) => entry.title)).toEqual(["Pick up milk"]);
    await call(eventRoute.PATCH, owner, "/api/calendar/events/x", { method: "PATCH", body: { organisationId: ORG, version: 1, title: "Pick up bread" }, params: { eventId: added.id } });
    expect(((await screen(screenCalendarRoute.GET, key, "/api/screens/v1/calendar?from=2027-04-01&to=2027-04-01")).body.events as Json[])[0].title).toBe("Pick up bread");
    expect((await screen(screenEventRoute.PATCH, key, "/api/screens/v1/calendar/x", { method: "PATCH", body: { version: 1, title: "Stale" }, params: { eventId: added.id } })).status).toBe(409);
    expect((await screen(screenEventRoute.DELETE, key, "/api/screens/v1/calendar/x?version=2", { method: "DELETE", params: { eventId: added.id } })).status).toBe(200);
    const history = await as((tx) => tx.query<{ details: Json }>("select details from audit_events where event_type = 'shared_calendar.event_added' and entity_id = $1", [added.id]));
    expect(history.rows[0].details.via).toBe('calendar screen "Kitchen"');
  });

  it("SC7 only a screen's own key gets in, look-only can't change, and a viewer can't make one", async () => {
    const path = "/api/screens/v1/calendar?from=2027-04-01&to=2027-04-01";
    expect((await screen(screenCalendarRoute.GET, null, path, { cookie: await sessionCookieFor(owner) })).status).toBe(401);
    expect((await screen(screenCalendarRoute.GET, `tohyee_screen_${"a".repeat(43)}`, path)).status).toBe(401);
    const look = (await makeScreen(owner, "Look", false)).body.key as string;
    expect((await screen(screenCalendarRoute.GET, look, path)).body.canChange).toBe(false);
    expect((await screen(screenCalendarRoute.POST, look, path, { method: "POST", body: { idempotencyKey: "look-only-1", title: "No", label: "family", date: "2027-04-01" } })).status).toBe(403);
    expect((await makeScreen(viewer, "Viewer's")).status).toBe(403);
  });

  it("SC9 a key stops when it's stopped, when its person's sign-in is reset, or when they lose their role", async () => {
    const path = "/api/screens/v1/calendar?from=2027-04-01&to=2027-04-01";
    const helper = await createTestUser("calendar-helper@example.com");
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'bookkeeper')", [ORG, helper.id]);
    const first = (await makeScreen(helper, "First")).body as { key: string; screen: { id: string } };
    // Nobody else can stop it for them, and stopping is at once.
    expect((await call(revokeRoute.POST, viewer, "/x", { method: "POST", body: { organisationId: ORG }, params: { screenId: first.screen.id } })).status).toBe(404);
    expect((await call(revokeRoute.POST, helper, "/x", { method: "POST", body: { organisationId: ORG }, params: { screenId: first.screen.id } })).status).toBe(200);
    expect((await screen(screenCalendarRoute.GET, first.key, path)).status).toBe(401);
    const second = (await makeScreen(helper, "Second")).body.key as string;
    await coreQuery("update organisation_members set role = 'viewer' where organisation_id = $1 and user_id = $2", [ORG, helper.id]);
    expect((await screen(screenCalendarRoute.GET, second, path)).body.canChange).toBe(false);
    expect((await screen(screenCalendarRoute.POST, second, path, { method: "POST", body: { idempotencyKey: "lost-role-1", title: "No", label: "family", date: "2027-04-01" } })).status).toBe(403);
    await withCoreTransaction((client) => revokeUserAiKeys(client, helper.id));
    expect((await screen(screenCalendarRoute.GET, second, path)).status).toBe(401);
  });
});
