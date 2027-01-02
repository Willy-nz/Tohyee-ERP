// Made by `npx tsx scripts/migration-lists.ts` from the files in ./tenant/. Don't edit it: after a merge clash, take either side and run that again.
import type { Migration } from "@/lib/db/migrations/types";
import { migration as m0361 } from "@/lib/db/migrations/tenant/0361-group-snapshot-reviews";
import { migration as m0362 } from "@/lib/db/migrations/tenant/0362-animal-past-tags";
import { migration as m0363 } from "@/lib/db/migrations/tenant/0363-work-photo-link";
import { migration as m0364 } from "@/lib/db/migrations/tenant/0364-marketing";
import { migration as m0365 } from "@/lib/db/migrations/tenant/0365-analytics-youtube";
import { migration as m0366 } from "@/lib/db/migrations/tenant/0366-analytics-tiktok";
import { migration as m0367 } from "@/lib/db/migrations/tenant/0367-marketing-brand";
import { migration as m0368 } from "@/lib/db/migrations/tenant/0368-marketing-video";
import { migration as m0369 } from "@/lib/db/migrations/tenant/0369-marketing-content";
import { migration as m0370 } from "@/lib/db/migrations/tenant/0370-marketing-hub";
import { migration as m0371 } from "@/lib/db/migrations/tenant/0371-marketing-kits";

/** The migrations added since the list in tenant.ts was frozen, in number order. */
export const newTenantMigrations: readonly Migration[] = [
  m0361,
  m0362,
  m0363,
  m0364,
  m0365,
  m0366,
  m0367,
  m0368,
  m0369,
  m0370,
  m0371,
];
