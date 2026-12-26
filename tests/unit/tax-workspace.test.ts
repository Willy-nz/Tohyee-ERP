import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { IncomeTaxView, taxViewOf } from "@/components/income-tax";
import { actualsOnly, dependsOnForecast, forecastIncomplete, nextDue, overdueInstalments, taxTasks } from "@/lib/tax/income/workspace";
import type { DueDate } from "@/lib/tax/income/service";

/** The income tax workspace, with made-up figures. */
const state = vi.hoisted(() => ({ path: "/operations/income-tax", report: {} as Record<string, unknown>, error: null as string | null }));
vi.mock("next/link", () => ({ default: "a" }));
vi.mock("next/navigation", () => ({ usePathname: () => state.path, useSearchParams: () => new URLSearchParams("incomeYear=2027"), useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/hooks", () => ({ useApiData: () => ({ data: state.error ? null : { report: state.report }, error: state.error, reload: vi.fn() }) }));
vi.mock("@/components/modules", () => ({ useModules: () => ({ gst: true }) }));
const render = () => renderToStaticMarkup(createElement(IncomeTaxView, { organisationId: "demo" }));

const due = (key: string, dueDate: string, amount: string | null, estimate = true): DueDate => ({ key, label: key, dueDate, onTimeBy: { date: dueDate, holidaysChecked: true }, amount, estimate });

function emptyYear(): Record<string, unknown> {
  return {
    supported: true, incomeYear: 2027, years: [2026, 2027], endMonth: 3,
    accounts: [], adjustments: [], taxAssets: [], budgetName: null, payments: [], filedCopies: [], dividends: [], rentalProperties: [], rental: null, provenCredits: null,
    typed: { version: 0 }, settings: { version: 0, taxpayerType: "company" },
    lastYear: { incomeYear: 2026, rit: null, typed: false, filedOn: null },
    workpaper: { taxableIncome: "0.00", rit: "0.00" },
    endOfYear: { amount: "-1200.00", provisional: "1200.00", provisionalPaid: "1200.00" },
    interest: { soFar: { asAt: "2026-10-21" } },
    dueDates: [due("instalment-1", "2026-08-28", "1200.00", false), due("instalment-2", "2027-01-15", "1200.00", false), due("end-2027", "2028-02-07", "-1200.00")],
    notes: [], ir10: null, ir4: null, ir3: null, ica: null,
    actualsTo: "2026-09-30", budgetFrom: "2026-10-01", budgetEmpty: false, end: "2027-03-31",
    provisional: { kind: "unknown", notes: [] },
  };
}

/** ITX9a-ITX9c: a year with figures, one instalment past its date and unpaid, and nothing budgeted for the rest of the year. */
function unpaidYear(): Record<string, unknown> {
  const instalment = (number: number, dueDate: string, onTime: string, remaining: string) => ({ number, dueDate, onTimeBy: { date: onTime, holidaysChecked: true }, amount: "40056.72", remaining });
  return {
    ...emptyYear(),
    endMonth: 5, end: "2027-05-31",
    accounts: [{ code: "4010" }],
    workpaper: { taxableIncome: "154676.82", rit: "43309.28" },
    endOfYear: { amount: "-76860.87", provisional: "120170.15", provisionalPaid: "0.00" },
    interest: { soFar: { asAt: "2026-12-21" } },
    provisional: {
      kind: "schedule",
      total: "120170.15",
      notes: [],
      instalments: [instalment(1, "2026-10-28", "2026-10-28", "40056.72"), instalment(2, "2027-02-28", "2027-03-01", "80113.44"), instalment(3, "2027-06-28", "2027-06-28", "120170.15")],
    },
    dueDates: [due("instalment-1", "2026-10-28", "40056.72"), due("instalment-2", "2027-02-28", "40056.72"), due("instalment-3", "2027-06-28", "40056.71"), due("end-2027", "2028-02-07", "-76860.87")],
    actualsTo: "2026-11-30", budgetFrom: "2026-12-01", budgetEmpty: true,
  };
}

beforeEach(() => {
  state.path = "/operations/income-tax";
  state.error = null;
  state.report = emptyYear();
});

describe("which inputs are missing", () => {
  const base = { accounts: [], adjustments: [], taxAssets: [], typed: { version: 0 } } as unknown as Parameters<typeof forecastIncomplete>[0];
  it("is incomplete only with nothing to work from", () => {
    expect(forecastIncomplete(base)).toBe(true);
    expect(forecastIncomplete({ ...base, accounts: [{}] } as never)).toBe(false);
    expect(forecastIncomplete({ ...base, adjustments: [{}] } as never)).toBe(false);
    // The register lists assets in every year: only one with figures for this year is an input.
    expect(forecastIncomplete({ ...base, taxAssets: [{ year: null }] } as never)).toBe(true);
    expect(forecastIncomplete({ ...base, taxAssets: [{ year: { deduction: "100.00" } }] } as never)).toBe(false);
    expect(forecastIncomplete({ ...base, typed: { version: 2 } } as never)).toBe(false);
  });
  it("leaves instalments from last year's tax alone: only this year's end-of-year tax comes from the forecast", () => {
    expect(dependsOnForecast({ key: "end-2027" }, 2027)).toBe(true);
    expect(dependsOnForecast({ key: "end-2026" }, 2027)).toBe(false);
    expect(dependsOnForecast({ key: "instalment-1" }, 2027)).toBe(false);
  });
  it("finds the next payment on or after today, by its on-time date", () => {
    const dates = [due("a", "2026-10-18", "1.00"), due("b", "2027-01-15", "2.00")];
    expect(nextDue(dates, "2026-10-21")?.key).toBe("b");
    // Due on a Sunday, on time the Monday: still next on the Monday.
    expect(nextDue([{ ...due("c", "2026-10-18", "1.00"), onTimeBy: { date: "2026-10-21" } } as never], "2026-10-21")?.key).toBe("c");
    expect(nextDue(dates, "2027-02-01")).toBeNull();
  });
  it("lists tasks from the report's own figures", () => {
    const report = { ...emptyYear(), payments: [{ reversed: false, awaiting: "500.00" }, { reversed: false, awaiting: "0.00" }, { reversed: true, awaiting: "90.00" }], lastYear: { rit: "3000.00", typed: false } } as never;
    expect(taxTasks(report).map((task) => [task.key, task.view])).toEqual([["forecast", "forecast"], ["allocate", "payments"], ["last-year", "payments"]]);
    expect(taxTasks({ ...emptyYear(), accounts: [{}] } as never)).toEqual([]);
    // An ended year with nothing in it isn't "ready to check".
    expect(taxTasks({ ...emptyYear(), ir4: {} } as never).map((task) => task.key)).toEqual(["forecast"]);
    expect(taxTasks({ ...emptyYear(), accounts: [{}], ir4: {} } as never).map((task) => task.key)).toEqual(["returns"]);
  });
});

describe("income tax workspace", () => {
  it("says the forecast is incomplete instead of showing $0.00 tax or a refund", () => {
    const html = render();
    expect(html).toContain("Forecast incomplete");
    expect(html).not.toContain("Expected refund");
    expect(html).not.toContain('data-export-value="0.00"');
    expect(html).not.toContain('data-export-value="-1200.00"');
    // Instalments come from last year's tax, so they're still shown.
    expect(html).toContain('data-export-value="1200.00"');
    expect(html).not.toContain("Other adjustment");
    expect(html).toContain('href="/operations/income-tax/payments?incomeYear=2027"');
    expect(html).toMatch(/aria-current="page"[^>]*>Overview/);
  });
  it("shows a worked-out zero when there are inputs", () => {
    state.report = { ...emptyYear(), typed: { version: 1 }, endOfYear: { amount: "0.00", provisional: "0.00", provisionalPaid: "0.00" }, dueDates: [] };
    const html = render();
    expect(html).not.toContain("Forecast incomplete");
    expect(html).toContain('data-export-value="0.00"');
    expect(html).toContain("Nothing for this income year.");
  });
  it("shows a refund as a refund once there are inputs", () => {
    state.report = { ...emptyYear(), accounts: [{}] };
    expect(render()).toContain("Expected refund");
  });
  it("names the next payment due", () => {
    const html = render();
    expect(html).toContain("Next payment to IRD");
    expect(html).toContain("instalment-2");
  });
  it("puts forecast basis and notes on the Forecast page only", () => {
    state.path = "/operations/income-tax/forecast";
    state.report.notes = ["Actuals only until a budget is entered."];
    const html = render();
    expect(html).toContain("What the forecast is based on");
    expect(html).toContain("Actuals only until a budget is entered.");
    expect(html).not.toContain("Due dates");
    expect(html).toMatch(/aria-current="page"[^>]*>Forecast/);
  });
  it("keeps the year in every workspace link", () => {
    const html = render();
    for (const view of ["forecast", "calculation", "payments", "returns", "settings"]) expect(html).toContain(`href="/operations/income-tax/${view}?incomeYear=2027"`);
    expect(html).toContain('href="/operations/income-tax?incomeYear=2027"');
  });
  it("explains an incomplete forecast once: in Needs attention on Overview, in a notice on Forecast", () => {
    expect(render()).not.toContain("<strong>Forecast incomplete.</strong>");
    expect(render()).toContain("No income or expenses were found for this year");
    state.path = "/operations/income-tax/forecast";
    expect(render()).toContain("<strong>Forecast incomplete.</strong>");
  });
  it("links GST returns from Returns", () => {
    state.path = "/operations/income-tax/returns";
    const html = render();
    expect(html).toContain('href="/operations/gst-return"');
    expect(html).not.toContain("Forecast incomplete");
  });
  it("offers tax settings when the taxpayer isn't set up", () => {
    state.report = { supported: false, reason: "Choose a taxpayer type.", settings: { version: 0 }, incomeYear: 2027, years: [2027], endMonth: 3 };
    const html = render();
    expect(html).toContain("Choose a taxpayer type.");
    expect(html).toContain('href="/operations/income-tax/settings?incomeYear=2027"');
  });
  it("shows an error from the server, keeping the workspace's navigation", () => {
    state.error = "Something went wrong.";
    const html = render();
    expect(html).toContain("Something went wrong.");
    expect(html).toContain('aria-label="Income tax"');
  });
  it("reads the page from the address", () => {
    expect(taxViewOf("/operations/income-tax")).toBe("overview");
    expect(taxViewOf("/operations/income-tax/payments")).toBe("payments");
    expect(taxViewOf("/operations/income-tax/unknown")).toBe("overview");
  });
});

describe("ITX9a-ITX9c: unpaid instalments and part-year figures are said, not hidden", () => {
  it("ITX9b: an instalment past its on-time date with something still needed is overdue", () => {
    const report = unpaidYear() as never;
    expect(overdueInstalments(report, "2026-12-21")).toEqual([{ number: 1, dueDate: "2026-10-28", remaining: "40056.72" }]);
    // Still on time on the day itself, and on the next business day after a weekend date.
    expect(overdueInstalments(report, "2026-10-28")).toEqual([]);
    expect(overdueInstalments(report, "2027-03-01").map((entry) => entry.number)).toEqual([1]);
    expect(overdueInstalments(report, "2027-03-02").map((entry) => entry.number)).toEqual([1, 2]);
    // Paid up: nothing is overdue. No schedule: nothing is overdue.
    const paid = unpaidYear();
    (paid.provisional as { instalments: Array<{ remaining: string }> }).instalments[0].remaining = "0.00";
    expect(overdueInstalments(paid as never, "2026-12-21")).toEqual([]);
    expect(overdueInstalments(emptyYear() as never, "2026-12-21")).toEqual([]);
  });

  it("ITX9c: figures from actuals alone, with nothing budgeted for the rest of the year, are part-year figures", () => {
    expect(actualsOnly(unpaidYear() as never)).toEqual({ actualsTo: "2026-11-30", from: "2026-12-01", to: "2027-05-31" });
    // A budget for the rest of the year, or a year that has ended: full-year figures.
    expect(actualsOnly({ ...unpaidYear(), budgetEmpty: false } as never)).toBeNull();
    expect(actualsOnly({ ...unpaidYear(), budgetFrom: null, budgetEmpty: false } as never)).toBeNull();
  });

  it("both are on the needs-attention list", () => {
    const keys = taxTasks(unpaidYear() as never).map((task) => task.key);
    expect(keys).toContain("overdue-1");
    expect(keys).toContain("part-year");
    const tasks = taxTasks(unpaidYear() as never);
    expect(tasks.find((task) => task.key === "overdue-1")).toMatchObject({ view: "payments", text: "Provisional tax instalment 1 was due on 28 Oct 2026, and 40,056.72 of what was needed by then isn't recorded as paid." });
    expect(tasks.find((task) => task.key === "part-year")).toMatchObject({ view: "forecast" });
    expect(taxTasks(emptyYear() as never).map((task) => task.key)).not.toContain("part-year");
  });

  it("ITX9a-ITX9c: the Overview says what the refund assumes, what is overdue and that the figures are part-year", () => {
    state.report = unpaidYear();
    const html = render().replace(/&#x27;/g, "'");
    // ITX9a: the refund is only a refund if the instalments are paid.
    expect(html).toContain("Expected refund");
    expect(html).toContain("This assumes 120,170.15 of provisional tax is paid for the year. 0.00 is recorded as paid so far.");
    // ITX9b: the overdue instalment comes before the next one.
    expect(html).toContain("Overdue");
    expect(html).toContain("instalment 1 was due on 28 Oct 2026");
    // ITX9c.
    expect(html).toContain("These figures are actuals to 30 Nov 2026 only.");
    // A year with everything paid and budgeted says none of it.
    state.report = { ...unpaidYear(), budgetEmpty: false, endOfYear: { amount: "-76860.87", provisional: "120170.15", provisionalPaid: "120170.15" }, provisional: { kind: "unknown", notes: [] } };
    const quiet = render();
    expect(quiet).not.toContain("This assumes");
    expect(quiet).not.toContain("Overdue");
    expect(quiet).not.toContain("actuals to");
  });
});

describe("ITX73, ITX76, ITX77 on screen", () => {
  const paper = { netProfit: "7200.00", adjustments: [], otherIncome: "0.00", imputationAdded: "0.00", rwtAdded: "0.00", beforeLosses: "7200.00", lossesBroughtForward: "0.00", lossesUsed: "0.00", taxableIncome: "7200.00", tax: "2016.00", overseasTaxPaid: "0.00", imputationCredits: "2800.00", taxCredits: "0.00", rit: "0.00", lossCarriedForward: "2800.00", imputationLoss: "2800.00", excessImputationCredits: "784.00", imputationUnanswered: true };
  const text = () => render().replace(/&#x27;/g, "'");

  it("ITX73 warns and hides the loss until someone says whether income includes the credits", () => {
    state.path = "/operations/income-tax/calculation";
    state.report = { ...emptyYear(), start: "2025-04-01", typed: { version: 1 }, workpaper: paper };
    expect(text()).toContain("not whether income already includes them");
    expect(text()).toContain("Not known yet");
    expect(text()).not.toContain('data-export-value="2800.00"');
    // ITX78, ITX83: no dividends and no rentals, so only the buttons to add one.
    expect(text()).toContain("Add a rental property");
    expect(text()).not.toMatch(/ring-fenc|Residential rentals|Dividends received/);
    state.report = { ...emptyYear(), start: "2025-04-01", typed: { version: 1 }, workpaper: { ...paper, imputationAdded: "2800.00", lossCarriedForward: "0.00", imputationLoss: "0.00", excessImputationCredits: "0.00", imputationUnanswered: false } };
    expect(text()).toContain("Imputation credits on dividends, added to income");
    expect(text()).not.toContain("Not known yet");
  });

  it("ITX76 shows the figures as filed beside today's", () => {
    state.path = "/operations/income-tax/returns";
    state.report = { ...emptyYear(), typed: { version: 1, returnFiledOn: "2026-06-20" }, workpaper: paper };
    expect(text()).toContain("No copy was kept when this return was marked filed");
    const figures = { accounts: [], taxAssets: [], workpaper: { ...paper, taxableIncome: "10000.00" } };
    state.report = { ...(state.report as object), filedCopies: [{ id: "1", returnFiledOn: "2026-06-20", assessedRit: "0.00", figures, createdByEmail: "a@example.com", createdAt: "2026-06-21T00:00:00.000Z" }] };
    expect(text()).toContain("today's figures differ from it");
    expect(text()).toContain('data-export-value="10000.00"');
  });

  it("ITX77 labels a figure from an unfinished year", () => {
    const coverage = { actualsTo: "2026-11-30", from: "2026-12-01", end: "2027-03-31", budgeted: false };
    state.report = { ...emptyYear(), typed: { version: 1 }, lastYear: { incomeYear: 2027, rit: "22400.00", typed: false, filedOn: null, coverage }, dueDates: [{ ...due("instalment-1", "2027-08-28", "7840.00"), covers: "Part-year" }] };
    expect(text()).toContain("Part-year");
    expect(text()).toContain("covers only part of the year (actuals to 30 Nov 2026)");
    expect(text()).not.toContain("Type IRD's assessed figure once you have it");
  });
});
