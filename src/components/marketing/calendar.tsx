"use client";

import { Move } from "lucide-react";
import Link from "next/link";
import { type DragEvent, type ReactNode, useEffect, useState } from "react";
import { DateInput } from "@/components/date-input";
import { useShownColumns } from "@/components/shown-columns";
import { Button, Notice, PageHeader, ui } from "@/components/ui";
import { usePhone } from "@/components/use-phone";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate, todayInBrowser } from "@/lib/format";
import { isLoose, listPlan, mainFirst, PLAN_KINDS, PLAN_VIEWS, type PlanItem, planItems, type PlanView, readPlace, scheduledWords, searchPlan, shiftDays, weekOf } from "@/lib/marketing/plan";
import { monthWeeks, shiftMonth } from "@/lib/marketing/rules";
import { PostBoard } from "./board";
import { PurposeMarks } from "./purpose";
import { WeekBalance } from "./week-balance";
import { pictureOf, useWorkPictures, WorkThumb } from "./work-thumb";
import { datesWords, KindBadge, MarkBadge, NewPostButton, useAds, useCampaigns, usePosts } from "./shared";
import own from "./content.module.css";
import styles from "./marketing.module.css";
import plan from "./plan.module.css";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const NO_DAY = "none";
const VIEW_WORDS: Record<PlanView, string> = { month: "Month", week: "Week", list: "List", board: "Board" };
/** Whether the month shows all of each day. */
const WHOLE = ["all"] as const;
const NONE: readonly (typeof WHOLE)[number][] = [];
const PLACE = "tohyee.marketing-calendar.place";
/** How many finished ones the list shows at first. */
const SOME = 30;

