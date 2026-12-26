"use client";

import { AmountInput } from "@/components/amount-input";
import { DateInput } from "@/components/date-input";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { AccountSelect, Money, useAccounts } from "@/components/books";
import { useApiData } from "@/components/hooks";
import { Badge, Button, Card, Empty, Field, Notice, ui } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import type { Account } from "@/lib/accounts/service";
import type { SupplierPayment } from "@/lib/bills/payments";
import type { Bill } from "@/lib/bills/service";
import { api, errorMessage, newIdempotencyKey } from "@/lib/client/api";
import { formatDate, formatMoney, todayInBrowser } from "@/lib/format";
import { convertAtRate, isRateText } from "@/lib/money/fx";
import { ExchangeRateField, effectiveRate, useLastRate } from "@/components/fx";
import { useConfirm } from "@/components/confirm-dialog";

type PaymentResult = { payment: SupplierPayment; bill: Bill };

function journalHref(journalId: string): string {
  return `/operations/ledger-journals?journal=${journalId}`;
}

/**
 * Payments are made from active bank accounts in the base currency (example
 * SP8), or for a foreign-currency bill also from one in its currency (MC10).
 */
function paymentAccountFilter(currencyCode: string | null) {
  return (account: Account): boolean =>
    (account.accountType === "bank" || account.accountType === "credit_card") &&
    (account.currencyCode === null || (currencyCode !== null && account.currencyCode === currencyCode));
}

