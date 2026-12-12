import type { AiTool, ToolContext } from "@/lib/ai/tools";
import { type Actor, type OrgRunner, withOrganisationTransaction } from "@/lib/db/org-transaction";
import type { OrganisationRecord } from "@/lib/organisations/registry";
import { loadMemberNames } from "@/lib/people/names";

/**
 * Runs one AI tool the way the MCP server does: in a transaction of the
 * organisation's as the actor (read-only for a read tool), or step by step
 * for a tool that commits as it goes. `readOnly` forces a read-only
 * transaction, for showing a preview without any chance of a change.
 */
export async function runAiTool(
  tool: AiTool,
  organisation: OrganisationRecord,
  actor: Actor,
  context: ToolContext,
  args: Record<string, unknown>,
  options: { readOnly?: boolean; checkAccess?: () => Promise<void> } = {},
): Promise<unknown> {
  const people = await loadMemberNames(organisation.id);
  const readOnly = options.readOnly ?? tool.readOnly ?? tool.level === "read";
  const run: OrgRunner = async (work) => {
    await options.checkAccess?.();
    return withOrganisationTransaction(organisation, actor, async (tx) => {
      const result = await work(tx);
      // Refuse to commit this step if access was withdrawn while it ran.
      // This narrows the race; it is not a cross-database commit fence.
      await options.checkAccess?.();
      return result;
    }, { people, readOnly });
  };
  return tool.runSteps ? tool.runSteps(run, args, context) : run((tx) => tool.run(tx, args, context));
}
