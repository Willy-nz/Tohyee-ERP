"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { useApiData } from "@/components/hooks";
import { Button, Field, ui } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import type { MarketingBrand } from "@/lib/marketing/brand";
import { checkCaption, indexRecent, type RecentCaption } from "@/lib/marketing/caption-checks";
import { captionLimit } from "@/lib/marketing/content-rules";
import type { Post } from "@/lib/marketing/posts";
import { type DiffPart, wordDiff } from "@/lib/marketing/word-diff";
import { AiDialog, IDEA_LIMIT, SendToAi } from "./ai-brief";
import styles from "./marketing.module.css";
import voice from "./voice.module.css";

export const MAKE_JOBS = { write: "Write it", hooks: "Give me 3 hooks", shorten: "Shorten it" } as const;
/** `tweak`: a later go at a post. `more`: new ones with a hook like this one's (MKT40). */
export type MakeJob = keyof typeof MAKE_JOBS | "tweak" | "more";

/** What to ask the person's own AI for one card (MKT23). It names the card and the tools; what's on the card stays in Tohyee. */
export function postBrief({ organisation, postId, job, idea }: { organisation: string; postId: string; job: MakeJob; idea: string }): string {
  const what = {
    write: "Write its hook and caption, and its slides if it has any.",
    hooks: "Give me 3 different hooks for it here. Save the one I choose as its hook.",
    shorten: "Shorten its caption. Keep my words where you can, and everything that's true.",
    tweak: "It's an earlier post going up again on its new day, so don't rewrite it. Change only the dates, the season, prices that have changed and a few words of the hook. Leave every other word as it is. Ask me for any new price.",
    more: "Don't change that post. Make 3 new posts with create_marketing_posts, each about something different, with a hook the same shape as this one's: the same kind of opening, length and rhythm, in new words. Say what each is for (job). list_marketing_posts shows what this week is missing: lean towards that.",
  }[job];
  if (job === "more")
    return [
      `Use Tohyee, organisation "${organisation}". Start with get_marketing_overview and follow my brand.`,
      `Then read post ${postId} with get_marketing_post.`,
      what,
      idea.trim() ? `My idea: ${idea.trim()}` : "",
      "Don't make up prices, reviews or facts: ask me. They go in Tohyee for me to check.",
    ].filter(Boolean).join("\n\n");
  return [
    `Use Tohyee, organisation "${organisation}". Start with get_marketing_overview and follow my brand.`,
    `Then read post ${postId} with get_marketing_post${job === "tweak" ? "." : ", and get_marketing_voice_edits to see how I change your first drafts. Write it the way I'd have ended up with it. Keep to what it's for (its job), or suggest a job if it has none."}`,
    what,
    idea.trim() ? `My idea: ${idea.trim()}` : "",
    "Don't make up prices, reviews or facts: ask me. Save it to this same post with update_marketing_post, not a new one.",
  ].filter(Boolean).join("\n\n");
}

/** Opens the person's own AI with what to write for this card. One that's been posted is left as it went up. */
export function MakeItButton({ post }: { organisationId: string; post: Post }) {
  const { can } = useWorkspace();
  if (!can("bookkeeper") || post.status === "posted") return null;
  return (
    <AiDialog button="Make it" label="Make it with your AI">
      <MakeIt post={post} />
    </AiDialog>
  );
}

/** Opens the person's own AI to make 3 new posts with a hook like this one's. */
export function MoreLikeThis({ postId }: { postId: string }) {
  const { current } = useWorkspace();
  const [idea, setIdea] = useState("");
  return (
    <AiDialog button="3 more like this" label="3 more like this, with your AI">
      <div className={ui.stack}>
        <h2>3 more like this</h2>
        <Field label="What about?"><textarea rows={2} maxLength={IDEA_LIMIT} value={idea} onChange={(event) => setIdea(event.target.value)} placeholder="Leave empty to let it choose" /></Field>
        <SendToAi brief={postBrief({ organisation: current?.displayName ?? "", postId, job: "more", idea })} />
      </div>
    </AiDialog>
  );
}

function MakeIt({ post }: { post: Post }) {
  const { current } = useWorkspace();
  // Another go at an earlier post only wants small changes.
  const later = post.madeAs === "later";
  const [job, setJob] = useState<MakeJob>(later ? "tweak" : "write");
  const [idea, setIdea] = useState("");
  return (
    <div className={ui.stack}>
      <h2>Make it with your AI</h2>
      {later ? <p>Small tweaks only: dates, season, prices and a few words of the hook.</p> : <fieldset className={voice.jobs}>
        <legend>What do you want?</legend>
        {(Object.keys(MAKE_JOBS) as Array<keyof typeof MAKE_JOBS>).map((name) => (
          <label key={name}><input type="radio" name="make-it-job" checked={job === name} onChange={() => setJob(name)} />{MAKE_JOBS[name]}</label>
        ))}
      </fieldset>}
      <Field label="Your idea"><textarea rows={3} maxLength={IDEA_LIMIT} value={idea} onChange={(event) => setIdea(event.target.value)} placeholder="Leave empty to work from the card" /></Field>
      {post.status === "ready" || post.status === "scheduled" ? <p className={styles.quiet}>It goes back to Drafted for you to check.</p> : null}
      <SendToAi brief={postBrief({ organisation: current?.displayName ?? "", postId: post.id, job, idea })} />
    </div>
  );
}

/** What to look at in a caption before it goes up, and the AI's first draft beside it (MKT22). Suggestions only. */
export function CaptionChecks({ organisationId, post, caption }: { organisationId: string; post: Post; caption: string }) {
  const brand = useApiData<{ brand: MarketingBrand }>("/api/marketing/brand", { organisationId }).data?.brand;
  const captions = useApiData<{ captions: RecentCaption[] }>("/api/marketing/posts/recent-captions", { organisationId, except: post.id }).data?.captions;
  const [comparing, setComparing] = useState(false);
  // Typing comes first; the checks catch up.
  const text = useDeferredValue(caption);
  const recent = useMemo(() => indexRecent(captions ?? []), [captions]);
  const findings = useMemo(
    () => checkCaption(text, { never: brand?.never, use: brand?.use, noHyphens: brand?.noHyphens, limit: captionLimit(post.type), recent }),
    [text, brand, recent, post.type],
  );
  const differs = post.firstDraft !== null && post.firstDraft.trim() !== text.trim();
  if (!findings.length && !differs) return null;
  return (
    <div className={voice.checks}>
      {findings.length ? (
        <ul className={voice.findings} aria-label="Worth a look">
          {findings.map((finding) => <li key={`${finding.kind} ${finding.where}`}><strong>{finding.where}</strong> <span>{finding.what}</span></li>)}
        </ul>
      ) : null}
      {differs ? <div><Button variant="secondary" size="small" aria-expanded={comparing} onClick={() => setComparing(!comparing)}>First draft</Button></div> : null}
      {differs && comparing ? <Drafts first={post.firstDraft ?? ""} now={text} /> : null}
    </div>
  );
}

function Drafts({ first, now }: { first: string; now: string }) {
  const { before, after } = useMemo(() => wordDiff(first, now), [first, now]);
  const show = (parts: DiffPart[], Mark: "del" | "ins") => parts.map((part, at) => (part.changed ? <Mark key={at}>{part.text}</Mark> : <span key={at}>{part.text}</span>));
  return (
    <div className={voice.drafts}>
      <section><h3>First draft</h3><p className={voice.words}>{show(before, "del")}</p></section>
      <section><h3>Now</h3><p className={voice.words}>{show(after, "ins")}</p></section>
    </div>
  );
}
