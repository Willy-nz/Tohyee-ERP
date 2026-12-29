import { ForbiddenError, UnavailableError } from "@/lib/errors";
import type { OrganisationRecord } from "@/lib/organisations/registry";

/*
 * What the demo farm won't do: anything that reaches
 * outside Tohyee. Sending email (documents, statements, payslips, CRM
 * emails, tests), connecting or checking mailboxes, bank and payment feeds,
 * Payday filing and online sales platforms, and adding other people. Reading
 * those pages still works; only changes are refused. The scheduled jobs are
 * paused for it as well (jobs_paused_at), so nothing runs by itself either.
 */

/** What the demo farm refuses (sending email, bank and IRD feeds, mailboxes and other connections). */
export const DEMO_REFUSED_MESSAGE =
  "This is the demo farm: its data is made up, so Tohyee doesn't send email, connect to banks, IRD or mailboxes, or import from other systems for it. Try it in your own organisation.";

const REFUSED: RegExp[] = [
  /^\/api\/email\/(settings|microsoft|google|documents|statements)(\/|$)/,
  /^\/api\/bank-feeds\//,
  /^\/api\/bank-file-feeds\//,
  /^\/api\/bank-accounts\/[^/]+\/(feed|file-feeds|paypal|wise|stripe|simplefin)(\/|$)/,
  /^\/api\/bills\/inbox\/(mailboxes|mail-folders)(\/|$)/,
  /^\/api\/crm\/(mail|lead-mailboxes)(\/|$)/,
  /^\/api\/crm\/emails$/,
  /^\/api\/crm\/sequences(\/|$)/,
  /^\/api\/payroll\/pay-runs\/[^/]+\/(payday-filing|payslips)(\/|$)/,
  /^\/api\/payroll\/payday-filing-settings(\/|$)/,
  /^\/api\/online-payments\//,
  /^\/api\/my-mail(\/|$)/,
  /^\/api\/farming\/mail(\/|$)/,
  // The safety weekly copy's "Send a copy now" (its settings can still be saved: nothing sends them).
  /^\/api\/farming\/safety\/weekly-copy\/send$/,
  // Camera upload logins: the demo farm takes no uploads, so it makes no logins for them.
  /^\/api\/farming\/security\/cameras\/[^/]+\/upload-login$/,
  // MetService forecasts: the demo farm saves, tests and fetches with no key.
  /^\/api\/farming\/weather\/(key|test|refresh)$/,
  /^\/api\/sales-platforms\//,
  /^\/api\/work-photos\//,
  /^\/api\/organisations\/[^/]+\/analytics\/report-emails(\/|$)/,
  /^\/api\/organisations\/[^/]+\/(members|handover)(\/|$)/,
  /^\/api\/analytics\/(google|connections)(\/|$)/,
];

/** True when the demo farm refuses this request: a change (not a read) to one of the paths above. */
export function demoRefuses(method: string, pathname: string): boolean {
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return false;
  return REFUSED.some((pattern) => pattern.test(pathname));
}

/** Refuses what the demo farm doesn't do, and anything while it's still being made. Real organisations pass straight through. */
export function assertDemoAllows(request: Request, organisation: OrganisationRecord): void {
  if (!organisation.demo) return;
  if (organisation.demo.status !== "ready") throw new UnavailableError("The demo farm is still being made.");
  if (demoRefuses(request.method, new URL(request.url).pathname)) throw new ForbiddenError(DEMO_REFUSED_MESSAGE);
}

/** For services that send email whatever called them (document emails, payslips): refused for the demo farm. */
export function assertNotDemoForEmail(organisation: Pick<OrganisationRecord, "demo"> | null): void {
  if (organisation?.demo) throw new ForbiddenError(DEMO_REFUSED_MESSAGE);
}
