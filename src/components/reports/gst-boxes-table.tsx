"use client";

import { Money } from "@/components/books";
import type { Selection } from "@/components/reports/gst-return";
import { Badge, Button, ui } from "@/components/ui";
import { GST_BOX_KEYS, GST_BOX_LABELS, gstBoxNumber, type GstReturnFigures } from "@/lib/reports/gst-boxes";
import styles from "./gst-boxes-table.module.css";

function ResultBadge({ box15 }: { box15: string }) {
  if (box15.startsWith("-")) return <Badge tone="green">Refund due</Badge>;
  return box15 === "0.00" ? <Badge>Nothing to pay</Badge> : <Badge tone="amber">GST to pay</Badge>;
}

/** What the return comes to, first: to pay, or a refund, with its amount. */
export function GstResult({ figures }: { figures: GstReturnFigures }) {
  const { box15 } = figures.boxes;
  return (
    <p className={styles.result}>
      <ResultBadge box15={box15} />
      <strong>
        <Money value={box15.replace(/^-/, "")} />
      </strong>
    </p>
  );
}

/** Boxes 5 to 15 as on the IRD form. On a phone the descriptions wrap, so every amount stays on screen. */
export function GstBoxes({
  figures,
  selected,
  onSelect,
  id = "gst-return-boxes",
}: {
  figures: GstReturnFigures;
  selected: Selection | null;
  onSelect: (selection: Selection) => void;
  id?: string;
}) {
  const { boxes, gstOnTransactions } = figures;
  return (
    <div className={ui.tableWrap}>
      <table id={id} className={`${ui.table} ${styles.boxes}`}>
        <thead>
          <tr>
            <th>Box</th>
            <th>Description</th>
            <th className={ui.num}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {GST_BOX_KEYS.map((box) => (
            <tr
              key={box}
              className={[
                ui.clickableRow,
                selected === box ? ui.selectedRow : "",
                box === "box10" || box === "box14" || box === "box15" ? ui.reportTotal : "",
              ]
                .filter(Boolean)
                .join(" ")}
              onClick={() => onSelect(box)}
            >
              <td>
                <Button variant="secondary" size="small" aria-label={`Show Box ${gstBoxNumber(box)}`}>
                  {gstBoxNumber(box)}
                </Button>
              </td>
              <td>
                {GST_BOX_LABELS[box]}
                {box === "box8" ? (
                  <span className={ui.muted}>
                    {" "}
                    · GST on transactions <Money value={gstOnTransactions.sales} />, difference{" "}
                    <Money value={gstOnTransactions.salesDifference} />
                  </span>
                ) : null}
                {box === "box12" ? (
                  <span className={ui.muted}>
                    {" "}
                    · GST on transactions <Money value={gstOnTransactions.purchases} />, difference{" "}
                    <Money value={gstOnTransactions.purchasesDifference} />
                  </span>
                ) : null}
              </td>
              <td className={ui.num}>
                <Money value={boxes[box]} />
              </td>
            </tr>
          ))}
        </tbody>
        {/* On screen the result is above the table (GstResult); exports read it from here. */}
        <tfoot hidden>
          <tr>
            <td colSpan={2}>
              <ResultBadge box15={boxes.box15} />
            </td>
            <td className={ui.num}>
              <Money value={boxes.box15.replace(/^-/, "")} />
            </td>
          </tr>
        </tfoot>
      </table>
      <p className={ui.muted}>
        GST on transactions is the GST on each counted line, shown for information only; its difference from Box 8
        and Box 12 is rounding.{" "}
        <Button variant="secondary" size="small" onClick={() => onSelect("left_out")}>
          Show lines left out
        </Button>
      </p>
    </div>
  );
}
