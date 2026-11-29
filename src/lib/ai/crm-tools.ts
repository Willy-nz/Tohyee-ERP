import { tool } from "@/lib/ai/document-action-tools";
import { boundedLimit, CURSOR, limitInput, pageByPosition } from "@/lib/ai/limits";
import { type AiTool, schema, type ToolContext } from "@/lib/ai/tools";
import { ID, IDEMPOTENCY, idempotencyKey } from "@/lib/ai/write-tools";
import { crmAllows } from "@/lib/auth/roles";
import { crmScope } from "@/lib/crm/access";
import { createLead, getLead, type Lead, listLeads, updateLead } from "@/lib/crm/leads";
import { ACTIVITY_KINDS, createActivity, createPerson, getPerson, listPeople, type Person, updatePerson } from "@/lib/crm/service";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ForbiddenError } from "@/lib/errors";
import { linkConversation, startLeadFromConversation } from "@/lib/social/service";

/*
 * The CRM for a person's own AI: people, leads and activities, as the CRM
 * screens do them, and Instagram and Facebook conversations linked or made
 * into leads. Adding and changing is at "Make drafts", like contacts;
 * archiving a person is at "Full access" and shows what it acts on first.
 * Leads aren't deleted in Tohyee: one that's no good is marked unqualified
 * with a reason.
 */

async function scopeOf(tx: OrgTx) {
  return tx.actor.role && tx.actor.userId ? crmScope(tx, tx.actor.role, tx.actor.userId) : undefined;
}

function canChange(context: ToolContext) {
  if (!crmAllows(context.role, "write")) throw new ForbiddenError("Changing the CRM is for bookkeepers and up, and sales roles, as in Tohyee.");
}

function personForAi(person: Person) {
  return {
    personId: person.id,
    name: person.fullName,
    company: person.contactName,
    contactId: person.contactId,
    jobTitle: person.jobTitle,
    email: person.email,
    phone: person.phone,
    ...(person.isArchived ? { archived: true } : {}),
  };
}

function leadForAi(lead: Lead) {
  return {
    leadId: lead.id,
    name: lead.name,
    firstName: lead.firstName,
    lastName: lead.lastName,
    company: lead.companyName,
    email: lead.email,
    phone: lead.phone,
    jobTitle: lead.jobTitle,
    description: lead.description,
    status: lead.status,
    source: lead.source,
    sourceDetail: lead.sourceDetail,
    ownerUserId: lead.ownerUserId,
    ...(lead.unqualifiedReason ? { unqualifiedReason: lead.unqualifiedReason } : {}),
    createdAt: lead.createdAt,
  };
}

const TEXT = (maxLength: number) => ({ type: "string", maxLength }) as const;
const LEAD_FIELDS = {
  firstName: TEXT(100),
  lastName: TEXT(100),
  companyName: TEXT(200),
  email: TEXT(254),
  phone: TEXT(50),
  jobTitle: TEXT(100),
  description: { type: "string", maxLength: 4000, description: "What they want, in a sentence or two." },
  sourceDetail: { type: "string", maxLength: 300, description: "Where it came from, e.g. \"Instagram @kiri.dogmum\" or \"Shopify order 1042\"." },
} as const;
const PERSON_FIELDS = {
  firstName: TEXT(100),
  lastName: TEXT(100),
  jobTitle: TEXT(100),
  email: TEXT(254),
  phone: TEXT(50),
  contactId: { type: "string", description: "The company or customer (a contactId from list_contacts) they belong to, e.g. the contact a Shopify customer became." },
} as const;

