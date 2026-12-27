import type { ScreenCoverage } from "@/lib/ai/screen-coverage";

/** Livestock in the books: part of SCREEN_COVERAGE. */
export const LIVESTOCK_COVERAGE: Record<string, ScreenCoverage> = {
  "POST /api/livestock/account-sales/[accountSaleId]/void": {"next": "farm"},
  "POST /api/livestock/account-sales": {"next": "farm"},
  "PUT /api/livestock/ageing": {"next": "farm"},
  "PUT /api/livestock/class-reporting": {"next": "farm"},
  "POST /api/livestock/counts": {"next": "farm"},
  "POST /api/livestock/elections": {"next": "farm"},
  "POST /api/livestock/high-priced/[animalId]/left": {"next": "farm"},
  "POST /api/livestock/high-priced": {"next": "farm"},
  "PATCH /api/livestock/locations/[locationId]": {"next": "farm"},
  "POST /api/livestock/locations": {"next": "farm"},
  "PUT /api/livestock/management/values": {"next": "farm"},
  "POST /api/livestock/movements/[movementId]/void": {"tool": "void_livestock_movement"},
  "POST /api/livestock/movements": {"tool": "record_livestock_movement"},
  "PUT /api/livestock/openings": {"tool": "set_livestock_openings"},
  "PUT /api/livestock/rates": {"next": "farm"},
  "POST /api/livestock/rations-adjustments/[adjustmentId]/void": {"next": "farm"},
  "POST /api/livestock/rations-adjustments": {"next": "farm"},
  "PATCH /api/livestock/settings": {"next": "farm"},
  "POST /api/livestock/suggestions/[suggestionId]": {"next": "farm"},
  "POST /api/livestock/valuation/replace": {"next": "farm"},
  "POST /api/livestock/valuation": {"next": "farm"},
};
