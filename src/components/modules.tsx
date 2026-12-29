"use client";

import Link from "next/link";
import { IllustratedIcon, type IllustratedIconName } from "@/components/illustrated-icon";
import { type ReactNode, useEffect, useState } from "react";
import { useApiData } from "@/components/hooks";
import { Badge, Button, Card, Notice, ui } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import type { OrganisationSettings } from "@/lib/organisations/settings";
import { useWorkspace } from "@/components/workspace";
import { useConfirm } from "@/components/confirm-dialog";

/**
 * The modules switched on per organisation. Accounting is on unless the
 * organisation only uses the CRM or Analytics; Tax is the GST
 * registration switch.
 */
export type Modules = {
  crm: boolean;
  reporting: boolean;
  notForProfit: boolean;
  analytics: boolean;
  /** Registered for GST at any time: the GST return and GST audit show. */
  gst: boolean;
  /** Livestock, part of Accounting. */
  livestock?: boolean;
  /** Farming: farms, paddocks and maps; needs Accounting. */
  farming?: boolean;
  /** Workshop: made-to-order jobs; needs Accounting. */
  workshop?: boolean;
  /** Marketing (MKT1): its own app. */
  marketing?: boolean;
  /** Accounting (MOD2): false only when it's been turned off; left out means on. */
  accounting?: boolean;
  /** Payroll (PAO1): in Accounting's menus while Accounting is on, its own app while it's off. Left out means on. */
  payroll?: boolean;
  /** Chat (TCH1, TCH10): Everyone, spaces and direct messages, its own app. */
  chat?: boolean;
};

const CHANGED = "tohyee:modules-changed";

/** Which optional modules are on for an organisation. Updates when they're switched. */
export function useModules(organisationId: string | null): Modules | null {
  const { current } = useWorkspace();
  // Report viewers see only shared dashboards, not the organisation's settings.
  const reportViewer = current?.id === organisationId && current?.role === "report_viewer";
  // Sales reps and managers use the CRM only: whether it's on comes from the CRM, not the settings.
  const salesRole = current?.id === organisationId && (current?.role === "sales_rep" || current?.role === "sales_manager");
  const settings = useApiData<{ settings: OrganisationSettings }>(
    organisationId && !reportViewer && !salesRole && current?.role !== "farm_worker" ? `/api/organisations/${organisationId}/settings` : null,
  );
  // Farm staff do field work only: Farming, without asking for the organisation's settings.
  const farmWorker = current?.id === organisationId && current?.role === "farm_worker";
  const crmTeam = useApiData<{ crmEnabled: boolean }>(organisationId && salesRole ? "/api/crm/team" : null, organisationId ? { organisationId } : {});
  // Sales roles can't read the settings, so whether Chat is on comes from Chat itself (TCH6).
  const salesChat = useApiData<{ enabled: boolean }>(organisationId && salesRole ? "/api/chat/unread" : null, organisationId ? { organisationId } : {});
  const { reload } = settings;
  useEffect(() => {
    window.addEventListener(CHANGED, reload);
    return () => window.removeEventListener(CHANGED, reload);
  }, [reload]);
  if (reportViewer) return { crm: false, reporting: false, notForProfit: false, analytics: true, gst: false, accounting: false, payroll: false };
  if (farmWorker) return { crm: false, reporting: false, notForProfit: false, analytics: false, gst: false, livestock: false, farming: true, payroll: false };
  if (salesRole) return crmTeam.data ? { crm: crmTeam.data.crmEnabled, reporting: false, notForProfit: false, analytics: false, gst: false, accounting: false, payroll: false, chat: salesChat.data?.enabled === true } : null;
  if (!settings.data) return null;
  return {
    crm: settings.data.settings.crmEnabled,
    reporting: settings.data.settings.advancedFeatures,
    notForProfit: settings.data.settings.notForProfitEnabled,
    analytics: settings.data.settings.analyticsEnabled,
    gst: settings.data.settings.gstRegistered,
    accounting: settings.data.settings.accountingEnabled,
    payroll: settings.data.settings.payrollEnabled !== false,
    livestock: settings.data.settings.accountingEnabled && settings.data.settings.livestockEnabled,
    farming: settings.data.settings.accountingEnabled && settings.data.settings.farmingEnabled,
    workshop: settings.data.settings.accountingEnabled && settings.data.settings.workshopEnabled,
    chat: settings.data.settings.chatEnabled === true,
    marketing: settings.data.settings.marketingEnabled === true,
  };
}

