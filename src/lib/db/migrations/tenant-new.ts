// Made by `npx tsx scripts/migration-lists.ts` from the files in ./tenant/. Don't edit it: after a merge clash, take either side and run that again.
import type { Migration } from "@/lib/db/migrations/types";
import { migration as m0361 } from "@/lib/db/migrations/tenant/0361-group-snapshot-reviews";

/** The migrations added since the list in tenant.ts was frozen, in number order. */
export const newTenantMigrations: readonly Migration[] = [
  m0361,
];
