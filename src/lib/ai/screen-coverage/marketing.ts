import type { ScreenCoverage } from "@/lib/ai/screen-coverage";

/** Marketing: part of SCREEN_COVERAGE. */
export const MARKETING_COVERAGE: Record<string, ScreenCoverage> = {
  "POST /api/marketing/ads/[adId]/video": { tool: "set_marketing_video" },
  "DELETE /api/marketing/ads/[adId]/video": { person: "A person chooses which clip an ad uses." },
  "POST /api/marketing/posts": { tool: "create_marketing_post" },
  "PATCH /api/marketing/posts/[postId]": { tool: "update_marketing_post" },
  "DELETE /api/marketing/posts/[postId]": { person: "Removing a card is for a person, in Marketing \u203a Calendar." },
  "POST /api/marketing/posts/[postId]/video": { tool: "set_marketing_video" },
  "DELETE /api/marketing/posts/[postId]/video": { person: "A person chooses which clip a card uses." },
  "POST /api/marketing/ideas": { tool: "add_marketing_ideas" },
  "POST /api/marketing/ideas/import": { tool: "add_marketing_ideas" },
  "PATCH /api/marketing/ideas/[ideaId]": { tool: "update_marketing_idea" },
  "DELETE /api/marketing/ideas/[ideaId]": { person: "Removing an idea is for a person, in Marketing \u203a Ideas." },
  "POST /api/marketing/library": { person: "A person sorts the library. An AI suggests with suggest_marketing_library, and they agree or not." },
  "POST /api/marketing/library/[photoId]/post": { tool: "create_marketing_post" },
  "POST /api/marketing/posts/[postId]/match": { person: "A person says which Instagram post a card became; Tohyee links the ones it's sure of." },
  "DELETE /api/marketing/posts/[postId]/match": { person: "A person undoes a match." },
  "PATCH /api/marketing/settings": {"person": "Turning a module on or off is an admin's choice."},
  "POST /api/marketing/campaigns": {"tool": "create_marketing_campaign"},
  "PATCH /api/marketing/campaigns/[campaignId]": {"tool": "update_marketing_campaign"},
  "POST /api/marketing/ads": {"tool": "create_marketing_ad"},
  "PATCH /api/marketing/ads/[adId]": {"tool": "update_marketing_ad"},
  "DELETE /api/marketing/ads/[adId]": {"tool": "discard_marketing_ad"},
  "POST /api/marketing/ads/[adId]/copy": {"tool": "copy_marketing_ad"},
  "PATCH /api/marketing/brand": {"tool": "update_marketing_brand"},
  "POST /api/marketing/ads/[adId]/picture": {"tool": "set_marketing_ad_picture"},
};
