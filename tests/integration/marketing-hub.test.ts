import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import * as goalRoute from "@/app/api/marketing/goals/[goalId]/route";
import * as goalsRoute from "@/app/api/marketing/goals/route";
import * as entryRoute from "@/app/api/marketing/hours/[entryId]/route";
import * as hoursRoute from "@/app/api/marketing/hours/route";
import * as lookRoute from "@/app/api/marketing/look/route";
import * as moneyRoute from "@/app/api/marketing/money/route";
import * as repliesRoute from "@/app/api/marketing/replies/route";
import * as stepRoute from "@/app/api/marketing/steps/[stepId]/route";
import * as stepsRoute from "@/app/api/marketing/steps/route";
import * as subscriptionRoute from "@/app/api/marketing/subscriptions/[subscriptionId]/route";
import * as notRoute from "@/app/api/marketing/subscriptions/not/route";
import * as subscriptionsRoute from "@/app/api/marketing/subscriptions/route";
import { findAiTool } from "@/lib/ai/catalogue";
import { closeAnalytics, replaceTableSet } from "@/lib/analytics/engine";
import { metaTable, metaTableColumns } from "@/lib/analytics/meta-reports";
import type { SessionUser } from "@/lib/auth/sessions";
import { listBankAccounts } from "@/lib/bank/accounts";
import { importStatementFile } from "@/lib/bank/imports";
import { createCampaign } from "@/lib/crm/campaigns";
import type { OrgTx } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import { postJournal } from "@/lib/ledger/journals";
import type { GoalsPage } from "@/lib/marketing/goals";
import { changeHours, type MyHours, readHours, startClock } from "@/lib/marketing/hours";
import { type MarketingMoney, readMoney } from "@/lib/marketing/money";
import { listWaitingReplies } from "@/lib/marketing/replies";
import { listSubscriptions, saveSubscription, suggestSubscriptions } from "@/lib/marketing/subscriptions";
import { updateOrganisationSettings } from "@/lib/organisation-settings/update";
import { setMarketingEnabled } from "@/lib/organisations/marketing-switch";
import { profitAndLoss } from "@/lib/reports/financial";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, key, params, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "hub";
const none = undefined as unknown;
type Handler = (request: Request, context: never) => Promise<Response>;

