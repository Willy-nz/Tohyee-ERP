import { ANALYTICS_TOOLS } from "@/lib/ai/tool-modules/analytics";
import { CHAT_TOOLS } from "@/lib/ai/tool-modules/chat";
import { CRM_TOOLS } from "@/lib/ai/tool-modules/crm";
import { FARMING_TOOLS } from "@/lib/ai/tool-modules/farming";
import { LIVESTOCK_TOOLS } from "@/lib/ai/tool-modules/livestock";
import { TRACKING_TOOLS } from "@/lib/ai/tool-modules/tracking";
import { MARKETING_TOOLS } from "@/lib/ai/tool-modules/marketing";
import { WORKSHOP_TOOLS } from "@/lib/ai/tool-modules/workshop";
import type { OrgTx } from "@/lib/db/org-transaction";

export { ANALYTICS_TOOLS, FARMING_TOOLS, LIVESTOCK_TOOLS, TRACKING_TOOLS, WORKSHOP_TOOLS };

/**
 * Which AI tools an organisation's modules offer.
 *
 * The MCP tool list follows the same module switches as the app's menus
 * (src/components/navigation.ts, src/components/modules.tsx): an
 * organisation that doesn't farm isn't offered farm tools, one without
 * livestock isn't offered livestock tools, and so on. The tool list's
 * version is a hash of the tools offered, so switching a
 * module on or off changes the version and the client is told
 * (notifications/tools/list_changed). Calls to a hidden tool are refused
 * with the reason. This narrows what's offered; it never grants anything
 * (access level and role still decide).
 *
 * Each module's tools are a list in its own file in ./tool-modules/.
 */

/** The module switches the tool list follows, as the menus see them (Settings › Modules). */
export type ToolModules = {
  /** Accounting (MOD2): false only when it's been turned off. */
  accounting: boolean;
  /** Farming: needs Accounting. */
  farming: boolean;
  /** Workshop: made-to-order jobs; needs Accounting. Left out means off. */
  workshop?: boolean;
  /** Livestock: part of Accounting. */
  livestock: boolean;
  /** Advanced reporting: tracking categories and custom fields. */
  reporting: boolean;
  /** Not-for-profit: fund tracking. */
  notForProfit: boolean;
  /** Analytics: its own module, apart from Accounting. */
  analytics: boolean;
  /** Chat (TCH1): the team chat, its own module. Left out means off. */
  chat?: boolean;
  /** The CRM: its own module. Left out means off. */
  crm?: boolean;
  /** Marketing: its own app. Left out means off. */
  marketing?: boolean;
};

export type ToolGroupKey = "accounting" | "farming" | "livestock" | "tracking" | "analytics" | "chat" | "crm" | "marketing" | "workshop";

type ToolGroup = {
  key: ToolGroupKey;
  label: string;
  /** Tool names in this group (accounting is every catalogue tool not in another group or ALWAYS_OFFERED). */
  tools: readonly string[];
  /** Null when the group is on; otherwise why it's hidden, in words for the AI. */
  hiddenBecause(modules: ToolModules): string | null;
};

/** Offered whatever modules are on: the organisation itself, and the AI's own workspace (files, tables, dashboards). */
export const ALWAYS_OFFERED: readonly string[] = [
  "get_organisation",
  "get_organisation_directory",
  "list_ai_uploads",
  "read_ai_upload",
  "list_work_photos",
  "get_work_photo",
  "get_home_kitchen",
  "get_home_kitchen_photo",
  "update_home_kitchen",
  "list_datasets",
  "query_dataset",
  "list_ai_dashboards",
  "get_ai_dashboard",
  "save_dataset",
  "add_dataset_rows",
];

const ACCOUNTING_OFF = "Accounting is turned off for this organisation (Settings › Modules).";

