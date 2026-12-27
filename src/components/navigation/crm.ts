import type { Menu } from "@/components/navigation";
import { SALES_PLATFORMS_HREF } from "@/components/navigation/links";

/**
 * The CRM's top bar (its own app, under /crm); shown only while the CRM is on
 * (MOD1). Routine work up front, the rest under More and Settings, every page
 * still reachable with the same roles.
 */
export const CRM_MENUS: Menu[] = (
  [
    { label: "Home", art: "home", href: "/crm", area: ["/crm"], groups: [] },
    {
      label: "Contacts",
      area: ["/crm/companies", "/crm/people"],
      groups: [
        {
          heading: "Contacts",
          links: [
            { href: "/crm/companies", label: "Companies" },
            { href: "/crm/people", label: "People" },
          ],
        },
      ],
    },
    {
      label: "Sales",
      // Not the CRM card: Home and Contacts have that.
      art: "pipeline",
      area: ["/crm/leads", "/crm/pipeline", "/crm/opportunities", "/crm/forecasts"],
      groups: [
        {
          heading: "Sales",
          links: [
            { href: "/crm/leads", label: "Leads" },
            { href: "/crm/pipeline", label: "Pipeline" },
            { href: "/crm/forecasts", label: "Forecasts" },
          ],
        },
      ],
    },
    { label: "Tasks", href: "/crm/tasks", area: ["/crm/tasks"], groups: [] },
    { label: "Dashboard", href: "/crm/dashboard", area: ["/crm/dashboard"], groups: [] },
    {
      label: "More",
      // Marketing and email: the mail picture, so the CRM card isn't on four menus.
      art: "mail",
      area: ["/crm/campaigns", "/crm/mail", "/crm/messages", "/crm/follow-ups", "/crm/email-templates", "/crm/sequences"],
      groups: [
        {
          heading: "Marketing",
          links: [
            { href: "/crm/campaigns", label: "Campaigns" },
            { href: "/crm/sequences", label: "Sequences", minRole: "admin" },
            { href: "/crm/follow-ups", label: "Follow-ups", minRole: "admin" },
          ],
        },
        {
          heading: "Email and messages",
          links: [
            { href: "/crm/messages", label: "Instagram and Facebook messages", tile: "Messages" },
            { href: "/crm/mail", label: "Email and calendar" },
            { href: "/crm/email-templates", label: "Email templates", minRole: "admin" },
          ],
        },
      ],
    },
    {
      label: "Settings",
      art: "settings",
      area: ["/crm/teams", "/crm/reassign", "/crm/duplicates", "/crm/record-types", "/crm/stages"],
      groups: [
        {
          heading: "Team and data",
          links: [
            { href: "/crm/teams", label: "Teams" },
            { href: "/crm/reassign", label: "Reassign records" },
            { href: "/crm/duplicates", label: "Duplicates" },
          ],
        },
        {
          heading: "Customise",
          links: [
            { href: "/crm/record-types", label: "Record types", minRole: "admin" },
            { href: "/crm/stages", label: "Stages", minRole: "admin" },
          ],
        },
        {
          // Shopify's own settings, in Accounting (where its orders post); not a copy.
          heading: "Integrations",
          links: [{ href: SALES_PLATFORMS_HREF, label: "Sales platforms (Shopify)", module: "accounting" }],
        },
      ],
    },
  ] satisfies Menu[]
).map((menu) => ({ ...menu, module: "crm" as const }));