const dayName = (date: string) => DAYS[(new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7];
const dayOf = (place: string) => (place === NO_DAY ? null : place);

function whereIWas() {
  try {
    return readPlace(window.sessionStorage.getItem(PLACE));
  } catch {
    return null;
  }
}

/**
 * Posts, stories, emails and ads together (MKT19), by month, week, in a list or on a board.
 * One is dragged to another day, or to and from "No day yet". Without a mouse,
 * pick it up with its Move button and choose the day.
 */
export function MarketingCalendar({ organisationId }: { organisationId: string }) {
  const { can, user } = useWorkspace();
  const edit = can("bookkeeper");
  const phone = usePhone();
  const today = todayInBrowser();
  // Opening a card and coming back finds the same view and month.
  const [was] = useState(whereIWas);
  const [chosen, setChosen] = useState<PlanView | null>(was?.view ?? null);
  const [on, setOn] = useState(was?.on ?? today);
  const view = chosen ?? (phone ? "list" : "month");
  useEffect(() => {
    try {
      if (chosen || on !== today) window.sessionStorage.setItem(PLACE, JSON.stringify({ view, on: on === today ? null : on }));
      else window.sessionStorage.removeItem(PLACE);
    } catch {
      // Not kept: it opens on today next time.
    }
  }, [chosen, view, on, today]);
  const kinds = useShownColumns(`tohyee.marketing-calendar.kinds:${user.id}`, PLAN_KINDS, PLAN_KINDS);
  const whole = useShownColumns(`tohyee.marketing-calendar.whole:${user.id}`, WHOLE, NONE);
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const posts = usePosts(organisationId);
  const ads = useAds(organisationId);
  const campaigns = useCampaigns(organisationId);
  // Where one was just put, shown at once until its saved copy arrives.
  const [moved, setMoved] = useState<{ key: string; version: number; day: string | null } | null>(null);
  const [saving, setSaving] = useState(false);
  // Picked up with Move, or being dragged. Apart, as adding buttons to the page as a drag starts would stop it.
  const [picked, setPicked] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [said, setSaid] = useState("");

  const all = planItems(posts.data?.posts ?? [], ads.data?.ads ?? []).map((item) => (moved?.key === item.key && moved.version === item.version ? { ...item, day: moved.day } : item));
  const items = all.filter((item) => kinds.shows(item.kind));
  const held = items.find((item) => item.key === picked) ?? null;
  const dragged = items.find((item) => item.key === dragging) ?? null;
  const month = on.slice(0, 7);
  const week = weekOf(on);
  const [from, to] = view === "week" ? [week[0], week[6]] : [`${month}-01`, `${month}-31`];
  const dated = view === "week" || view === "month";
  const pictures = useWorkPictures(organisationId, view === "week" && items.some((item) => item.day !== null && item.day >= from && item.day <= to && pictureOf(item.post)));
  const scheduled = dated ? scheduledWords(items, from, to) : null;
  const title = !dated ? "Calendar" : view === "week" ? datesWords(from, to) : new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-NZ", { month: "long", year: "numeric", timeZone: "UTC" });
  const running = !dated ? [] : (campaigns.data?.campaigns ?? []).filter((campaign) => (campaign.startDate || campaign.endDate) && (campaign.startDate ?? "0000") <= to && (campaign.endDate ?? "9999") >= from);
  const loadError = posts.error ?? ads.error ?? campaigns.error;
  const step = (by: number) => setOn(view === "week" ? shiftDays(on, by * 7) : `${shiftMonth(month, by)}-01`);

  async function put(item: PlanItem, place: string) {
    setPicked(null);
    setDragging(null);
    setOver(null);
    const day = dayOf(place);
    if (saving || item.day === day) return;
    setSaving(true);
    setProblem(null);
    setMoved({ key: item.key, version: item.version, day });
    try {
      await api(item.path, { method: "PATCH", body: { organisationId, plannedOn: day, version: item.version } });
      setSaid(`${item.title} moved to ${day ? formatDate(day) : "no day yet"}.`);
    } catch (caught) {
      setMoved(null);
      setProblem(errorMessage(caught));
    } finally {
      setSaving(false);
      (item.ad ? ads : posts).reload();
    }
  }
  /** What makes a day, or "No day yet", somewhere one can be dropped. */
  const target = (place: string) =>
    edit
      ? {
          onDragOver: (event: DragEvent) => {
            if (!dragged) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
            if (over !== place) setOver(place);
          },
          onDragLeave: (event: DragEvent) => {
            if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) setOver(null);
          },
          onDrop: (event: DragEvent) => {
            event.preventDefault();
            if (dragged) void put(dragged, place);
          },
        }
      : {};
  const drag = (item: PlanItem) => ({
    draggable: edit && !saving && !item.fixed,
    onDragStart: (event: DragEvent) => {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", item.title);
      setPicked(null);
      setDragging(item.key);
    },
    onDragEnd: () => { setDragging(null); setOver(null); },
  });
  const heldClass = (item: PlanItem) => (dragging === item.key || picked === item.key ? own.held : "");
  const moveButton = (item: PlanItem) =>
    edit && !item.fixed ? <button type="button" className={own.move} disabled={saving} aria-pressed={picked === item.key} aria-label={`Move ${item.title}`} title="Move" onClick={() => setPicked(picked === item.key ? null : item.key)}><Move size={14} aria-hidden="true" /></button> : null;
  const chip = (item: PlanItem, picture: string | null = null) => (
    <div key={item.key} className={`${own.item} ${own[item.kind]} ${item.mark === "posted" ? own.posted : ""} ${heldClass(item)}`} {...drag(item)}>
      <KindBadge kind={item.kind} short />
      <Link href={item.href} draggable={false} title={item.title}><span className={own.title}>{item.title}</span></Link>
      <PurposeMarks post={item.post} />
      <MarkBadge mark={item.mark} word={item.markWord} short />
      {moveButton(item)}
      {picture ? <WorkThumb organisationId={organisationId} id={picture} className={plan.thumb} /> : null}
    </div>
  );
  const row = (item: PlanItem) => (
    <div key={item.key} className={`${own.row} ${own[item.kind]} ${item.mark === "posted" ? own.rowPosted : ""} ${dragging === item.key ? own.held : ""}`} {...drag(item)}>
      <KindBadge kind={item.kind} />
      <Link href={item.href} draggable={false}><strong>{item.title}</strong>{item.hook.trim() && item.hook !== item.title ? <span className={`${styles.quiet} ${own.title}`}>{item.hook}</span> : null}</Link>
      <span className={styles.inline}><PurposeMarks post={item.post} /><MarkBadge mark={item.mark} word={item.markWord} /></span>
      {moveButton(item)}
      {picked === item.key ? (
        <div className={own.when}>
          <DateInput aria-label={`Move ${item.title} to`} autoFocus value={item.day ?? ""} onChange={(event) => { if (event.target.value) void put(item, event.target.value); }} />
          {item.day ? <Button size="small" variant="secondary" onClick={() => void put(item, NO_DAY)}>No day yet</Button> : null}
        </div>
      ) : null}
    </div>
  );
  const here = (place: string, words: string) => (held && held.day !== dayOf(place) ? <button type="button" className={styles.here} aria-label={`Put ${held.title} on ${words}`} onClick={() => void put(held, place)}>Here</button> : null);
  const loose = items.filter(isLoose);
  const cell = (date: string, extra: string) => {
    const onDay = items.filter((item) => item.day === date);
    const planned = view === "month" ? mainFirst(onDay) : onDay;
    const tight = view === "month" && !whole.shows("all") && planned.length > 1;
    const shown = tight && openDay !== date ? planned.slice(0, 1) : planned;
    return (
      <div key={date} className={`${styles.day} ${extra} ${planned.length || view === "week" ? "" : styles.free} ${over === date ? styles.over : ""}`} aria-current={date === today ? "date" : undefined} {...target(date)}>
        <span className={styles.between}>
          <span className={styles.dayNumber}><span className={styles.dayWord}>{dayName(date)} </span>{Number(date.slice(8))}</span>
          {held ? here(date, formatDate(date)) : edit ? <NewPostButton organisationId={organisationId} plannedOn={date} day={formatDate(date)} /> : null}
        </span>
        {shown.map((item) => chip(item, pictures ? pictureOf(item.post) : null))}
        {tight ? <button type="button" className={plan.more} aria-expanded={openDay === date} aria-label={openDay === date ? `Show less of ${formatDate(date)}` : `${planned.length - 1} more on ${formatDate(date)}`} onClick={() => setOpenDay(openDay === date ? null : date)}>{openDay === date ? "Less" : `+${planned.length - 1}`}</button> : null}
      </div>
    );
  };
  return (
    <>
      <PageHeader
        title={title}
        actions={
          <>
            {!dated ? null : (
              <>
                {scheduled ? <span className={styles.quiet}>{scheduled}</span> : null}
                <Button variant="secondary" aria-label={view === "week" ? "Week before" : "Month before"} onClick={() => step(-1)}>‹</Button>
                <Button variant="secondary" onClick={() => setOn(today)}>Today</Button>
                <Button variant="secondary" aria-label={view === "week" ? "Week after" : "Month after"} onClick={() => step(1)}>›</Button>
              </>
            )}
            {edit ? <NewPostButton organisationId={organisationId} /> : null}
          </>
        }
      />
      {problem || loadError ? <Notice tone="error">{problem ?? loadError}</Notice> : null}
      <p role="status" className={styles.said}>{said}</p>
      <div className={own.bar}>
        <div className={own.switch} role="group" aria-label="View">
          {PLAN_VIEWS.map((name) => <button key={name} type="button" aria-pressed={view === name} onClick={() => { setPicked(null); setChosen(name); }}>{VIEW_WORDS[name]}</button>)}
        </div>
        <div className={own.filters} role="group" aria-label="Show">
          {PLAN_KINDS.filter((kind) => view !== "board" || kind !== "ad").map((kind) => <button key={kind} type="button" className={own[kind]} aria-pressed={kinds.shows(kind)} onClick={() => kinds.toggle(kind, !kinds.shows(kind))}><KindBadge kind={kind} /></button>)}
        </div>
        {view === "month" ? <label className={styles.inline}><input type="checkbox" checked={whole.shows("all")} onChange={(event) => whole.toggle("all", event.target.checked)} /> Show everything</label> : null}
        {view === "list" ? <input type="search" aria-label="Search titles, hooks and captions" placeholder="Search" value={query} onChange={(event) => setQuery(event.target.value)} /> : null}
      </div>
      {(!posts.data || !ads.data) && !loadError ? <p role="status">Loading…</p> : null}
      {running.length ? (
        <ul className={styles.running} aria-label={`Campaigns this ${view}`}>
          {running.map((campaign) => <li key={campaign.id}><Link href={`/marketing/campaigns/${campaign.id}`}><strong>{campaign.name}</strong> <span className={styles.quiet}>{datesWords(campaign.startDate, campaign.endDate)}</span></Link></li>)}
        </ul>
      ) : null}
      {view === "week" && posts.data ? <WeekBalance organisationId={organisationId} day={on} posts={posts.data.posts} /> : null}
      {view === "board" ? (
        posts.data ? <PostBoard organisationId={organisationId} posts={posts.data.posts.filter((post) => kinds.shows(post.type))} edit={edit} onMoved={posts.reload} /> : null
      ) : view === "list" ? (
        posts.data && ads.data ? <PlanList items={searchPlan(items, query)} searching={query.trim() !== ""} hidden={all.length > items.length} today={today} row={row} over={over} target={target} add={(date) => (edit ? <NewPostButton organisationId={organisationId} plannedOn={date} day={formatDate(date)} /> : null)} /> : null
      ) : (
        <>
          {edit || loose.length ? (
            <section className={`${styles.loose} ${over === NO_DAY ? styles.over : ""}`} aria-label="No day yet" {...target(NO_DAY)}>
              <h2>No day yet</h2>
              {here(NO_DAY, "no day")}
              {loose.map((item) => chip(item))}
            </section>
          ) : null}
          <div className={`${styles.month} ${view === "week" ? own.week : ""} ${held ? styles.moving : ""}`}>
            {DAYS.map((day) => <span key={day} className={styles.dayName} aria-hidden="true">{day}</span>)}
            {view === "week" ? week.map((date) => cell(date, "")) : monthWeeks(month).flat().map((date) => cell(date, date.startsWith(month) ? "" : styles.outside))}
          </div>
        </>
      )}
    </>
  );
}