const GROUPS: readonly ToolGroup[] = [
  {
    key: "workshop",
    label: "Workshop (made-to-order jobs, casting and plating batches)",
    tools: WORKSHOP_TOOLS,
    hiddenBecause: (modules) =>
      !modules.accounting ? ACCOUNTING_OFF : modules.workshop ? null : "Workshop is turned off for this organisation (Settings › Modules).",
  },
  {
    key: "farming",
    label: "Farming (farms, paddocks, pasture, soil, fertiliser, farm notebook)",
    tools: FARMING_TOOLS,
    hiddenBecause: (modules) =>
      !modules.accounting ? ACCOUNTING_OFF : modules.farming ? null : "Farming is turned off for this organisation (Settings › Modules).",
  },
  {
    key: "livestock",
    label: "Livestock (stock on hand, movements)",
    tools: LIVESTOCK_TOOLS,
    hiddenBecause: (modules) =>
      !modules.accounting ? ACCOUNTING_OFF : modules.livestock ? null : "Livestock is turned off for this organisation (Settings › Modules).",
  },
  {
    key: "tracking",
    label: "Tracking categories",
    tools: TRACKING_TOOLS,
    hiddenBecause: (modules) =>
      !modules.accounting
        ? ACCOUNTING_OFF
        : modules.reporting
          ? null
          : "Tracking categories come with Advanced reporting, which is turned off for this organisation (Settings › Modules).",
  },
  {
    key: "analytics",
    label: "Analytics (reports over the books, Shopify, Google, Meta, files and databases)",
    tools: ANALYTICS_TOOLS,
    hiddenBecause: (modules) => (modules.analytics ? null : "Analytics is turned off for this organisation (Settings › Modules)."),
  },
  {
    key: "chat",
    label: "Chat (Everyone, spaces and direct messages)",
    tools: CHAT_TOOLS,
    hiddenBecause: (modules) => (modules.chat ? null : "Chat is turned off for this organisation (Settings › Modules)."),
  },
  {
    key: "crm",
    label: "CRM (people, leads, notes, and Instagram and Facebook messages)",
    tools: CRM_TOOLS,
    hiddenBecause: (modules) => (modules.crm ? null : "The CRM is turned off for this organisation (Settings › Modules)."),
  },
  {
    key: "marketing",
    label: "Marketing (campaigns, making ads, views and what ads cost)",
    tools: MARKETING_TOOLS,
    hiddenBecause: (modules) => (modules.marketing ? null : "Marketing is turned off for this organisation (Settings › Modules)."),
  },
];

const ACCOUNTING_GROUP: ToolGroup = {
  key: "accounting",
  label: "Accounting (invoices, bills, banking, reports, GST, and the rest of the books)",
  tools: [],
  hiddenBecause: (modules) => (modules.accounting ? null : ACCOUNTING_OFF),
};

/** The group a tool belongs to, or null for one that's always offered (and tools that aren't in the catalogue, like private mail). */
export function toolGroupOf(name: string): ToolGroup | null {
  if (ALWAYS_OFFERED.includes(name)) return null;
  return GROUPS.find((group) => group.tools.includes(name)) ?? ACCOUNTING_GROUP;
}

/** Why the organisation's modules hide this tool, or null when they don't. */
export function moduleHidesTool(name: string, modules: ToolModules | null): string | null {
  if (!modules) return null;
  const group = toolGroupOf(name);
  const reason = group?.hiddenBecause(modules) ?? null;
  return reason ? `${name} isn't offered: ${reason}` : null;
}

/** For get_organisation: each tool group, whether it's offered, and why not. */
export type ToolGroupStatus = { group: ToolGroupKey; label: string; offered: boolean; hiddenBecause?: string };

export function toolGroupStatuses(modules: ToolModules | null): ToolGroupStatus[] {
  return [ACCOUNTING_GROUP, ...GROUPS].map((group) => {
    const reason = modules ? group.hiddenBecause(modules) : null;
    return reason ? { group: group.key, label: group.label, offered: false, hiddenBecause: reason } : { group: group.key, label: group.label, offered: true };
  });
}

type ModuleRow = {
  accounting_enabled: boolean;
  farming_enabled: boolean;
  workshop_enabled?: boolean;
  livestock_enabled: boolean;
  advanced_features: boolean;
  not_for_profit_enabled: boolean;
  analytics_enabled: boolean;
  chat_enabled?: boolean;
  crm_enabled?: boolean;
  marketing_enabled?: boolean;
};

/** The switches from organisation_settings, as useModules (the menus) reads them: Farming and Livestock need Accounting. */
export function toolModulesFrom(row: ModuleRow): ToolModules {
  const accounting = row.accounting_enabled !== false;
  return {
    accounting,
    farming: accounting && row.farming_enabled === true,
    workshop: accounting && row.workshop_enabled === true,
    livestock: accounting && row.livestock_enabled === true,
    reporting: row.advanced_features === true,
    notForProfit: row.not_for_profit_enabled === true,
    analytics: row.analytics_enabled === true,
    chat: row.chat_enabled === true,
    crm: row.crm_enabled === true,
    marketing: row.marketing_enabled === true,
  };
}

export async function loadToolModules(tx: OrgTx): Promise<ToolModules> {
  const result = await tx.query<ModuleRow>(
    `select accounting_enabled, advanced_features, not_for_profit_enabled, analytics_enabled, crm_enabled,
            coalesce((select enabled from livestock_settings where id = true), false) as livestock_enabled,
            coalesce((select enabled from farming_settings where id = true), false) as farming_enabled,
            coalesce((select enabled from workshop_settings where id = true), false) as workshop_enabled,
            coalesce((select enabled from team_chat_settings where id = true), false) as chat_enabled,
            coalesce((select enabled from marketing_settings where id = true), false) as marketing_enabled
       from organisation_settings where id = true`,
  );
  const row = result.rows[0];
  return row
    ? toolModulesFrom(row)
    : { accounting: true, farming: false, livestock: false, reporting: false, notForProfit: false, analytics: false };
}
