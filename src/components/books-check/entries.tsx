"use client";

import Link from "next/link";
import { Fragment } from "react";
import { CheckList, type CheckPage } from "@/components/books-check/check-list";
import { formatDate, formatMoney } from "@/lib/format";
import type { EntryPage, EntrySet, EntryToCheck } from "@/lib/ledger/books-check-entries";
import type { MatchPage } from "@/lib/ledger/books-check-matches";
import styles from "./books-check.module.css";

type ListProps = { organisationId: string; asAt: string; onChanged: () => void };

/** What the AI posted, or journals by the AI and by people (BC1-BC5, BC10). */
export function EntriesToCheck({ set, ...props }: ListProps & { set: EntrySet }) {
  return (
    <CheckList<EntryPage>
      {...props}
      path="/api/ledger/books-check/entries"
      query={{ set }}
      headings={[{ label: "Date" }, { label: set === "journals" ? "Journal" : "Entry" }, { label: set === "journals" ? "Accounts" : "Coded to" }, { label: "Amount", numeric: true }]}
      toPage={(data) => entryRows(data, set)}
      actions={{ check: "check_entries", uncheck: "uncheck_entries" }}
    />
  );
}

function entryRows(data: EntryPage, set: EntrySet): CheckPage {
  return {
    ...data,
    rows: data.entries.map((entry) => {
      const name = `${entry.source.kindLabel} ${entry.source.number}`.trim();
      const accounts = set === "journals" ? [...new Set(entry.lines.map((line) => `${line.accountCode} ${line.accountName}`))] : entry.codedTo;
      return {
        id: entry.journalId,
        name,
        reasons: entry.reasons,
        check: entry.check,
        detail: <Lines entry={entry} />,
        cells: [
          { content: formatDate(entry.postingDate) },
          { content: (
            <>
              <Link href={entry.source.href}>{name}</Link>
              {set === "journals"
                ? <span className={styles.sub}>{[entry.description, entry.via ? "by AI" : entry.postedByEmail].filter(Boolean).join(" · ")}</span>
                : entry.source.contactName ? <span className={styles.sub}>{entry.source.contactName}</span> : null}
            </>
          ) },
          { content: accounts.length > 4 ? `${accounts.slice(0, 3).join(", ")} and ${accounts.length - 3} more` : accounts.join(", ") },
          { content: formatMoney(entry.total), numeric: true },
        ],
      };
    }),
  };
}

function Lines({ entry }: { entry: EntryToCheck }) {
  return (
    <div className={styles.stack}>
      <div className={styles.lines}>
        <span className={styles.lineHead}>Account</span><span className={styles.lineHead}>Debit</span><span className={styles.lineHead}>Credit</span>
        {entry.lines.map((line, index) => (
          <Fragment key={index}>
            <span>{line.accountCode} {line.accountName}{line.description ? <span className={styles.sub}>{line.description}</span> : null}</span>
            <span>{line.debit === "0.00" ? "" : formatMoney(line.debit)}</span>
            <span>{line.credit === "0.00" ? "" : formatMoney(line.credit)}</span>
          </Fragment>
        ))}
      </div>
      <span className={styles.sub}>{entry.via ? `Posted through ${entry.via}` : `Posted by ${entry.postedByEmail ?? "Tohyee"}`}</span>
    </div>
  );
}

/** Bank lines the AI matched, beside what it matched them to (BC11). */
export function MatchesToCheck(props: ListProps) {
  return (
    <CheckList<MatchPage>
      {...props}
      path="/api/ledger/books-check/matches"
      headings={[{ label: "Bank date" }, { label: "Bank line" }, { label: "Matched to" }, { label: "Amount", numeric: true }]}
      toPage={matchRows}
      actions={{ check: "check_matches", uncheck: "uncheck_matches" }}
    />
  );
}

function matchRows(data: MatchPage): CheckPage {
  return {
    ...data,
    rows: data.matches.map((match) => ({
      id: match.reconciliationId,
      name: `${match.bankText} ${match.amount}`,
      reasons: match.reasons,
      check: match.check,
      cells: [
        { content: formatDate(match.lineDate) },
        { content: <>{match.bankText}<span className={styles.sub}><Link href={`/operations/bank-accounts/${match.accountId}?tab=lines`}>{match.accountName}</Link></span></> },
        { content: match.matched.map((entry, index) => (
          <div key={index}>
            <Link href={entry.source.href}>{`${entry.source.kindLabel} ${entry.source.number}`.trim()}</Link>
            <span className={styles.sub}>{[entry.source.contactName, formatDate(entry.date), match.matched.length > 1 ? formatMoney(entry.amount) : null].filter(Boolean).join(" · ")}</span>
          </div>
        )) },
        { content: formatMoney(match.amount), numeric: true },
      ],
    })),
  };
}
