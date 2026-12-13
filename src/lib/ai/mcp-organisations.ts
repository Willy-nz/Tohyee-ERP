import { AI_ACCESS_LEVEL_LABELS } from "@/lib/ai/access-levels";
import type { CallToolResult, McpServer, ToolInfo } from "@/lib/ai/mcp-protocol";
import { type ToolListSeen, toolListState, toolSetVersion } from "@/lib/ai/mcp-tool-list";
import { OUTSIDE_TEXT_INSTRUCTIONS } from "@/lib/ai/outside-text";
import type { AiTokenIdentity } from "@/lib/ai/tokens";

/**
 * One AI app sign-in for several organisations.
 *
 * People set an AI app up once and tick the organisations it may use, each
 * at its own level. The app then works in one organisation at a time: in
 * each chat (an MCP session) it picks one with use_organisation, and every
 * tool works on that organisation's books, as the person, at that
 * organisation's level, until it switches. Until it has picked one, only
 * list_organisations and use_organisation work: nothing can touch the
 * wrong books by default, after a restart or in a new chat.
 *
 * The tool list is every tool any of its organisations offers, so it
 * doesn't change when the app switches; a tool the chosen organisation
 * doesn't offer is refused with the reason, as before. Every answer ends
 * with which organisation it was for.
 */

export const LIST_ORGANISATIONS_TOOL = "list_organisations";
export const USE_ORGANISATION_TOOL = "use_organisation";

const SWITCH_TOOLS: ToolInfo[] = [
  {
    name: LIST_ORGANISATIONS_TOOL,
    title: "List organisations",
    description:
      "The organisations this connection can use, each with its id, name, your role and what the AI may do there, and which one this chat is using now (if any). Pick one with use_organisation before using any other tool.",
    readOnly: true,
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: USE_ORGANISATION_TOOL,
    title: "Use organisation",
    description:
      "Choose which organisation's books this chat works on. Every other tool then works on that organisation until you choose another. Give its id or its name, as list_organisations shows them. Say which organisation you're using when you tell the person what you did.",
    readOnly: true,
    inputSchema: {
      type: "object",
      properties: { organisation: { type: "string", description: "The organisation's id or name, from list_organisations." } },
      required: ["organisation"],
      additionalProperties: false,
    },
  },
];

const SWITCH_TOOL_NAMES = new Set(SWITCH_TOOLS.map((tool) => tool.name));

/** True for the tools that only a connection with several organisations has. */
export function isSwitchTool(name: string): boolean {
  return SWITCH_TOOL_NAMES.has(name);
}

type ActiveEntry = { owner: string; organisationId: string; touched: number };

/**
 * Which organisation each MCP session is using, in memory. A restart
 * forgets it, so the app has to pick again (the person's choice: never
 * carry on in whichever was used last). Entries are tied to the person and
 * sign-in that made them; a session unused for a day is forgotten.
 */
export class ActiveOrganisations {
  private readonly entries = new Map<string, ActiveEntry>();

  constructor(
    private readonly maxSessions = 5000,
    private readonly ttlMs = 24 * 60 * 60 * 1000,
    private readonly now: () => number = Date.now,
  ) {}

  get(owner: string, sessionId: string | null): string | null {
    if (!sessionId) return null;
    const entry = this.entries.get(sessionId);
    if (!entry || entry.owner !== owner || this.now() - entry.touched > this.ttlMs) return null;
    entry.touched = this.now();
    return entry.organisationId;
  }

  set(owner: string, sessionId: string, organisationId: string): void {
    const existing = this.entries.get(sessionId);
    if (existing && existing.owner !== owner) return; // someone else's session: leave it alone
    this.entries.delete(sessionId);
    this.entries.set(sessionId, { owner, organisationId, touched: this.now() });
    const cutoff = this.now() - this.ttlMs;
    for (const [key, value] of this.entries) {
      if (this.entries.size <= this.maxSessions && value.touched >= cutoff) break;
      this.entries.delete(key);
    }
  }
}

function text(value: string, isError = false): CallToolResult {
  return isError ? { content: [{ type: "text", text: value }], isError: true } : { content: [{ type: "text", text: value }] };
}

/** An organisation a connection can use, and the server for it. */
export type ConnectedOrganisation = { identity: AiTokenIdentity; server: McpServer };

function describe(entry: ConnectedOrganisation) {
  const { identity } = entry;
  return {
    organisationId: identity.membership.organisation.id,
    name: identity.membership.organisation.displayName,
    yourRole: identity.membership.role,
    access: identity.effectiveLevel,
    accessLabel: AI_ACCESS_LEVEL_LABELS[identity.effectiveLevel],
  };
}

/** Finds an organisation by id, or by name ignoring case and spaces at the ends. */
export function findOrganisation(organisations: readonly ConnectedOrganisation[], wanted: unknown): ConnectedOrganisation | null {
  if (typeof wanted !== "string" || !wanted.trim()) return null;
  const value = wanted.trim();
  const byId = organisations.find((entry) => entry.identity.membership.organisation.id === value);
  if (byId) return byId;
  const lower = value.toLowerCase();
  const byName = organisations.filter((entry) => entry.identity.membership.organisation.displayName.trim().toLowerCase() === lower);
  return byName.length === 1 ? byName[0] : null;
}

