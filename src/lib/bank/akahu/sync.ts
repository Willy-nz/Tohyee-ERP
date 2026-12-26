import { ACCOUNTING_ON_SQL } from "@/lib/organisations/accounting-switch";
import { addStatementLines, lockStatementAccount } from "@/lib/bank/accounts";
import {
  AkahuError,
  akahuMoney,
  akahuProblem,
  listAkahuAccounts,
  listAkahuTransactions,
  refreshAkahuAccount,
  type AkahuTransaction,
} from "@/lib/bank/akahu/client";
import { akahuCredentialsForAccount, markAkahuTokenProblem } from "@/lib/bank/akahu/settings";
import { ValidationError } from "@/lib/errors";
import { makeLine, type ParsedStatementLine } from "@/lib/bank/formats/common";
import { writeAuditEvent } from "@/lib/audit";
import { businessTimeZone } from "@/lib/dates";
import { type Actor, withOrganisationTransaction } from "@/lib/db/org-transaction";
import { dec, toFixedString } from "@/lib/money/decimal";
import { listOrganisationsForJobs } from "@/lib/organisations/admin";
import { secretsAvailable } from "@/lib/secrets";
import type { OrganisationRecord } from "@/lib/organisations/registry";

/**
 * Bank feed syncs (examples BK15, BK16, BK29): read settled transactions from Akahu
 * for a linked account and add the new ones as statement lines. The network
 * calls happen between two short database transactions, never inside one.
 */
export const FEED_ACTOR: Actor = { userId: null, email: "bank-feed@tohyee" };

function nzDate(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: businessTimeZone(), year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(iso),
  );
}

function daysBefore(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() - days);
  return value.toISOString().slice(0, 10);
}

/**
 * How far before the newest feed line each sync reads again. A
 * bank can settle a transaction days later under its original date; lines
 * already here are skipped by Akahu's id, and deleted ones stay deleted.
 */
export const AKAHU_OVERLAP_DAYS = 30;

/** An Akahu transaction as a statement line (money out is negative on both sides). */
export function lineFromAkahu(transaction: AkahuTransaction): ParsedStatementLine {
  return makeLine({
    date: nzDate(transaction.date),
    amount: akahuMoney(transaction.amount, `Akahu's amount for transaction ${transaction._id}`),
    description: transaction.description,
    payee: transaction.merchant?.name ?? null,
    particulars: transaction.meta?.particulars ?? null,
    code: transaction.meta?.code ?? null,
    reference: transaction.meta?.reference ?? null,
    balance:
      typeof transaction.balance === "number" ? akahuMoney(transaction.balance, `Akahu's balance for transaction ${transaction._id}`) : null,
    externalId: `akahu:${transaction._id}`,
  });
}

/** A time Akahu gave, or null when it's missing, unreadable or still to come. */
function akahuTime(value: string | undefined): string | null {
  const at = value ? Date.parse(value) : Number.NaN;
  return Number.isFinite(at) && at <= Date.now() + 60_000 ? new Date(Math.min(at, Date.now())).toISOString() : null;
}

/** BK47: said on the account when Akahu can't reach the bank any more. */
const LOST_CONNECTION = "Akahu has lost its connection to this bank, so nothing new is coming in. Reconnect it at my.akahu.nz.";

export type SyncResult = { added: number; duplicates: number; possibleDuplicates: number; syncedAt: string };

