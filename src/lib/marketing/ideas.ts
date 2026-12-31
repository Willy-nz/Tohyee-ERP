import { writeAuditEvent } from "@/lib/audit";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { IDEA_KINDS, type IdeaKind } from "@/lib/marketing/content-rules";
import { MAX_IDEAS_AT_ONCE } from "@/lib/marketing/idea-import";
import { cleanIdea, IDEA_LIMITS, type IdeaFields, sameIdeaKey } from "@/lib/marketing/idea-rules";
import { requireMarketing } from "@/lib/organisations/marketing-switch";
import { asRecord, optionalBoolean, optionalId, optionalString, requireArray, requireId, requireOneOf } from "@/lib/validation";

/** What posts are started from (MKT25, MKT26): hooks, customers' own words, and other people's posts saved for the idea in them. */

export type Idea = IdeaFields & {
  id: string;
  kind: IdeaKind;
  /** It has been in a post that's scheduled or up, or someone ticked that it was used before Tohyee. */
  used: boolean;
  usedIn: { postId: string; title: string; status: "scheduled" | "posted"; on: string | null } | null;
  version: number;
};
export type IdeaPage = {
  ideas: Idea[];
  /** How many match, on every page. */
  total: number;
  nextCursor: string | null;
  /** Counted without the category chosen, so the others can be seen. */
  categories: Array<{ name: string; count: number }>;
  tags: string[];
};

const FROM = `from marketing_ideas i left join lateral (
    select p.id::text as "postId", p.title, p.status, coalesce(p.posted_on, p.planned_on)::text as "on" from marketing_posts p
    where p.idea_id = i.id and p.status in ('scheduled', 'posted') order by p.status = 'posted' desc, coalesce(p.posted_on, p.planned_on) desc nulls last, p.id desc limit 1) u on true`;
const SELECT = `select i.id::text, i.kind, i.body, i.category, i.tags, i.suits, i.caption, i.slides, i.said_by as "saidBy", i.source, i.link, i.permission, i.why, i.borrow, i.ours, i.note,
    i.used_before as "usedBefore", i.used_before or u."postId" is not null as used, case when u."postId" is not null then to_jsonb(u) end as "usedIn", i.version ${FROM}`;
/** Every word typed is somewhere in it; an unused one is neither ticked nor in a post. */
const MATCHES = `i.kind = $1 and ($2::text is null or $2 = any(i.tags)) and (not $3::boolean or not (i.used_before or u."postId" is not null))
    and not exists (select 1 from unnest($4::text[]) w where position(lower(w) in lower(concat_ws(' ', i.body, i.category, array_to_string(i.tags, ' '), i.suits, i.caption, i.slides, i.said_by, i.source, i.why, i.borrow, i.ours, i.note))) = 0)`;

export async function listIdeas(tx: OrgTx, filter: { kind: unknown; q?: unknown; category?: unknown; noCategory?: unknown; tag?: unknown; unused?: unknown; cursor?: unknown }, limit = 60): Promise<IdeaPage> {
  await requireMarketing(tx);
  const words = (optionalString(filter.q, "The search", { maxLength: 200 }) ?? "").split(/\s+/).filter(Boolean);
  const matching = [requireOneOf(filter.kind, "kind", IDEA_KINDS), optionalString(filter.tag, "tag"), optionalBoolean(filter.unused, "unused") ?? false, words];
  const category = optionalBoolean(filter.noCategory, "noCategory") ? "" : optionalString(filter.category, "category");
  const found = await tx.query<Idea>(`${SELECT} where ${MATCHES} and ($5::text is null or i.category = $5) and ($6::bigint is null or i.id < $6) order by i.id desc limit $7`, [...matching, category, optionalId(filter.cursor, "cursor"), limit + 1]);
  const categories = await tx.query<{ name: string; count: number }>(`select i.category as name, count(*)::int as count ${FROM} where ${MATCHES} group by i.category order by count(*) desc, i.category`, matching);
  const tags = await tx.query<{ tag: string }>("select distinct unnest(tags) as tag from marketing_ideas where kind = $1 order by tag", [matching[0]]);
  const ideas = found.rows.slice(0, limit);
  return {
    ideas,
    total: categories.rows.reduce((sum, { name, count }) => (category === null || category === name ? sum + count : sum), 0),
    nextCursor: found.rows.length > limit ? ideas[ideas.length - 1].id : null,
    categories: categories.rows,
    tags: tags.rows.map((row) => row.tag),
  };
}

