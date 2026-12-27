import { listOrdersToSend } from "@/lib/sales-platforms/to-send";
import { screenEndpoint } from "@/lib/shared-calendar/screens";
import { workshopSummary } from "@/lib/workshop/board";
import { getJobSettings } from "@/lib/workshop/jobs";

/** GET: counts only for a screen people walk past: no customers, orders or money (SC8). */
export const GET = screenEndpoint(async (tx, { organisationName }) => {
  const ordersToSend = (await listOrdersToSend(tx)).orders.length;
  const on = (await getJobSettings(tx)).enabled;
  const jobs = on ? await workshopSummary(tx) : null;
  return {
    organisation: organisationName,
    ordersToSend,
    workshop: jobs ? { open: jobs.active, dueToday: jobs.dueToday, late: jobs.late, kitsOut: jobs.waitingOnCustomer, awayAtSuppliers: jobs.away, finishedThisWeek: jobs.doneThisWeek } : null,
  };
});
