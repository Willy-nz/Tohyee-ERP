import type { Menu, MenuGroup } from "@/components/navigation";
import { ALL_SETTINGS_HREF } from "@/components/navigation/links";

export const SETTINGS_MENU: Menu = {
  label: "Settings",
  groups: [
    {
      // The most used settings; the rest are on the All settings page (SETTINGS).
      heading: "Settings",
      links: [
        { href: "/operations/settings", label: "Organisation settings", minRole: "admin" },
        { href: "/operations/members", label: "People and roles", minRole: "admin" },
        { href: "/operations/settings/email", label: "Email", minRole: "admin" },
        { href: "/operations/settings/sales-platforms", label: "Sales platforms" },
        { href: "/operations/settings/import", label: "Import and export", minRole: "admin" },
        { href: ALL_SETTINGS_HREF, label: "All settings" },
      ],
    },
  ],
};

/** Every setting, as the All settings page's cards of 2-6 links. */
export const SETTINGS: MenuGroup[] = [
  {
    heading: "Organisation",
    links: [
      { href: "/operations/settings", label: "Organisation settings", minRole: "admin" },
      { href: "/operations/modules", label: "Modules", minRole: "admin" },
      { href: "/operations/settings/email", label: "Email", minRole: "admin" },
      { href: "/operations/settings/import", label: "Import and export", minRole: "admin" },
      { href: "/operations/settings/powerpoint", label: "PowerPoint add-in", minRole: "admin" },
    ],
  },
  {
    heading: "People and access",
    links: [
      { href: "/operations/members", label: "People and roles", minRole: "admin" },
      { href: "/operations/members/hire", label: "Hire help", minRole: "admin" },
      { href: "/operations/settings/payroll-access", label: "Payroll access", minRole: "admin" },
      { href: "/operations/settings/approval-rules", label: "Approval rules" },
    ],
  },
  {
    heading: "Sales and payments",
    links: [
      { href: "/operations/settings/customers", label: "Payment terms and customers", minRole: "admin" },
      { href: "/operations/settings/salespeople", label: "Salespeople", minRole: "admin", module: "reporting" },
      { href: "/operations/settings/sales-platforms", label: "Sales platforms" },
      { href: "/operations/settings/online-payments", label: "Online payments" },
    ],
  },
  {
    heading: "Accounting setup",
    links: [
      { href: "/operations/settings/tracking", label: "Tracking categories", minRole: "admin", module: "reporting" },
      { href: "/operations/settings/custom-fields", label: "Custom fields", minRole: "admin", module: "reporting" },
      { href: "/operations/settings/bank-files", label: "Bank files", minRole: "bookkeeper" },
      { href: "/operations/settings/kilometre-rates", label: "Kilometre rates" },
    ],
  },
  {
    heading: "Assets and livestock",
    links: [
      { href: "/operations/fixed-assets/types", label: "Fixed asset types", minRole: "admin" },
      { href: "/operations/livestock/settings", label: "Livestock", module: "livestock" },
    ],
  },
  {
    heading: "Farm",
    links: [
      // Set up on the farm Map since.
      { href: "/operations/farm/map?aerial=1", label: "Aerial photos for farm maps", minRole: "admin", module: "farming" },
      { href: "/operations/settings/weather", label: "Weather (MetService)", minRole: "admin", module: "farming" },
    ],
  },
  {
    heading: "CRM",
    links: [
      { href: "/crm/record-types", label: "CRM record types", minRole: "admin", module: "crm" },
      { href: "/crm/stages", label: "CRM opportunity stages", minRole: "admin", module: "crm" },
    ],
  },
];