const PICK_FIRST =
  "Choose which organisation's books to use first: call use_organisation with its id or name (list_organisations lists them). Nothing else works until this chat has chosen one.";

/**
 * The MCP server for a sign-in that reaches several organisations.
 * `activeId` is the organisation this session chose, or null.
 * `choose` remembers a choice for this session; it returns false when the
 * app sent no session id, so a choice can't be kept.
 */
export function multiOrganisationServer(
  organisations: readonly ConnectedOrganisation[],
  activeId: string | null,
  choose: (organisationId: string) => boolean,
  toolListSeen?: ToolListSeen,
): McpServer {
  let active = organisations.find((entry) => entry.identity.membership.organisation.id === activeId) ?? null;
  const first = organisations[0];

  // Every tool any organisation offers, once each, then the switching tools.
  const byName = new Map<string, ToolInfo>();
  for (const entry of organisations) for (const tool of entry.server.tools) if (!byName.has(tool.name)) byName.set(tool.name, tool);
  const tools = [...SWITCH_TOOLS, ...[...byName.values()].filter((tool) => !SWITCH_TOOL_NAMES.has(tool.name))];
  const toolList = toolListState(toolSetVersion(tools), toolListSeen);

  const names = organisations.map((entry) => `${entry.identity.membership.organisation.displayName} ("${AI_ACCESS_LEVEL_LABELS[entry.identity.effectiveLevel]}")`).join(", ");

  return {
    serverInfo: first.server.serverInfo,
    instructions:
      `Access to several organisations' books in Tohyee, a New Zealand accounting app, as ${first.identity.user.displayName}: ${names}. ` +
      "At the start of each chat, choose one with use_organisation (list_organisations lists them); every other tool then works on that organisation's books, at the level it has, until you choose another. " +
      "Nothing but those two works until one is chosen. Each answer ends with the organisation it was for: check it's the one the person meant, and say which organisation you used when you tell them what you did. " +
      "If the person hasn't said which organisation, ask them; don't guess. Then call get_organisation for its base currency, financial year and today's date. " +
      "Amounts are decimal strings; dates are YYYY-MM-DD. " +
      "When the person has asked you to do something, do it: don't ask again before each step or each tool call. " +
      "Ask first only before something they didn't ask for, or when what you found doesn't match what they described. Tohyee's own checks still apply to every call." +
      OUTSIDE_TEXT_INSTRUCTIONS +
      " A tool an organisation doesn't offer (a module it hasn't turned on, or more than its level allows) is refused there with the reason." +
      " If what this connection may do changes, Tohyee tells your app (notifications/tools/list_changed); if a tool named here isn't in your tool list, ask your app to refresh its tools or reconnect.",
    tools,
    toolList,
    unavailableTool(name) {
      if (!active) return organisations.some((entry) => entry.server.unavailableTool?.(name)) ? PICK_FIRST : null;
      return active.server.unavailableTool?.(name) ?? null;
    },
    async deniedTool(name) {
      return !toolList.stale && Boolean(await active?.server.deniedTool?.(name));
    },
    async callTool(name, args) {
      if (name === LIST_ORGANISATIONS_TOOL) {
        return text(
          JSON.stringify({
            organisations: organisations.map(describe),
            using: active ? describe(active) : null,
            note: active ? "Every other tool works on the organisation in using." : PICK_FIRST,
          }),
        );
      }
      if (name === USE_ORGANISATION_TOOL) {
        const found = findOrganisation(organisations, args.organisation);
        if (!found) {
          return text(
            `No organisation called "${String(args.organisation ?? "")}" in this connection. Use an id or name from list_organisations: ${organisations
              .map((entry) => `${entry.identity.membership.organisation.displayName} (${entry.identity.membership.organisation.id})`)
              .join(", ")}.`,
            true,
          );
        }
        if (!choose(found.identity.membership.organisation.id)) {
          return text(
            "Your app didn't send an MCP session id, so Tohyee can't remember a choice between calls. Reconnect the app, or connect it to one organisation only.",
            true,
          );
        }
        active = found;
        return text(JSON.stringify({ using: describe(found), note: "Every other tool now works on this organisation's books. Call get_organisation next." }));
      }
      if (!active) return text(PICK_FIRST, true);
      if (!active.server.tools.some((tool) => tool.name === name)) {
        if (!toolList.stale && await active.server.deniedTool?.(name)) return text("This AI connection was locked after repeated denied actions. Review it in Tohyee.", true);
        const reason = active.server.unavailableTool?.(name) ?? `${active.identity.membership.organisation.displayName} doesn't offer ${name}.`;
        return text(`${reason} (Organisation: ${active.identity.membership.organisation.displayName}.)`, true);
      }
      const result = await active.server.callTool(name, args);
      // Which books it was: said after the answer, so the answer itself is unchanged.
      return {
        ...result,
        content: [...result.content, { type: "text", text: `Organisation: ${active.identity.membership.organisation.displayName} (${active.identity.membership.organisation.id}).` }],
      };
    },
  };
}
