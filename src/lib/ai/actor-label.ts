/**
 * Parsing `aiKeyVia`'s own display string back into the AI's name, kept
 * apart from tokens.ts (which pulls in server-only code) so a client
 * component such as record-extras.tsx can use it too.
 *
 * aiKeyVia (tokens.ts) always writes exactly 'AI app "<name>"' or
 * 'AI key "<name>"' for a key or connection's own action. The one other
 * place via gets built on top of that, approveAiAction
 * (action-approval-run.ts), appends ", approved in Tohyee" once a person
 * has approved something the AI only asked for — there the actor is
 * genuinely the person, so that longer string is deliberately left
 * unmatched below.
 */
const AI_ACTOR_VIA = /^AI (?:app|key) "(.+)"$/;

/**
 * The AI's own name, for showing as the actor itself (with "authorised by
 * {person}" as the note) instead of the person's name with a "via …" note.
 * Null for anything else: a person acting directly, or a person approving
 * something the AI asked for.
 */
export function aiActorName(via: string | null): string | null {
  const match = via ? AI_ACTOR_VIA.exec(via) : null;
  return match ? match[1] : null;
}
