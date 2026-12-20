"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./payroll-employees.module.css";

/** Every page here renders PayrollAccessGate, which shows this strip (see payroll-form-rules.test.ts). */
export const PAYROLL_TABS = [
  { href: "/operations/payroll/pay-runs", label: "Pay runs" },
  { href: "/operations/payroll/ird-payments", label: "IRD payments" },
  { href: "/operations/payroll/leave", label: "Leave" },
  { href: "/operations/payroll/employees", label: "Employees" },
  { href: "/operations/payroll/reports", label: "Reports" },
  { href: "/operations/payroll/workforce-budget", label: "Workforce budget" },
  { href: "/operations/payroll/groups", label: "Groups" },
  { href: "/operations/payroll/pay-items", label: "Pay items" },
] as const;

/** Shared section strip across Payroll screens for one-click switching between workflows. */
export function PayrollNav() {
  const pathname = usePathname() ?? "";
  if (!pathname.startsWith("/operations/payroll") || pathname.includes("/payslips/")) return null;
  return (
    <nav aria-label="Payroll sections" className={styles.subNav}>
      {PAYROLL_TABS.map((tab) => {
        const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            aria-current={active ? "page" : undefined}
            className={`${styles.subNavLink} ${active ? styles.subNavLinkActive : ""}`}
            href={tab.href}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
