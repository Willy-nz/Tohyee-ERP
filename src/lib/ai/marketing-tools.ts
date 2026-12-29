import { givenPicture } from "@/lib/ai/given-picture";
import { boundedLimit, CURSOR, limitInput, pageByPosition } from "@/lib/ai/limits";
import { type AiTool, schema, type ToolContext } from "@/lib/ai/tools";
import { IDEMPOTENCY, idempotencyKey } from "@/lib/ai/write-tools";
import { roleAtLeast } from "@/lib/auth/roles";
import { ForbiddenError } from "@/lib/errors";
import { type Ad, listAds, saveAd, setAdPicture } from "@/lib/marketing/ads";
import { listMarketingCampaigns, saveMarketingCampaign } from "@/lib/marketing/campaigns";
import { analyticsOn, parsePeriod, readMarketingFigures } from "@/lib/marketing/figures";
import { AD_CHANNELS, AD_FORMATS, AD_LAYOUTS, adNeeds, AD_SIZES, VIEW_PERIODS } from "@/lib/marketing/rules";
import { requireMarketing } from "@/lib/organisations/marketing-switch";

/*
 * Marketing for a person's own AI (MKT12): it reads the plans and how things
 * are going, and makes ads for a person to check. It can't mark one ready,
 * remove one, or put one up anywhere: Tohyee doesn't do that for anyone.
 */

function canChange(context: ToolContext) {
  if (!roleAtLeast(context.role, "bookkeeper")) throw new ForbiddenError("Changing Marketing is for bookkeepers and up, as in Tohyee.");
}

function adForAi(ad: Ad) {
  const { id, pictureId, ...rest } = ad;
  return { adId: id, ...rest, hasPicture: pictureId !== null, stillNeeds: adNeeds({ ...ad, hasPicture: pictureId !== null }) };
}

const TEXT = (maxLength: number, description?: string) => ({ type: "string", maxLength, ...(description ? { description } : {}) });
const DAY = { type: "string", description: "YYYY-MM-DD, or an empty string for none." } as const;
const CAMPAIGN_FIELDS = {
  name: TEXT(100),
  goal: TEXT(500, "What it should achieve, with a number and a date if there is one."),
  audience: TEXT(1000, "Who it's for."),
  message: TEXT(1000, "What it should say."),
  description: TEXT(1000, "Notes."),
  startDate: DAY,
  endDate: DAY,
  budget: TEXT(20, "In the organisation's currency, e.g. 300.00."),
  status: { type: "string", enum: ["planned", "active", "finished"] },
} as const;
const SIZES = Object.entries(AD_SIZES).map(([format, size]) => `${format} ${size.width} x ${size.height}`).join(", ");
const AD_FIELDS = {
  name: TEXT(100, "What the person will know it by, e.g. \"Paw pendant, close-up\"."),
  campaignId: { type: "string", description: "Its campaign, from list_marketing_campaigns." },
  channel: { type: "string", enum: [...AD_CHANNELS], description: "Where it will go." },
  format: { type: "string", enum: [...AD_FORMATS], description: `Its shape in pixels: ${SIZES}. words is a search ad: headline at most 30 letters, body at most 90, no picture.` },
  layout: { type: "string", enum: [...AD_LAYOUTS], description: "How Tohyee draws it: photo puts the headline over the picture, band puts it below, plain is colour and words only. picture is for a picture that's already finished, words and all: nothing is drawn on it." },
  headline: TEXT(200, "The big words on the picture. Short."),
  button: TEXT(30, "Words on a button on the picture, e.g. \"Shop now\". Optional."),
  body: TEXT(2200, "The words that go with the post."),
  link: TEXT(500, "Where it leads."),
  colour: { type: "string", description: "The brand colour to draw with, like #1F5FAE." },
  plannedOn: { type: "string", description: "The day to put it up, YYYY-MM-DD, or an empty string for none." },
  note: TEXT(2000, "Anything the person should know, e.g. why you made it this way or what you weren't sure of."),
} as const;