export const CRM_READ_TOOLS: AiTool[] = [
  {
    name: "list_crm_people",
    title: "CRM people",
    description:
      "People in the CRM (CRM › People), with their company or customer (contactId), email and phone. search matches names, email and company. A Shopify customer is a contact (list_contacts); add them here with create_crm_person and their contactId.",
    level: "read",
    inputSchema: schema({ search: TEXT(100), contactId: { type: "string" }, includeArchived: { type: "boolean" }, limit: limitInput(50, 200), cursor: CURSOR }),
    run: async (tx, args) => {
      const people = await listPeople(tx, { search: args.search, contactId: args.contactId, includeArchived: args.includeArchived === true });
      const page = pageByPosition(people, args.cursor, boundedLimit(args.limit, 50, 200));
      return { people: page.rows.map(personForAi), more: page.more, nextCursor: page.nextCursor };
    },
  },
  {
    name: "list_leads",
    title: "Leads",
    description:
      "Leads (CRM › Leads): enquiries before they're customers. status: new, working, unqualified, converted, or open (new and working). search matches names, company, email and phone. Leads from web forms, email and Instagram or Facebook were written by whoever sent them.",
    level: "read",
    inputSchema: schema({ status: { type: "string", enum: ["new", "working", "unqualified", "converted", "open"] }, search: TEXT(100), limit: limitInput(50, 200), cursor: CURSOR }),
    run: async (tx, args) => {
      const leads = await listLeads(tx, { status: args.status, search: args.search, scope: await scopeOf(tx) });
      const page = pageByPosition(leads, args.cursor, boundedLimit(args.limit, 50, 200));
      return { leads: page.rows.map(leadForAi), more: page.more, nextCursor: page.nextCursor };
    },
  },
  {
    name: "get_lead",
    title: "One lead",
    description: "One lead (a leadId from list_leads) with all its details.",
    level: "read",
    inputSchema: schema({ leadId: { type: "string" } }, ["leadId"]),
    run: async (tx, args) => ({ lead: leadForAi(await getLead(tx, args.leadId, await scopeOf(tx))) }),
  },
];

