"use client";

import { FlaskConical, Handshake, type LucideIcon, MessageSquareQuote, ShoppingBag, Telescope } from "lucide-react";
import { POST_JOB_WORDS, POST_JOBS, type PostJob } from "@/lib/marketing/content-rules";
import type { Post } from "@/lib/marketing/posts";
import styles from "./marketing.module.css";
import plan from "./plan.module.css";

/** What a post is for (MKT36). */

export const JOB_ICONS: Record<PostJob, LucideIcon> = { awareness: Telescope, community: Handshake, conversion: ShoppingBag };

function Mark({ icon: Icon, word }: { icon: LucideIcon; word: string }) {
  return <span title={word}><Icon size={13} aria-hidden="true" /><span className={styles.said}>{word}</span></span>;
}

/** Small marks on a card: its job, social proof and trial. */
export function PurposeMarks({ post }: { post: Pick<Post, "job" | "socialProof" | "trial"> | null }) {
  if (!post || (!post.job && !post.socialProof && !post.trial)) return null;
  return (
    <span className={plan.marks}>
      {post.job ? <Mark icon={JOB_ICONS[post.job]} word={POST_JOB_WORDS[post.job]} /> : null}
      {post.socialProof ? <Mark icon={MessageSquareQuote} word="Social proof" /> : null}
      {post.trial ? <Mark icon={FlaskConical} word="Trial" /> : null}
    </span>
  );
}

export type Purpose = { job: PostJob | ""; socialProof: boolean; trial: boolean };

/** Choosing them. Pressing a chosen job takes it off. */
export function PurposeChooser({ value, canTrial, disabled, onChange }: { value: Purpose; canTrial: boolean; disabled?: boolean; onChange: (change: Partial<Purpose>) => void }) {
  return (
    <div className={plan.purpose}>
      <div role="group" aria-label="What it's for">
        {POST_JOBS.map((job) => {
          const Icon = JOB_ICONS[job];
          return <button key={job} type="button" disabled={disabled} aria-pressed={value.job === job} onClick={() => onChange({ job: value.job === job ? "" : job })}><Icon size={15} aria-hidden="true" />{POST_JOB_WORDS[job]}</button>;
        })}
      </div>
      <div>
        <label><input type="checkbox" disabled={disabled} checked={value.socialProof} onChange={(event) => onChange({ socialProof: event.target.checked })} /> Social proof</label>
        {canTrial ? <label><input type="checkbox" disabled={disabled} checked={value.trial} onChange={(event) => onChange({ trial: event.target.checked })} /> Trial reel</label> : null}
      </div>
    </div>
  );
}
