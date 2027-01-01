import type { AdsSummary } from "@/lib/marketing/working-rules";
import { moneyIn, whole } from "./shared";
import styles from "./reviews.module.css";

/** This week's ads against the week before, in one line of words (MKT45). */
export function AdsWeek({ ads }: { ads: AdsSummary[] }) {
  return ads.map(({ currency, judgedOn, now, before, line }) => {
    const figures: Array<[string, string, string | null]> = [
      ["Spent", moneyIn(now.spent, currency), before && moneyIn(before.spent, "")],
      [judgedOn === "result" ? "Results" : "Clicks", whole(Number(now.got)), before && whole(Number(before.got))],
      ["Cost each", now.each ? moneyIn(now.each, currency) : "–", before && (before.each ? moneyIn(before.each, "") : "–")],
    ];
    return (
      <section key={currency} aria-label={`The last 7 days${currency ? `, ${currency}` : ""}`}>
        <p><strong>Last 7 days.</strong> {line}</p>
        <dl className={styles.week}>
          {figures.map(([words, value, was]) => <div key={words}><dt>{words}</dt><dd>{value}{was ? <><br /><small>Week before {was}</small></> : null}</dd></div>)}
        </dl>
      </section>
    );
  });
}
