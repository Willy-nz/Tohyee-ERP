import { writeAuditEvent } from "@/lib/audit";
import { type Campaign, createCampaign, getCampaign, listCampaigns, updateCampaign } from "@/lib/crm/campaigns";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ConflictError, ValidationError } from "@/lib/errors";
import { PAID_SOURCES, type PaidSource } from "@/lib/marketing/rules";
import { requireMarketing } from "@/lib/organisations/marketing-switch";
import { optionalString, requireOneOf, requireString } from "@/lib/validation";

/**
 * Marketing's campaigns (MKT2, MKT3): the CRM's campaign (name, dates, budget,
 * and the leads and deals it brings in) with its plan, and the paid campaigns
 * on Meta or Google that carry it out.
 */

export type PaidLink = { source: PaidSource; id: string };
export type CampaignPlan = { goal: string | null; audience: string | null; message: string | null };
export type MarketingCampaign = Omit<Campaign, "members" | "responded" | "kind"> & CampaignPlan & { ads: number; adsReady: number; paid: PaidLink[] };

type ExtraRow = CampaignPlan & { id: string; ads: number; ready: number; paid: PaidLink[] | null };

async function extras(tx: OrgTx, id: string | null): Promise<Map<string, ExtraRow>> {
  const rows = await tx.query<ExtraRow>(
    `select c.id::text, p.goal, p.audience, p.message,
            (select count(*)::int from marketing_ads a where a.campaign_id = c.id) as ads,
            (select count(*)::int from marketing_ads a where a.campaign_id = c.id and a.stage = 'ready') as ready,
            (select json_agg(json_build_object('source', l.source, 'id', l.paid_campaign_id) order by l.source, l.paid_campaign_id) from marketing_paid_links l where l.campaign_id = c.id) as paid
       from crm_campaigns c left join marketing_campaign_plans p on p.campaign_id = c.id
      where $1::bigint is null or c.id = $1`,
    [id],
  );
  return new Map(rows.rows.map((row) => [row.id, row]));
}

function withPlan(campaign: Campaign, extra: ExtraRow): MarketingCampaign {
  const { id, name, status, startDate, endDate, budget, actualCost, overBudget, description, updatedAt } = campaign;
  return {
    id, name, status, startDate, endDate, budget, actualCost, overBudget, description, updatedAt,
    goal: extra.goal, audience: extra.audience, message: extra.message, ads: extra.ads, adsReady: extra.ready, paid: extra.paid ?? [],
  };
}

export async function listMarketingCampaigns(tx: OrgTx): Promise<MarketingCampaign[]> {
  await requireMarketing(tx);
  const more = await extras(tx, null);
  return (await listCampaigns(tx)).map((campaign) => withPlan(campaign, more.get(campaign.id)!));
}

export async function getMarketingCampaign(tx: OrgTx, idInput: unknown): Promise<MarketingCampaign> {
  await requireMarketing(tx);
  const campaign = await getCampaign(tx, idInput);
  return withPlan(campaign, (await extras(tx, campaign.id)).get(campaign.id)!);
}

/** Makes a campaign (no id) or changes one: only what's sent changes. */
export async function saveMarketingCampaign(tx: OrgTx, idInput: unknown, input: Record<string, unknown>): Promise<MarketingCampaign> {
  await requireMarketing(tx);
  const fields = { name: input.name, status: input.status, startDate: input.startDate, endDate: input.endDate, budget: input.budget, actualCost: input.actualCost, description: input.description };
  const campaign = idInput === null ? await createCampaign(tx, { ...fields, kind: "advert" }) : await updateCampaign(tx, idInput, fields);
  const before = (await extras(tx, campaign.id)).get(campaign.id)!;
  const plan = {
    goal: input.goal === undefined ? before.goal : optionalString(input.goal, "The goal", { maxLength: 500 }),
    audience: input.audience === undefined ? before.audience : optionalString(input.audience, "Who it's for", { maxLength: 1000 }),
    message: input.message === undefined ? before.message : optionalString(input.message, "What to say", { maxLength: 1000 }),
  };
  if (plan.goal !== before.goal || plan.audience !== before.audience || plan.message !== before.message) {
    await tx.query(
      `insert into marketing_campaign_plans (campaign_id, goal, audience, message, updated_by_email) values ($1, $2, $3, $4, $5)
       on conflict (campaign_id) do update set goal = excluded.goal, audience = excluded.audience, message = excluded.message, updated_by_email = excluded.updated_by_email, updated_at = now()`,
      [campaign.id, plan.goal, plan.audience, plan.message, tx.actor.email],
    );
    await writeAuditEvent(tx, { eventType: "marketing.plan_changed", entityType: "crm_campaign", entityId: campaign.id, details: plan });
  }
  if (input.paid !== undefined) await setPaidLinks(tx, campaign.id, input.paid);
  return getMarketingCampaign(tx, campaign.id);
}

/** Which paid campaigns count towards this one. One that already counts towards another is refused, not moved. */
async function setPaidLinks(tx: OrgTx, campaignId: string, input: unknown): Promise<void> {
  if (!Array.isArray(input) || input.length > 100) throw new ValidationError("paid must be a list of at most 100 paid campaigns.");
  const wanted = input.map((entry: unknown) => {
    const link = (entry ?? {}) as { source?: unknown; id?: unknown };
    return { source: requireOneOf(link.source, "source", PAID_SOURCES), id: requireString(link.id, "id", { maxLength: 100 }) };
  });
  const key = (link: PaidLink) => `${link.source}:${link.id}`;
  const now = (await extras(tx, campaignId)).get(campaignId)!.paid ?? [];
  const keep = new Set(wanted.map(key));
  const had = new Set(now.map(key));
  for (const link of now.filter((entry) => !keep.has(key(entry)))) await tx.query("delete from marketing_paid_links where source = $1 and paid_campaign_id = $2", [link.source, link.id]);
  for (const link of wanted.filter((entry) => !had.has(key(entry)))) {
    const added = await tx.query(
      "insert into marketing_paid_links (source, paid_campaign_id, campaign_id, linked_by_email) values ($1, $2, $3, $4) on conflict do nothing",
      [link.source, link.id, campaignId, tx.actor.email],
    );
    if (added.rowCount) continue;
    const other = await tx.query<{ id: string; name: string }>(
      "select c.id::text, c.name from marketing_paid_links l join crm_campaigns c on c.id = l.campaign_id where l.source = $1 and l.paid_campaign_id = $2",
      [link.source, link.id],
    );
    if (other.rows[0]?.id !== campaignId) throw new ConflictError(`That paid campaign already counts towards ${other.rows[0]?.name}. Untick it there first.`);
  }
  if (now.length !== keep.size || now.some((link) => !keep.has(key(link)))) {
    await writeAuditEvent(tx, { eventType: "marketing.paid_campaigns_linked", entityType: "crm_campaign", entityId: campaignId, details: { paid: wanted } });
  }
}
