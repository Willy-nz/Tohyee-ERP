import { afterAll, afterEach, beforeAll, expect, it } from "vitest";
import * as kitsRoute from "@/app/api/marketing/kits/route";
import type { SessionUser } from "@/lib/auth/sessions";
import type { OrgTx } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import type { Kits } from "@/lib/marketing/kits";
import { updateOrganisationSettings } from "@/lib/organisation-settings/update";
import { setMarketingEnabled } from "@/lib/organisations/marketing-switch";
import { getOrganisation } from "@/lib/organisations/registry";
import { connectStore, syncConnection, updateConnectionSettings } from "@/lib/sales-platforms/service";
import { setSalesPlatformFetchForTests } from "@/lib/sales-platforms/shopify";
import { createTaxCode } from "@/lib/tax/codes";
import { AROHA, CLIENT_ID, CLIENT_SECRET, EMMA, fakeShopifyStore, type OrderFixture, storeState, TAMA } from "../helpers/fake-shopify-orders";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, key, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "marketing-kits-co";
const SECRET_KEY = "a-test-secret-key-that-is-long-enough-123";
const GST = (amount: string) => [{ title: "GST", rate: 0.15, amount }];

const order = (id: number, name: string, customer: OrderFixture["customer"], at: string, lines: OrderFixture["lines"]): OrderFixture => ({
  id,
  name,
  processedAt: `${at}T20:00:00Z`,
  updatedAt: `${at}T20:01:00Z`,
  financialStatus: "PAID",
  taxesIncluded: true,
  total: lines.reduce((sum, line) => sum + Number(line.originalTotal), 0).toFixed(2),
  customer,
  billingCountry: "NZ",
  lines,
  shipping: [],
  tags: [],
  transactions: [{ id: id + 2000, kind: "SALE", amount: lines.reduce((sum, line) => sum + Number(line.originalTotal), 0).toFixed(2), processedAt: `${at}T20:00:00Z` }],
});
const pendant = (id: number) => ({ id, name: "Silver Pendant - Round", sku: "MELT-VAN", quantity: 1, variantId: 3002, originalTotal: "115.00", tax: GST("15.00") });
const kit = (id: number, quantity = 1) => ({ id, name: "Impression Kit only (no jewellery included) - Yes please", sku: "CANDLE-L", quantity, variantId: 3001, originalTotal: "23.00", tax: GST("3.00") });

describeWithDatabase("Kits to follow up (MKT50)", () => {
  let server: TestServer;
  let owner: SessionUser;
  let viewer: SessionUser;
  const savedKey = process.env.TOHYEE_SECRET_KEY;
  const state = storeState();
  let sync: (at: string) => Promise<unknown>;
  const run = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(ORG, { userId: owner.id, email: owner.email }, work);
  const none = undefined as never;
  const read = async (who = owner) => kitsRoute.GET(apiRequest(`/api/marketing/kits?organisationId=${ORG}`, { method: "GET", cookie: await sessionCookieFor(who) }), none);
  const change = async (body: Record<string, unknown>, who = owner) => kitsRoute.PATCH(apiRequest("/api/marketing/kits", { method: "PATCH", cookie: await sessionCookieFor(who), body: { organisationId: ORG, ...body } }), none);

  beforeAll(async () => {
    server = await startTestServer();
    process.env.TOHYEE_SECRET_KEY = SECRET_KEY;
    owner = await createTestUser("owner@kits.nz", { serverAdmin: true });
    viewer = await createTestUser("viewer@kits.nz");
    await createTestOrganisation(owner, ORG);
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'viewer')", [ORG, viewer.id]);
    await run(async (tx) => {
      await createTaxCode(tx, { idempotencyKey: key("tax"), code: "EXPORT", label: "Exports", category: "zero_rated", rate: "0", effectiveFrom: "2010-10-01" });
      await updateOrganisationSettings(tx, { gstNumber: "123-456-789", gstRegistered: true, exportTaxCode: "EXPORT" });
    });
    setSalesPlatformFetchForTests(fakeShopifyStore(state));
    const record = (await getOrganisation(ORG))!;
    const actor = { userId: owner.id, email: owner.email };
    const connection = await connectStore(record, actor, { platform: "shopify", storeDomain: "glenmore", authMethod: "client_credentials", clientId: CLIENT_ID, clientSecret: CLIENT_SECRET }, { webhookOrigin: null, now: new Date("2026-10-01T00:03:01Z") });
    await run((tx) =>
      updateConnectionSettings(tx, connection.id, {
        postToAccounts: true,
        startDate: "2026-10-01",
        newClearingAccount: { code: "1010", name: "Shopify clearing" },
        payoutAccountCode: "1000",
        feesAccountCode: "6020",
        salesAccountCode: "4000",
        shippingAccountCode: "4000",
        taxCodes: [{ rate: "15", taxCode: "GST" }],
        untaxedTaxCode: "ZERO",
        newSalesWhenSentAccount: { code: "2350", name: "Income in advance" },
      }),
    );
    sync = (at) => {
      setSalesPlatformFetchForTests(fakeShopifyStore(state));
      return syncConnection(record, connection.id, undefined, new Date(at));
    };
    await sync("2026-10-01T01:00:00Z");
  });
  afterEach(() => setSalesPlatformFetchForTests(null));
  afterAll(async () => {
    process.env.TOHYEE_SECRET_KEY = savedKey;
    await server?.teardown();
  });

  it("lists who bought only a kit, until they order a piece or someone ticks them", async () => {
    expect((await read()).status).toBe(409);
    await run((tx) => setMarketingEnabled(tx, true));
    state.orders.push(order(7101, "#1", AROHA, "2026-10-05", [kit(8101)]), order(7102, "#2", TAMA, "2026-10-06", [kit(8102, 2)]), order(7103, "#3", EMMA, "2026-10-07", [kit(8103), pendant(8104)]));
    await sync("2026-10-08T01:00:00Z");
    const first = (await (await read(viewer)).json()) as Kits;
    expect(first.waiting.map(({ orderName, customer, kits }) => [orderName, customer, kits])).toEqual([["#2", "Tama Rewi", 2], ["#1", "Aroha Ngata", 1]]);

    state.orders.push(order(7104, "#4", AROHA, "2026-10-09", [pendant(8105)]));
    await sync("2026-10-10T01:00:00Z");
    const [tama] = ((await (await read()).json()) as Kits).waiting;
    expect(((await (await read()).json()) as Kits).waiting).toHaveLength(1);

    const tick = { connectionId: tama.connectionId, orderId: tama.orderId };
    expect((await change({ ...tick, ordered: true }, viewer)).status).toBe(403);
    expect((await change({ ...tick, orderId: "99", ordered: true })).status).toBe(404);
    await change({ ...tick, ordered: true });
    const ticked = (await (await change({ ...tick, ordered: true })).json()) as Kits;
    expect([ticked.waiting.length, ticked.ordered.map(({ orderName }) => orderName)]).toEqual([0, ["#2"]]);
    expect(((await (await change({ ...tick, ordered: false })).json()) as Kits).waiting).toHaveLength(1);
    expect(await (await change({ leaveOut: " tama rewi \n\n" })).json()).toEqual({ waiting: [], ordered: [], leaveOut: "tama rewi" });
  });
});