export async function getIdea(tx: OrgTx, idInput: unknown): Promise<Idea> {
  await requireMarketing(tx);
  const idea = (await tx.query<Idea>(`${SELECT} where i.id = $1`, [requireId(idInput, "ideaId")])).rows[0];
  if (!idea) throw new NotFoundError("That idea wasn't found.");
  return idea;
}

/** One at a time, so two people adding the same list at once don't clash. Reading goes on. */
const holdStill = (tx: OrgTx) => tx.query("lock table marketing_ideas in share row exclusive mode");

/** Which of these are here already (their places in the list): a saved post by its link, anything else by its words. */
async function alreadyHere(tx: OrgTx, kind: IdeaKind, ideas: IdeaFields[], except: string | null = null): Promise<Set<number>> {
  const given = JSON.stringify(ideas.map(({ body, link }, at) => ({ at, body, link: kind === "save" ? link : null })));
  const found = await tx.query<{ at: number }>(
    `with given as (select * from jsonb_to_recordset($2::jsonb) as g(at int, body text, link text))
     select g.at from given g join marketing_ideas i on i.kind = $1 and i.link = g.link where i.id is distinct from $3::bigint
     union select g.at from given g join marketing_ideas i on i.kind = $1 and md5(lower(i.body)) = md5(lower(g.body)) where g.link is null and ($1 <> 'save' or i.link is null) and i.id is distinct from $3::bigint`,
    [kind, given, except],
  );
  return new Set(found.rows.map((row) => row.at));
}

/**
 * The table keeps one of each link, but many reviews share one page's. Later
 * ones keep it in their note instead, so nothing is lost.
 */
async function shareLinks(tx: OrgTx, kind: IdeaKind, ideas: IdeaFields[], except: string | null = null): Promise<IdeaFields[]> {
  const links = kind === "save" ? [] : ideas.flatMap(({ link }) => link ?? []);
  if (!links.length) return ideas;
  const taken = new Set((await tx.query<{ link: string }>("select link from marketing_ideas where kind = $1 and link = any($2::text[]) and id is distinct from $3::bigint", [kind, links, except])).rows.map((row) => row.link));
  return ideas.map((idea) => {
    if (!idea.link) return idea;
    if (!taken.has(idea.link)) {
      taken.add(idea.link);
      return idea;
    }
    const note = idea.note.includes(idea.link) ? idea.note : [idea.note, idea.link].filter(Boolean).join("\n");
    if (note.length > IDEA_LIMITS.note) throw new ValidationError("Another one has that link, and the note has no room to keep it. Shorten the note first.");
    return { ...idea, link: null, note };
  });
}

const DATABASE_NAMES = { body: "body", category: "category", tags: "tags", suits: "suits", caption: "caption", slides: "slides", saidBy: "said_by", source: "source", link: "link", permission: "permission", why: "why", borrow: "borrow", ours: "ours", note: "note", usedBefore: "used_before" } as const satisfies Record<keyof IdeaFields, string>;
const FIELDS = Object.keys(DATABASE_NAMES) as Array<keyof IdeaFields>;
const COLUMNS = Object.values(DATABASE_NAMES);

/** Adds them in one go, the first on top. */
async function insertIdeas(tx: OrgTx, kind: IdeaKind, ideas: IdeaFields[]): Promise<string[]> {
  const rows = (await shareLinks(tx, kind, ideas)).map((idea, at) => ({ at, ...Object.fromEntries(FIELDS.map((field) => [DATABASE_NAMES[field], idea[field]])) }));
  const types = COLUMNS.map((column) => `${column} ${column === "tags" ? "text[]" : column === "used_before" ? "boolean" : "text"}`).join(", ");
  const made = await tx.query<{ id: string }>(
    `insert into marketing_ideas (kind, created_by_email, ${COLUMNS.join(", ")})
     select $1, $2, ${COLUMNS.map((column) => `g.${column}`).join(", ")} from jsonb_to_recordset($3::jsonb) as g(at int, ${types}) order by g.at desc
     on conflict do nothing returning id::text`,
    [kind, tx.actor.email, JSON.stringify(rows)],
  );
  return made.rows.map((row) => row.id).reverse();
}

const HERE: Record<IdeaKind, string> = { hook: "That hook is already here.", words: "Those words are already here.", save: "That post is already here." };
const CHANGED = "Someone changed this since you opened it. Open it again to see their changes.";

