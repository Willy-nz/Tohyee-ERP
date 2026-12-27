"use client";

import { useState } from "react";
import { Button,Card,ui } from "@/components/ui";
import { DividendsCard } from "@/components/income-tax/dividends";
import { RentalForm,RentalsCard } from "@/components/income-tax/rentals";
import type { Supported } from "@/components/income-tax/shared";

/** Dividends and residential rentals: two small buttons until the organisation has any (ITX78, ITX83). */
export function TaxExtras({ organisationId, report, onSaved }: { organisationId: string; report: Supported; onSaved: () => void }) {
  const [adding, setAdding] = useState<"dividend" | "rental" | null>(null);
  const hasDividends = report.dividends.length > 0;
  const hasRentals = report.rentalProperties.some((property) => property.firstIncomeYear <= report.incomeYear);
  const done = () => {
    setAdding(null);
    onSaved();
  };
  return (
    <>
      {hasDividends || adding === "dividend" ? <DividendsCard organisationId={organisationId} report={report} onSaved={onSaved} onClose={() => setAdding(null)} /> : null}
      {hasRentals ? <RentalsCard organisationId={organisationId} report={report} onSaved={onSaved} /> : null}
      {!hasRentals && adding === "rental" ? (
        <Card title="Add a rental property">
          <RentalForm organisationId={organisationId} report={report} property={null} onDone={done} onCancel={() => setAdding(null)} />
        </Card>
      ) : null}
      <div className={ui.actions}>
        {hasDividends || adding === "dividend" ? null : (
          <Button size="small" variant="secondary" onClick={() => setAdding("dividend")}>
            Add a dividend
          </Button>
        )}
        {hasRentals || adding === "rental" ? null : (
          <Button size="small" variant="secondary" onClick={() => setAdding("rental")}>
            Add a rental property
          </Button>
        )}
      </div>
    </>
  );
}
