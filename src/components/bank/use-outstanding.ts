"use client";

import { useEffect, useState } from "react";
import { collectPages } from "@/lib/bank/review";
import type { BillSummary } from "@/lib/bills/service";
import type { InvoiceSummary } from "@/lib/invoices/service";
import { api, errorMessage } from "@/lib/client/api";

type Document = { id: string; number: string; date: string; amountDue: string };
export function useOutstanding(organisationId: string, contactId: string, moneyIn: boolean, currency: string | undefined) {
  const key = JSON.stringify([organisationId,contactId,moneyIn,currency]);
  const [state,setState] = useState<{key:string; documents:Document[]; error:string|null} | null>(null);
  useEffect(() => {
    if (!contactId) return;
    let active = true;
    collectPages<Document>(async beforeId => {
      if (!active) return { rows: [], nextBeforeId: null };
      const query = { organisationId, contactId, awaitingPayment: "true", currencyCode: currency, limit: 200, beforeId };
      if (moneyIn) {
        const page = await api<{ invoices:InvoiceSummary[]; nextBeforeId:string|null }>("/api/invoices",{query});
        return {nextBeforeId:page.nextBeforeId, rows:page.invoices.filter(x=>x.currencyCode===currency)
          .map(x=>({id:x.id,number:x.invoiceNumber ?? "Invoice",date:x.invoiceDate,amountDue:x.amountDue ?? "0"}))};
      }
      const page = await api<{ bills:BillSummary[]; nextBeforeId:string|null }>("/api/bills",{query});
      return {nextBeforeId:page.nextBeforeId, rows:page.bills.filter(x=>x.currencyCode===currency)
        .map(x=>({id:x.id,number:x.supplierInvoiceNumber ?? "Bill",date:x.billDate,amountDue:x.amountDue ?? "0"}))};
    }).then(documents=>{ if(active) setState({key,documents,error:null}); },
      error=>{ if(active) setState({key,documents:[],error:errorMessage(error)}); });
    return () => { active=false; };
  },[key, organisationId,contactId,moneyIn,currency]);
  const current = contactId && state?.key===key ? state : null;
  return {documents:current?.documents ?? [],loading:Boolean(contactId && !current),loadError:current?.error};
}
