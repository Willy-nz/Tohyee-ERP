import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import * as foldersRoute from "@/app/api/admin/analytics-folders/route";
import * as booksRoute from "@/app/api/analytics/books/route";
import * as loadRoute from "@/app/api/analytics/sources/[sourceId]/load/route";
import * as sourcesRoute from "@/app/api/analytics/sources/route";
import * as sourceRoute from "@/app/api/analytics/sources/[sourceId]/route";
import * as shapingRoute from "@/app/api/analytics/shaping/route";
import * as previewRoute from "@/app/api/analytics/shaping/preview/route";
import * as shapeRoute from "@/app/api/analytics/shaping/[shapeId]/route";
import * as shapeLoadRoute from "@/app/api/analytics/shaping/[shapeId]/load/route";
import { closeAnalytics, queryAnalytics } from "@/lib/analytics/engine";
import { runDueLoads } from "@/lib/analytics/scheduler";
import type { SessionUser } from "@/lib/auth/sessions";
import { createContact } from "@/lib/contacts/service";
import { coreQuery } from "@/lib/db/transactions";
import { updateOrganisationSettings } from "@/lib/organisation-settings/update";
import {
  apiRequest,
  createTestOrganisation,
  createTestUser,
  describeWithDatabase,
  inOrganisation,
  key,
  params,
  sessionCookieFor,
  startTestServer,
  type TestServer,
} from "../helpers/test-server";

const ORG = "analytics-shaping-co";
const noContext = undefined as unknown;