describeWithDatabase("Marketing's hub (MKT29-MKT35)", () => {
  let server: TestServer;
  let owner: SessionUser;
  let viewer: SessionUser;
  let helper: SessionUser;
  let root = "";
  const saved = process.env.TOHYEE_ANALYTICS_DIR;
  const as = <T>(work: (tx: OrgTx) => Promise<T>, who = owner) => inOrganisation(ORG, { userId: who.id, email: who.email }, work);
  const call = async (handler: Handler, method: string, where: string, body: Record<string, unknown> | null, context: unknown = none, who = owner) =>
    handler(
      method === "GET" || method === "DELETE" ? apiRequest(`${where}?organisationId=${ORG}`, { method, cookie: await sessionCookieFor(who) }) : apiRequest(where, { method, cookie: await sessionCookieFor(who), body: { organisationId: ORG, ...body } }),
      context as never,
    );
  const goals = async (who = owner): Promise<GoalsPage> => (await call(goalsRoute.GET, "GET", "/api/marketing/goals", null, none, who)).json();
  const addGoal = async (body: Record<string, unknown>) => call(goalsRoute.POST, "POST", "/api/marketing/goals", body);
  const goalId = async (body: Record<string, unknown>): Promise<string> => (await (await addGoal(body)).json()).goalId;
  const changeGoal = (id: string, body: Record<string, unknown>) => call(goalRoute.PATCH, "PATCH", `/api/marketing/goals/${id}`, body, params({ goalId: id }));
  const addStep = async (body: Record<string, unknown>): Promise<string> => (await (await call(stepsRoute.POST, "POST", "/api/marketing/steps", body)).json()).step.id;
  const changeStep = (id: string, body: Record<string, unknown>, who = owner) => call(stepRoute.PATCH, "PATCH", `/api/marketing/steps/${id}`, body, params({ stepId: id }), who);

  beforeAll(async () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "tohyee-hub-"));
    process.env.TOHYEE_ANALYTICS_DIR = root;
    server = await startTestServer();
    owner = await createTestUser("owner@example.com", { serverAdmin: true });
    await createTestOrganisation(owner, ORG);
    viewer = await createTestUser("viewer@example.com");
    helper = await createTestUser("helper@example.com");
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'viewer'), ($1, $3, 'bookkeeper')", [ORG, viewer.id, helper.id]);
  });
  afterAll(async () => {
    await closeAnalytics(ORG);
    if (saved === undefined) delete process.env.TOHYEE_ANALYTICS_DIR;
    else process.env.TOHYEE_ANALYTICS_DIR = saved;
    fs.rmSync(root, { recursive: true, force: true });
    await server?.teardown();
  });

  it("is off with Marketing, and viewers only look", async () => {
    const reads: Array<[Handler, string]> = [[goalsRoute.GET, "goals"], [hoursRoute.GET, "hours"], [subscriptionsRoute.GET, "subscriptions"], [moneyRoute.GET, "money"], [repliesRoute.GET, "replies"], [lookRoute.GET, "look"]];
    for (const [read, where] of reads) expect((await call(read, "GET", `/api/marketing/${where}`, null)).status, where).toBe(409);
    await as((tx) => setMarketingEnabled(tx, true));
    for (const [read, where] of reads) expect((await call(read, "GET", `/api/marketing/${where}`, null, none, viewer)).status, where).toBe(200);
    const writes: Array<[Handler, string, string, unknown]> = [
      [goalsRoute.POST, "POST", "goals", none], [goalRoute.PATCH, "PATCH", "goals/1", params({ goalId: "1" })], [goalRoute.DELETE, "DELETE", "goals/1", params({ goalId: "1" })],
      [stepsRoute.POST, "POST", "steps", none], [stepRoute.PATCH, "PATCH", "steps/1", params({ stepId: "1" })], [stepRoute.DELETE, "DELETE", "steps/1", params({ stepId: "1" })],
      [hoursRoute.POST, "POST", "hours", none], [hoursRoute.PATCH, "PATCH", "hours", none], [entryRoute.PATCH, "PATCH", "hours/1", params({ entryId: "1" })], [entryRoute.DELETE, "DELETE", "hours/1", params({ entryId: "1" })],
      [subscriptionsRoute.POST, "POST", "subscriptions", none], [subscriptionRoute.PATCH, "PATCH", "subscriptions/1", params({ subscriptionId: "1" })], [subscriptionRoute.DELETE, "DELETE", "subscriptions/1", params({ subscriptionId: "1" })], [notRoute.POST, "POST", "subscriptions/not", none],
      [moneyRoute.PATCH, "PATCH", "money", none], [lookRoute.PATCH, "PATCH", "look", none],
    ];
    for (const [write, method, where, context] of writes) expect((await call(write, method, `/api/marketing/${where}`, {}, context, viewer)).status, `${method} ${where}`).toBe(403);
  });

  it("MKT29 MKT30 keeps goals, their steps and their order", async () => {
    const range = await goalId({ name: "Open the winter range" });
    const orders = await goalId({ name: "Forty orders", measure: "number", target: "40", startFrom: "10", unit: "orders", dueOn: "2099-12-31" });
    const [film, post] = [await addStep({ goalId: range, words: "Film the kiln" }), await addStep({ goalId: range, words: "Post the reel" })];
    const email = await addStep({ goalId: orders, words: "Write the email" });
    expect((await goals()).next.map((step) => step.words)).toEqual(["Film the kiln", "Write the email", "Post the reel"]);
    expect((await changeGoal(orders, { move: "up" })).status).toBe(200);
    expect((await goals()).goals.map((goal) => goal.name)).toEqual(["Forty orders", "Open the winter range"]);
    await changeStep(post, { move: "up" });
    await changeStep(film, { nextUp: true });
    expect((await goals(viewer)).next.map((step) => step.words)).toEqual(["Film the kiln", "Write the email", "Post the reel"]);
    const ticked = (await (await changeStep(film, { done: true })).json()).step;
    expect(ticked.doneOn).toMatch(/^\d{4}-\d\d-\d\d$/);
    expect((await goals()).goals[1]).toMatchObject({ percent: 50, pace: null, next: { words: "Post the reel" } });
    expect((await (await changeStep(film, { done: false })).json()).step.doneOn).toBeNull();
    // A number the person updates; an older copy of the page is refused.
    const { version } = (await goals()).goals[0];
    expect((await changeGoal(orders, { reached: "25", version })).status).toBe(200);
    expect((await changeGoal(orders, { reached: "26", version })).status).toBe(409);
    expect((await goals()).goals[0]).toMatchObject({ now: "25.00", percent: 50 });
    for (const bad of [{ target: "5" }, { dueOn: "2001-01-01" }, { measure: "sales" }, { reached: "-1" }, { name: "" }]) expect((await changeGoal(orders, bad)).status, JSON.stringify(bad)).toBe(400);
    // Parked, its steps wait too.
    await changeGoal(orders, { status: "later" });
    expect((await goals()).next.map(({ id }) => id)).not.toContain(email);
    const spare = await goalId({ name: "Spare" });
    await addStep({ goalId: spare, words: "Goes with it" });
    expect((await call(goalRoute.DELETE, "DELETE", `/api/marketing/goals/${spare}`, null, params({ goalId: spare }))).status).toBe(200);
    expect((await goals()).steps.map((step) => step.words)).not.toContain("Goes with it");
  });

  it("MKT29 counts people in a campaign who've been contacted, once each", async () => {
    const campaign = await as((tx) => createCampaign(tx, { name: "Local shops" }));
    const id = await goalId({ name: "Talk to shops", measure: "contacted", measureKey: campaign.id, target: "4" });
    await as(async (tx) => {
      const people = (await tx.query<{ id: string }>("insert into crm_people (first_name) select 'P' || n from generate_series(1, 5) n returning id::text")).rows.map((row) => row.id);
      await tx.query("insert into crm_campaign_members (campaign_id, person_id, added_at, status) select $1, p::bigint, '2027-01-01', case when p = $3 then 'sent' else 'added' end from unnest($2::text[]) p", [campaign.id, people, people[0]]);
      const act = (person: string, kind: string, at: string) => tx.query("insert into crm_activities (kind, happened_at, subject, person_id) values ($1, $2, 'x', $3)", [kind, at, person]);
      await act(people[0], "call", "2027-01-02");
      await act(people[1], "meeting", "2027-01-02");
      // A note isn't contact, and a call from before they were added doesn't count.
      await act(people[2], "note", "2027-01-02");
      await act(people[2], "call", "2026-12-01");
      const talk = (await tx.query<{ id: string }>("insert into social_conversations (platform, account_id, participant_id, crm_person_id, linked_at) values ('instagram', '1', '900', $1, now()) returning id", [people[3]])).rows[0].id;
      await tx.query("insert into social_messages (conversation_id, meta_message_id, from_business, sent_at, body, received_via) values ($1, 'hello', true, '2027-01-03', 'Hi', 'sync')", [talk]);
    });
    expect((await goals()).goals.find((goal) => goal.id === id)).toMatchObject({ measureName: "Local shops", now: "3", percent: 75 });
    expect((await addGoal({ name: "No such", measure: "contacted", measureKey: "999", target: "4" })).status).toBe(404);
  });

  it("MKT29 takes followers from Analytics, starting from today's", async () => {
    expect((await addGoal({ name: "Followers", measure: "followers", target: "2000" })).status).toBe(400);
    await as((tx) => updateOrganisationSettings(tx, { analyticsEnabled: true }));
    const load = (rows: Array<[string, string]>) => {
      const columns = metaTableColumns(metaTable("meta_instagram_followers"));
      return replaceTableSet(ORG, "meta_", [{ name: "meta_instagram_followers", columns, rows: rows.map(([date, followers]) => columns.map(({ name }) => ({ date, account: "shop", followers })[name as "date"] ?? null)) }], "failed");
    };
    await load([["2027-01-01", "1000"]]);
    const id = await goalId({ name: "Followers", measure: "followers", target: "2000" });
    await load([["2027-01-01", "1000"], ["2027-01-05", "1250"]]);
    expect((await goals()).goals.find((goal) => goal.id === id)).toMatchObject({ measureKey: "instagram", startFrom: "1000.00", now: "1250", percent: 25 });
  });

  it("MKT32 keeps each person's own hours, and only theirs", async () => {
    const at = (time: string) => new Date(`2027-04-21T${time}:00+12:00`);
    await as((tx) => startClock(tx, {}, at("09:00")));
    await as((tx) => startClock(tx, {}, at("09:05")));
    const running = (await as((tx) => readHours(tx, at("10:30")))).running!;
    expect(running.startedAt).toBe(at("09:00").toISOString());
    await as((tx) => changeHours(tx, running.id, { stop: true }, at("11:00")));
    const mine = await as((tx) => readHours(tx, at("12:00")));
    expect(mine).toMatchObject({ running: null, weekMinutes: 120, averageMinutes: null, limit: null });
    expect(mine.days[2]).toEqual({ day: "2027-04-21", minutes: 120 });
    // Nobody else sees, changes or removes it, not even through its number.
    expect(await as((tx) => readHours(tx, at("12:00")), helper)).toMatchObject({ weekMinutes: 0, entries: [] });
    expect((await call(entryRoute.PATCH, "PATCH", `/api/marketing/hours/${running.id}`, { note: "x" }, params({ entryId: running.id }), helper)).status).toBe(404);
    expect((await call(entryRoute.DELETE, "DELETE", `/api/marketing/hours/${running.id}`, null, params({ entryId: running.id }), helper)).status).toBe(404);
    // Left running past 12 hours, it asks.
    await as((tx) => startClock(tx, {}, at("13:00")));
    const next = new Date("2027-04-22T08:00:00+12:00");
    const left = await as((tx) => readHours(tx, next));
    expect([left.forgotten, left.weekMinutes]).toEqual([true, 120]);
    await expect(as((tx) => changeHours(tx, left.running!.id, { stop: true }, next))).rejects.toThrow("what time you stopped");
    await as((tx) => changeHours(tx, left.running!.id, { endedAt: at("15:30").toISOString() }, next));
    expect((await as((tx) => readHours(tx, next))).weekMinutes).toBe(270);
  });

  it("MKT32 adds time by hand, never the same minutes twice, with a weekly limit", async () => {
    const add = (startedAt: string, endedAt: string) => call(hoursRoute.POST, "POST", "/api/marketing/hours", { startedAt, endedAt });
    expect((await add("2026-03-02T09:00:00+13:00", "2026-03-02T10:00:00+13:00")).status).toBe(201);
    expect((await add("2026-03-02T09:30:00+13:00", "2026-03-02T11:00:00+13:00")).status).toBe(409);
    for (const [start, end] of [["2026-03-03T10:00:00+13:00", "2026-03-03T09:00:00+13:00"], ["2026-03-03T10:00:00+13:00", "2026-03-05T09:00:00+13:00"], ["2999-03-03T10:00:00+13:00", "2999-03-03T11:00:00+13:00"], ["soon", "later"]]) expect((await add(start, end)).status, start).toBe(400);
    const limited = await call(hoursRoute.PATCH, "PATCH", "/api/marketing/hours", { hoursAWeek: "29.5" });
    expect(((await limited.json()) as { hours: MyHours }).hours.limit).toBe("29.5");
    expect((await call(hoursRoute.PATCH, "PATCH", "/api/marketing/hours", { hoursAWeek: "101" })).status).toBe(400);
    expect((await as((tx) => tx.query("select 1 from audit_events where entity_type = 'marketing_hours'"))).rowCount).toBe(0);
  });

  it("MKT33 takes sales and the month's money from the books", async () => {
    const journal = (postingDate: string, debit: string, credit: string, amount: string) =>
      as((tx) => postJournal(tx, { idempotencyKey: key("journal"), postingDate, reference: "Test", lines: [{ accountCode: debit, debitAmount: amount, creditAmount: "0" }, { accountCode: credit, debitAmount: "0", creditAmount: amount }] }));
    await journal("2026-03-10", "1000", "4000", "700.00");
    await journal("2026-03-20", "1000", "4000", "500.00");
    await journal("2026-04-02", "1000", "4000", "1000.00");
    await journal("2026-04-05", "6010", "1000", "150.00");
    await journal("2026-04-06", "6120", "1000", "50.00");
    await journal("2026-04-20", "1000", "4000", "999.00");
    const money = await as((tx) => readMoney(tx, "2026-04-15"));
    expect(money).toMatchObject({ on: true, goal: null, onPaceFor: "2000", lastMonthByNow: "700.00", month: { in: "1000.00", out: "200.00", kept: "800.00", otherCosts: "0.00" } });
    expect(money.months.map(({ month, sales }) => [month, sales])).toEqual([["2025-11-01", "0.00"], ["2025-12-01", "0.00"], ["2026-01-01", "0.00"], ["2026-02-01", "0.00"], ["2026-03-01", "1200.00"], ["2026-04-01", "1000.00"]]);
    expect(money.month!.costs.map(({ amount }) => amount)).toEqual(["150.00", "50.00"]);
    // The same as the report.
    expect((await as((tx) => profitAndLoss(tx, { from: "2026-04-01", to: "2026-04-15" }))).netProfit).toBe(money.month!.kept);
    const set = await call(moneyRoute.PATCH, "PATCH", "/api/marketing/money", { salesAMonth: "2500" });
    expect(((await set.json()) as { money: MarketingMoney }).money.goal).toBe("2500.00");
    expect((await call(moneyRoute.PATCH, "PATCH", "/api/marketing/money", { salesAMonth: "0" })).status).toBe(400);
  });

  it("MKT34 finds subscriptions in the bank, and remembers yes and no", async () => {
    const bank = await as(async (tx) => (await listBankAccounts(tx)).find((account) => account.accountType === "bank")!);
    const paid = [["14/02/2027", "-22.00", "DESIGN TOOL 88"], ["14/03/2027", "-22.00", "DESIGN TOOL 91"], ["14/04/2027", "-22.00", "DESIGN TOOL 95"], ...["02", "03", "04"].flatMap((month) => [[`01/${month}/2027`, "-30.00", "Gym"], [`02/${month}/2027`, "50.00", "Customer"]])];
    const csv = `Date,Amount,Payee\n${paid.map((row) => row.join(",")).join("\n")}\n`;
    await as((tx) => importStatementFile(tx, bank.id, { idempotencyKey: key("import"), fileName: "bank.csv", fileBase64: Buffer.from(csv).toString("base64") }));
    const today = "2027-04-20";
    const found = await as((tx) => suggestSubscriptions(tx, today));
    expect(found.map(({ bankWords, every, amount, renewsOn }) => [bankWords, every, amount, renewsOn])).toEqual([["design tool", "month", "22.00", "2027-05-14"], ["gym", "month", "30.00", "2027-05-01"]]);
    expect((await call(notRoute.POST, "POST", "/api/marketing/subscriptions/not", { bankWords: "gym" })).status).toBe(200);
    expect((await call(subscriptionsRoute.POST, "POST", "/api/marketing/subscriptions", { name: "Design app", amount: "22.00", every: "month", renewsOn: "2027-05-14", bankWords: "design tool" })).status).toBe(201);
    expect(await as((tx) => suggestSubscriptions(tx, today))).toEqual([]);
    const yearly = await as((tx) => saveSubscription(tx, null, { name: "Web address", amount: "120", every: "year", renewsOn: "2026-05-06", verdict: "unsure" }));
    const list = await as((tx) => listSubscriptions(tx, today));
    expect(list.totals).toEqual([{ currencyCode: "NZD", month: "32.00", year: "384.00" }]);
    expect(list.subscriptions.map(({ name, renewsOn, soon }) => [name, renewsOn, soon])).toEqual([["Design app", "2027-05-14", null], ["Web address", "2027-05-06", 16]]);
    const change = (body: Record<string, unknown>) => call(subscriptionRoute.PATCH, "PATCH", `/api/marketing/subscriptions/${yearly.id}`, body, params({ subscriptionId: yearly.id }));
    expect((await change({ ended: true, version: yearly.version })).status).toBe(200);
    expect((await change({ note: "late", version: yearly.version })).status).toBe(409);
    expect((await as((tx) => listSubscriptions(tx, today))).totals).toEqual([{ currencyCode: "NZD", month: "22.00", year: "264.00" }]);
    for (const bad of [{ amount: "0" }, { every: "day" }, { currencyCode: "nz" }, { renewsOn: "soon" }]) expect((await change(bad)).status, JSON.stringify(bad)).toBe(400);
  });

  it("MKT35 lists who's waiting, longest first, only for people the CRM shows messages to", async () => {
    const now = new Date("2027-04-20T12:00:00Z");
    await as(async (tx) => {
      const talk = async (who: string, messages: Array<[boolean, string, string | null]>) => {
        const id = (await tx.query<{ id: string }>("insert into social_conversations (platform, account_id, participant_id, participant_name) values ('facebook', '1', $1, $2) returning id", [String(who.length * 1000 + who.charCodeAt(0)), who])).rows[0].id;
        for (const [ours, at, body] of messages) await tx.query("insert into social_messages (conversation_id, meta_message_id, from_business, sent_at, body, received_via, unsent_at) values ($1, $2, $3, $4, $5, 'sync', case when $5::text is null then now() end)", [id, `${who}${at}`, ours, at, body]);
      };
      await talk("Ana", [[true, "2027-04-17T00:00:00Z", "Hi"], [false, "2027-04-18T00:00:00Z", "How long?"], [false, "2027-04-20T00:00:00Z", "Hello?"]]);
      await talk("Ben", [[false, "2027-04-17T00:00:00Z", "<b>Price</b>?"]]);
      await talk("Cleo", [[false, "2027-04-17T00:00:00Z", "Thanks"], [true, "2027-04-18T00:00:00Z", "Any time"]]);
      // Taken back, so there's nothing to answer; and one from long ago.
      await talk("Dion", [[true, "2027-04-17T00:00:00Z", "Hi"], [false, "2027-04-18T00:00:00Z", null]]);
      await talk("Elsie", [[false, "2027-03-01T00:00:00Z", "Old"]]);
    });
    expect(await as((tx) => listWaitingReplies(tx, now))).toEqual({ replies: [], more: 0 });
    await as((tx) => updateOrganisationSettings(tx, { crmEnabled: true }));
    const waiting = await as((tx) => listWaitingReplies(tx, now));
    expect(waiting.replies.map(({ name, since, words }) => [name, since, words])).toEqual([["Ben", "2027-04-17T00:00:00.000Z", "<b>Price</b>?"], ["Ana", "2027-04-18T00:00:00.000Z", "Hello?"]]);
    expect((await as((tx) => listWaitingReplies(tx, now), viewer)).replies).toEqual([]);
    await as((tx) => tx.query("update social_message_settings set who_sees = 'crm'"));
    expect((await as((tx) => listWaitingReplies(tx, now), viewer)).replies).toHaveLength(2);
  });

  it("MKT35 keeps three colours, or Tohyee's", async () => {
    const save = async (body: Record<string, unknown>) => call(lookRoute.PATCH, "PATCH", "/api/marketing/look", body);
    expect((await (await save({ main: "#3F5A45", paper: "#faf6ef" })).json()).look).toEqual({ main: "#3f5a45", accent: null, paper: "#faf6ef" });
    expect((await (await save({ main: null })).json()).look).toEqual({ main: null, accent: null, paper: "#faf6ef" });
    expect((await save({ accent: "url(x)" })).status).toBe(400);
  });

  it("MKT30 MKT34 lets an AI suggest, but never say something's done", async () => {
    const context = { role: "owner", organisationId: ORG, source: "ai-1", accessLevel: "draft", grantedAccessLevel: "draft" } as never;
    const run = (name: string, args: Record<string, unknown>) => as((tx) => findAiTool(name)!.run(tx, args, context)) as Promise<Record<string, never>>;
    const { goal } = (await run("create_marketing_goal", { name: "Market day" })) as unknown as { goal: { goalId: string } };
    expect(await run("create_marketing_goal", { name: "market day" })).toMatchObject({ alreadyThere: true, goal: { goalId: goal.goalId } });
    const twice = [await run("add_marketing_steps", { goalId: goal.goalId, steps: ["Book a table", "Pack the car"] }), await run("add_marketing_steps", { goalId: goal.goalId, steps: ["Book a table", "Pack the car"] })] as unknown as Array<{ steps: Array<{ stepId: string }> }>;
    expect(twice[1]).toEqual(twice[0]);
    const stepId = twice[0].steps[0].stepId;
    expect(await run("update_marketing_step", { stepId, words: "Book a stall" })).toMatchObject({ step: { words: "Book a stall", doneOn: null } });
    await expect(run("update_marketing_step", { stepId, done: true })).rejects.toThrow("Only a person");
    await expect(run("update_marketing_goal", { goalId: goal.goalId, status: "done" })).rejects.toThrow("A person says");
    expect(await run("add_marketing_subscription", { name: "Mail app", amount: "15", every: "month" })).toMatchObject({ added: { verdict: "unsure", amount: "15.00" } });
    expect((await run("list_marketing_goals", {})).nextThree).toHaveLength(3);
    await expect(as((tx) => findAiTool("add_marketing_steps")!.run(tx, { steps: ["x"] }, { role: "viewer" } as never))).rejects.toThrow("bookkeepers");
  });
});
