"use client";

import Link from "next/link";
import { type DragEvent, useState } from "react";
import { Button, Notice, PageHeader } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate, todayInBrowser } from "@/lib/format";
import type { Ad } from "@/lib/marketing/ads";
import { AD_CHANNEL_WORDS, monthWeeks, shiftMonth } from "@/lib/marketing/rules";
import { datesWords, NewAdButton, useAds, useCampaigns } from "./shared";
import styles from "./marketing.module.css";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const NO_DAY = "none";

/**
 * A month of planned ads, with the campaigns running through it. An ad is
 * dragged to another day, or to and from "No day yet". Without a mouse, pick it
 * up with its Move button and choose the day.
 */
export function MarketingCalendar({ organisationId }: { organisationId: string }) {
  const { can } = useWorkspace();
  const edit = can("bookkeeper");
  const today = todayInBrowser();
  const [month, setMonth] = useState(today.slice(0, 7));
  const loaded = useAds(organisationId);
  const campaigns = useCampaigns(organisationId);
  // Where an ad was just put, shown at once until its saved copy arrives.
  const [moved, setMoved] = useState<{ id: string; version: number; day: string | null } | null>(null);
  const [saving, setSaving] = useState(false);
  // Picked up with Move, or being dragged. Apart, as adding buttons to the page as a drag starts would stop it.
  const [picked, setPicked] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const ads = (loaded.data?.ads ?? []).map((ad) => (moved?.id === ad.id && moved.version === ad.version ? { ...ad, plannedOn: moved.day } : ad));
  const held = ads.find((ad) => ad.id === picked) ?? null;
  const dragged = ads.find((ad) => ad.id === dragging) ?? null;
  const title = new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-NZ", { month: "long", year: "numeric", timeZone: "UTC" });
  const running = (campaigns.data?.campaigns ?? []).filter((campaign) => (campaign.startDate || campaign.endDate) && (campaign.startDate ?? "0000") <= `${month}-31` && (campaign.endDate ?? "9999") >= `${month}-01`);

  async function put(ad: Ad, place: string) {
    setPicked(null);
    setDragging(null);
    setOver(null);
    const day = place === NO_DAY ? null : place;
    if (saving || ad.plannedOn === day) return;
    setSaving(true);
    setProblem(null);
    setMoved({ id: ad.id, version: ad.version, day });
    try {
      await api(`/api/marketing/ads/${ad.id}`, { method: "PATCH", body: { organisationId, plannedOn: day, version: ad.version } });
      setSaid(`${ad.name} moved to ${day ? formatDate(day) : "no day yet"}.`);
    } catch (caught) {
      setMoved(null);
      setProblem(errorMessage(caught));
    } finally {
      setSaving(false);
      loaded.reload();
    }
  }
  /** What makes a day, or "No day yet", somewhere an ad can be dropped. */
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
  const chip = (ad: Ad) => (
    <div
      key={ad.id}
      className={`${styles.chip} ${dragging === ad.id || picked === ad.id ? styles.held : ""}`}
      style={{ borderLeftColor: ad.colour }}
      draggable={edit && !saving}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", ad.name);
        setPicked(null);
        setDragging(ad.id);
      }}
      onDragEnd={() => { setDragging(null); setOver(null); }}
    >
      <Link href={`/marketing/ads/${ad.id}`} draggable={false} title={`${ad.name}, ${AD_CHANNEL_WORDS[ad.channel]}`}>{ad.name}</Link>
      {edit ? <button type="button" className={styles.move} disabled={saving} aria-pressed={picked === ad.id} aria-label={`Move ${ad.name}`} onClick={() => setPicked(picked === ad.id ? null : ad.id)}>Move</button> : null}
    </div>
  );
  const here = (place: string, words: string) => (held && held.plannedOn !== (place === NO_DAY ? null : place) ? <button type="button" className={styles.here} aria-label={`Put ${held.name} on ${words}`} onClick={() => void put(held, place)}>Here</button> : null);
  const loose = ads.filter((ad) => ad.plannedOn === null);
  return (
    <>
      <PageHeader
        title={title}
        actions={
          <>
            <Button variant="secondary" aria-label="Month before" onClick={() => setMonth(shiftMonth(month, -1))}>‹</Button>
            <Button variant="secondary" onClick={() => setMonth(today.slice(0, 7))}>Today</Button>
            <Button variant="secondary" aria-label="Month after" onClick={() => setMonth(shiftMonth(month, 1))}>›</Button>
            {edit ? <NewAdButton organisationId={organisationId} /> : null}
          </>
        }
      />
      {loaded.error || campaigns.error || problem ? <Notice tone="error">{problem ?? loaded.error ?? campaigns.error}</Notice> : null}
      <p role="status" className={styles.said}>{said}</p>
      {running.length ? (
        <ul className={styles.running} aria-label="Campaigns this month">
          {running.map((campaign) => <li key={campaign.id}><Link href={`/marketing/campaigns/${campaign.id}`}><strong>{campaign.name}</strong> <span className={styles.quiet}>{datesWords(campaign.startDate, campaign.endDate)}</span></Link></li>)}
        </ul>
      ) : null}
      {edit || loose.length ? (
        <section className={`${styles.loose} ${over === NO_DAY ? styles.over : ""}`} aria-label="No day yet" {...target(NO_DAY)}>
          <h2>No day yet</h2>
          {here(NO_DAY, "no day")}
          {loose.length ? loose.map(chip) : <span className={styles.quiet}>Drag an ad here to take it off the calendar.</span>}
        </section>
      ) : null}
      <div className={`${styles.month} ${held ? styles.moving : ""}`}>
        {DAYS.map((day) => <div key={day} className={styles.dayName} aria-hidden="true">{day}</div>)}
        {monthWeeks(month).flat().map((date) => {
          const planned = ads.filter((ad) => ad.plannedOn === date);
          return (
            <div
              key={date}
              className={`${styles.day} ${date.startsWith(month) ? "" : styles.outside} ${planned.length ? "" : styles.free} ${over === date ? styles.over : ""}`}
              aria-current={date === today ? "date" : undefined}
              {...target(date)}
            >
              <span className={styles.between}>
                <span className={styles.dayNumber}><span className={styles.dayWord}>{DAYS[(new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7]} </span>{Number(date.slice(8))}</span>
                {held ? here(date, formatDate(date)) : edit ? <NewAdButton organisationId={organisationId} plannedOn={date} day={formatDate(date)} /> : null}
              </span>
              {planned.map(chip)}
            </div>
          );
        })}
      </div>
    </>
  );
}
