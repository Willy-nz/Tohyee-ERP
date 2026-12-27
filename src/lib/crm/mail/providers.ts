import { bearer, type MailProvider, ProviderError, providerRequest } from "@/lib/email/oauth-providers";

/**
 * Google (Gmail and Google Calendar) and Microsoft 365 (Graph) for CRM email
 * and calendar sync (examples MAIL1-MAIL9). Read-only: nothing here sends,
 * changes or deletes anything in a mailbox or calendar (sales emails, once a
 * member allows sending, go through `src/lib/crm/sales-email.ts`; sending documents
 * through Microsoft Graph or the Gmail API is in `src/lib/email/microsoft.ts`
 * and `src/lib/email/google.ts`, with their own sign-in and scopes; signing in is in
 * `src/lib/email/oauth-providers.ts`). Every call has a
 * timeout, and none is made inside a database transaction.
 */
export type Participant = { email: string; name: string | null };
export type ProviderMessage = {
  externalId: string;
  threadId: string | null;
  /** When it says it was sent, but never later than it arrived. */
  sentAt: string;
  /** When it arrived in the mailbox, by the mail service's clock. */
  receivedAt: string;
  from: Participant;
  to: Participant[];
  subject: string | null;
  preview: string | null;
};
export type ProviderEvent = {
  externalId: string;
  title: string | null;
  startsAt: string;
  endsAt: string | null;
  location: string | null;
  attendees: Participant[];
};

const MAX_MESSAGES = 500;
/** Emails read in one sync, in batches of 500. The rest wait for the next sync. */
const MAX_BATCHES = 4;
/** Gmail only lists newest first, so its ids are all listed before the oldest are read. */
const MAX_LISTED = 100_000;

// ---------------------------------------------------------------------------
// Emails

const MAX_ADDRESS_LENGTH = 1000;

/** "Aroha Ngata <aroha@manukavets.nz>, bob@x.nz" → participants. */
export function parseAddressList(header: string | undefined): Participant[] {
  if (!header) return [];
  const out: Participant[] = [];
  const pattern = /(?:"?([^"<,]*?)"?\s*<([^>\s]+@[^>\s]+)>|([^\s<>,;"]+@[^\s<>,;"]+))/g;
  // One address at a time, and short ones only: a header can be any length.
  const parts = header.replace(/\s+/g, " ").split(",").filter((part) => part.length <= MAX_ADDRESS_LENGTH);
  for (const match of parts.flatMap((part) => [...part.matchAll(pattern)])) {
    const email = (match[2] ?? match[3] ?? "").trim().toLowerCase();
    if (!email) continue;
    const name = match[1]?.trim() || null;
    out.push({ email, name });
  }
  return out;
}

