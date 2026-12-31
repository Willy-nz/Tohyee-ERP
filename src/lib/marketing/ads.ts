import { writeAuditEvent } from "@/lib/audit";
import { getCampaign } from "@/lib/crm/campaigns";
import { parseOptionalIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { checkAttachment } from "@/lib/file-types";
import { AD_CHANNELS, AD_FORMATS, AD_LAYOUTS, AD_STAGES, type AdChannel, type AdFormat, type AdLayout, adNeeds, type AdStage, USUAL_FORMAT } from "@/lib/marketing/rules";
import { readBrand } from "@/lib/organisations/brand";
import { requireMarketing } from "@/lib/organisations/marketing-switch";
import { optionalId, optionalString, requireId, requireOneOf, requireString } from "@/lib/validation";

/** Ads being planned and made (MKT4-MKT6). Tohyee makes them; a person puts them on Instagram, Facebook or Google. */

export const MAX_PICTURE_BYTES = 10 * 1024 * 1024;

export type Ad = {
  id: string;
  campaignId: string | null;
  campaignName: string | null;
  name: string;
  channel: AdChannel;
  format: AdFormat;
  stage: AdStage;
  headline: string;
  body: string;
  button: string;
  link: string;
  note: string;
  layout: AdLayout;
  colour: string;
  plannedOn: string | null;
  /** An AI made or changed it, and nobody has marked it ready yet. */
  toCheck: boolean;
  /** Its picture; changes when the picture does. */
  pictureId: string | null;
  /** The clip it uses in BooBooHome's Work folder, and that clip's name (MKT18). */
  videoId: string | null;
  videoName: string | null;
  version: number;
};

const SELECT = `select a.id::text, a.campaign_id::text as "campaignId", c.name as "campaignName", a.name, a.channel, a.format, a.stage, a.headline, a.body, a.button, a.link, a.note,
    a.layout, a.colour, a.planned_on::text as "plannedOn", a.made_by_ai and a.stage <> 'ready' as "toCheck", p.id::text as "pictureId", a.video_id as "videoId", a.video_name as "videoName", a.version
  from marketing_ads a left join crm_campaigns c on c.id = a.campaign_id left join marketing_ad_pictures p on p.ad_id = a.id`;

export async function listAds(tx: OrgTx, filter: { campaignId?: unknown; stage?: unknown; toCheck?: unknown; from?: unknown; to?: unknown } = {}): Promise<Ad[]> {
  await requireMarketing(tx);
  const values = [
    optionalId(filter.campaignId, "campaignId"),
    filter.stage == null ? null : requireOneOf(filter.stage, "stage", AD_STAGES),
    filter.toCheck === true,
    parseOptionalIsoDate(filter.from, "from"),
    parseOptionalIsoDate(filter.to, "to"),
  ];
  return (
    await tx.query<Ad>(
      `${SELECT} where ($1::bigint is null or a.campaign_id = $1) and ($2::text is null or a.stage = $2) and (not $3::boolean or (a.made_by_ai and a.stage <> 'ready'))
         and ($4::date is null or a.planned_on >= $4) and ($5::date is null or a.planned_on <= $5)
       order by a.planned_on nulls last, a.id desc limit 2000`,
      values,
    )
  ).rows;
}

export async function getAd(tx: OrgTx, idInput: unknown): Promise<Ad> {
  await requireMarketing(tx);
  const ad = (await tx.query<Ad>(`${SELECT} where a.id = $1`, [requireId(idInput, "adId")])).rows[0];
  if (!ad) throw new NotFoundError("That ad wasn't found.");
  return ad;
}

const NEW: Omit<Ad, "id" | "campaignName" | "pictureId" | "videoId" | "videoName" | "version" | "name" | "toCheck"> = {
  campaignId: null, channel: "instagram", format: "square", stage: "idea", headline: "", body: "", button: "", link: "", note: "", layout: "photo", colour: "#1F5FAE", plannedOn: null,
};

function linkOf(input: unknown): string {
  const text = optionalString(input, "The link", { maxLength: 500 });
  if (!text) return "";
  const address = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    throw new ValidationError("That link isn't a web address, like shop.example/necklaces.");
  }
  if (!/^https?:$/.test(url.protocol) || !url.hostname.includes(".") || /\s/.test(text)) throw new ValidationError("That link isn't a web address, like shop.example/necklaces.");
  return address;
}

