import { afterAll, beforeAll, expect, it } from "vitest";
import { findAiTool } from "@/lib/ai/catalogue";
import type { ToolContext } from "@/lib/ai/tools";
import type { SessionUser } from "@/lib/auth/sessions";
import { createContact } from "@/lib/contacts/service";
import { getLead } from "@/lib/crm/leads";
import type { OrgTx } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import { updateOrganisationSettings } from "@/lib/organisation-settings/update";
import { storeMessages } from "@/lib/social/service";
import { createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, key, startTestServer, type TestServer } from "../helpers/test-server";

type Result = Record<string, unknown> & { lead?: { leadId: string; status: string; unqualifiedReason?: string }; person?: { personId: string; name: string; company: string | null; archived?: boolean } };

/** Examples CAI1-CAI8 in docs/ACCOUNTING-EXAMPLES.md (the CRM for the AI, following common practice, not yet reviewed). */
describeWithDatabase("AI: CRM people, leads and notes", () => {
  let server: TestServer;
  let owner: SessionUser;
  let viewer: SessionUser;
  let rep: SessionUser;
  const org = "ai-crm-co";
  const as = <T>(work: (tx: OrgTx) => Promise<T>, who: SessionUser = owner) => inOrganisation(org, { userId: who.id, email: who.email }, work);
  const context = (role: ToolContext["role"], accessLevel: ToolContext["accessLevel"] = "full"): ToolContext => ({ role, organisationId: org, source: `ai-${role}`, accessLevel, grantedAccessLevel: accessLevel });
  const call = (name: string, args: Record<string, unknown>, who: SessionUser = owner, role: ToolContext["role"] = "owner") =>
    as((tx) => findAiTool(name)!.run(tx, args, context(role)), who) as Promise<Result>;

  beforeAll(async () => {
    server = await startTestServer();
    owner = await createTestUser("jess@aicrm.example", { displayName: "Jess" });
    viewer = await createTestUser("viewer@aicrm.example");
    rep = await createTestUser("rep@aicrm.example");
    await createTestOrganisation(owner, org);
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'viewer'), ($1, $3, 'sales_rep')", [org, viewer.id, rep.id]);
    await as((tx) => updateOrganisationSettings(tx, { crmEnabled: true }));
  });

  afterAll(async () => {
    await server?.teardown();
  });

  it("CAI1, CAI2: adds a lead once, changes it, and takes it off the list as unqualified", async () => {
    const idempotencyKey = key("lead");
    const made = await call("create_lead", { firstName: "Kiri", lastName: "Walker", email: "kiri@example.com", description: "Wants a nose print pendant", sourceDetail: "Instagram @kiri.dogmum", idempotencyKey });
    expect(made.created).toBe(true);
    const again = await call("create_lead", { firstName: "Kiri", idempotencyKey });
    expect(again.created).toBe(false);
    expect(again.lead!.leadId).toBe(made.lead!.leadId);
    const listed = (await call("list_leads", { status: "open", search: "kiri" })) as { leads: Array<{ leadId: string }> };
    expect(listed.leads.map((lead) => lead.leadId)).toEqual([made.lead!.leadId]);
    const working = await call("update_lead", { leadId: made.lead!.leadId, status: "working", phone: "021 555 0101" });
    expect(working.lead).toMatchObject({ status: "working", phone: "021 555 0101" });
    const gone = await call("update_lead", { leadId: made.lead!.leadId, status: "unqualified", unqualifiedReason: "Bought from someone else" });
    expect(gone.lead).toMatchObject({ status: "unqualified", unqualifiedReason: "Bought from someone else" });
    expect(((await call("list_leads", { status: "open", search: "kiri" })) as { leads: unknown[] }).leads).toEqual([]);
  });

  it("CAI3, CAI4: adds a Shopify customer as a person once, by email, and changes them", async () => {
    const customer = (await as((tx) => createContact(tx, { idempotencyKey: key("c"), name: "Mere Tipene", email: "mere@example.com", isCustomer: true }))).contact;
    const made = await call("create_crm_person", { firstName: "Mere", lastName: "Tipene", email: "mere@example.com", contactId: customer.id });
    expect(made.created).toBe(true);
    expect(made.person).toMatchObject({ name: "Mere Tipene", company: "Mere Tipene" });
    const same = await call("create_crm_person", { firstName: "Mere", email: "MERE@example.com" });
    expect(same.created).toBe(false);
    expect(same.person!.personId).toBe(made.person!.personId);
    const changed = await call("update_crm_person", { personId: made.person!.personId, phone: "027 555 0199" });
    expect(changed.person).toMatchObject({ phone: "027 555 0199" });
  });

  it("CAI5: archiving a person shows who first, then needs the confirmHash", async () => {
    const made = await call("create_crm_person", { firstName: "Sam", email: "sam@example.com" });
    const preview = await call("archive_crm_person", { personId: made.person!.personId });
    expect(preview).toMatchObject({ preview: true, actsOn: { id: made.person!.personId, contactName: "Sam", status: "active" } });
    const done = await call("archive_crm_person", { personId: made.person!.personId, confirmHash: preview.confirmHash, idempotencyKey: key("arch") });
    expect(done.person).toMatchObject({ archived: true });
    const people = (await call("list_crm_people", { search: "sam" })) as { people: unknown[] };
    expect(people.people).toEqual([]);
  });

  it("CAI6: notes a call once on a person", async () => {
    const person = await call("create_crm_person", { firstName: "Aroha", email: "aroha@example.com" });
    const idempotencyKey = key("note");
    const first = await call("log_crm_activity", { kind: "note", subject: "Instagram: asked about kits", body: "Wants two kits for her dogs.", personId: person.person!.personId, idempotencyKey });
    expect(first.created).toBe(true);
    expect((await call("log_crm_activity", { kind: "note", subject: "Instagram: asked about kits", personId: person.person!.personId, idempotencyKey })).created).toBe(false);
    const count = await as((tx) => tx.query<{ n: string }>("select count(*)::text as n from crm_activities where person_id = $1", [person.person!.personId]));
    expect(count.rows[0].n).toBe("1");
  });

  it("CAI7: someone who can't change the CRM can't through their AI either, and a rep sees only their own leads", async () => {
    await expect(call("create_lead", { firstName: "Nope" }, viewer, "viewer")).rejects.toThrow("bookkeepers and up");
    const theirs = await call("create_lead", { firstName: "Rep lead", idempotencyKey: key("r") }, rep, "sales_rep");
    const seen = (await call("list_leads", {}, rep, "sales_rep")) as { leads: Array<{ leadId: string }> };
    expect(seen.leads.map((lead) => lead.leadId)).toEqual([theirs.lead!.leadId]);
  });

  it("CAI8: starts a lead from an Instagram conversation and links it", async () => {
    await as((tx) =>
      storeMessages(tx, [
        { platform: "instagram", accountId: "17841400000000001", participantId: "5550009", messageId: "ig-cai8", fromBusiness: false, sentAt: "2026-11-29T08:00:00.000Z", body: "Hi, do you do rings?", attachments: [], unsent: false },
      ], "webhook"),
    );
    const conversations = (await call("list_social_conversations", {})) as { conversations: Array<{ conversationId: string }> };
    const started = await call("start_lead_from_conversation", { conversationId: conversations.conversations[0].conversationId });
    expect(started.created).toBe(true);
    const lead = await as((tx) => getLead(tx, started.leadId as string));
    expect(lead).toMatchObject({ source: "social", sourceDetail: "Instagram" });
    const unlinked = await call("link_social_conversation", { conversationId: conversations.conversations[0].conversationId });
    expect((unlinked.conversation as { link: unknown }).link).toBeNull();
  });
});
