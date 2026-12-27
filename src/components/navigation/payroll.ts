import type { Menu } from "@/components/navigation";
import { section } from "@/components/navigation/links";

export const PAYROLL_MENU: Menu = {
  label: "Payroll",
  module: "payroll",
  groups: [
    {
      heading: "Pay",
      links: [
        ...section("Pay runs", [
          { href: "/operations/payroll/pay-runs", label: "Pay runs", minRole: "bookkeeper" },
          { href: "/operations/payroll/ird-payments", label: "IRD payments", minRole: "bookkeeper" },
        ]),
        ...section("Time", [
          { href: "/operations/payroll/rosters", label: "Rosters", minRole: "bookkeeper" },
          { href: "/operations/payroll/my-shifts", label: "My shifts", minRole: "viewer" },
          { href: "/operations/payroll/clock-ins", label: "Clock-ins", minRole: "bookkeeper" },
          { href: "/operations/payroll/timesheets", label: "Timesheets", minRole: "viewer" },
        ]),
        ...section("Leave", [
          { href: "/operations/payroll/leave-requests", label: "Leave requests", minRole: "viewer" },
          { href: "/operations/payroll/leave", label: "Leave", minRole: "bookkeeper" },
        ]),
      ],
    },
    {
      heading: "People and reports",
      links: [
        { href: "/operations/payroll/employees", label: "Employees", minRole: "bookkeeper" },
        { href: "/operations/payroll/reports", label: "Reports", minRole: "bookkeeper" },
        { href: "/operations/payroll/workforce-budget", label: "Workforce budget", minRole: "bookkeeper" },
      ],
    },
    {
      heading: "Settings",
      links: [
        { href: "/operations/payroll/groups", label: "Pay groups and employee groups", minRole: "bookkeeper" },
        { href: "/operations/payroll/pay-items", label: "Pay items", minRole: "bookkeeper" },
        { href: "/operations/settings/bank-files", label: "Bank file settings", minRole: "bookkeeper" },
        { href: "/operations/settings/payroll-access", label: "Payroll access", minRole: "admin" },
      ],
    },
  ],
};