/** Makes an ad (no id) or changes one: only what's sent changes. `version` is the one being changed, so two people can't undo each other's work. `ai`: an AI is making it, and can't call it ready. */
export async function saveAd(tx: OrgTx, idInput: unknown, input: Record<string, unknown>, ai: { key: string; picture?: boolean } | null = null): Promise<Ad> {
  await requireMarketing(tx);
  if (ai && input.stage === "ready") throw new ValidationError("A person marks an ad ready, once they've looked at it. Use draft.");
  if (ai && idInput === null) {
    const again = await tx.query<{ id: string }>("select id::text from marketing_ads where operation_key = $1", [ai.key]);
    if (again.rows[0]) return getAd(tx, again.rows[0].id);
  }
  const now = idInput === null ? null : await getAd(tx, idInput);
  if (now && input.version !== undefined && input.version !== now.version) throw new ConflictError("Someone changed this ad since you opened it. Open it again to see their changes.");
  const channel = now || input.channel === undefined ? NEW.channel : requireOneOf(input.channel, "channel", AD_CHANNELS);
  // A new one starts in the organisation's own colour and its place's usual shape.
  const was = now ?? { ...NEW, name: "", videoId: null, videoName: null, pictureId: null, toCheck: false, format: USUAL_FORMAT[channel], colour: ((await readBrand(tx)).colour ?? NEW.colour).toUpperCase() };
  const pick = <T>(value: unknown, current: T, read: (raw: unknown) => T): T => (value === undefined ? current : read(value));
  const words = (label: string, maxLength: number) => (raw: unknown) => optionalString(raw, label, { maxLength }) ?? "";
  const next = {
    campaignId: pick(input.campaignId, was.campaignId, (raw) => optionalId(raw, "campaignId")),
    name: now && input.name === undefined ? now.name : requireString(input.name, "The ad's name", { maxLength: 100 }),
    channel: pick(input.channel, was.channel, (raw) => requireOneOf(raw, "channel", AD_CHANNELS)),
    format: pick(input.format, was.format, (raw) => requireOneOf(raw, "format", AD_FORMATS)),
    stage: pick(input.stage, was.stage, (raw) => requireOneOf(raw, "stage", AD_STAGES)),
    headline: pick(input.headline, was.headline, words("The headline", 500)),
    body: pick(input.body, was.body, words("The words", 2200)),
    button: pick(input.button, was.button, words("The button", 30)),
    link: pick(input.link, was.link, linkOf),
    note: pick(input.note, was.note, words("The note", 2000)),
    layout: pick(input.layout, was.layout, (raw) => requireOneOf(raw, "layout", AD_LAYOUTS)),
    colour: pick(input.colour, was.colour, (raw) => {
      if (typeof raw !== "string" || !/^#[0-9a-f]{6}$/i.test(raw)) throw new ValidationError("The colour must be like #1F5FAE.");
      return raw.toUpperCase();
    }),
    plannedOn: pick(input.plannedOn, was.plannedOn, (raw) => parseOptionalIsoDate(raw, "date")),
  };
  // An AI changing what an ad says or looks like sends it back to be checked. Moving its day, or filing it, doesn't.
  const reads = ["channel", "format", "headline", "body", "button", "link", "layout", "colour"] as const;
  const remade = ai !== null && (!now || ai.picture === true || reads.some((field) => next[field] !== now[field]));
  if (remade && now?.stage === "ready") next.stage = "draft";
  if (next.campaignId && next.campaignId !== was.campaignId) await getCampaign(tx, next.campaignId);
  if (next.stage === "ready") {
    const needs = adNeeds({ ...next, hasPicture: was.pictureId !== null, hasVideo: was.videoId !== null });
    if (needs.length) throw new ValidationError(`Before it's ready it needs ${needs.join(" and ")}.`);
  }
  const values = [next.campaignId, next.name, next.channel, next.format, next.stage, next.headline, next.body, next.button, next.link, next.note, next.layout, next.colour, next.plannedOn];
  const saved = now
    ? await tx.query<{ id: string }>(
        `update marketing_ads set campaign_id = $1, name = $2, channel = $3, format = $4, stage = $5, headline = $6, body = $7, button = $8, link = $9, note = $10, layout = $11, colour = $12,
                planned_on = $13, made_by_ai = made_by_ai or $16, version = version + 1, updated_at = now() where id = $14 and version = $15 returning id::text`,
        [...values, now.id, now.version, remade],
      )
    : await tx.query<{ id: string }>(
        `insert into marketing_ads (campaign_id, name, channel, format, stage, headline, body, button, link, note, layout, colour, planned_on, created_by_email, made_by_ai, operation_key)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16) returning id::text`,
        [...values, tx.actor.email, ai !== null, ai?.key ?? null],
      );
  if (!saved.rows[0]) throw new ConflictError("Someone changed this ad since you opened it. Open it again to see their changes.");
  await writeAuditEvent(tx, { eventType: now ? "marketing.ad_changed" : "marketing.ad_made", entityType: "marketing_ad", entityId: saved.rows[0].id, details: next });
  return getAd(tx, saved.rows[0].id);
}

/** Another ad like one there is (MKT17), picture, clip and all, with anything in `changes` different. It starts as being made, with no day. */
export async function copyAd(tx: OrgTx, idInput: unknown, changes: Record<string, unknown>, ai: { key: string } | null = null): Promise<Ad> {
  const { id, name, campaignId, channel, format, headline, body, button, link, layout, colour, pictureId, videoId, videoName } = await getAd(tx, idInput);
  const made = await saveAd(tx, null, { campaignId, channel, format, headline, body, button, link, layout, colour, name: `${name.slice(0, 93)} (copy)`, stage: "draft", ...changes }, ai);
  if (pictureId && !made.pictureId) {
    await tx.query(
      `insert into marketing_ad_pictures (ad_id, file_name, content_type, byte_size, content, created_by_email)
       select $1, file_name, content_type, byte_size, content, $3 from marketing_ad_pictures where ad_id = $2`,
      [made.id, id, tx.actor.email],
    );
  }
  if (videoId && !made.videoId) await tx.query("update marketing_ads set video_id = $2, video_name = $3 where id = $1", [made.id, videoId, videoName]);
  return getAd(tx, made.id);
}

export async function removeAd(tx: OrgTx, idInput: unknown): Promise<void> {
  const ad = await getAd(tx, idInput);
  await tx.query("delete from marketing_ads where id = $1", [ad.id]);
  await writeAuditEvent(tx, { eventType: "marketing.ad_removed", entityType: "marketing_ad", entityId: ad.id, details: { name: ad.name, headline: ad.headline, body: ad.body } });
}

/** An ad has one picture; a new one takes its place. */
export async function setAdPicture(tx: OrgTx, idInput: unknown, file: { fileName: string; content: Uint8Array }): Promise<Ad> {
  const ad = await getAd(tx, idInput);
  const checked = checkAttachment(file.fileName, file.content);
  if (checked.contentType !== "image/jpeg" && checked.contentType !== "image/png") throw new ValidationError("An ad's picture must be a JPG or PNG.");
  if (file.content.length > MAX_PICTURE_BYTES) throw new ValidationError("That picture is too big: up to 10 MB.");
  await tx.query("delete from marketing_ad_pictures where ad_id = $1", [ad.id]);
  await tx.query("insert into marketing_ad_pictures (ad_id, file_name, content_type, byte_size, content, created_by_email) values ($1, $2, $3, $4, $5, $6)", [
    ad.id, checked.fileName, checked.contentType, file.content.length, Buffer.from(file.content), tx.actor.email,
  ]);
  await writeAuditEvent(tx, { eventType: "marketing.ad_picture_added", entityType: "marketing_ad", entityId: ad.id, details: { fileName: checked.fileName } });
  return getAd(tx, ad.id);
}

/** Which clip an ad uses (MKT18), or none. One marked ready goes back to being made, as what it looks like has changed. */
export async function setAdVideo(tx: OrgTx, idInput: unknown, version: unknown, video: { id: string; name: string } | null, byAi = false): Promise<Ad> {
  const ad = await getAd(tx, idInput);
  const saved = await tx.query(
    `update marketing_ads set video_id = $3, video_name = $4, stage = case when stage = 'ready' then 'draft' else stage end, made_by_ai = made_by_ai or $5, version = version + 1, updated_at = now()
      where id = $1 and version::text = $2`,
    [ad.id, String(version), video?.id ?? null, video?.name ?? null, byAi],
  );
  if (!saved.rowCount) throw new ConflictError("Someone changed this ad since you opened it. Open it again to see their changes.");
  await writeAuditEvent(tx, { eventType: video ? "marketing.ad_video_added" : "marketing.ad_video_removed", entityType: "marketing_ad", entityId: ad.id, details: { fileName: video?.name ?? ad.videoName } });
  return getAd(tx, ad.id);
}

export async function readAdPicture(tx: OrgTx, idInput: unknown): Promise<{ contentType: string; content: Uint8Array }> {
  await requireMarketing(tx);
  const row = (await tx.query<{ content_type: string; content: Buffer }>("select content_type, content from marketing_ad_pictures where ad_id = $1", [requireId(idInput, "adId")])).rows[0];
  if (!row) throw new NotFoundError("That ad has no picture.");
  return { contentType: row.content_type, content: new Uint8Array(row.content) };
}
