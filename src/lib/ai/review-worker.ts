import { roleAtLeast, type Role } from "@/lib/auth/roles";
import { withOrganisationTransaction } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import { getOrganisation, memberAccessCurrentSql } from "@/lib/organisations/registry";
import { duePredicate, runReview } from "./reviews";
import { reviewDate, type ReviewKind } from "./review-schedule";

type Due = { user_id: string; kind: ReviewKind };
let running = false;
let timer: NodeJS.Timeout | undefined;

export async function runDueReviews(now = new Date()) {
  if (running) return;
  running = true;
  try {
    const orgs = await coreQuery<{id:string}>(
      `select id from organisations where is_active and provisioning_status='ready' and migration_status='current'
         and jobs_paused_at is null and demo_for_user_id is null order by id`);
    for (const {id} of orgs.rows) {
      try {
        const org = await getOrganisation(id);
        if (!org) continue;
        const due = await withOrganisationTransaction(org, {userId:null,email:"reviews@tohyee"}, async tx =>
          (await tx.query<Due>(`select user_id::text, kind from accounting_reviews where ${duePredicate}
            and exists (select 1 from organisation_settings where accounting_enabled)
            order by requested_at nulls last, next_date`, [reviewDate(now)])).rows, {readOnly:true});
        for (const item of due) {
          try {
            const {rows: [member]} = await coreQuery<{email:string; role:Role}>(
              `select u.email, m.role from organisation_members m join users u on u.id=m.user_id
               join organisations o on o.id=m.organisation_id
               where m.organisation_id=$1 and m.user_id=$2 and u.is_active and ${memberAccessCurrentSql("m")}
               and o.is_active and o.jobs_paused_at is null and o.migration_status='current'`, [id, item.user_id]);
            if (!member || !roleAtLeast(member.role, "viewer")) continue;
            await withOrganisationTransaction(org, {userId:item.user_id,email:member.email,role:member.role},
              tx => runReview(tx, item.kind, now));
          } catch {
            console.warn("[tohyee] Could not run a queued accounting review", id, item.kind);
          }
        }
      } catch {
        console.warn("[tohyee] Could not check accounting reviews for", id);
      }
    }
  } finally {
    running = false;
  }
}

export function startReviewWorker() {
  if (timer) return;
  const tick = () => void runDueReviews().catch(() => console.warn("[tohyee] Could not load scheduled reviews"));
  timer = setInterval(tick, 5 * 60 * 1000);
  timer.unref?.();
  setTimeout(tick, 60 * 1000).unref?.();
}
