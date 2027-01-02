import { writeAuditEvent } from "@/lib/audit";
import { parseOptionalIsoDate, todayIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { bankWords, type BankPayment, EVERY, type Every, findSubscriptions, type FoundSubscription, nextRenewal, renewsSoon, type SubscriptionVerdict, subscriptionTotals, VERDICTS } from "@/lib/marketing/hub-rules";
import { shiftDays } from "@/lib/marketing/plan";
import { parseDecimalInput } from "@/lib/money/decimal";
import { accountingEnabled } from "@/lib/organisations/accounting-switch";
import { requireMarketing } from "@/lib/organisations/marketing-switch";
import { optionalString, requireBoolean, requireId, requireOneOf, requireString } from "@/lib/validation";

/** What's paid for again and again (MKT34). A list to look at: nothing here pays or cancels anything. */

export type Subscription = {
  id: string;
  name: string;
  amount: string;
  currencyCode: string;
  every: Every;
  /** The next day it renews, worked out from the day given. */
  renewsOn: string | null;
  /** Days until then, when it's soon enough to mention. */
  soon: number | null;
  verdict: SubscriptionVerdict;
  endedOn: string | null;
  note: string;
  version: number;
};
export type Subscriptions = { subscriptions: Subscription[]; totals: ReturnType<typeof subscriptionTotals>; today: string };

const SELECT = `select id::text, name, amount::text, currency_code as "currencyCode", every, renews_on::text as "renewsOn", verdict, ended_on::text as "endedOn", note, version from marketing_subscriptions`;
/** How far back the bank is read: three yearly payments and a bit. */
const DAYS_BACK = 1200;

/** "Anthropic (Claude)" is the bank's "ANTHROPIC* CLAUDE SUB": one that's listed isn't suggested again. */
const firstWord = (name: string) => bankWords(name).match(/[\p{L}\p{N}]+/u)?.[0] ?? "";

const toView = (row: Omit<Subscription, "soon">, today: string): Subscription => {
  const renewsOn = row.endedOn ? null : nextRenewal(row.renewsOn, row.every, today);
  return { ...row, renewsOn, soon: renewsSoon(renewsOn, row.every, today) };
};

export async function listSubscriptions(tx: OrgTx, today = todayIsoDate()): Promise<Subscriptions> {
  await requireMarketing(tx);
  const subscriptions = (await tx.query<Omit<Subscription, "soon">>(`${SELECT} order by ended_on is not null, lower(name), marketing_subscriptions.id`)).rows.map((row) => toView(row, today));
  return { subscriptions, totals: subscriptionTotals(subscriptions.filter((one) => !one.endedOn)), today };
}

async function getSubscription(tx: OrgTx, idInput: unknown): Promise<Subscription> {
  await requireMarketing(tx);
  const row = (await tx.query<Omit<Subscription, "soon">>(`${SELECT} where id = $1`, [requireId(idInput, "subscriptionId")])).rows[0];
  if (!row) throw new NotFoundError("That subscription wasn't found.");
  return { ...row, soon: null };
}

/** Adds one (no id) or changes what's sent. */
export async function saveSubscription(tx: OrgTx, idInput: unknown, input: Record<string, unknown>): Promise<Subscription> {
  await requireMarketing(tx);
  await tx.query("lock table marketing_subscriptions in share row exclusive mode");
  const now = idInput === null ? null : await getSubscription(tx, idInput);
  if (now && input.version !== undefined && input.version !== now.version) throw new ConflictError("Someone changed this since you opened it. Open it again to see their changes.");
  const name = now && input.name === undefined ? now.name : requireString(input.name, "The name", { maxLength: 120 });
  const amount = now && input.amount === undefined ? now.amount : parseDecimalInput(input.amount, "The amount", { maxScale: 2 });
  if (amount.split(".")[0].length > 12) throw new ValidationError("The amount is too big.");
  const currency = now && input.currencyCode === undefined ? now.currencyCode : requireString(input.currencyCode ?? tx.baseCurrency, "The currency", { maxLength: 3, pattern: /^[A-Z]{3}$/, patternHint: "The currency is three letters, like NZD." });
  const every = now && input.every === undefined ? now.every : requireOneOf(input.every, "every", EVERY);
  const renewsOn = now && input.renewsOn === undefined ? now.renewsOn : parseOptionalIsoDate(input.renewsOn, "The day it renews");
  const verdict = input.verdict === undefined ? (now?.verdict ?? "keep") : requireOneOf(input.verdict, "verdict", VERDICTS);
  const note = input.note === undefined ? (now?.note ?? "") : (optionalString(input.note, "The note", { maxLength: 500 }) ?? "");
  const endedOn = input.ended === undefined ? (now?.endedOn ?? null) : requireBoolean(input.ended, "ended") ? (now?.endedOn ?? todayIsoDate()) : null;
  if (!now && (await tx.query("select 1 from marketing_subscriptions where lower(name) = lower($1) and ended_on is null", [name])).rowCount) throw new ConflictError(`${name} is already here.`);
  const values = [name, amount, currency, every, renewsOn, verdict, note, endedOn];
  const saved = now
    ? await tx.query<{ id: string }>("update marketing_subscriptions set name = $1, amount = $2, currency_code = $3, every = $4, renews_on = $5, verdict = $6, note = $7, ended_on = $8, version = version + 1, updated_at = now() where id = $9 returning id::text", [...values, now.id])
    : await tx.query<{ id: string }>("insert into marketing_subscriptions (name, amount, currency_code, every, renews_on, verdict, note, ended_on, bank_words, created_by_email) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) returning id::text", [
        ...values,
        input.bankWords ? bankWords(requireString(input.bankWords, "bankWords")) || null : null,
        tx.actor.email,
      ]);
  await writeAuditEvent(tx, { eventType: now ? "marketing.subscription_changed" : "marketing.subscription_added", entityType: "marketing_subscription", entityId: saved.rows[0].id, details: { name, amount, currency, every, renewsOn, verdict, endedOn } });
  return toView(await getSubscription(tx, saved.rows[0].id), todayIsoDate());
}

export async function removeSubscription(tx: OrgTx, idInput: unknown): Promise<void> {
  const one = await getSubscription(tx, idInput);
  await tx.query("delete from marketing_subscriptions where id = $1", [one.id]);
  await writeAuditEvent(tx, { eventType: "marketing.subscription_removed", entityType: "marketing_subscription", entityId: one.id, details: { name: one.name } });
}

/**
 * Payments out of the bank that look like subscriptions and aren't listed or
 * said no to yet. A payment the books have as anything but an overhead (stock,
 * a loan, the owner's own spending) isn't one.
 */
const OVERHEAD = `(l.status = 'unreconciled' or exists (
          select 1 from bank_reconciliations r join bank_reconciliation_items i on i.reconciliation_id = r.id and i.active
            join ledger_journal_lines bank on bank.id = i.journal_line_id join ledger_journal_lines other on other.journal_id = bank.journal_id
            join accounts cost on cost.id = other.account_id
           where r.statement_line_id = l.id and r.status = 'active' and cost.account_type = 'expense'))`;

export async function suggestSubscriptions(tx: OrgTx, today = todayIsoDate()): Promise<FoundSubscription[]> {
  await requireMarketing(tx);
  if (!(await accountingEnabled(tx))) return [];
  const payments = (
    await tx.query<BankPayment>(
      `select coalesce(nullif(trim(l.payee), ''), l.description) as payee, l.line_date::text as date, (-l.amount)::text as amount, coalesce(l.currency_code, a.currency_code, $2) as "currencyCode"
         from bank_statement_lines l join accounts a on a.id = l.account_id
        where l.amount < 0 and l.status in ('unreconciled', 'reconciled') and l.line_date between $1 and $3 and ${OVERHEAD} order by l.line_date, l.id`,
      [shiftDays(today, -DAYS_BACK), tx.baseCurrency, today],
    )
  ).rows;
  const known = (await tx.query<{ words: string }>("select bank_words as words from marketing_subscriptions where bank_words is not null union select bank_words from marketing_not_subscriptions")).rows.map((row) => row.words);
  const names = (await tx.query<{ name: string }>("select name from marketing_subscriptions")).rows.map((row) => firstWord(row.name)).filter((word) => word.length > 2);
  return findSubscriptions(payments, today, (words) => known.includes(words) || names.some((name) => words.includes(name)));
}

/** "Not one": that payee isn't suggested again. */
export async function notSubscription(tx: OrgTx, input: unknown): Promise<void> {
  await requireMarketing(tx);
  const words = bankWords(requireString(input, "bankWords"));
  if (!words) throw new ValidationError("bankWords is required.");
  await tx.query("insert into marketing_not_subscriptions (bank_words) values ($1) on conflict do nothing", [words]);
  await writeAuditEvent(tx, { eventType: "marketing.not_a_subscription", entityType: "organisation", entityId: tx.organisationId, details: { bankWords: words } });
}
