// Made by `npx tsx scripts/migration-lists.ts` from the files in ./core/. Don't edit it: after a merge clash, take either side and run that again.
import type { Migration } from "@/lib/db/migrations/types";

/** The migrations added since the list in core.ts was frozen, in number order. */
export const newCoreMigrations: readonly Migration[] = [];
