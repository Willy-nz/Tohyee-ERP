import { addEvent, sharedCalendar } from "@/lib/shared-calendar/events";
import { screenEndpoint } from "@/lib/shared-calendar/screens";

/** GET ?from=&to=: the calendar for a screen. Workshop jobs come as how many are due each day, never which or whose (SC8). */
export const GET = screenEndpoint(async (tx, { url, organisationName, canChange }) => {
  const { events, due } = await sharedCalendar(tx, { from: url.searchParams.get("from"), to: url.searchParams.get("to") });
  const jobsDue: Record<string, number> = {};
  for (const job of due) jobsDue[job.date] = (jobsDue[job.date] ?? 0) + 1;
  return { organisation: organisationName, canChange, events, jobsDue };
});

/** POST: adds an event, as Tohyee's own page does (SC1, SC7). */
export const POST = screenEndpoint(async (tx, { body }) => ({ event: await addEvent(tx, body) }), { writes: true, status: 201 });