function clip(text: string | null | undefined, max: number): string | null {
  if (!text) return null;
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return null;
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

type GmailList = { messages?: Array<{ id: string }>; nextPageToken?: string };
type GmailMessage = {
  id: string;
  threadId?: string;
  internalDate?: string;
  snippet?: string;
  payload?: { headers?: Array<{ name: string; value: string }> };
};

type GraphAddress = { emailAddress?: { address?: string; name?: string } };
type GraphMessage = {
  id: string;
  conversationId?: string;
  subject?: string | null;
  bodyPreview?: string | null;
  from?: GraphAddress | null;
  toRecipients?: GraphAddress[];
  ccRecipients?: GraphAddress[];
  sentDateTime?: string | null;
  receivedDateTime?: string | null;
};

/** When an email arrived and was sent, as far as the mail service and the email say. */
function times(received: string | number | null | undefined, sent: string | null | undefined): { receivedAt: string; sentAt: string } {
  const read = (value: string | number | null | undefined) => {
    const time = value === null || value === undefined ? NaN : new Date(value).getTime();
    return Number.isNaN(time) ? null : time;
  };
  const arrived = read(received) ?? read(sent) ?? Date.now();
  return { receivedAt: new Date(arrived).toISOString(), sentAt: new Date(Math.min(read(sent) ?? arrived, arrived)).toISOString() };
}

async function gmailMessage(id: string, accessToken: string): Promise<ProviderMessage | null> {
  const params = new URLSearchParams({ format: "metadata" });
  for (const header of ["From", "To", "Cc", "Subject", "Date"]) params.append("metadataHeaders", header);
  let message: GmailMessage;
  try {
    message = await providerRequest<GmailMessage>(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(id)}?${params}`, bearer(accessToken));
  } catch (error) {
    // Deleted since it was listed.
    if (error instanceof ProviderError && error.status === 404) return null;
    throw error;
  }
  const header = (name: string) => message.payload?.headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value;
  const from = parseAddressList(header("From"))[0];
  if (!from) return null;
  const { receivedAt } = times(message.internalDate ? Number(message.internalDate) : null, header("Date"));
  return {
    externalId: message.id,
    threadId: message.threadId ?? null,
    sentAt: receivedAt,
    receivedAt,
    from,
    to: [...parseAddressList(header("To")), ...parseAddressList(header("Cc"))],
    subject: clip(header("Subject"), 500),
    preview: clip(message.snippet, 300),
  };
}

function graphMessage(message: GraphMessage): ProviderMessage | null {
  const person = (value: GraphAddress | null | undefined): Participant | null =>
    value?.emailAddress?.address ? { email: value.emailAddress.address.toLowerCase(), name: value.emailAddress.name ?? null } : null;
  const from = person(message.from);
  if (!from) return null;
  return {
    externalId: message.id,
    threadId: message.conversationId ?? null,
    ...times(message.receivedDateTime, message.sentDateTime),
    from,
    to: [...(message.toRecipients ?? []), ...(message.ccRecipients ?? [])].map(person).filter((p): p is Participant => p !== null),
    subject: clip(message.subject, 500),
    preview: clip(message.bodyPreview, 300),
  };
}

/**
 * Emails that arrived since a time, oldest first, in batches of up to 500 and
 * at most 2,000 a sync. Oldest first means stopping part way leaves only
 * newer emails, which the next sync starts from.
 */
export async function* messageBatches(provider: MailProvider, accessToken: string, since: Date): AsyncGenerator<ProviderMessage[]> {
  if (provider === "google") {
    const ids: string[] = [];
    let pageToken: string | undefined;
    do {
      const params = new URLSearchParams({ q: `after:${Math.floor(since.getTime() / 1000)}`, maxResults: "500" });
      if (pageToken) params.set("pageToken", pageToken);
      const page = await providerRequest<GmailList>(`https://gmail.googleapis.com/gmail/v1/users/me/messages?${params}`, bearer(accessToken));
      ids.push(...(page?.messages ?? []).map((m) => m.id));
      pageToken = page?.nextPageToken;
    } while (pageToken && ids.length < MAX_LISTED);
    ids.reverse();
    for (let start = 0; start < Math.min(ids.length, MAX_BATCHES * MAX_MESSAGES); start += MAX_MESSAGES) {
      const batch: ProviderMessage[] = [];
      for (const id of ids.slice(start, start + MAX_MESSAGES)) {
        const message = await gmailMessage(id, accessToken);
        if (message) batch.push(message);
      }
      yield batch;
    }
    return;
  }
  const params = new URLSearchParams({
    $filter: `receivedDateTime ge ${since.toISOString()}`,
    $select: "id,conversationId,subject,bodyPreview,from,toRecipients,ccRecipients,sentDateTime,receivedDateTime",
    $orderby: "receivedDateTime asc",
    $top: "50",
  });
  let next: string | undefined = `https://graph.microsoft.com/v1.0/me/messages?${params}`;
  for (let count = 0; next && count < MAX_BATCHES; count += 1) {
    const batch: ProviderMessage[] = [];
    while (next && batch.length < MAX_MESSAGES) {
      const page: { value?: GraphMessage[]; "@odata.nextLink"?: string } = await providerRequest(next, bearer(accessToken));
      batch.push(...(page?.value ?? []).map(graphMessage).filter((message) => message !== null));
      next = page?.["@odata.nextLink"];
    }
    yield batch;
  }
}

