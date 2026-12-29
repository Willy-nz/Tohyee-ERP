import type { ScreenCoverage } from "@/lib/ai/screen-coverage";

/** Marketing: part of SCREEN_COVERAGE. */
export const MARKETING_COVERAGE: Record<string, ScreenCoverage> = {
  "PATCH /api/marketing/settings": {"person": "Turning a module on or off is an admin's choice."},
  "POST /api/marketing/campaigns": {"tool": "create_marketing_campaign"},
  "PATCH /api/marketing/campaigns/[campaignId]": {"tool": "update_marketing_campaign"},
  "POST /api/marketing/ads": {"tool": "create_marketing_ad"},
  "PATCH /api/marketing/ads/[adId]": {"tool": "update_marketing_ad"},
  "DELETE /api/marketing/ads/[adId]": {"person": "Removing an ad can't be undone, and it takes its picture with it."},
  "POST /api/marketing/ads/[adId]/picture": {"tool": "set_marketing_ad_picture"},
};
