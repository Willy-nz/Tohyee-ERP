import { add, dec, type Decimal, isZero, mul, neg, sub, toFixedString, toPlainString, ZERO_DECIMAL } from "@/lib/money/decimal";
import type { RateKind } from "@/lib/consolidation/types";

const money = (value: Decimal) => toFixedString(value, 2);
const sum = (values: string[]) => values.reduce((total, value) => add(total, dec(value)), ZERO_DECIMAL);

type Source = { local: string; group: string; rate: string; kind: RateKind; period: string };
export type Evidence = Source & {
  from: string; to: string; label: string; groupKey: string; basis: "accounts" | "contacts";
};
export type AdjustmentEffect = { id: string; date: string; organisationId: string; accountCode: string; effect: string };

// CO17. Never read a marked source's amount from its destination, which may
// contain third-party activity or a second intercompany account.
export function sourceAmounts(
  days: { accountId: string; date: string; debit: Decimal; credit: Decimal }[],
  marked: Map<string, string>,
  kindOf: (accountId: string) => RateKind | null,
  rateFor: (period: string, kind: RateKind) => Decimal | null,
  from: string | null,
  to: string,
  destination: (id: string) => string = (id) => id,
): (Source & { accountId: string })[] {
  const buckets = new Map<string, { accountId: string; period: string; kind: RateKind; amount: Decimal }>();
  for (const row of days) {
    if (!marked.has(row.accountId) || (from && row.date < from) || row.date > to) continue;
    const kind = kindOf(row.accountId);
    if (!kind) continue;
    const period = kind === "current" ? to : row.date.slice(0, 7) + "-01";
    const key = JSON.stringify([row.accountId, period]);
    const bucket = buckets.get(key) ?? { accountId: row.accountId, period, kind, amount: ZERO_DECIMAL };
    bucket.amount = add(bucket.amount, sub(row.debit, row.credit));
    buckets.set(key, bucket);
  }
  const result: (Source & { accountId: string })[] = [];
  const running = new Map<string, Decimal>();
  for (const key of [...buckets.keys()].sort()) {
    const { accountId, period, kind, amount } = buckets.get(key)!;
    if (isZero(amount)) continue;
    const rate = rateFor(period, kind);
    if (rate === null) continue; // The report's missing-rate check refuses the run.
    // Allocate cents by stable source order so the marked subtotal rounds
    // once per mapped line and rate, as it does in the report.
    const line = JSON.stringify([destination(accountId), period, kind]);
    const before = running.get(line) ?? ZERO_DECIMAL;
    const after = add(before, mul(amount, rate));
    running.set(line, after);
    const group = money(sub(dec(money(after)), dec(money(before))));
    result.push({ accountId, period, kind, local: money(amount), rate: toPlainString(rate), group });
  }
  return result;
}

export function pairSchedule(items: Evidence[]) {
  const pairs = new Map<string, Evidence[]>();
  for (const item of items) {
    const key = JSON.stringify([[item.from, item.to].sort(), item.basis]);
    if (!pairs.has(key)) pairs.set(key, []);
    pairs.get(key)!.push(item);
  }
  return [...pairs.keys()].sort().map((key) => {
    const sources = pairs.get(key)!;
    const [left, right] = [sources[0].from, sources[0].to].sort();
    const side = (id: string) => sum(sources.filter((s) => s.from === id).map((s) => s.group));
    const a = side(left);
    const b = side(right);
    const difference = add(a, b);
    const status = isZero(difference) ? "agrees" : isZero(a) || isZero(b) ? "one_sided" : "difference";
    return { left, right, basis: sources[0].basis, leftAmount: money(a), rightAmount: money(b), difference: money(difference), status, sources };
  });
}

export function profitBridge(amounts: Record<string, string>, pairs: ReturnType<typeof pairSchedule>, entries: AdjustmentEffect[], consolidated: string, differenceLine: string) {
  const combined = sum(Object.values(amounts));
  const automatic = sum(pairs.map((pair) => pair.difference));
  const restored = neg(dec(differenceLine));
  const adjustments = sum(entries.map((entry) => entry.effect));
  const expected = add(add(combined, adjustments), add(automatic, restored));
  return { amounts, combined: money(combined), automatic: money(automatic), restored: money(restored), adjustments: money(adjustments),
    entries, consolidated, unexplained: money(sub(dec(consolidated), expected)) };
}

export type Workpaper = { pairs: ReturnType<typeof pairSchedule>; profit?: ReturnType<typeof profitBridge> };