export const MARKETING_READ_TOOLS: AiTool[] = [
  {
    name: "list_marketing_campaigns",
    title: "Marketing campaigns",
    description: "Campaigns with their plan: goal, who it's for (audience), what it says (message), dates, budget, how many ads they have, and which paid campaigns count towards them. Read the plan before making ads for one.",
    level: "read",
    inputSchema: schema({ limit: limitInput(50, 200), cursor: CURSOR }),
    run: async (tx, args) => {
      const page = pageByPosition(await listMarketingCampaigns(tx), args.cursor, boundedLimit(args.limit, 50, 200));
      return { campaigns: page.rows.map(({ id, ...rest }) => ({ campaignId: id, ...rest })), more: page.more, nextCursor: page.nextCursor };
    },
  },
  {
    name: "list_marketing_ads",
    title: "Ads being planned and made",
    description: "Ads in Marketing, soonest planned first: their words, look, day, how far along they are (idea, draft, ready), and what each still needs. campaignId keeps one campaign's. toCheck: an AI made it and nobody has marked it ready.",
    level: "read",
    inputSchema: schema({ campaignId: { type: "string" }, limit: limitInput(50, 200), cursor: CURSOR }),
    run: async (tx, args) => {
      const page = pageByPosition(await listAds(tx, { campaignId: args.campaignId }), args.cursor, boundedLimit(args.limit, 50, 200));
      return { ads: page.rows.map(adForAi), more: page.more, nextCursor: page.nextCursor };
    },
  },
  {
    name: "get_marketing_results",
    title: "How ads and posts are doing",
    description:
      "The last 7, 28 or 90 days, from what Analytics has loaded: views in each place against the days before, the posts seen most, posts worth boosting, and each ad with its cost and a verdict against the organisation's own others (well, usual, costly, early: not shown enough yet, alone: nothing to compare with). Google Ads is by campaign. A place that isn't in the answer isn't connected; don't take it as nothing.",
    level: "read",
    inputSchema: schema({ days: { type: "integer", enum: [...VIEW_PERIODS] } }),
    run: async (tx, args) => {
      await requireMarketing(tx);
      const { days: byDay, ...figures } = await readMarketingFigures(tx.organisationId, await analyticsOn(tx), parsePeriod(args.days));
      return { ...figures, daysLoaded: byDay.length, ads: figures.ads.slice(0, 100), adsLeftOut: Math.max(0, figures.ads.length - 100), paid: figures.paid.slice(0, 50) };
    },
  },
];

export const MARKETING_WRITE_TOOLS: AiTool[] = [
  {
    name: "create_marketing_campaign",
    title: "Plan a campaign",
    description: "Adds a campaign with its plan. Check list_marketing_campaigns first: two can't have the same name. It spends nothing and starts nothing on Meta, Google or TikTok.",
    level: "draft",
    inputSchema: schema(CAMPAIGN_FIELDS, ["name"]),
    run: async (tx, args, context) => {
      canChange(context);
      const { id, ...campaign } = await saveMarketingCampaign(tx, null, args);
      return { campaign: { campaignId: id, ...campaign } };
    },
  },
  {
    name: "update_marketing_campaign",
    title: "Change a campaign's plan",
    description: "Changes a campaign (campaignId from list_marketing_campaigns). Only the fields given change.",
    level: "draft",
    inputSchema: schema({ campaignId: { type: "string" }, ...CAMPAIGN_FIELDS }, ["campaignId"]),
    run: async (tx, args, context) => {
      canChange(context);
      const { campaignId, ...fields } = args;
      const { id, ...campaign } = await saveMarketingCampaign(tx, campaignId, fields);
      return { campaign: { campaignId: id, ...campaign } };
    },
  },
  {
    name: "create_marketing_ad",
    title: "Make an ad",
    description:
      "Makes one ad for the person to check in Marketing › Ads. Read its campaign's plan first (list_marketing_campaigns), and get_marketing_results for what has worked. Say only what's true of the product: ask rather than make up a price, an offer, a review or a claim. Then put a picture on it with set_marketing_ad_picture, unless it's words or plain. It isn't put up anywhere, and only a person can mark it ready. A retry with the same idempotencyKey returns the same ad.",
    level: "draft",
    inputSchema: schema({ ...AD_FIELDS, idempotencyKey: IDEMPOTENCY }, ["name", "channel", "format"]),
    run: async (tx, args, context) => {
      canChange(context);
      const { idempotencyKey: key, ...fields } = args;
      return { ad: adForAi(await saveAd(tx, null, { stage: "draft", ...fields }, { key: `${context.source}:${idempotencyKey(key)}` })) };
    },
  },
  {
    name: "update_marketing_ad",
    title: "Change an ad",
    description: "Changes an ad (adId from list_marketing_ads). Only the fields given change. One a person has marked ready goes back to being made, so they look at it again.",
    level: "draft",
    inputSchema: schema({ adId: { type: "string" }, ...AD_FIELDS }, ["adId"]),
    run: async (tx, args, context) => {
      canChange(context);
      const { adId, ...fields } = args;
      return { ad: adForAi(await saveAd(tx, adId, { ...fields, stage: "draft" }, { key: "" })) };
    },
  },
  {
    name: "set_marketing_ad_picture",
    title: "Put a picture on an ad",
    description:
      "Puts a JPG or PNG on an ad, in place of any it has. From one of: uploadId (a picture a person left for the AI, from list_ai_uploads), url (a public https address, at most 10 MB), or fileName with contentBase64 (its bytes, base64 encoded, at most 10 MB; make a big one smaller first). Make it the ad's shape. If the words are already on the picture, set the ad's layout to picture. Only use pictures the organisation may use, and don't make a picture that shows a product differently from how it is.",
    level: "draft",
    inputSchema: schema({ adId: { type: "string" }, uploadId: { type: "string" }, url: { type: "string", maxLength: 2000 }, fileName: { type: "string", maxLength: 200 }, contentBase64: { type: "string" } }, ["adId"]),
    run: async (tx, args, context) => {
      canChange(context);
      const file = await givenPicture(tx, args);
      await saveAd(tx, args.adId, { stage: "draft" }, { key: "" });
      return { ad: adForAi(await setAdPicture(tx, args.adId, { fileName: String(file.fileName ?? "picture.jpg"), content: file.content })) };
    },
  },
];
