import { farmStaffAllows, farmStaffInstructions, farmStaffRefusal, isFarmStaff } from "@/lib/ai/farm-staff";
import { plainDatabaseError } from "@/lib/db/plain-errors";
import { markOutsideText, OUTSIDE_TEXT_INSTRUCTIONS } from "@/lib/ai/outside-text";
import { holdForApproval } from "@/lib/ai/action-approval-run";
import { runAiTool } from "@/lib/ai/run-tool";
import { AI_TOOL_SCOPE_HELP, AI_TOOL_SCOPE_LABELS, outsideScopeMessage, scopeAllows } from "@/lib/ai/tool-scopes";
import packageJson from "../../../package.json";
import { AI_ACCESS_LEVEL_AI_WORDS, AI_ACCESS_LEVEL_LABELS, levelAllows, roleNeededFor } from "@/lib/ai/access-levels";
import { findAiTool, toolsForLevel } from "@/lib/ai/catalogue";
import { boundedJson, MAX_TOOL_TEXT } from "@/lib/ai/limits";
import { privateMailTools } from "@/lib/ai/private-mail-tools";
import type { CallToolResult, McpServer, ToolContent, ToolInfo } from "@/lib/ai/mcp-protocol";
import { type ToolListSeen, toolListState, toolSetVersion } from "@/lib/ai/mcp-tool-list";
import { moduleHidesTool, toolGroupStatuses, type ToolModules } from "@/lib/ai/tool-modules";
import { ToolFileAnswer } from "@/lib/ai/tools";
import { aiActor, aiKeyVia, type AiTokenIdentity } from "@/lib/ai/tokens";
import { type Role, roleAtLeast } from "@/lib/auth/roles";
import { HttpError } from "@/lib/errors";

function text(value: string, isError = false): CallToolResult {
  return isError ? { content: [{ type: "text", text: value }], isError: true } : { content: [{ type: "text", text: value }] };
}

/** A file as MCP content: pictures the AI can see as images, PDFs and HEIC as an embedded resource. */
function fileContent(file: ToolFileAnswer["file"]): ToolContent {
  const data = file.content.toString("base64");
  return file.contentType === "image/jpeg" || file.contentType === "image/png"
    ? { type: "image", data, mimeType: file.contentType }
    : { type: "resource", resource: { uri: file.uri, mimeType: file.contentType, blob: data } };
}

export { aiKeyVia } from "@/lib/ai/tokens";

/**
 * What the AI is told about Analytics, only when its
 * tools are offered: it can build reports itself instead of sending the
 * person to do it.
 */
export function analyticsWords(offered: readonly string[]): string {
  if (!offered.includes("list_analytics_tables") && !offered.includes("list_analytics_dashboards")) return "";
  const builds = offered.includes("create_analytics_dashboard");
  return (
    " Analytics: list_analytics_tables gives the tables this person can use (the books, Shopify, Google Analytics, Meta, files and databases) with their fields and a guide to tiles; " +
    "run_analytics_query asks one a question, and get_analytics_dashboard reads a report with its figures." +
    (builds
      ? " When asked for a dashboard or report, build an Analytics report; tables you made with save_dataset are in Analytics as tohyee_ai_<name> once the books are refreshed. You can build Analytics reports yourself: read analytics_format_guide first (layout, formats, templates), then create_analytics_dashboard makes one (or create_analytics_dashboard_from_template starts from a ready-made one) and update_analytics_dashboard adds, changes and reorders tiles. Every tile is run before it's saved, and each change goes into the report's History, marked as made through the AI, where a person can put an earlier version back. You can't see a report, so each save and get_analytics_dashboard returns designNotes when something would look wrong to a person: fix those before you say it's done. suggest_analytics_commentary adds a commentary box that a person accepts before report viewers see it. It can also set the report's theme, pages and slicers and take tiles off (a person can put them back from History). add_analytics_image puts a picture on a report (a JPG or PNG left for the AI, a photo in the Work folder, a picture already on a report, a public https address such as the organisation's own website, or base64), and change_analytics_picture fades, moves or removes one. People change sharing in Tohyee; at Full access delete_analytics_dashboard deletes a report the person asked to delete, after a preview."
      : "") +
    (offered.includes("refresh_analytics_sources")
      ? " refresh_analytics_sources loads the latest data for a report's sources or named tables, as Refresh now does; it never changes a connection or schedule."
      : "")
  );
}


