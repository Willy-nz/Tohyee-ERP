import { IllustratedIcon, type IllustratedIconName } from "./illustrated-icon";
import styles from "./farm-workspace.module.css";

type Row = { key: string; title: string; detail: string; icon: IllustratedIconName };
const PREVIEW = 4;

/** Upcoming jobs are already in a disclosure, so only limit lists that supply a continuation label. */
export function TodayRows({ label, rows, more }: { label: string; rows: Row[]; more?: string }) {
  const shown = more ? PREVIEW : rows.length;
  function list(entries: Row[]) {
    return (
      <ul className={styles.agenda} aria-label={label}>
        {entries.map(row => (
          <li key={row.key}>
            <IllustratedIcon name={row.icon} size={28} />
            <div>
              <strong>{row.title}</strong>
              <div className={styles.when}>{row.detail}</div>
            </div>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <>
      {list(rows.slice(0, shown))}
      {rows.length > shown ? (
        <details className={styles.moreRows}>
          <summary>{rows.length - shown} more {more}</summary>
          {list(rows.slice(shown))}
        </details>
      ) : null}
    </>
  );
}
