/*
 * How an agent account (AGT1) is named and labelled. No imports, so screens
 * can use it too.
 */

/** An agent account's own name is at most this long. */
export const AGENT_NAME_MAX = 40;

/** A name for an agent account from free text (a key's or an app's name): tidied and cut to fit, or null when nothing is left. */
export function agentNameFrom(text: string): string | null {
  // Control characters out, runs of spaces to one.
  const tidy = text.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  const cut = tidy.slice(0, AGENT_NAME_MAX).trim();
  return cut.length > 0 ? cut : null;
}

/**
 * What everyone sees wherever a person's name would show: the agent's own
 * name and whose it is, e.g. "Claude (AI agent of Wiremu Kelly)". At most
 * 100 characters (the person's name is cut to fit, never the agent's).
 */
export function agentDisplayName(agentName: string, personName: string): string {
  const frame = `${agentName} (AI agent of )`;
  const room = Math.max(1, 100 - frame.length);
  const person = personName.length > room ? `${personName.slice(0, room - 1).trimEnd()}…` : personName;
  return `${agentName} (AI agent of ${person})`;
}

/** The lower-case letters and digits of a name, in runs joined by "-", for an address: "Claude on my laptop" is "claude-on-my-laptop". */
export function agentSlug(agentName: string): string {
  const slug = agentName
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30)
    .replace(/-+$/g, "");
  return slug || "agent";
}

/**
 * An agent account's address-shaped label: its person's address with
 * "+name" before the @ ("wiremu+claude@example.co.nz"), so history that
 * keeps only an address still tells the two apart. `attempt` 2, 3, ... adds
 * "-2", "-3" when the plain one is taken. Tohyee never sends mail to it:
 * mail for an agent account goes to its person (AGT4). Null when it
 * wouldn't fit in an address.
 */
export function agentAddress(personEmail: string, agentName: string, attempt = 1): string | null {
  const at = personEmail.lastIndexOf("@");
  if (at < 1) return null;
  const tag = attempt > 1 ? `${agentSlug(agentName)}-${attempt}` : agentSlug(agentName);
  const address = `${personEmail.slice(0, at)}+${tag}${personEmail.slice(at)}`.toLowerCase();
  return address.length <= 254 ? address : null;
}
