import { POST_JOBS, type PostJob } from "@/lib/marketing/content-rules";
import { shiftDays, weekOf } from "@/lib/marketing/plan";
import type { Post } from "@/lib/marketing/posts";

/** What a week's posts are for, and whether it leans one way (MKT36, MKT37). Browser-safe. */

export type BalancePost = Pick<Post, "status" | "job" | "socialProof" | "madeAs" | "plannedOn" | "postedOn">;
export type Balance = {
  from: string;
  to: string;
  /** Posts planned or posted that week. */
  posts: number;
  jobs: Record<PostJob, number>;
  /** Nobody has said what these are for. */
  unsaid: number;
  socialProof: number;
  /** What's worth saying, if anything: at most one line about jobs and one about social proof. */
  lines: string[];
};

/** Fewer than this in a week, and there's nothing to balance. */
export const ENOUGH_TO_BALANCE = 3;

/** One whose day has gone without being posted doesn't count, and nor do a trial reel's other hooks: they're the same post again. */
function counted(posts: BalancePost[], from: string, to: string, today: string): BalancePost[] {
  return posts.filter((post) => {
    const day = post.postedOn ?? post.plannedOn;
    return day !== null && day >= from && day <= to && post.madeAs !== "trial" && (post.status === "posted" || day >= today);
  });
}

/** The week `day` is in, from Monday. `today` is the organisation's own. */
export function weekBalance(posts: BalancePost[], day: string, today: string): Balance {
  const week = weekOf(day);
  const [from, to] = [week[0], week[6]];
  const mine = counted(posts, from, to, today);
  const jobs = Object.fromEntries(POST_JOBS.map((job) => [job, mine.filter((post) => post.job === job).length])) as Record<PostJob, number>;
  const said = mine.filter((post) => post.job !== null).length;
  const balance: Balance = { from, to, posts: mine.length, jobs, unsaid: mine.length - said, socialProof: mine.filter((post) => post.socialProof).length, lines: [] };
  if (mine.length < ENOUGH_TO_BALANCE) return balance;
  const when = today >= from && today <= to ? "this week" : "that week";
  const most = POST_JOBS.reduce((top, job) => (jobs[job] > jobs[top] ? job : top));
  // Community first: it's the one that's forgotten.
  const none = (["community", "awareness", "conversion"] as const).find((job) => jobs[job] === 0);
  if (none && jobs[most] >= ENOUGH_TO_BALANCE) balance.lines.push(`No ${none} posts ${when}, and ${jobs[most]} ${most}`);
  if (!counted(posts, shiftDays(from, -7), to, today).some((post) => post.socialProof)) balance.lines.push("No social proof in 2 weeks");
  return balance;
}

/** "2 of 3 posts this week"; with no target, or past it, just how many. */
export function targetWords(posts: number, target: number | null, when = "this week"): string {
  return target !== null && posts <= target ? `${posts} of ${target} ${target === 1 ? "post" : "posts"} ${when}` : `${posts} ${posts === 1 ? "post" : "posts"} ${when}`;
}