/** Adds one. */
export async function addIdea(tx: OrgTx, input: Record<string, unknown>): Promise<Idea> {
  await requireMarketing(tx);
  const kind = requireOneOf(input.kind, "kind", IDEA_KINDS);
  const idea = cleanIdea(kind, input);
  await holdStill(tx);
  if ((await alreadyHere(tx, kind, [idea])).size) throw new ConflictError(HERE[kind]);
  const [id] = await insertIdeas(tx, kind, [idea]);
  if (!id) throw new ConflictError(HERE[kind]);
  await writeAuditEvent(tx, { eventType: "marketing.idea_added", entityType: "marketing_idea", entityId: id, details: { kind, ...idea } });
  return getIdea(tx, id);
}

/** Changes only what's sent; what kind it is stays. */
export async function changeIdea(tx: OrgTx, idInput: unknown, input: Record<string, unknown>): Promise<Idea> {
  await holdStill(tx);
  const now = await getIdea(tx, idInput);
  if (input.version !== undefined && input.version !== now.version) throw new ConflictError(CHANGED);
  const sent = Object.fromEntries(FIELDS.filter((field) => input[field] !== undefined).map((field) => [field, input[field]]));
  const cleaned = cleanIdea(now.kind, { ...now, ...sent });
  if (sameIdeaKey(now.kind, cleaned) !== sameIdeaKey(now.kind, now) && (await alreadyHere(tx, now.kind, [cleaned], now.id)).size) throw new ConflictError(HERE[now.kind]);
  const [next] = await shareLinks(tx, now.kind, [cleaned], now.id);
  await tx.query(`update marketing_ideas set ${COLUMNS.map((column, at) => `${column} = $${at + 2}`).join(", ")}, version = version + 1, updated_at = now() where id = $1`, [now.id, ...FIELDS.map((field) => next[field])]);
  await writeAuditEvent(tx, { eventType: "marketing.idea_changed", entityType: "marketing_idea", entityId: now.id, details: next });
  return getIdea(tx, now.id);
}

export async function removeIdea(tx: OrgTx, idInput: unknown): Promise<void> {
  const { id, kind, body, saidBy, source, link } = await getIdea(tx, idInput);
  await tx.query("delete from marketing_ideas where id = $1", [id]);
  await writeAuditEvent(tx, { eventType: "marketing.idea_removed", entityType: "marketing_idea", entityId: id, details: { kind, body, saidBy, source, link } });
}

export type ImportAnswer = {
  added: string[];
  /** Their places in the list sent. */
  already: number[];
  problems: Array<{ at: number; message: string }>;
};

/**
 * Adds a list (MKT26). Ones already here are left as they are, so the same
 * list twice adds nothing twice. With `check`, only says what would happen;
 * otherwise one that's wrong stops them all.
 */
export async function importIdeas(tx: OrgTx, input: { kind: unknown; ideas: unknown; check?: unknown }, most = MAX_IDEAS_AT_ONCE): Promise<ImportAnswer> {
  await requireMarketing(tx);
  const kind = requireOneOf(input.kind, "kind", IDEA_KINDS);
  const check = optionalBoolean(input.check, "check") ?? false;
  const list = requireArray(input.ideas, "ideas", most);
  const problems: ImportAnswer["problems"] = [];
  const ideas: Array<{ at: number; idea: IdeaFields }> = [];
  const already: number[] = [];
  const seen = new Set<string>();
  list.forEach((entry, at) => {
    try {
      const idea = cleanIdea(kind, asRecord(entry, "Each idea"));
      const key = sameIdeaKey(kind, idea);
      if (seen.has(key)) already.push(at);
      else ideas.push({ at, idea });
      seen.add(key);
    } catch (error) {
      if (!(error instanceof ValidationError)) throw error;
      problems.push({ at, message: error.message });
    }
  });
  if (problems.length && !check) throw new ValidationError(`Number ${problems[0].at + 1} in the list: ${problems[0].message}`);
  if (!check) await holdStill(tx);
  const here = await alreadyHere(tx, kind, ideas.map(({ idea }) => idea));
  already.push(...ideas.filter((_, index) => here.has(index)).map(({ at }) => at));
  already.sort((a, b) => a - b);
  const fresh = ideas.filter((_, index) => !here.has(index)).map(({ idea }) => idea);
  if (check || !fresh.length) return { added: [], already, problems };
  const added = await insertIdeas(tx, kind, fresh);
  await writeAuditEvent(tx, { eventType: "marketing.ideas_imported", entityType: "marketing_idea", entityId: added[0] ?? "none", details: { kind, added: added.length, already: already.length } });
  return { added, already, problems };
}
