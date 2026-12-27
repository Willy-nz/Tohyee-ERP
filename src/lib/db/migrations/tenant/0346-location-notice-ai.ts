import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0346",
  name: "location-notice-ai",
  sql: `
-- The notice people agreed to before sharing where they are said no AI tool
-- could see it, and one can. Sharing started under that wording ends here
-- (it never lasts more than 12 hours): the person reads the corrected notice
-- and chooses again. From now on starting needs the current notice's version.
delete from farm_location_shares;
`,
};
