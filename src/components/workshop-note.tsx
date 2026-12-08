"use client";

import { useApiData } from "@/components/hooks";
import { Button, Notice, ui } from "@/components/ui";
import type { BatchDetail } from "@/components/workshop";
import { useWorkspace } from "@/components/workspace";
import { formatDate } from "@/lib/format";
import { BATCH_FINISH_WORDS } from "@/lib/workshop/cost-rules";
import { BATCH_WORDS } from "@/lib/workshop/rules";
import styles from "@/components/workshop-note.module.css";

const SIDES = { single: "Single-sided", double: "Double-sided" } as const;

/**
 * The note that goes with a batch, laid out to print on A4 (WKN1-WKN5):
 * who it's from and the day, hand finish or cast only, the person's own
 * line, how many of each metal and which are double-sided, the standing
 * instructions in a box, then a row for each piece with its number, order,
 * photo, metal, what it is, its sides, what tells it apart and what's to
 * be done. Saved as a PDF from the browser's own Print.
 */
export function CastingNote({ organisationId, batchId }: { organisationId: string; batchId: string }) {
  const detail = useApiData<BatchDetail>(`/api/workshop/batches/${batchId}`, { organisationId });
  const settings = useApiData<{ settings: { castingNote: string | null; platingNote: string | null } }>("/api/workshop/settings", { organisationId });
  const { current } = useWorkspace();
  if (detail.error) return <Notice tone="error">{detail.error}</Notice>;
  const batch = detail.data;
  if (!batch || !settings.data) return null;
  const standing = batch.kind === "casting" ? settings.data.settings.castingNote : settings.data.settings.platingNote;
  const metals = new Map<string, number>();
  for (const item of batch.items) metals.set(item.metal ?? "Metal not said", (metals.get(item.metal ?? "Metal not said") ?? 0) + Number(item.quantity));
  const doubles = batch.items.filter((item) => item.sides === "double").map((item) => `#${item.position}`);
  const pieces = batch.items.reduce((sum, item) => sum + Number(item.quantity), 0);
  return (
    <div className={styles.sheet}>
      <div className={styles.bar}>
        <Button size="small" onClick={() => window.print()}>
          Print or save as PDF
        </Button>
        <span>{"Change what's on it from the batch, under Casting and plating, and from each job."}</span>
      </div>
      <header className={styles.head}>
        <div>
          <h1>{`${BATCH_WORDS[batch.kind]} note`}</h1>
          <p className={styles.from}>{current?.displayName ?? ""}</p>
        </div>
        <div className={styles.headRight}>
          <p className={styles.date}>{formatDate(batch.sentOn)}</p>
          {batch.contactName ? <p>{`To ${batch.contactName}`}</p> : null}
          {batch.finish ? <p className={styles.finish}>{BATCH_FINISH_WORDS[batch.finish].toUpperCase()}</p> : null}
        </div>
      </header>
      {batch.greeting ? <p className={styles.greeting}>{batch.greeting}</p> : null}
      <p className={styles.summary}>
        {`${pieces} ${pieces === 1 ? "piece" : "pieces"}: ${[...metals.entries()].map(([metal, count]) => `${count} ${metal}`).join(", ")}.`}
        {doubles.length > 0 ? ` Double-sided: ${doubles.join(", ")}.` : ""}
      </p>
      {standing ? <div className={styles.box}>{standing}</div> : null}
      <div className={`${ui.tableWrap} ${styles.tableWrap}`}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>#</th>
            <th>Order</th>
            <th>Photo</th>
            <th>Metal</th>
            <th>Piece</th>
            <th>Sides</th>
            <th>Distinguishing features</th>
            <th>To finish / notes</th>
          </tr>
        </thead>
        <tbody>
          {batch.items.map((item) => (
            <tr key={item.jobId}>
              <td className={styles.number}>{item.position}</td>
              <td>{item.orderName ?? "—"}</td>
              <td className={styles.photoCell}>
                {item.photoId ? (
                  // The job's own photo (its "wax" one, else its newest), cropped square.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className={styles.photo} alt="" src={`/api/records/workshop-job/${item.jobId}/attachments/${item.photoId}?organisationId=${encodeURIComponent(organisationId)}`} />
                ) : (
                  <span className={styles.noPhoto}>No photo</span>
                )}
              </td>
              <td>{`${item.metal ?? "—"}${item.plated ? " (to be plated)" : ""}`}</td>
              <td>{`${item.description}${Number(item.quantity) === 1 ? "" : ` × ${Number(item.quantity)}`}`}</td>
              <td>{item.sides ? SIDES[item.sides] : ""}</td>
              <td>{item.features ?? ""}</td>
              <td>{item.finishNote ?? ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      {batch.mixups ? (
        <section className={styles.section}>
          <h2>Watch for mix-ups</h2>
          <p>{batch.mixups}</p>
        </section>
      ) : null}
      <footer className={styles.foot}>
        {batch.kind === "casting" && batch.finish === "cast_only" ? <p>Could you please confirm the ETA when you have it.</p> : null}
        <p>{`Please return all containers along with the ${batch.kind === "casting" && batch.finish === "cast_only" ? "cast pieces" : "finished jewellery"}.`}</p>
      </footer>
    </div>
  );
}
