import { changeEvent, removeEvent } from "@/lib/shared-calendar/events";
import { screenEndpoint } from "@/lib/shared-calendar/screens";

/** PATCH { version, ...what changed } (SC6, SC7). */
export const PATCH = screenEndpoint(async (tx, { body, params }) => ({ event: await changeEvent(tx, params.eventId, body) }), { writes: true });

/** DELETE ?version=&onDate= (SC4, SC7). */
export const DELETE = screenEndpoint(
  async (tx, { url, params }) => {
    await removeEvent(tx, params.eventId, { version: url.searchParams.get("version"), onDate: url.searchParams.get("onDate") });
    return { removed: true };
  },
  { writes: true },
);