function RecordPaymentForm({
  organisationId,
  bill,
  onRecorded,
}: {
  organisationId: string;
  bill: Bill;
  onRecorded: (result: PaymentResult) => void;
}) {
  const accounts = useAccounts(organisationId);
  // One key per payment, so a retry after a dropped connection returns the
  // payment instead of recording it twice.
  const [key, setKey] = useState(() => newIdempotencyKey("payment"));
  const [fields, setFields] = useState({ paymentDate: todayInBrowser(), amount: bill.amountDue ?? "", reference: "" });
  const [chosenAccount, setChosenAccount] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A foreign-currency bill is paid in its currency at the payment's own rate (MC10).
  const foreign = bill.exchangeRate !== null;
  const baseCurrency = useWorkspace().current?.baseCurrency ?? "NZD";
  const [typedRate, setTypedRate] = useState<string | null>(null);
  const suggestedRate = useLastRate(organisationId, bill.currencyCode, baseCurrency, fields.paymentDate);
  const rate = effectiveRate(typedRate, suggestedRate);
  const isPaymentAccount = paymentAccountFilter(foreign ? bill.currencyCode : null);

  const bankAccounts = (accounts.data?.accounts ?? []).filter((account) => account.isActive && isPaymentAccount(account));
  const defaultAccount = bankAccounts.find((account) => account.systemKey === "bank") ?? bankAccounts[0];
  const bankAccountCode = chosenAccount ?? defaultAccount?.code ?? "";

  function set<K extends keyof typeof fields>(name: K, value: string) {
    setFields((current) => ({ ...current, [name]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await api<PaymentResult>(`/api/bills/${bill.id}/payments`, {
        method: "POST",
        body: {
          organisationId,
          source: "ui",
          idempotencyKey: key,
          paymentDate: fields.paymentDate,
          amount: fields.amount,
          bankAccountCode,
          reference: fields.reference,
          ...(foreign && typedRate !== null ? { exchangeRate: typedRate } : {}),
        },
      });
      setKey(newIdempotencyKey("payment"));
      onRecorded(result);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  if (accounts.error) {
    return <Notice tone="error">{accounts.error}</Notice>;
  }
  if (accounts.data && bankAccounts.length === 0) {
    return (
      <Notice tone="warning">
        There&apos;s no active bank account in {bill.currencyCode} to pay from. Add one in{" "}
        <Link href="/operations/accounts">Accounts</Link>.
      </Notice>
    );
  }
  return (
    <form onSubmit={(event) => void submit(event)} style={{ display: "grid", gap: 12 }}>
      <h3 className={ui.cardTitle}>Record payment</h3>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className={ui.grid4}>
        <Field label="Payment date">
          <DateInput
            value={fields.paymentDate}
            min={bill.billDate}
            onChange={(event) => set("paymentDate", event.target.value)}
            required
          />
        </Field>
        <Field
          label={`Amount (${bill.currencyCode})`}
          hint={
            foreign
              ? `${bill.currencyCode} ${formatMoney(bill.amountDue)} is due (${baseCurrency} ${formatMoney(bill.amountDueBase)} at the bill's rate).`
              : `${formatMoney(bill.amountDue)} is due.`
          }
        >
          <AmountInput negative={false} value={fields.amount} onChange={(typed) => set("amount", typed)} required />
        </Field>
        {foreign ? (
          <ExchangeRateField currencyCode={bill.currencyCode} baseCurrency={baseCurrency} suggested={suggestedRate} value={typedRate} onChange={setTypedRate} />
        ) : null}
        <Field label="Bank account">
          <AccountSelect
            accounts={accounts.data?.accounts ?? []}
            value={bankAccountCode}
            onChange={setChosenAccount}
            filter={isPaymentAccount}
            placeholder={accounts.data ? "Choose a bank account" : "Loading accounts…"}
            required
          />
        </Field>
        <Field label="Reference">
          <input placeholder="Optional" value={fields.reference} onChange={(event) => set("reference", event.target.value)} maxLength={100} />
        </Field>
      </div>
      <div className={ui.actions}>
        <Button type="submit" disabled={busy || !accounts.data}>
          {busy ? "Recording…" : "Record payment"}
        </Button>
        <span className={ui.muted}>
          {foreign
            ? `${
                isRateText(rate) && /^\d+(\.\d+)?$/.test(fields.amount.trim())
                  ? `${bill.currencyCode} ${formatMoney(fields.amount)} at ${rate} is ${baseCurrency} ${formatMoney(convertAtRate(fields.amount.trim(), rate))}. `
                  : ""
              }Accounts payable is cleared at the bill's rate; the difference is a realised currency gain or loss.`
            : "Posts the payment on its date: debit accounts payable, credit the bank account."}
        </span>
      </div>
    </form>
  );
}

function VoidPaymentForm({
  organisationId,
  bill,
  payment,
  onCancel,
  onVoided,
}: {
  organisationId: string;
  bill: Bill;
  payment: SupplierPayment;
  onCancel: () => void;
  onVoided: (result: PaymentResult) => void;
}) {
  const confirm = useConfirm();
  const [key] = useState(() => newIdempotencyKey("payment-void"));
  const [voidDate, setVoidDate] = useState(() => {
    const today = todayInBrowser();
    return today < payment.paymentDate ? payment.paymentDate : today;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !(await confirm(
        `Void the payment of ${formatMoney(payment.amount)} made on ${formatDate(payment.paymentDate)}? This posts a reversal of its journal on ${formatDate(voidDate)}, so the amount is due again. It can't be undone.`,
      ))
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await api<PaymentResult>(`/api/bills/${bill.id}/payments/${payment.id}/void`, {
        method: "POST",
        body: { organisationId, source: "ui", idempotencyKey: key, voidDate },
      });
      onVoided(result);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} style={{ display: "grid", gap: 12 }}>
      <h3 className={ui.cardTitle}>
        Void the payment of {formatMoney(payment.amount)} from {formatDate(payment.paymentDate)}
      </h3>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className={ui.inlineForm}>
        <Field label="Void date" hint="Must be in an open period.">
          <DateInput
            value={voidDate}
            min={payment.paymentDate}
            onChange={(event) => setVoidDate(event.target.value)}
            required
          />
        </Field>
        <Button type="submit" variant="danger" disabled={busy || !voidDate}>
          {busy ? "Working…" : "Void payment"}
        </Button>
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/**
 * An approved or voided bill's payments. Bookkeepers can record a payment
 * while something is still due, and void a payment, which posts its reversal.
 */
export function BillPayments({
  organisationId,
  bill,
  onChanged,
}: {
  organisationId: string;
  bill: Bill;
  onChanged: (bill: Bill, message: string) => void;
}) {
  const { can } = useWorkspace();
  const list = useApiData<{ payments: SupplierPayment[] }>(`/api/bills/${encodeURIComponent(bill.id)}/payments`, {
    organisationId,
  });
  const [voiding, setVoiding] = useState<SupplierPayment | null>(null);
  const bookkeeper = can("bookkeeper");
  const canRecord = bookkeeper && bill.status === "approved" && bill.paidStatus !== "paid";
  const payments = list.data?.payments ?? [];

  return (
    <Card
      title="Payments"
      description={
        bill.status === "approved"
          ? `Paid ${formatMoney(bill.amountPaid)} of ${formatMoney(bill.total)}; ${formatMoney(bill.amountDue)} is due. A payment can't be edited: void it and record it again.`
          : "This bill was voided. Any payments against it were voided first."
      }
    >
      {list.error ? <Notice tone="error">{list.error}</Notice> : null}
      {!list.data && !list.error ? <p className={ui.muted}>Loading payments…</p> : null}
      {list.data && payments.length === 0 ? <Empty>No payments yet.</Empty> : null}
      {payments.length > 0 ? (
        <div className={ui.tableWrap}>
          <table className={ui.table}>
            <thead>
              <tr>
                <th>Date</th>
                <th>Bank account</th>
                <th>Reference</th>
                <th>Status</th>
                <th>Journal</th>
                <th className={ui.num}>Amount</th>
                {bookkeeper ? <th /> : null}
              </tr>
            </thead>
            <tbody>
              {payments.map((payment) => (
                <tr key={payment.id}>
                  <td>{formatDate(payment.paymentDate)}</td>
                  <td>
                    {payment.bankAccountCode} · {payment.bankAccountName}
                  </td>
                  <td className={ui.muted}>{payment.reference}</td>
                  <td>
                    {payment.status === "active" ? <Badge tone="green">Active</Badge> : <Badge tone="red">Voided</Badge>}
                  </td>
                  <td>
                    <Link href={journalHref(payment.journalId)}>#{payment.journalId}</Link>
                    {payment.voidJournalId ? (
                      <span className={ui.muted}>
                        {" "}
                        · reversed on {formatDate(payment.voidDate)} by{" "}
                        <Link href={journalHref(payment.voidJournalId)}>#{payment.voidJournalId}</Link>
                      </span>
                    ) : null}
                  </td>
                  <td className={ui.num}>
                    <Money value={payment.amount} />
                    {payment.batchId ? (
                      <div className={ui.muted}>
                        <Link href={`/operations/supplier-payments/${payment.batchId}`}>part of a payment for several bills</Link>
                      </div>
                    ) : null}
                  </td>
                  {bookkeeper ? (
                    <td>
                      {payment.status === "active" && payment.batchId ? (
                        <Link href={`/operations/supplier-payments/${payment.batchId}`}>Void the whole payment…</Link>
                      ) : payment.status === "active" ? (
                        <Button size="small" variant="secondary" onClick={() => setVoiding(payment)} disabled={voiding !== null}>
                          Void…
                        </Button>
                      ) : null}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {voiding ? (
        <VoidPaymentForm
          key={voiding.id}
          organisationId={organisationId}
          bill={bill}
          payment={voiding}
          onCancel={() => setVoiding(null)}
          onVoided={(result) => {
            setVoiding(null);
            list.reload();
            onChanged(
              result.bill,
              `Voided the payment of ${formatMoney(result.payment.amount)}. Its journal was reversed on ${formatDate(result.payment.voidDate)}; ${formatMoney(result.bill.amountDue)} is due.`,
            );
          }}
        />
      ) : null}
      {canRecord && !voiding ? (
        <RecordPaymentForm
          key={bill.amountDue}
          organisationId={organisationId}
          bill={bill}
          onRecorded={(result) => {
            list.reload();
            onChanged(
              result.bill,
              `Recorded a payment of ${formatMoney(result.payment.amount)} on ${formatDate(result.payment.paymentDate)} and posted it to the ledger; ${formatMoney(result.bill.amountDue)} is due.`,
            );
          }}
        />
      ) : null}
    </Card>
  );
}
