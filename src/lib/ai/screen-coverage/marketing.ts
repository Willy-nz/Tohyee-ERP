import type { ScreenCoverage } from "@/lib/ai/screen-coverage";

/** Marketing: part of SCREEN_COVERAGE. */
export const MARKETING_COVERAGE: Record<string, ScreenCoverage> = {
  "PATCH /api/marketing/settings": {"person": "Turning a module on or off is an admin's choice."},
  "POST /api/marketing/campaigns": {"next": "marketing"},
  "PATCH /api/marketing/campaigns/[campaignId]": {"next": "marketing"},
  "POST /api/marketing/ads": {"next": "marketing"},
  "PATCH /api/marketing/ads/[adId]": {"next": "marketing"},
  "DELETE /api/marketing/ads/[adId]": {"next": "marketing"},
  "POST /api/marketing/ads/[adId]/picture": {"next": "marketing"},
};