/** Everything, by day from today. What's posted or gone is folded away, unless it's being searched for. */
function PlanList({ items, searching, hidden, today, row, over, target, add }: { items: PlanItem[]; searching: boolean; hidden: boolean; today: string; row: (item: PlanItem) => ReactNode; over: string | null; target: (place: string) => object; add: (date: string) => ReactNode }) {
  const [most, setMost] = useState(SOME);
  const { late, days, loose, earlier } = listPlan(items, today);
  if (!items.length) return <p className={ui.muted}>{searching ? "Nothing found." : hidden ? "Nothing of the kinds you're showing." : "Nothing planned yet."}</p>;
  return (
    <div className={own.list}>
      {late.length ? <section className={own.group} aria-label="Its day has gone"><h2>Its day has gone</h2><div>{late.map((item) => <div key={item.key}><span className={styles.quiet}>{formatDate(item.day)}</span>{row(item)}</div>)}</div></section> : null}
      {days.map(({ day, items: planned }) => (
        <section key={day} className={`${own.group} ${over === day ? styles.over : ""}`} aria-label={formatDate(day)} {...target(day)}>
          <div className={styles.between}><h2>{day === today ? "Today, " : ""}{dayName(day)} {formatDate(day)}</h2>{add(day)}</div>
          <div>{planned.map(row)}</div>
        </section>
      ))}
      {loose.length || !searching ? (
        <section className={`${own.group} ${over === NO_DAY ? styles.over : ""}`} aria-label="No day yet" {...target(NO_DAY)}>
          <h2>No day yet</h2>
          <div>{loose.map(row)}</div>
        </section>
      ) : null}
      {earlier.length ? (
        <details key={String(searching)} className={own.group} open={searching}>
          <summary>Earlier ({earlier.length})</summary>
          {earlier.slice(0, most).map((item) => <div key={item.key}>{item.day ? <span className={styles.quiet}>{formatDate(item.day)}</span> : null}{row(item)}</div>)}
          {earlier.length > most ? <Button size="small" variant="secondary" onClick={() => setMost(most + SOME)}>Show more</Button> : null}
        </details>
      ) : null}
    </div>
  );
}