/** Syncs one linked account. Failures are kept on the account and rethrown. */
export async function syncBankFeedAccount(
  organisation: OrganisationRecord,
  accountId: string,
  actor: Actor = FEED_ACTOR,
  options: { refresh?: boolean } = {},
): Promise<SyncResult> {
  let login: { connectionId: string; loginName: string } | null = null;
  let gone = false;
  let refreshedAt: string | null = null;
  try {
    const prepared = await withOrganisationTransaction(organisation, actor, async (tx) => {
      const link = await akahuCredentialsForAccount(tx, accountId);
      const last = await tx.query<{ last: string | null }>(
        `select max(b.line_date)::text as last from bank_statement_lines b join bank_statement_imports i on i.id = b.import_id
          where b.account_id = $1 and i.source = 'akahu' and b.status <> 'deleted'`,
        [accountId],
      );
      return { ...link, lastFeedDate: last.rows[0]?.last ?? null };
    });
    login = { connectionId: prepared.connectionId, loginName: prepared.loginName };
    if (options.refresh) await refreshAkahuAccount(prepared.credentials, prepared.akahuAccountId);
    // From AKAHU_OVERLAP_DAYS before the newest feed line, never before the start date. The extra two
    // days before that cover the gap between the New Zealand date and Akahu's UTC times.
    const overlap = prepared.lastFeedDate ? daysBefore(prepared.lastFeedDate, AKAHU_OVERLAP_DAYS) : null;
    const from = overlap && overlap > prepared.startDate ? overlap : prepared.startDate;
    const [transactions, accounts] = await Promise.all([
      listAkahuTransactions(prepared.credentials, prepared.akahuAccountId, `${daysBefore(from, 2)}T00:00:00.000Z`),
      listAkahuAccounts(prepared.credentials),
    ]);
    const lines = transactions.map(lineFromAkahu).filter((line) => line.date >= prepared.startDate);
    const akahuAccount = accounts.find((account) => account._id === prepared.akahuAccountId);
    if (!akahuAccount) {
      // BK34: the login can't see this account any more, so the feed stops until it's linked again.
      gone = true;
      throw new ValidationError(`This account isn't in ${prepared.loginName} any more. Link it again to carry on.`);
    }
    const current =
      typeof akahuAccount?.balance?.current === "number" ? dec(akahuMoney(akahuAccount.balance.current, "Akahu's account balance")) : null;
    // Akahu signs a credit card's current balance negative when money is owed ("The Account Model", read
    // 3 Nov 2026), as statement lines do, so it's kept as it comes; a card in credit stays positive.
    const balance = current === null ? null : toFixedString(current, 2);
    // BK47: Akahu answers with what it last had, even for an account whose bank connection is gone.
    const inactive = (akahuAccount.status ?? "").toUpperCase() === "INACTIVE";
    refreshedAt = akahuTime(akahuAccount.refreshed?.transactions) ?? akahuTime(akahuAccount.refreshed?.balance);
    const balanceAt = akahuTime(akahuAccount.refreshed?.balance);
    const result = await withOrganisationTransaction(organisation, actor, async (tx) => {
      await lockStatementAccount(tx, accountId, "feed");
      const counts = await addStatementLines(tx, accountId, null, lines, { dryRun: true });
      if (counts.added > 0) {
        const inserted = await tx.query<{ id: string }>(
          `insert into bank_statement_imports (command_source, idempotency_key, request_hash, account_id, source, file_format,
                                               line_count, duplicate_count, possible_duplicate_count, created_by_email)
           values ('akahu', $1, 'feed', $2, 'akahu', 'akahu', $3, $4, $5, $6) returning id`,
          [`${accountId}:${Date.now()}:${Math.random().toString(36).slice(2)}`, accountId, counts.added, counts.duplicates, counts.possibleDuplicates, actor.email],
        );
        await addStatementLines(tx, accountId, inserted.rows[0].id, lines);
        await writeAuditEvent(tx, {
          eventType: "bank_feed.synced",
          entityType: "bank_statement_import",
          entityId: inserted.rows[0].id,
          details: { accountId, added: counts.added, duplicates: counts.duplicates },
        });
      }
      // Akahu answered with these tokens, so they work.
      await tx.query("update akahu_connections set tokens_checked_at = now() where id = $1 and status = 'active'", [prepared.connectionId]);
      if (inactive) return { ...counts, syncedAt: "" };
      const synced = await tx.query<{ at: string }>(
        `update bank_account_settings
            set last_synced_at = now(), last_sync_status = 'ok', last_sync_error = null, last_sync_ok_at = now(), last_sync_added = $3,
                statement_balance = coalesce($2::numeric, statement_balance),
                statement_balance_at = case when $2::numeric is null then statement_balance_at else coalesce($4::timestamptz, now()) end,
                feed_refreshed_at = $5, updated_at = now()
          where account_id = $1
          returning last_synced_at as at`,
        [accountId, balance, counts.added, balanceAt, refreshedAt],
      );
      return { ...counts, syncedAt: synced.rows[0].at };
    });
    if (inactive) throw new ValidationError(result.added > 0 ? `${LOST_CONNECTION} The last ${result.added === 1 ? "line" : `${result.added} lines`} Akahu had ${result.added === 1 ? "was" : "were"} added.` : LOST_CONNECTION);
    return result;
  } catch (error) {
    let problem = akahuProblem(error);
    // Only a 401 means the tokens are wrong or revoked; a 403 is a permission problem.
    const refused = error instanceof AkahuError && error.status === 401;
    try {
      await withOrganisationTransaction(organisation, actor, async (tx) => {
        // BK33: refused tokens are the login's problem, shown on its accounts and its row. Nothing is retried with another login's.
        if (refused && login) problem = new ValidationError(`${await markAkahuTokenProblem(tx, login.connectionId)} ${problem.message}`);
        await tx.query(
          `update bank_account_settings set last_synced_at = now(), last_sync_status = 'failed', last_sync_error = $2,
                  feed_active = feed_active and not $3, feed_refreshed_at = coalesce($4, feed_refreshed_at), updated_at = now()
            where account_id = $1`,
          [accountId, problem.message.slice(0, 500), gone, refreshedAt],
        );
      });
    } catch {
      // The failure itself is what matters; it's rethrown below.
    }
    throw problem;
  }
}