type ModuleRow = {
  icon: IllustratedIconName;
  key: keyof Modules;
  setting: "crmEnabled" | "advancedFeatures" | "notForProfitEnabled" | "analyticsEnabled";
  title: string;
  description: string;
  links: Array<{ href: string; label: string }>;
};

const OPTIONAL: ModuleRow[] = [
  {
    icon: "crm",
    key: "crm",
    setting: "crmEnabled",
    title: "CRM",
    description:
      "Companies and the people who work there, prospects, an opportunities pipeline that turns won work into invoices, tasks, calls, meetings and notes, and a timeline for every company.",
    links: [
      { href: "/crm/companies", label: "Companies" },
      { href: "/crm/pipeline", label: "Pipeline" },
    ],
  },
  {
    icon: "analytics",
    key: "analytics",
    setting: "analyticsEnabled",
    title: "Analytics",
    description:
      "Load CSV files from a folder on the server (sales exports, emailed reports, anything with rows and columns) every night, and build dashboards from them: charts, tables and key figures with date ranges and slicers. A server admin chooses the folder.",
    links: [
      { href: "/analytics", label: "Reports" },
      { href: "/analytics/sources", label: "Data sources" },
      { href: "/analytics/shaping", label: "Prepare data" },
    ],
  },
  {
    icon: "reports",
    key: "reporting",
    setting: "advancedFeatures",
    title: "Advanced reporting",
    description:
      "For bigger organisations: tracking categories (Department, Class, Location and segments of your own) on every line with the profit and loss split and filtered by them, custom fields, salespeople with sales by salesperson, and richer customers (credit limits, groups, price levels, parent customers).",
    links: [
      { href: "/operations/settings/tracking", label: "Tracking categories" },
      { href: "/operations/settings/custom-fields", label: "Custom fields" },
      { href: "/operations/settings/salespeople", label: "Salespeople" },
      { href: "/operations/settings/customers", label: "Customers" },
    ],
  },
  {
    icon: "accounting",
    key: "notForProfit",
    setting: "notForProfitEnabled",
    title: "Not-for-profit",
    description:
      "Use a Fund tracking category to split income and expenses, and assign budgets to funds. Turn on Advanced reporting too to tag lines. Grant recognition, donation receipts, fund equity balances and PBE reports are not supported yet.",
    links: [
      { href: "/operations/settings/tracking", label: "Set up fund tracking" },
      { href: "/operations/reports?report=pnl", label: "Profit and loss" },
      { href: "/operations/budgets", label: "Budgets by fund" },
      { href: "/operations/reports?view=custom", label: "Custom reports" },
    ],
  },
];

