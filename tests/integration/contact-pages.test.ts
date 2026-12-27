import { afterAll, beforeAll, expect, it } from "vitest";
import * as searchRoute from "@/app/api/contacts/search/route";
import type { SessionUser } from "@/lib/auth/sessions";
import { type Contact, listContacts } from "@/lib/contacts/service";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "many-contacts";

describeWithDatabase("contacts a page at a time (3,000 of them)", () => {
  let server: TestServer;
  let owner: SessionUser;
  let cookie: string;
  const search = async (query: Record<string, string>) => {
    const response = await searchRoute.GET(apiRequest(`/api/contacts/search?${new URLSearchParams({ organisationId: ORG, ...query })}`, { cookie }), undefined as never);
    const text = await response.text();
    return { status: response.status, bytes: text.length, body: JSON.parse(text) as { contacts: Contact[]; nextOffset: number | null; error?: string } };
  };

  beforeAll(async () => {
    server = await startTestServer();
    owner = await createTestUser("owner@example.com", { serverAdmin: true });
    await createTestOrganisation(owner, ORG);
    cookie = await sessionCookieFor(owner);
    await inOrganisation(ORG, { userId: owner.id, email: owner.email }, (tx) =>
      tx.query(
        `insert into contacts (command_source, idempotency_key, request_hash, name, email, is_customer, is_supplier, is_archived)
         select 'test', 'made-up-' || n, repeat('0', 64), 'Customer ' || lpad(n::text, 4, '0'), 'c' || n || '@example.com', n % 10 <> 0, n % 10 = 0, n = 3000
           from generate_series(1, 3000) n`,
      ),
    );
  });
  afterAll(async () => {
    await server?.teardown();
  });

  it("sends 50 at a time, under 100 KB, and pages through to the end without a gap", async () => {
    const first = await search({});
    expect(first.status).toBe(200);
    expect(first.body.contacts).toHaveLength(50);
    expect(first.bytes).toBeLessThan(100_000);
    expect(first.body.contacts[0].name).toBe("Customer 0001");
    expect(first.body.nextOffset).toBe(50);
    expect((await search({ offset: "50" })).body.contacts[0].name).toBe("Customer 0051");
    // 2,999 active: the last page has 49.
    const last = await search({ offset: "2950" });
    expect(last.body.contacts).toHaveLength(49);
    expect(last.body.nextOffset).toBeNull();
  });

  it("finds a name or email anywhere in the list, of one type, and treats % as a character", async () => {
    expect((await search({ search: "customer 2987" })).body.contacts.map((contact) => contact.name)).toEqual(["Customer 2987"]);
    expect((await search({ search: "c2987@" })).body.contacts).toHaveLength(1);
    expect((await search({ search: "%" })).body.contacts).toHaveLength(0);
    expect((await search({ type: "suppliers" })).body.contacts.every((contact) => contact.isSupplier)).toBe(true);
    expect((await search({ search: "Customer 0010", type: "customers" })).body.contacts).toHaveLength(0);
    expect((await search({ search: "Customer 3000" })).body.contacts).toHaveLength(0);
    expect((await search({ search: "Customer 3000", includeArchived: "true" })).body.contacts).toHaveLength(1);
  });

  it("looks up chosen contacts by id, archived ones too", async () => {
    const archived = (await search({ search: "Customer 3000", includeArchived: "true" })).body.contacts[0];
    const found = await search({ ids: `${archived.id},999999999` });
    expect(found.body.contacts.map((contact) => contact.id)).toEqual([archived.id]);
    expect((await search({ ids: "x" })).status).toBe(400);
    expect((await search({ offset: "-1" })).status).toBe(400);
    expect((await search({ type: "people" })).status).toBe(400);
  });

  it("needs a signed-in member", async () => {
    const response = await searchRoute.GET(apiRequest(`/api/contacts/search?organisationId=${ORG}`), undefined as never);
    expect(response.status).toBe(401);
  });

  it("leaves the full list whole for callers that need everyone", async () => {
    const everyone = await inOrganisation(ORG, { userId: owner.id, email: owner.email }, (tx) => listContacts(tx));
    expect(everyone).toHaveLength(2999);
  });
});
