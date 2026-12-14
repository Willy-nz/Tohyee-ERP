// Row-major indices in the two transparent WebP sheets. Each cell is 128px.
export const businessMarks = {
  "chat": 0,
  "accounting": 1,
  "banking": 2,
  "sales": 3,
  "receipt": 4,
  "awaiting": 5,
  "credit-note": 6,
  "price": 7,
  "checklist": 8,
  "calendar": 9,
  "repeat": 10,
  "fees": 11,
  "mail": 12,
  "signing": 13,
  "coins": 14,
  "wallet": 15,
  "crm": 16,
  "team": 17,
  "inventory": 18,
  "jobs": 19,
  "documents": 20,
  "location": 21,
  "reports": 22,
  "analytics": 23,
  "pipeline": 24,
  "tax": 25,
  "purchases": 26,
  "approval": 27,
  "funnel": 28,
  "scales": 29,
  "clock": 30,
  "inspect": 31,
  "settings": 32,
  "currency": 33,
  "form": 34,
  "payroll": 35,
  "leave": 36,
  "vehicle": 37,
  "tax-code": 38,
  "flask": 39,
  "tagged-receipt": 40,
  "rd-claim": 41,
  "shop": 42,
  "reassign": 43,
  "duplicates": 44,
  "ai": 45,
  "key": 46,
  "database": 47,
  "search": 48,
  "assets": 49,
  "depreciation": 50,
  "equity": 51,
  "cashflow": 52,
  "forecast": 53,
  "bankrec": 54,
  "budget": 55,
  "transactions": 56,
  "trial": 57,
  "journals": 58,
  "statements": 59,
  "overdue": 60,
  "payables": 61,
  "transfer": 62,
  "card": 63,
  "phone": 64,
  "offline": 65,
  "photo": 66,
  "tax-return": 67,
  "synced": 68,
  "sync-pending": 69,
  "apps": 70,
  "csv": 71,
  "spreadsheet": 72,
  "social": 73,
  "camera": 74,
  "maps": 75,
  "safety": 76,
  "sensors": 77,
  "workshop": 78,
  "contacts": 79,
} as const;

export type BusinessMark = keyof typeof businessMarks;

const destinations: Record<string, BusinessMark> = {
  "/operations/workshop": "workshop", "/operations/supplier-payments": "transfer",
  "/operations/fixed-assets": "assets", "/operations/fixed-assets/depreciation": "depreciation",
  "/operations/reports/cash-flow-forecast": "forecast", "/crm/forecasts": "forecast",
  "/operations/budgets": "budget", "/operations/ledger-journals": "journals",
  "/operations/reports?report=equity": "equity",
  "/operations/reports?report=cashflow": "cashflow",
  "/operations/reports?report=bankrec": "bankrec",
  "/operations/reports?report=budget": "budget",
  "/operations/reports?report=transactions": "transactions",
  "/operations/reports?report=tb": "trial",
  "/operations/reports?report=journals": "journals",
  "/operations/reports?report=statements": "statements",
  "/operations/reports?report=aged": "overdue",
  "/operations/reports?report=payables": "payables",
  "/operations/to-send": "mail", "/crm/pipeline": "pipeline", "/crm/leads": "funnel",
  "/crm/people": "crm", "/crm/companies": "team", "/crm/messages": "chat",
  "/operations/late-fees": "fees", "/operations/repeating-invoices": "repeat",
  "/operations/repeating-bills": "repeat", "/operations/overpayments": "wallet",
  "/operations/contacts": "contacts", "/operations/contacts?type=customers": "crm",
  "/operations/signing": "signing", "/operations/projects": "documents",
  "/operations/projects/staff-rates": "clock", "/operations/jobs/my-visits": "location",
  "/operations/jobs/calendar": "calendar", "/operations/jobs": "jobs",
  "/operations/sales-orders": "checklist", "/operations/customer-statements": "reports",
  "/operations/items": "inventory", "/operations/gst-return": "tax",
  "/analytics/sources": "database", "/crm": "pipeline", "/analytics": "analytics",
};

export function businessMark(href?: string, fallback?: string): BusinessMark | undefined {
  if (href && Object.hasOwn(destinations, href)) return destinations[href];
  return fallback && Object.hasOwn(businessMarks, fallback) ? fallback as BusinessMark : undefined;
}

export function BusinessIcon({ name, size = 28 }: { name: BusinessMark; size?: number }) {
  // Keep the original illustration legible without competing with the link label.
  const pixels = size <= 28 ? Math.min(size, 19) : Math.round(size * 0.75);
  const index = businessMarks[name];
  const tools = index >= 64;
  const columns = tools ? 4 : 8;
  const cell = tools ? index - 64 : index;
  const position = (coordinate: number) => `${100 * coordinate / (columns - 1)}%`;
  return (
    <span aria-hidden="true" data-business-icon={name} style={{
      display: "inline-block", flex: "none", width: pixels, height: pixels,
      backgroundImage: tools ? "url(/illustrations/business-tools-071.webp)" : "url(/illustrations/business-071.webp)",
      backgroundSize: `${columns * 100}% ${columns * 100}%`,
      backgroundPosition: `${position(cell % columns)} ${position(Math.floor(cell / columns))}`,
      backgroundRepeat: "no-repeat",
      filter: "hue-rotate(var(--icon-rotation, 0deg)) saturate(var(--icon-saturation, 1)) saturate(.48) contrast(.91)",
    }} />
  );
}
