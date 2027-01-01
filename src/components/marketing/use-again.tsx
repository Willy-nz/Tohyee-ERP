"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";
import { useApiData } from "@/components/hooks";
import { Button, Card, Field, FormError, Notice } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate } from "@/lib/format";
import { POST_STATUS_WORDS, POST_TYPE_WORDS, type PostType } from "@/lib/marketing/content-rules";
import type { MadeLink } from "@/lib/marketing/made-from";
import type { Post } from "@/lib/marketing/posts";
import type { Again, Trial } from "@/lib/marketing/reuse";
import type { AgainMonths } from "@/lib/marketing/reuse-rules";
import { MoreLikeThis } from "./post-make-it";
import { KindBadge, whole } from "./shared";
import own from "./content.module.css";
import styles from "./marketing.module.css";
import plan from "./plan.module.css";

/** From What's working: this loads after the page, so the browser can't find it by itself. */
const arrive = (card: HTMLDivElement | null) => {
  if (card && window.location.hash === "#use-again") card.scrollIntoView({ block: "start" });
};
const href = (post: { id: string }) => `/marketing/posts/${post.id}`;
const flip = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((one) => one !== item) : [...list, item]);
/** The kind it is, then when or how far along. */
const inWords = (post: MadeLink) => [POST_STATUS_WORDS[post.status], post.day ? formatDate(post.day) : ""].filter(Boolean).join(", ");

const PostLink = ({ post }: { post: MadeLink }) => (
  <Link href={href(post)} className={`${plan.link} ${own[post.type]}`}><KindBadge kind={post.type} /> <strong>{post.title}</strong> <span className={styles.quiet}>{inWords(post)}</span></Link>
);

/** Using a post again (MKT40, MKT41). `unsaved`: what's typed isn't saved, and copies take the saved words. */
export function UseAgain({ organisationId, post, unsaved }: { organisationId: string; post: Post; unsaved: boolean }) {
  const { can } = useWorkspace();
  const edit = can("bookkeeper");
  const path = `/api/marketing/posts/${post.id}/again`;
  const loaded = useApiData<{ again: Again }>(path, { organisationId });
  const [channels, setChannels] = useState<PostType[]>([]);
  const [months, setMonths] = useState<AgainMonths[]>([]);
  const [hook, setHook] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ made: MadeLink[]; already: MadeLink[] } | null>(null);
  const again = loaded.data?.again;
  if (!again) return loaded.error ? <Card title="Use it again"><FormError error={loaded.error} /></Card> : null;
  const stop = busy || unsaved;

  async function make(body: Record<string, unknown>, after: () => void) {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      setDone(await api<{ made: MadeLink[]; already: MadeLink[] }>(path, { method: "POST", body: { organisationId, ...body } }));
      after();
      loaded.reload();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }
  const tryHook = (event: FormEvent) => {
    event.preventDefault();
    void make({ hook }, () => setHook(""));
  };
  // Trials are listed side by side below.
  const made = again.made.filter((one) => one.madeAs !== "trial");
  if (!edit && !again.from && !made.length && !again.trials.length) return null;
  return (
    <div ref={arrive}>
    <Card title="Use it again" actions={edit ? <MoreLikeThis postId={post.id} /> : undefined}>
      <div className={plan.again}>
        <FormError error={error ?? loaded.refreshError} />
        {edit && unsaved ? <p className={styles.quiet}>Save your changes first.</p> : null}
        {done ? <Notice tone="success">{done.made.length ? "Made: " : "Already there: "}{(done.made.length ? done.made : done.already).map((one, at) => <span key={one.id}>{at ? ", " : ""}<Link href={href(one)}>{POST_TYPE_WORDS[one.type]}{one.madeAs === "later" && one.day ? ` for ${formatDate(one.day)}` : ""}</Link></span>)}.</Notice> : null}
        {again.from ? <section><h3>Made from</h3><PostLink post={again.from} /></section> : null}
        {made.length ? <section><h3>Made from this</h3>{made.map((one) => <PostLink key={one.id} post={one} />)}</section> : null}
        {edit ? (
          <div className={styles.columns}>
            <section>
              <h3>Put it elsewhere</h3>
              <div className={plan.ticks}>
                {again.channels.map(({ type, post: there }) =>
                  there ? (
                    <Link key={type} href={href(there)} className={own[type]}><KindBadge kind={type} /> <span className={styles.quiet}>{POST_STATUS_WORDS[there.status]}</span></Link>
                  ) : (
                    <label key={type} className={own[type]}><input type="checkbox" disabled={stop} checked={channels.includes(type)} onChange={() => setChannels(flip(channels, type))} /><KindBadge kind={type} /></label>
                  ),
                )}
              </div>
              {channels.length ? <Button size="small" disabled={stop} onClick={() => void make({ channels }, () => setChannels([]))}>Make {channels.length === 1 ? "it" : `${channels.length}`}</Button> : null}
            </section>
            <section>
              <h3>Another go later</h3>
              <div className={plan.ticks}>
                {again.later.map(({ months: wait, day, post: there }) =>
                  there ? (
                    <Link key={wait} href={href(there)}>{wait} months <span className={styles.quiet}>{inWords(there)}</span></Link>
                  ) : (
                    <label key={wait}><input type="checkbox" disabled={stop} checked={months.includes(wait)} onChange={() => setMonths(flip(months, wait))} />{wait} months <span className={styles.quiet}>{formatDate(day)}</span></label>
                  ),
                )}
              </div>
              {months.length ? <Button size="small" disabled={stop} onClick={() => void make({ months }, () => setMonths([]))}>Plan {months.length === 1 ? "it" : `${months.length}`}</Button> : null}
            </section>
          </div>
        ) : null}
        {again.trials.length || (edit && again.trialsLeft) ? (
          <section>
            <h3>{again.trials.length ? "Hooks side by side" : "Try another hook"}</h3>
            {again.trials.length ? <Trials trials={again.trials} here={post.id} /> : null}
            {edit && again.trialsLeft ? (
              <form className={plan.hook} onSubmit={tryHook}>
                <Field label={again.trials.length ? "Try another hook" : "New hook"}><textarea rows={2} required maxLength={1000} value={hook} disabled={stop} onChange={(event) => setHook(event.target.value)} /></Field>
                <Button type="submit" size="small" variant="secondary" disabled={stop || !hook.trim()}>Make a trial reel</Button>
              </form>
            ) : null}
          </section>
        ) : null}
      </div>
    </Card>
    </div>
  );
}

function Trials({ trials, here }: { trials: Trial[]; here: string }) {
  return (
    <ul className={plan.trials}>
      {trials.map((trial) => (
        <li key={trial.id} aria-current={trial.id === here ? "true" : undefined}>
          {trial.id === here ? <strong>{trial.hook || "No hook"}</strong> : <Link href={href(trial)}>{trial.hook || "No hook"}</Link>}
          <span className={styles.quiet}>{trial.madeAs === "trial" ? "" : "First one. "}{POST_STATUS_WORDS[trial.status]}</span>
          {trial.views !== null ? <span>{whole(trial.views)} views</span> : null}
          {trial.compared ? <span className={styles.quiet}>{trial.compared}</span> : null}
        </li>
      ))}
    </ul>
  );
}