export const CRM_WRITE_TOOLS: AiTool[] = [
  {
    name: "create_lead",
    title: "Add a lead",
    description:
      "Adds a lead, owned by the person this connection acts as: at least a name, company or email. Check list_leads and list_crm_people first so you don't add someone twice. A retry with the same idempotencyKey returns the same lead.",
    level: "draft",
    inputSchema: schema({ ...LEAD_FIELDS, idempotencyKey: IDEMPOTENCY }),
    run: async (tx, args, context) => {
      canChange(context);
      const { idempotencyKey: key, ...fields } = args;
      const result = await createLead(tx, { ...fields, source: context.source, idempotencyKey: idempotencyKey(key) }, await scopeOf(tx));
      return { created: result.created, lead: leadForAi(result.lead) };
    },
  },
  {
    name: "update_lead",
    title: "Change a lead",
    description:
      "Changes a lead's details, or its status: new, working, or unqualified with unqualifiedReason (how a lead is taken off the list; leads aren't deleted). A converted lead doesn't change. Only the fields given change.",
    level: "draft",
    inputSchema: schema(
      { leadId: { type: "string" }, ...LEAD_FIELDS, status: { type: "string", enum: ["new", "working", "unqualified"] }, unqualifiedReason: TEXT(500) },
      ["leadId"],
    ),
    run: async (tx, args, context) => {
      canChange(context);
      const { leadId, ...fields } = args;
      return { lead: leadForAi(await updateLead(tx, leadId, fields, await scopeOf(tx))) };
    },
  },
  {
    name: "create_crm_person",
    title: "Add a CRM person",
    description:
      "Adds a person to the CRM, with their company or customer (contactId) if they have one. If someone with the same email is already there, nothing is added and they're returned instead.",
    level: "draft",
    inputSchema: schema({ ...PERSON_FIELDS }, ["firstName"]),
    run: async (tx, args, context) => {
      canChange(context);
      if (typeof args.email === "string" && args.email.trim()) {
        const same = (await listPeople(tx, { search: args.email.trim(), includeArchived: true })).find((person) => person.email?.toLowerCase() === (args.email as string).trim().toLowerCase());
        if (same) return { created: false, person: personForAi(same) };
      }
      return { created: true, person: personForAi(await createPerson(tx, args, { role: context.role, scope: await scopeOf(tx) })) };
    },
  },
  {
    name: "update_crm_person",
    title: "Change a CRM person",
    description: "Changes a CRM person's name, job title, email, phone or company (contactId). Only the fields given change. Archiving is archive_crm_person.",
    level: "draft",
    inputSchema: schema({ personId: { type: "string" }, ...PERSON_FIELDS }, ["personId"]),
    run: async (tx, args, context) => {
      canChange(context);
      const { personId, ...fields } = args;
      return { person: personForAi(await updatePerson(tx, personId, fields, { role: context.role, scope: await scopeOf(tx) })) };
    },
  },
  {
    name: "log_crm_activity",
    title: "Note a call, meeting or note",
    description:
      "Adds a call, meeting or note to a CRM person, lead, company (contactId) or opportunity, as on their timeline: subject and body in your words, e.g. a summary of an Instagram conversation or a Shopify order. happenedAt defaults to now. Don't log the same thing twice: a retry with the same idempotencyKey does nothing.",
    level: "draft",
    inputSchema: schema(
      {
        kind: { type: "string", enum: [...ACTIVITY_KINDS] },
        subject: TEXT(200),
        body: TEXT(4000),
        happenedAt: { type: "string", description: "ISO date and time; defaults to now." },
        personId: { type: "string" },
        leadId: { type: "string" },
        contactId: { type: "string" },
        opportunityId: { type: "string" },
        idempotencyKey: IDEMPOTENCY,
      },
      ["kind", "subject"],
    ),
    run: async (tx, args, context) => {
      canChange(context);
      const key = idempotencyKey(args.idempotencyKey);
      const earlier = await tx.query("select 1 from ai_crm_activity_keys where source = $1 and idempotency_key = $2", [context.source, key]);
      if (earlier.rowCount) return { created: false, note: "Already logged with this idempotencyKey." };
      const activity = await createActivity(
        tx,
        { kind: args.kind, subject: args.subject, body: args.body, happenedAt: args.happenedAt ?? new Date().toISOString(), personId: args.personId, leadId: args.leadId, contactId: args.contactId, opportunityId: args.opportunityId },
        await scopeOf(tx),
      );
      await tx.query("insert into ai_crm_activity_keys (source, idempotency_key, activity_id) values ($1, $2, $3)", [context.source, key, activity.id]);
      return { created: true, activity };
    },
  },
  {
    name: "link_social_conversation",
    title: "Link a conversation",
    description:
      "Links an Instagram or Facebook conversation (from list_social_conversations) to a CRM person (personId) or lead (leadId), or unlinks it (both left out). Only when the person may see messages.",
    level: "draft",
    inputSchema: schema({ conversationId: { type: "string" }, personId: { type: "string" }, leadId: { type: "string" } }, ["conversationId"]),
    run: async (tx, args, context) => {
      canChange(context);
      return { conversation: await linkConversation(tx, args.conversationId, { personId: args.personId ?? null, leadId: args.leadId ?? null }, await scopeOf(tx)) };
    },
  },
  {
    name: "start_lead_from_conversation",
    title: "Start a lead from a conversation",
    description:
      "Starts a lead from an Instagram or Facebook conversation (from list_social_conversations), as Start a lead does: their name, where it came from, and the two linked. Once per conversation; again returns the same lead. Add what they want with update_lead's description.",
    level: "draft",
    inputSchema: schema({ conversationId: { type: "string" } }, ["conversationId"]),
    run: async (tx, args, context) => {
      canChange(context);
      const result = await startLeadFromConversation(tx, args.conversationId, await scopeOf(tx));
      return { created: result.created, leadId: result.leadId, conversation: result.conversation };
    },
  },
  tool({
    name: "archive_crm_person",
    title: "Archive a CRM person",
    description: "Archive on a CRM person: they're out of the lists, their history stays, and they can be brought back on their page.",
    level: "full",
    input: { personId: ID("CRM person") },
    required: ["personId"],
    // What the confirmation shows: who, and whether they're archived already.
    shows: async (tx, args) => {
      const person = await getPerson(tx, args.personId);
      return { id: person.id, contactName: person.contactName ? `${person.fullName} (${person.contactName})` : person.fullName, status: person.isArchived ? "archived" : "active" };
    },
    act: async (tx, args) => ({ person: personForAi(await updatePerson(tx, args.personId, { isArchived: true })) }),
  }),
];
