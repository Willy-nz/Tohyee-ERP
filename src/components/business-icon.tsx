/** A 32-unit grid. Each pair contains the ink outline and the brand detail.
 * Open strokes stay legible on coloured cards and in dark mode. */
export const businessMarks = {
  chat: ["M4 5h24v17H14l-8 6v-6H4Z", "M10 11h12m-12 5h7"],
  accounting: ["M8 4h18v24H8a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3ZM5 25q0-3 3-3h18M10 4v18", "M15 9h7v6h-7z"],
  banking: ["M3 11 16 4l13 7H3Zm4 4v8m18-8v8M4 27h24", "M13 15v8m6-8v8"],
  sales: ["M6 4h14l6 6v18H6zM20 4v7h6M11 10h4m-4 6h10", "M11 21h10v2H11z"],
  receipt: ["M7 28V4h18v24l-4-3-5 3-5-3zM11 10h10m-10 5h6", "M11 20h10"],
  awaiting: ["M28 16a12 12 0 1 1-24 0 12 12 0 1 1 24 0Z", "M16 9v7l6 3"],
  "credit-note": ["M5 7h22v18H5zM5 12h22", "M19 16h-6l-3 3 3 3m-3-3h11"],
  price: ["M4 5h12l13 13-11 11L4 15ZM11 9a2 2 0 1 1 0 4 2 2 0 1 1 0-4Z", "m15 21 7-7"],
  checklist: ["M11 7H6v21h20V7h-5M11 4h10v6H11z", "m11 18 3 3 7-7"],
  calendar: ["M5 7h22v20H5zM5 13h22M10 4v6m12-6v6", "M11 18h3v3h-3zm8 0h2"],
  repeat: ["M10 21V5h14v11M14 10h6m-6 4h4", "M4 18a12 12 0 0 0 23 2m-6 2 6-3 2 6"],
  fees: ["M16 4a12 12 0 1 0 .01 0M11 11h.5v.5H11zm10 10h.5v.5H21z", "m10 22 12-12"],
  mail: ["M4 7h24v18H4zM4 8l12 10L28 8", "m5 24 8-9m6 0 8 9"],
  signing: ["M6 22 23 5q1-1 2 0l3 3q1 1 0 2L11 27l-7 2ZM19 9l5 5M6 22l5 5", "M17 27h11"],
  coins: ["M4 10a8 4 0 1 0 16 0 8 4 0 1 0-16 0Zm0 0v12q0 4 8 4m8-16v3M4 16q0 4 8 4", "M22 14a7 7 0 1 0 .01 0M22 18v6m-3-3h6"],
  wallet: ["M27 12V9H7a2 2 0 0 1 0-4h15v4M5 7v17q0 3 3 3h19v-5", "M28 14h-7a3 3 0 0 0 0 6h7z"],
  crm: ["M16 4a5 5 0 1 0 .01 0M5 27q0-9 11-9t11 9Z", "M11 19l5 5 5-5"],
  team: ["M12 6a4 4 0 1 0 .01 0M3 26q0-8 9-8t9 8Z", "M21 6a4 4 0 0 1 0 8m2 4q6 1 6 8h-4"],
  inventory: ["M4 10 16 4l12 6v12l-12 6-12-6ZM4 10l12 6 12-6M16 16v12", "m10 7 12 6v5"],
  jobs: ["M4 10h24v16H4zM11 10V6h10v4M4 15l12 4 12-4", "M14 17h4v5h-4z"],
  documents: ["M4 26V6h10l3 4h11v16Z", "M4 26l4-12h20l-4 12z"],
  location: ["M16 29S6 19 6 13a10 10 0 0 1 20 0c0 6-10 16-10 16Z", "M16 9a4 4 0 1 0 .01 0"],
  reports: ["M6 4h20v24H6zM11 10h10M11 23h10", "M12 19v-3m4 3v-6m4 6v-4"],
  analytics: ["M4 5v22h24M10 22v-3m7 3v-6m7 6v-9", "m8 14 6-6 5 3 8-7m-5 0h5v5"],
  pipeline: ["M4 6h24v20H4zM12 6v20m8-20v20", "M8 11v5m8-5v9m8-9v2"],
  tax: ["M7 4h18v24H7ZM11 17h1m4 0h1m-6 5h1m4 0h1m4-5v5", "M11 8h10v4H11z"],
  purchases: ["M5 11h22l1 16H4zM11 14V9a5 5 0 1 1 10 0v5", "M12 20h8"],
  approval: ["M5 5h18v7m-9 15H5V5m5 6h7m-7 5h3", "M22 14a7 7 0 1 0 .01 0m-3 7 2 2 4-4"],
  funnel: ["M4 6h24L19 17v8l-6 3V17Z", "M9 12h14"],
  scales: ["M16 4v23m-7 0h14M5 8h22M8 8 3 19h10ZM24 8l-5 11h10Z", "M3 19q5 7 10 0m6 0q5 7 10 0"],
  clock: ["M16 7a10 10 0 1 0 .01 0M12 4h8m-4 0v3m7 3 3-3", "M16 17l4-5"],
  inspect: ["M14 4a10 10 0 1 0 .01 0m7 17 7 7", "M9 12h10m-10 5h6"],
  settings: ["M5 8h9m6 0h7M5 16h3m6 0h13M5 24h13m6 0h3", "M17 5a3 3 0 1 0 .01 0M11 13a3 3 0 1 0 .01 0M21 21a3 3 0 1 0 .01 0"],
} as const;

export type BusinessMark = keyof typeof businessMarks;

const destinations: Record<string, BusinessMark> = {
  "/operations/to-send": "mail", "/crm/pipeline": "pipeline", "/crm/leads": "funnel",
  "/crm/people": "crm", "/crm/companies": "team", "/crm/messages": "chat",
  "/operations/late-fees": "fees", "/operations/repeating-invoices": "repeat",
  "/operations/repeating-bills": "repeat", "/operations/overpayments": "wallet",
  "/operations/contacts": "team", "/operations/contacts?type=customers": "crm",
  "/operations/signing": "signing", "/operations/projects": "documents",
  "/operations/projects/staff-rates": "clock", "/operations/jobs/my-visits": "location",
  "/operations/jobs/calendar": "calendar", "/operations/jobs": "jobs",
  "/operations/sales-orders": "checklist", "/operations/customer-statements": "reports",
  "/operations/items": "inventory", "/operations/gst-return": "tax",
  "/crm": "pipeline", "/analytics": "analytics",
};

export function businessMark(href?: string, fallback?: string): BusinessMark | undefined {
  if (href && Object.hasOwn(destinations, href)) return destinations[href];
  return fallback && Object.hasOwn(businessMarks, fallback) ? fallback as BusinessMark : undefined;
}

export function BusinessIcon({ name, size = 28 }: { name: BusinessMark; size?: number }) {
  const [outline, detail] = businessMarks[name];
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 32 32" width={size} height={size}
      fill="none" stroke="var(--text)" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"
      style={{ flex: "none" }}>
      <path d={outline} />
      <path d={detail} stroke="var(--accent)" fill="var(--accent)" fillOpacity=".17" strokeWidth="2.25" />
    </svg>
  );
}