let running = false;

/**
 * Syncs every linked account on the server that's due (not synced within its
 * organisation's "sync every" hours), one at a time. Organisations without
 * Akahu tokens have no active feeds that can sync, and are skipped.
 */
export async function syncDueBankFeeds(): Promise<{ synced: number; failed: number }> {
  if (running || !secretsAvailable()) return { synced: 0, failed: 0 };
  running = true;
  let synced = 0;
  let failed = 0;
  try {
    for (const organisation of await listOrganisationsForJobs()) {
      if (!organisation.isActive || organisation.provisioningStatus !== "ready" || organisation.migrationStatus !== "current") continue;
      let due: string[] = [];
      try {
        due = await withOrganisationTransaction(organisation, FEED_ACTOR, async (tx) =>
          (
            await tx.query<{ account_id: string }>(
              `select s.account_id
                 from bank_account_settings s
                 join akahu_connections c on c.id = s.akahu_connection_id and c.status = 'active' and c.token_problem is null
                where s.feed_active and ${ACCOUNTING_ON_SQL}
                  and (s.last_synced_at is null or s.last_synced_at < now() - make_interval(hours => c.sync_every_hours))
                order by s.last_synced_at nulls first`,
            )
          ).rows.map((row) => row.account_id),
        );
      } catch {
        continue;
      }
      for (const accountId of due) {
        try {
          await syncBankFeedAccount(organisation, accountId);
          synced += 1;
        } catch (error) {
          failed += 1;
          console.warn(`[tohyee] Bank feed sync failed for ${organisation.id} account ${accountId}: ${error instanceof Error ? error.message : error}`);
        }
      }
    }
    return { synced, failed };
  } finally {
    running = false;
  }
}

let timer: NodeJS.Timeout | null = null;

/** Checks for due bank feeds every 15 minutes while the server runs. */
export function startBankFeedScheduler(): void {
  if (timer) return;
  const tick = () => {
    syncDueBankFeeds().catch((error) => console.warn("[tohyee] Bank feed scheduler:", error));
  };
  timer = setInterval(tick, 15 * 60 * 1000);
  timer.unref?.();
  setTimeout(tick, 60 * 1000).unref?.();
}