/** Modules (Settings, and the account menu in every app). Turning a module off hides it; anything entered is kept. */
export function ModulesCard({ organisationId }: { organisationId: string }) {
  const settings = useApiData<{ settings: OrganisationSettings }>(`/api/organisations/${organisationId}/settings`);
  const confirm = useConfirm();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function save(key: string, body: Record<string, boolean>) {
    setBusy(key);
    setError(null);
    try {
      await api(`/api/organisations/${organisationId}/settings`, { method: "PATCH", body });
      settings.reload();
      window.dispatchEvent(new Event(CHANGED));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  }
  async function toggleAccounting(on: boolean) {
    if (on && current) {
      // MOD5, MOD6: what else goes off, and what pauses.
      const alsoOff = [current.advancedFeatures ? "Advanced reporting" : null, current.notForProfitEnabled ? "Not-for-profit" : null].filter(Boolean);
      const message = [
        "Turn Accounting off? Everything already entered is kept and shows again when it's turned back on.",
        alsoOff.length ? `${alsoOff.join(" and ")} need${alsoOff.length === 1 ? "s" : ""} Accounting, so ${alsoOff.length === 1 ? "it turns" : "they turn"} off too.` : null,
        "Bank feeds, Shopify and WooCommerce syncs and repeating invoices and bills pause until it's back on, then carry on from where they stopped.",
      ]
        .filter(Boolean)
        .join(" ");
      if (!(await confirm(message))) return;
    }
    await save("accounting", { accountingEnabled: !on });
  }
  const current = settings.data?.settings;
  const accountingOn = current?.accountingEnabled !== false;
  const payrollOn = current?.payrollEnabled !== false;
  async function togglePayroll(on: boolean) {
    if (on && !(await confirm("Turn Payroll off? Employees, pay runs and leave are kept and show again when it's turned back on."))) return;
    await save("payroll", { payrollEnabled: !on });
  }
  const livestockOn = current?.livestockEnabled === true;
  const farmingOn = current?.farmingEnabled === true;
  const workshopOn = current?.workshopEnabled === true;
  async function toggleWorkshop(on: boolean) {
    setBusy("workshop");
    setError(null);
    try {
      await api("/api/workshop/settings", { method: "PATCH", body: { organisationId, enabled: !on } });
      settings.reload();
      window.dispatchEvent(new Event(CHANGED));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  }
  const marketingOn = current?.marketingEnabled === true;
  async function toggleMarketing(on: boolean) {
    setBusy("marketing");
    setError(null);
    try {
      await api("/api/marketing/settings", { method: "PATCH", body: { organisationId, enabled: !on } });
      settings.reload();
      window.dispatchEvent(new Event(CHANGED));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  }
  async function toggleFarming(on: boolean) {
    setBusy("farming");
    setError(null);
    try {
      await api("/api/farming/settings", { method: "PATCH", body: { organisationId, enabled: !on } });
      settings.reload();
      window.dispatchEvent(new Event(CHANGED));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  }
  const chatOn = current?.chatEnabled === true;
  async function toggleChat(on: boolean) {
    if (on && !(await confirm("Turn Chat off? Its messages are kept and show again when it's turned back on."))) return;
    setBusy("chat");
    setError(null);
    try {
      await api("/api/chat/settings", { method: "PATCH", body: { organisationId, enabled: !on } });
      settings.reload();
      window.dispatchEvent(new Event(CHANGED));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  }
  async function toggleLivestock(on: boolean) {
    setBusy("livestock");
    setError(null);
    try {
      await api("/api/livestock/settings", { method: "PATCH", body: { organisationId, enabled: !on } });
      settings.reload();
      window.dispatchEvent(new Event(CHANGED));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  }
  return (
    <Card
      title="Modules"
      description="Keep at least one of Accounting, Payroll, CRM or Analytics on. Turning a module off hides it; anything entered is kept. Advanced reporting and Not-for-profit need Accounting."
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      {settings.error ? <Notice tone="error">{settings.error}</Notice> : null}
      <div className={ui.tableWrap}>
        <table className={ui.table}>
          <tbody>
            <tr>
              <td>
                <span className={ui.moduleIdentity}><IllustratedIcon name="accounting" size={32} /><strong>Accounting</strong></span>
                <div className={ui.muted}>
                  Invoices, bills, banking and bank feeds, reports and the GST return. Shopify and WooCommerce orders post here.
                </div>
              </td>
              <td>{accountingOn ? <Badge tone="green">On</Badge> : <Badge>Off</Badge>}</td>
              <td className={ui.num}>
                <Button variant={accountingOn ? "secondary" : "primary"} size="small" disabled={!current || busy !== null} onClick={() => void toggleAccounting(accountingOn)}>
                  {busy === "accounting" ? "Saving…" : accountingOn ? "Turn off Accounting" : "Turn on Accounting"}
                </Button>
              </td>
            </tr>
            <tr>
              <td>
                <span className={ui.moduleIdentity}><IllustratedIcon name="payroll" size={32} /><strong>Payroll</strong></span>
                <div className={ui.muted}>
                  {accountingOn
                    ? "Employees, pay runs with PAYE, KiwiSaver and student loan, leave, payslips, bank files, payday filing and payroll reports. In Accounting's Payroll menu, posting to the books."
                    : "Employees, pay runs with PAYE, KiwiSaver and student loan, leave, payslips, bank files, payday filing and payroll reports. Its own app while Accounting is off: nothing posts to the books."}
                </div>
                {payrollOn ? (
                  <div className={ui.actions}>
                    <Link href="/operations/payroll/pay-runs">Pay runs</Link>
                    <Link href="/operations/payroll/employees">Employees</Link>
                    <Link href="/operations/payroll/reports">Reports</Link>
                  </div>
                ) : null}
              </td>
              <td>{payrollOn ? <Badge tone="green">On</Badge> : <Badge>Off</Badge>}</td>
              <td className={ui.num}>
                <Button variant={payrollOn ? "secondary" : "primary"} size="small" disabled={!current || busy !== null} onClick={() => void togglePayroll(payrollOn)}>
                  {busy === "payroll" ? "Saving…" : payrollOn ? "Turn off Payroll" : "Turn on Payroll"}
                </Button>
              </td>
            </tr>
            <tr>
              <td>
                <span className={ui.moduleIdentity}><IllustratedIcon name="tax" size={32} /><strong>Tax</strong></span>
                <div className={ui.muted}>
                  GST registration, set under Settings › GST{current?.gstNumber ? "" : " (with the GST number)"}. The GST return and GST audit show while registered.
                </div>
                {accountingOn ? (
                  <div className={ui.actions}>
                    <Link href="/operations/settings">GST settings</Link>
                  </div>
                ) : null}
              </td>
              <td>{!accountingOn ? <Badge>Off with Accounting</Badge> : current?.gstRegistered ? <Badge tone="green">Registered for GST</Badge> : <Badge>Not registered</Badge>}</td>
              <td />
            </tr>
            <tr>
              <td>
                <span className={ui.moduleIdentity}><IllustratedIcon name="livestock" size={32} /><strong>Livestock</strong></span>
                <div className={ui.muted}>
                  Part of Accounting, for farms: dairy and beef cattle, sheep, deer and goats by IRD&apos;s classes, head counts, and the year-end valuation under the herd
                  scheme or national standard cost, with its journal.
                </div>
                {livestockOn && accountingOn ? (
                  <div className={ui.actions}>
                    <Link href="/operations/livestock">Head count</Link>
                    <Link href="/operations/livestock/movements">Movements</Link>
                    <Link href="/operations/livestock/valuation">Valuation</Link>
                    <Link href="/operations/livestock/settings">Livestock settings</Link>
                  </div>
                ) : null}
              </td>
              <td>{!accountingOn ? <Badge>Needs Accounting</Badge> : livestockOn ? <Badge tone="green">On</Badge> : <Badge>Off</Badge>}</td>
              <td className={ui.num}>
                <Button variant={livestockOn ? "secondary" : "primary"} size="small" disabled={!current || busy !== null || !accountingOn} onClick={() => void toggleLivestock(livestockOn)}>
                  {busy === "livestock" ? "Saving…" : livestockOn ? "Turn off Livestock" : "Turn on Livestock"}
                </Button>
              </td>
            </tr>
            <tr>
              <td>
                <span className={ui.moduleIdentity}><IllustratedIcon name="farm" size={32} /><strong>Farming</strong></span>
                <div className={ui.muted}>
                  Part of Accounting, for farms: farms and paddocks with their boundaries and effective areas, imported from GeoJSON, on a map. Splits and merges keep
                  each paddock&apos;s history.
                </div>
                {farmingOn && accountingOn ? (
                  <div className={ui.actions}>
                    <Link href="/operations/farming">Farms and paddocks</Link>
                  </div>
                ) : null}
              </td>
              <td>{!accountingOn ? <Badge>Needs Accounting</Badge> : farmingOn ? <Badge tone="green">On</Badge> : <Badge>Off</Badge>}</td>
              <td className={ui.num}>
                <Button variant={farmingOn ? "secondary" : "primary"} size="small" disabled={!current || busy !== null || !accountingOn} onClick={() => void toggleFarming(farmingOn)}>
                  {busy === "farming" ? "Saving…" : farmingOn ? "Turn off Farming" : "Turn on Farming"}
                </Button>
              </td>
            </tr>
            <tr>
              <td>
                <span className={ui.moduleIdentity}><IllustratedIcon name="inspect" size={32} /><strong>Workshop</strong></span>
                <div className={ui.muted}>
                  Part of Accounting, for things made to order: a job for each piece a customer orders, followed from the order through casting and plating to sending, with
                  photos. Jobs come in from a connected shop&apos;s orders.
                </div>
                {workshopOn && accountingOn ? (
                  <div className={ui.actions}>
                    <Link href="/operations/workshop">Workshop</Link>
                  </div>
                ) : null}
              </td>
              <td>{!accountingOn ? <Badge>Needs Accounting</Badge> : workshopOn ? <Badge tone="green">On</Badge> : <Badge>Off</Badge>}</td>
              <td className={ui.num}>
                <Button variant={workshopOn ? "secondary" : "primary"} size="small" disabled={!current || busy !== null || !accountingOn} onClick={() => void toggleWorkshop(workshopOn)}>
                  {busy === "workshop" ? "Saving…" : workshopOn ? "Turn off Workshop" : "Turn on Workshop"}
                </Button>
              </td>
            </tr>
            <tr>
              <td>
                <span className={ui.moduleIdentity}><IllustratedIcon name="chat" size={32} /><strong>Chat</strong></span>
                <div className={ui.muted}>
                  Everyone, spaces and direct messages, with photos, voice notes and mentions, kept on this server. Its own app. Farm staff use their farm&apos;s chat instead.
                </div>
                {chatOn ? (
                  <div className={ui.actions}>
                    <Link href="/chat">Open Chat</Link>
                  </div>
                ) : null}
              </td>
              <td>{chatOn ? <Badge tone="green">On</Badge> : <Badge>Off</Badge>}</td>
              <td className={ui.num}>
                <Button variant={chatOn ? "secondary" : "primary"} size="small" disabled={!current || busy !== null} onClick={() => void toggleChat(chatOn)}>
                  {busy === "chat" ? "Saving…" : chatOn ? "Turn off Chat" : "Turn on Chat"}
                </Button>
              </td>
            </tr>
            <tr>
              <td>
                <span className={ui.moduleIdentity}><IllustratedIcon name="marketing" size={32} /><strong>Marketing</strong></span>
                <div className={ui.muted}>
                  Plan campaigns and their budgets, make ads, see them on a calendar, and see your views and what ads cost. Its own app. Views and costs come from Analytics.
                </div>
                {marketingOn ? (
                  <div className={ui.actions}>
                    <Link href="/marketing">Open Marketing</Link>
                  </div>
                ) : null}
              </td>
              <td>{marketingOn ? <Badge tone="green">On</Badge> : <Badge>Off</Badge>}</td>
              <td className={ui.num}>
                <Button variant={marketingOn ? "secondary" : "primary"} size="small" disabled={!current || busy !== null} onClick={() => void toggleMarketing(marketingOn)}>
                  {busy === "marketing" ? "Saving…" : marketingOn ? "Turn off Marketing" : "Turn on Marketing"}
                </Button>
              </td>
            </tr>
            {OPTIONAL.map((row) => {
              const on = current ? current[row.setting] : false;
              const needsAccounting = (row.key === "reporting" || row.key === "notForProfit") && !accountingOn;
              return (
                <tr key={row.key}>
                  <td>
                    <span className={ui.moduleIdentity}><IllustratedIcon name={row.icon} size={32} /><strong>{row.title}</strong></span>
                    <div className={ui.muted}>{row.description}</div>
                    {on && !needsAccounting ? (
                      <div className={ui.actions}>
                        {row.links.map((link) => (
                          <Link key={link.href} href={link.href}>
                            {link.label}
                          </Link>
                        ))}
                      </div>
                    ) : null}
                  </td>
                  <td>{on ? <Badge tone="green">On</Badge> : <Badge>{needsAccounting ? "Needs Accounting" : "Off"}</Badge>}</td>
                  <td className={ui.num}>
                    <Button
                      variant={on ? "secondary" : "primary"}
                      size="small"
                      disabled={!current || busy !== null || needsAccounting}
                      onClick={() => void save(row.key, { [row.setting]: !on })}
                    >
                      {busy === row.key ? "Saving…" : on ? `Turn off ${row.title}` : `Turn on ${row.title}`}
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/**
 * Shown instead of the GST return and GST audit while the organisation has
 * never been registered for GST (NR4).
 */
export function RequireGstRegistered({ organisationId, children }: { organisationId: string; children: ReactNode }) {
  const modules = useModules(organisationId);
  const { current } = useWorkspace();
  if (!modules) return <p className={ui.muted}>Loading…</p>;
  if (!modules.gst) {
    return (
      <Notice tone="info">
        {current?.displayName ?? "This organisation"} isn&apos;t registered for GST, so there are no GST returns.{" "}
        <Link href="/operations/settings">Settings</Link> turns registration on.
      </Notice>
    );
  }
  return <>{children}</>;
}