describeWithDatabase("analytics shaped tables", () => {
  let server: TestServer;
  let owner: SessionUser;
  let viewer: SessionUser;
  let ownerCookie: string;
  let viewerCookie: string;
  let root: string;
  let folder: string;
  let sourceId: string;
  let shapeId: string;

  const body = async (response: Response) => ({
    status: response.status,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- route response assertions check selected fields
    data: (await response.json()) as Record<string, any>,
  });
  const exportFile = () => path.join(folder, "contacts.csv");
  const writeExport = (amount: string) => fs.writeFileSync(exportFile(), `Email,Amount\nperson@example.test,${amount}\nmissing@example.test,4.00\n`);
  const actor = () => ({ userId: owner.id, email: owner.email });

  beforeAll(async () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "tohyee-analytics-shaping-it-"));
    folder = path.join(root, "reports");
    fs.mkdirSync(folder);
    process.env.TOHYEE_ANALYTICS_DIR = path.join(root, "data");
    writeExport("10.10");
    server = await startTestServer();
    owner = await createTestUser("owner@example.com", { serverAdmin: true });
    viewer = await createTestUser("viewer@example.com");
    await createTestOrganisation(owner, ORG);
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'viewer')", [ORG, viewer.id]);
    ownerCookie = await sessionCookieFor(owner);
    viewerCookie = await sessionCookieFor(viewer);
    await inOrganisation(ORG, actor(), (tx) => updateOrganisationSettings(tx, { analyticsEnabled: true }));

    const folderSet = await foldersRoute.PUT(
      apiRequest("/api/admin/analytics-folders", { method: "PUT", cookie: ownerCookie, body: { organisationId: ORG, folder } }),
      noContext,
    );
    expect(folderSet.status).toBe(200);
  });

  afterAll(async () => {
    await closeAnalytics(ORG);
    await server?.teardown();
    fs.rmSync(root, { recursive: true, force: true });
  });

  it("merges CSV with tohyee_contacts, previews, rebuilds on reload and preserves output on failure", async () => {
    await inOrganisation(ORG, actor(), (tx) =>
      createContact(tx, { idempotencyKey: key("contact"), name: "Person Ltd", email: "person@example.test", isCustomer: true }),
    );
    const copied = await booksRoute.POST(
      apiRequest("/api/analytics/books", { method: "POST", cookie: ownerCookie, body: { organisationId: ORG } }),
      noContext,
    );
    expect((await body(copied)).data.run.status).toBe("ok");

    const createdSource = await body(
      await sourcesRoute.POST(
        apiRequest("/api/analytics/sources", {
          method: "POST",
          cookie: ownerCookie,
          body: {
            organisationId: ORG,
            name: "Contact export",
            tableName: "contacts_export",
            fileName: "contacts.csv",
            columns: [
              { source: "Email", name: "email", kind: "text" },
              { source: "Amount", name: "amount", kind: "text" },
            ],
          },
        }),
        noContext,
      ),
    );
    expect(createdSource.status).toBe(201);
    sourceId = createdSource.data.source.id;
    const loaded = await body(
      await loadRoute.POST(
        apiRequest(`/api/analytics/sources/${sourceId}/load`, { method: "POST", cookie: ownerCookie, body: { organisationId: ORG } }),
        params({ sourceId }),
      ),
    );
    expect(loaded.data.run.status).toBe("ok");

    for (const tableName of ["tohyee_fake", "_tohyee_fake", 'bad"; drop table contacts_export; --']) {
      const reserved = await shapingRoute.POST(
        apiRequest("/api/analytics/shaping", {
          method: "POST",
          cookie: ownerCookie,
          body: { organisationId: ORG, name: "Reserved output", tableName, baseTable: "contacts_export", steps: [] },
        }),
        noContext,
      );
      expect(reserved.status).toBe(400);
    }

    const denied = await shapingRoute.POST(
      apiRequest("/api/analytics/shaping", {
        method: "POST",
        cookie: viewerCookie,
        body: { organisationId: ORG, name: "Denied", tableName: "denied_shape", baseTable: "contacts_export", steps: [] },
      }),
      noContext,
    );
    expect(denied.status).toBe(403);

    const steps = [
      { type: "type", column: "amount", kind: "money" },
      {
        type: "merge",
        table: "tohyee_contacts",
        join: "left",
        matches: [{ column: "email", withColumn: "email" }],
        columns: [{ column: "name", name: "contact_name" }],
      },
    ];
    const createdShape = await body(
      await shapingRoute.POST(
        apiRequest("/api/analytics/shaping", {
          method: "POST",
          cookie: ownerCookie,
          body: { organisationId: ORG, name: "Matched contacts", tableName: "matched_contacts", baseTable: "contacts_export", steps },
        }),
        noContext,
      ),
    );
    expect(createdShape.status).toBe(201);
    shapeId = createdShape.data.shape.id;
    expect(createdShape.data.run).toMatchObject({ status: "ok", rowsLoaded: "2", shapeId });
    expect(
      await queryAnalytics(ORG, "select email, amount::varchar as amount, contact_name from matched_contacts order by email"),
    ).toEqual([
      { email: "missing@example.test", amount: "4.00", contact_name: null },
      { email: "person@example.test", amount: "10.10", contact_name: "Person Ltd" },
    ]);

    const refreshedBooks = await body(
      await booksRoute.POST(
        apiRequest("/api/analytics/books", { method: "POST", cookie: ownerCookie, body: { organisationId: ORG } }),
        noContext,
      ),
    );
    expect(refreshedBooks.data.run.status).toBe("ok");
    const booksTriggeredShape = await inOrganisation(ORG, actor(), (tx) =>
      tx.query<{ status: string; trigger: string }>(
        "select status, trigger from analytics_load_runs where shaped_table_id = $1 order by started_at desc, id desc limit 1",
        [shapeId],
      ),
    );
    expect(booksTriggeredShape.rows[0]).toEqual({ status: "ok", trigger: "manual" });

    // Previews run the steps, so only admins (who can change shapes) may run them.
    const viewerPreview = await previewRoute.POST(
      apiRequest("/api/analytics/shaping/preview", {
        method: "POST",
        cookie: viewerCookie,
        body: { organisationId: ORG, baseTable: "contacts_export", steps, throughStep: 1 },
      }),
      noContext,
    );
    expect(viewerPreview.status).toBe(403);
    const preview = await body(
      await previewRoute.POST(
        apiRequest("/api/analytics/shaping/preview", {
          method: "POST",
          cookie: ownerCookie,
          body: { organisationId: ORG, baseTable: "contacts_export", steps, throughStep: 1 },
        }),
        noContext,
      ),
    );
    expect(preview.status).toBe(200);
    expect(preview.data.rows).toHaveLength(2);

    const injection = await body(
      await previewRoute.POST(
        apiRequest("/api/analytics/shaping/preview", {
          method: "POST",
          cookie: ownerCookie,
          body: {
            organisationId: ORG,
            baseTable: "contacts_export",
            steps: [{ type: "filter", column: 'email"; drop table contacts_export; --', test: "is", value: "person@example.test" }],
          },
        }),
        noContext,
      ),
    );
    expect(injection.status).toBe(400);
    expect(await queryAnalytics(ORG, "select count(*)::int as n from contacts_export")).toEqual([{ n: 2 }]);

    const onDemand = await body(
      await shapeLoadRoute.POST(
        apiRequest(`/api/analytics/shaping/${shapeId}/load`, { method: "POST", cookie: ownerCookie, body: { organisationId: ORG } }),
        params({ shapeId }),
      ),
    );
    expect(onDemand.data.run.status).toBe("ok");

    writeExport("not money");
    const rawReload = await body(
      await loadRoute.POST(
        apiRequest(`/api/analytics/sources/${sourceId}/load`, { method: "POST", cookie: ownerCookie, body: { organisationId: ORG } }),
        params({ sourceId }),
      ),
    );
    expect(rawReload.data.run.status).toBe("ok");
    expect(await queryAnalytics(ORG, "select amount::varchar as amount from matched_contacts where email = 'person@example.test'")).toEqual([{ amount: "10.10" }]);
    const latestShapeRun = await inOrganisation(ORG, actor(), (tx) =>
      tx.query<{ status: string; error: string }>(
        "select status, error from analytics_load_runs where shaped_table_id = $1 order by started_at desc, id desc limit 1",
        [shapeId],
      ),
    );
    expect(latestShapeRun.rows[0].status).toBe("failed");
    expect(latestShapeRun.rows[0].error).toMatch(/not money/i);

    writeExport("20.25");
    const retry = await loadRoute.POST(
      apiRequest(`/api/analytics/sources/${sourceId}/load`, { method: "POST", cookie: ownerCookie, body: { organisationId: ORG } }),
      params({ sourceId }),
    );
    expect(retry.status).toBe(200);
    expect(await queryAnalytics(ORG, "select amount::varchar as amount from matched_contacts where email = 'person@example.test'")).toEqual([{ amount: "20.25" }]);

    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    tomorrow.setUTCHours(18, 0, 0, 0);
    const scheduled = await runDueLoads(tomorrow);
    expect(scheduled.map((run) => [run.sourceName, run.status, run.trigger])).toEqual([
      ["Books and CRM", "ok", "schedule"],
      ["Contact export", "ok", "schedule"],
    ]);
    await inOrganisation(ORG, actor(), (tx) =>
      tx.query("update analytics_load_runs set started_at = $1 where id = any($2::bigint[])", [tomorrow, scheduled.map((run) => run.id)]),
    );
    // People who only look at reports don't see how the data is prepared.
    expect((await shapingRoute.GET(apiRequest(`/api/analytics/shaping?organisationId=${ORG}`, { cookie: viewerCookie }), noContext)).status).toBe(403);
    expect((await sourcesRoute.GET(apiRequest(`/api/analytics/sources?organisationId=${ORG}`, { cookie: viewerCookie }), noContext)).status).toBe(403);
    const listed = await body(
      await shapingRoute.GET(apiRequest(`/api/analytics/shaping?organisationId=${ORG}`, { cookie: ownerCookie }), noContext),
    );
    expect(listed.data.shapes[0].lastLoad).toMatchObject({ status: "ok", trigger: "schedule", shapeId });
    expect(await queryAnalytics(ORG, "select amount::varchar as amount from matched_contacts where email = 'person@example.test'")).toEqual([{ amount: "20.25" }]);

    const sourceClash = await sourcesRoute.POST(
      apiRequest("/api/analytics/sources", {
        method: "POST",
        cookie: ownerCookie,
        body: {
          organisationId: ORG,
          name: "Clashing source",
          tableName: "matched_contacts",
          fileName: "contacts.csv",
          columns: [{ source: "Email", name: "email", kind: "text" }],
        },
      }),
      noContext,
    );
    expect(sourceClash.status).toBe(409);

    const removed = await shapeRoute.DELETE(
      apiRequest(`/api/analytics/shaping/${shapeId}?organisationId=${ORG}`, { method: "DELETE", cookie: ownerCookie }),
      params({ shapeId }),
    );
    expect(removed.status).toBe(200);
    expect(await queryAnalytics(ORG, "select count(*)::int as n from information_schema.tables where table_name = 'matched_contacts'")).toEqual([{ n: 0 }]);
  });

  it("rebuilds the shapes built on a shape, skips them when it fails, and won't drop tables shapes use", async () => {
    const bookkeeper = await createTestUser("bookkeeper@example.com");
    const client = await createTestUser("client@example.com");
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'bookkeeper'), ($1, $3, 'report_viewer')", [ORG, bookkeeper.id, client.id]);
    const bookkeeperCookie = await sessionCookieFor(bookkeeper);
    const clientCookie = await sessionCookieFor(client);
    const create = (cookie: string, name: string, tableName: string, baseTable: string, steps: unknown[]) =>
      shapingRoute.POST(apiRequest("/api/analytics/shaping", { method: "POST", cookie, body: { organisationId: ORG, name, tableName, baseTable, steps } }), noContext);
    const runsOf = async (id: string) =>
      (
        await inOrganisation(ORG, actor(), (tx) =>
          tx.query<{ status: string; error: string | null }>("select status, error from analytics_load_runs where shaped_table_id = $1 order by id", [id]),
        )
      ).rows;

    // Shaping is set up by admins, like data sources; report viewers can't even list it.
    expect((await create(bookkeeperCookie, "Totals", "export_totals", "contacts_export", [])).status).toBe(403);
    expect((await shapingRoute.GET(apiRequest(`/api/analytics/shaping?organisationId=${ORG}`, { cookie: clientCookie }), noContext)).status).toBe(403);

    const totalsSteps = [
      { type: "type", column: "amount", kind: "money" },
      { type: "group", by: ["email"], aggregates: [{ operation: "average", column: "amount", name: "average" }] },
    ];
    const totals = await body(await create(ownerCookie, "Export totals", "export_totals", "contacts_export", totalsSteps));
    expect(totals.status).toBe(201);
    const halves = await body(
      await create(ownerCookie, "Halves", "export_halves", "export_totals", [
        { type: "calculated", name: "half", expression: { type: "arithmetic", operator: "/", left: { type: "column", name: "average" }, right: { type: "number", value: "2" } } },
      ]),
    );
    expect(halves.status).toBe(201);
    const halvesRows = [
      { email: "missing@example.test", half: "2.000000" },
      { email: "person@example.test", half: "10.125000" },
    ];
    expect(await queryAnalytics(ORG, "select email, half::varchar as half from export_halves order by email")).toEqual(halvesRows);

    // Changing the first shape rebuilds the one built on it.
    const totalsId = totals.data.shape.id as string;
    const halvesId = halves.data.shape.id as string;
    const patch = (steps: unknown[]) =>
      shapeRoute.PATCH(
        apiRequest(`/api/analytics/shaping/${totalsId}`, { method: "PATCH", cookie: ownerCookie, body: { organisationId: ORG, name: "Export totals", baseTable: "contacts_export", steps } }),
        params({ shapeId: totalsId }),
      );
    const doubled = [...totalsSteps, { type: "calculated", name: "unused", expression: { type: "text", parts: [{ type: "text", value: "x" }] } }];
    expect((await body(await patch(doubled))).data.run.status).toBe("ok");
    expect((await runsOf(halvesId)).map((run) => run.status)).toEqual(["ok", "ok"]);

    // When it fails, the shapes built on it are left as they were, with the reason.
    const broken = await body(await patch([{ type: "type", column: "email", kind: "money" }, ...totalsSteps]));
    expect(broken.data.run.status).toBe("failed");
    expect((await runsOf(halvesId)).at(-1)).toEqual({ status: "failed", error: "Not rebuilt: export_totals failed to rebuild." });
    expect(await queryAnalytics(ORG, "select email, half::varchar as half from export_halves order by email")).toEqual(halvesRows);

    // A source or shape that others are built on can't be removed.
    const sourceGone = await body(
      await sourceRoute.DELETE(apiRequest(`/api/analytics/sources/${sourceId}?organisationId=${ORG}`, { method: "DELETE", cookie: ownerCookie }), params({ sourceId })),
    );
    expect(sourceGone.status).toBe(409);
    expect(sourceGone.data.error).toMatch(/Export totals uses this source/);
    const shapeGone = await body(
      await shapeRoute.DELETE(apiRequest(`/api/analytics/shaping/${totalsId}?organisationId=${ORG}`, { method: "DELETE", cookie: ownerCookie }), params({ shapeId: totalsId })),
    );
    expect(shapeGone.status).toBe(409);
    expect(shapeGone.data.error).toMatch(/Halves uses this table/);
  });
  it("runs the newer steps through the routes, with row counts and the organisation's balance date", async () => {
    // A 30 June balance date: 1 April 2026 is in the 2026 financial year (it would be 2027 with 31 March).
    await inOrganisation(ORG, actor(), (tx) => updateOrganisationSettings(tx, { financialYearEndMonth: 6 }));
    const steps = [
      { type: "type", column: "amount", kind: "money" },
      { type: "conditional", name: "sold", kind: "date", rules: [{ column: "amount", test: "more than", value: "5", then: { type: "value", value: "2026-04-01" } }], otherwise: { type: "value", value: "2026-07-01" } },
      { type: "dateParts", column: "sold", parts: [{ part: "financial_year", name: "fy" }] },
      { type: "append", table: "contacts_export" },
      { type: "filter", column: "email", test: "contains", value: "person" },
      { type: "sort", by: [{ column: "fy", descending: false }] },
      { type: "fill", columns: ["fy"], direction: "down" },
      { type: "index", name: "line", start: 1, increment: 1 },
      { type: "formula", name: "with_gst", formula: "[amount] * 1.15" },
      { type: "distinct", columns: ["email", "fy"] },
    ];
    const preview = (cookie: string, extra: Record<string, unknown>) =>
      previewRoute.POST(
        apiRequest("/api/analytics/shaping/preview", { method: "POST", cookie, body: { organisationId: ORG, baseTable: "contacts_export", steps, ...extra } }),
        noContext,
      );
    expect((await preview(viewerCookie, { throughStep: 2 })).status).toBe(403);
    expect((await preview(viewerCookie, { throughStep: 2, columnsOnly: true })).status).toBe(403);

    // The columns a step can choose from, worked out without running anything.
    const before = await body(await preview(ownerCookie, { throughStep: 1, columnsOnly: true }));
    expect(before.status).toBe(200);
    expect(before.data.columns).toEqual([
      { name: "email", type: "VARCHAR" },
      { name: "amount", type: "DECIMAL(18,2)" },
      { name: "sold", type: "DATE" },
    ]);
    const base = await body(await preview(ownerCookie, { throughStep: -1, columnsOnly: true }));
    expect(base.data.columns.map((column: { name: string }) => column.name)).toEqual(["email", "amount"]);

    // Showing step 3, the counts cover every step: 2 rows, 4 after the append, 2 after the filter.
    const third = await body(await preview(ownerCookie, { throughStep: 2 }));
    expect(third.status).toBe(200);
    expect(third.data.counts).toEqual(["2", "2", "2", "2", "4", "2", "2", "2", "2", "2", "2"]);
    expect(third.data.rows).toEqual([
      { email: "person@example.test", amount: "20.25", sold: "2026-04-01", fy: "2026" },
      { email: "missing@example.test", amount: "4.00", sold: "2026-07-01", fy: "2027" },
    ]);

    const created = await body(
      await shapingRoute.POST(
        apiRequest("/api/analytics/shaping", { method: "POST", cookie: ownerCookie, body: { organisationId: ORG, name: "New steps", tableName: "new_steps", baseTable: "contacts_export", steps } }),
        noContext,
      ),
    );
    expect(created.status).toBe(201);
    expect(created.data.run.status).toBe("ok");
    // The appended row has no date: it sorts first (blank going up) and has nothing above to fill from, so it isn't a duplicate.
    expect(await queryAnalytics(ORG, "select email, fy::varchar as fy, line::varchar as line, with_gst::varchar as with_gst from new_steps")).toEqual([
      { email: "person@example.test", fy: null, line: "1", with_gst: "23.287500" },
      { email: "person@example.test", fy: "2026", line: "2", with_gst: "23.287500" },
    ]);
    await inOrganisation(ORG, actor(), (tx) => updateOrganisationSettings(tx, { financialYearEndMonth: 3 }));
  });
});