// ---------------------------------------------------------------------------
// Meetings

export async function listEvents(provider: MailProvider, accessToken: string, from: Date, to: Date): Promise<ProviderEvent[]> {
  const events: ProviderEvent[] = [];
  if (provider === "google") {
    type GoogleWhen = { dateTime?: string; date?: string };
    type GoogleEvent = {
      id: string;
      status?: string;
      summary?: string;
      location?: string;
      start?: GoogleWhen;
      end?: GoogleWhen;
      attendees?: Array<{ email?: string; displayName?: string }>;
      organizer?: { email?: string; displayName?: string };
    };
    const when = (value: GoogleWhen | undefined) => (value?.dateTime ?? (value?.date ? `${value.date}T00:00:00Z` : null));
    let pageToken: string | undefined;
    do {
      const params = new URLSearchParams({ timeMin: from.toISOString(), timeMax: to.toISOString(), singleEvents: "true", maxResults: "250", orderBy: "startTime" });
      if (pageToken) params.set("pageToken", pageToken);
      const page = await providerRequest<{ items?: GoogleEvent[]; nextPageToken?: string }>(
        `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params}`,
        bearer(accessToken),
      );
      for (const event of page?.items ?? []) {
        const start = when(event.start);
        if (event.status === "cancelled" || !start) continue;
        const people = [...(event.attendees ?? []), ...(event.organizer ? [event.organizer] : [])]
          .filter((a) => a.email)
          .map((a) => ({ email: a.email!.toLowerCase(), name: a.displayName ?? null }));
        const end = when(event.end);
        events.push({
          externalId: event.id,
          title: clip(event.summary, 500),
          startsAt: new Date(start).toISOString(),
          endsAt: end ? new Date(end).toISOString() : null,
          location: clip(event.location, 300),
          attendees: people,
        });
      }
      pageToken = page?.nextPageToken;
    } while (pageToken && events.length < MAX_MESSAGES);
    return events;
  }
  type GraphEvent = {
    id: string;
    subject?: string | null;
    isCancelled?: boolean;
    start?: { dateTime?: string };
    end?: { dateTime?: string };
    location?: { displayName?: string } | null;
    attendees?: Array<{ emailAddress?: { address?: string; name?: string } }>;
    organizer?: { emailAddress?: { address?: string; name?: string } } | null;
  };
  const utc = (value: string | undefined) => (value ? new Date(/[zZ]|[+-]\d\d:\d\d$/.test(value) ? value : `${value}Z`).toISOString() : null);
  const params = new URLSearchParams({
    startDateTime: from.toISOString(),
    endDateTime: to.toISOString(),
    $select: "id,subject,isCancelled,start,end,location,attendees,organizer",
    $top: "100",
  });
  let next: string | undefined = `https://graph.microsoft.com/v1.0/me/calendarView?${params}`;
  while (next && events.length < MAX_MESSAGES) {
    const page: { value?: GraphEvent[]; "@odata.nextLink"?: string } = await providerRequest(next, {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json", Prefer: 'outlook.timezone="UTC"' },
    });
    for (const event of page?.value ?? []) {
      const start = utc(event.start?.dateTime);
      if (event.isCancelled || !start) continue;
      const people = [...(event.attendees ?? []), ...(event.organizer ? [event.organizer] : [])]
        .filter((a) => a.emailAddress?.address)
        .map((a) => ({ email: a.emailAddress!.address!.toLowerCase(), name: a.emailAddress?.name ?? null }));
      events.push({
        externalId: event.id,
        title: clip(event.subject, 500),
        startsAt: start,
        endsAt: utc(event.end?.dateTime),
        location: clip(event.location?.displayName, 300),
        attendees: people,
      });
    }
    next = page?.["@odata.nextLink"];
  }
  return events;
}