/**
 * The MCP server for one AI key: its owner's organisation, as its owner, one
 * transaction per tool call. The tools offered are the ones the key's level,
 * capped by its owner's role now, allows. Read tools run in a
 * read-only transaction; the others in a normal one, noted as
 * done through the key. A batch tool commits each of
 * its steps in a transaction of its own, so its progress survives a lost
 * answer.
 */
export function mcpServerFor(
  identity: AiTokenIdentity,
  options: { privateMail?: boolean; toolListSeen?: ToolListSeen; modules?: ToolModules | null; checkAccess?: () => Promise<void>; dispatch?: <T>(run: () => Promise<T>) => Promise<T>; deniedTool?: (name: string) => Promise<boolean> } = {},
): McpServer {
  const organisation = identity.membership.organisation;
  const level = identity.effectiveLevel;
  const roleAllows = (tool: { minRole?: Role }) => !tool.minRole || roleAtLeast(identity.membership.role, tool.minRole);
  // The Owner's own mail, only for a key they gave the private-mail scope; checked again on each call.
  const mailTools = options.privateMail ? privateMailTools(identity).filter((tool) => levelAllows(level, tool.level)) : [];
  const findTool = (name: unknown) => findAiTool(name) ?? mailTools.find((tool) => tool.name === name) ?? null;
  // Only the tools for modules the organisation has on; null (not known) hides nothing.
  const modules = options.modules ?? null;
  const moduleAllows = (tool: { name: string }) => moduleHidesTool(tool.name, modules) === null;
  // What the key or connection is for: "Reports only" narrows the list; nothing is added.
  const scope = identity.toolScope ?? null;
  // Farm staff: the field-work tools their screens allow, and nothing else.
  const farmStaff = isFarmStaff(identity.membership.role);
  const tools = farmStaff
    ? toolsForLevel(level).filter((tool) => farmStaffAllows(tool.name, level) && moduleAllows(tool))
    : [...toolsForLevel(level).filter((tool) => roleAllows(tool) && moduleAllows(tool) && scopeAllows(scope, tool.name)), ...(scope ? [] : mailTools)];
  const offered: ToolInfo[] = tools.map((tool) => ({ ...tool, readOnly: tool.readOnly ?? tool.level === "read" }));
  // What the client holds against what this connection has now.
  const toolList = toolListState(toolSetVersion(offered), options.toolListSeen);
  return {
    serverInfo: { name: "tohyee", title: "Tohyee", version: packageJson.version },
    instructions: farmStaff
      ? farmStaffInstructions(organisation.displayName, identity.user.displayName, level) + OUTSIDE_TEXT_INSTRUCTIONS
      : `Access to ${organisation.displayName}'s books in Tohyee, a New Zealand accounting app, ` +
      `as ${identity.user.displayName} (${identity.membership.role}), at the level "${AI_ACCESS_LEVEL_LABELS[level]}". ${AI_ACCESS_LEVEL_AI_WORDS[level]} ` +
      (scope ? `This connection is "${AI_TOOL_SCOPE_LABELS[scope]}": ${AI_TOOL_SCOPE_HELP[scope]} ` : "") +
      "Call get_organisation first for the base currency, financial year and today's date. " +
      "Amounts are decimal strings; dates are YYYY-MM-DD. " +
      // the owner, 4 Nov 2026: stop asking permission for every single thing.
      "When the person has asked you to do something, do it: don't ask again before each step or each tool call. " +
      "Ask first only before something they didn't ask for, or when what you found doesn't match what they described. Tohyee's own checks still apply to every call." +
      (mailTools.length
        ? ` You can also search and read ${(identity.person ?? identity.user).displayName}'s own private mail (search_my_mail, read_my_mail, and an attachment with read_my_mail_attachment), for them alone: say which email you used, and never pass what's in it to anyone else. Farm and business records in it (a herd test, a soil test, a supplier's details) go into Tohyee through their own tools, as its Owner chose; nothing else of it does.`
        : "") +
      OUTSIDE_TEXT_INSTRUCTIONS +
      analyticsWords(offered.map((tool) => tool.name)) +
      " Tools for modules this organisation hasn't turned on (such as Farming or Livestock) aren't offered; get_organisation's toolGroups says which are hidden and why." +
      " If what this connection may do changes, Tohyee tells your app (notifications/tools/list_changed); if a tool named here isn't in your tool list, ask your app to refresh its tools or reconnect.",
    tools: offered,
    toolList,
    deniedTool: options.deniedTool,
    unavailableTool(name) {
      const tool = findTool(name);
      if (!tool) return null;
      const hiddenByModule = mailTools.some((mailTool) => mailTool.name === tool.name) ? null : moduleHidesTool(tool.name, modules);
      if (hiddenByModule) return hiddenByModule;
      if (farmStaff && !farmStaffAllows(tool.name, "draft")) return farmStaffRefusal(tool.name);
      if (scope && !scopeAllows(scope, tool.name)) return outsideScopeMessage(scope, tool.name);
      if (!roleAllows(tool)) return `${name} is only for owners and admins; this key's owner isn't one now.`;
      return levelAllows(level, tool.level)
        ? null
        : `${name} needs an AI key with "${AI_ACCESS_LEVEL_LABELS[tool.level]}" access and ${roleNeededFor(tool.level)}; this key is "${AI_ACCESS_LEVEL_LABELS[level]}".`;
    },
    async callTool(name, args) {
      const tool = findTool(name);
      // Checked again here: tools/list and tools/call are separate requests.
      if (!tool || !levelAllows(level, tool.level) || !roleAllows(tool)) return text(`This key can't use ${name}.`, true);
      if (!offered.some((offeredTool) => offeredTool.name === tool.name)) {
        if (farmStaff && !farmStaffAllows(tool.name, "draft")) return text(farmStaffRefusal(tool.name), true);
        return text(moduleHidesTool(tool.name, modules) ?? (scope && !scopeAllows(scope, tool.name) ? outsideScopeMessage(scope, tool.name) : `This key can't use ${name}.`), true);
      }
      const run = async (): Promise<CallToolResult> => {
        await options.checkAccess?.();
        const actor = aiActor(identity);
        const context = {
          role: identity.membership.role,
          organisationId: organisation.id,
          source: `ai-${identity.tokenId}`,
          accessLevel: level,
          grantedAccessLevel: identity.accessLevel,
          toolList: { ...toolList, toolNames: offered.map((offeredTool) => offeredTool.name), toolGroups: toolGroupStatuses(modules) },
          organisation,
          actor,
        };
        // A person approves the AI's voids, deletes and roll-backs when the organisation says so.
        const held = await holdForApproval(tool, organisation, actor, context, args, { tokenId: identity.tokenId, via: aiKeyVia(identity) }, options.checkAccess);
        if (held) {
          await options.checkAccess?.();
          return text(JSON.stringify(held));
        }
        // A tool that works in steps (a durable batch) commits each step on its own.
        const result = await runAiTool(tool, organisation, actor, context, args, { checkAccess: options.checkAccess });
        await options.checkAccess?.();
        // Text from outside the organisation is marked as such.
        const answer = markOutsideText(tool.name, result instanceof ToolFileAnswer ? result.answer : result);
        const json = boundedJson(answer);
        if (json === null) {
          return text(
            `That answer is more than ${MAX_TOOL_TEXT.toLocaleString("en-NZ")} characters. Ask for a shorter date range, a lower limit or a filter.`,
            true,
          );
        }
        if (result instanceof ToolFileAnswer) return { content: [{ type: "text", text: json }, fileContent(result.file), ...result.more.map(fileContent)] };
        return text(json);
      };
      try {
        return await (options.dispatch ? options.dispatch(run) : run());
      } catch (error) {
        if (error instanceof HttpError) return text(error.message, true);
        // The database refused it: a rule Tohyee wrote says which; anything else gets a plain sentence.
        const refused = plainDatabaseError(error, `the AI tool ${name}`);
        if (refused) return text(refused, true);
        console.error("[tohyee] MCP tool failed:", name, error);
        return text("Something went wrong on the Tohyee server answering that. The server logs have the details.", true);
      }
    },
  };
}
