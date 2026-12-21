# Consolidation audit and delivery plan

Baseline 0.78.5, 6c67df10. Code review, not an audit opinion. Follow the existing CO1–16 examples. Keep organisation ledgers independent. A group's business records belong in its steward's database.

## What is already here

In src/lib/db/migrations, core 0007, 0008, 0015 and 0030 cover group configuration, adjustments, commentary, dated stays and maps. Tenant 0102 holds member links and FX settings. Tenant 0173 holds steward CRM data and append-only group reports. Legacy group data in core is a migration concern. move-plan.ts is a dry run. Do not introduce a second ledger or migrate legacy data in this patch.

The consolidation pages use components/consolidation.tsx, consolidation-chart-mapping.tsx and group-workspace.tsx. The group routes under src/app/api/consolidation delegate to src/lib/consolidation. groups.ts checks all current roles, report.ts also checks former members on the chosen date. Member intercompany configuration has its own organisation access. Check report viewers and membership expiry when extending access. Snapshots check the stored member set too.

| Brief | Baseline coverage | Gap before implementation |
|---|---|---|
| 1 | Multiple groups, parent, member stays, steward, parent currency | No ownership graph, interest history, control assessment or subgroup rollup. Crossing membership changes is refused. |
| 2 | Workspace uses group financials, CRM, currency choices and warnings | Missing close deadlines, exception links and comparable KPI series. |
| 3 | Per-member columns, foreign amounts, eliminations, totals, export, class-safe mappings and clash warnings | No full trial balance workpaper, elimination categories, source evidence chain or supporting workbook. |
| 4 | Marked accounts and linked contacts, pair notices | No linked transaction matching, separate case workflow or durable resolution. |
| 5 | Runtime eliminations and separate dated adjustments | Marked accounts can take unrelated balances sharing their mapped line. No rule approval or reversal lifecycle. |
| 6 | CO12 shows manual stock adjustment | No transfer lots, weighted cost or opening-to-closing schedule. |
| 7 | Current, monthly weighted average and historical rates, overrides, budget rates, reserve, missing-rate checks | No approved rate versions, constant currency or reserve roll-forward. |
| 8 | Full aggregation of selected members | No purchase price allocation, NCI, associates, disposal gains or deferred tax engine. |
| 9 | Balanced manual group entries and removal path | Missing prep/review, recurrence, attachments, period locks and version chain. |
| 10 | Mapping for local members | No external entity staging, validation, version replacement or import connectors. |
| 11 | P&L, balance sheet and budget comparison use shared calculations | Missing group cash flow, equity movement, segments and board packs. |
| 12 | Immutable JSON report output with version, dates, saver and member visibility | No reviewer decision, source replay, task management or profit bridge. |
| 13 | AI tools list groups, read reports and maps, change mappings under permissions, save commentary | No transaction evidence, close inquiry or snapshot comparison tools. |
| 14 | Integration suites consolidation, group-workspace, report-commentary, ai-mcp and ai-full-tools plus workspace units | Missing mixed-source mapping, independent review and six-country lifecycle coverage. |

[Allwis group page](https://www.allwis.ai/multi-entity) and [feature catalogue](https://www.allwis.ai/features) advertise inherited setup, elimination, minority attribution and transaction drill-down. Treat these as product claims. Tohyee needs cross-database evidence with live permission checks to deliver equivalent drill-down. Group account mapping alone does not provision a chart.

## Delivery order

1. Protect existing numbers first. Scope eliminations to marked sources, show a pair workpaper and profit bridge, preserve them with saved reports, require an independent decision to mark a copy approved. Never post to member ledgers.
2. Capture dated ownership edges and separate documented control assessments with reviewer, method and reason. Validate cycles at every effective boundary, sum products across valid paths, flag incomplete coverage. Test a direct 10% plus 80% × 60% indirect interest giving 58%. Do not weight consolidated subsidiary revenue by 58%. Preserve the existing period refusal until acquisition and disposal accounting is ready.
3. Freeze versioned source balances, journals, evidence references, policy, mapping, rates and ownership for replay. Build a single trial balance workpaper over that input, with transaction drill-down. Stage external imports with source hashes, totals and supersession before admitting them. Add close tasks and controlled period versions.
4. Match documents by identifier first, then present scored candidates for human confirmation. Split trading, funding, distributions, transfers and stock. Support partial allocations and prevent re-use. Add exception owners, reasons and attachments. Introduce balanced, versioned, idempotent proposals and approvals before any automatic journals. Reconcile inventory and fixed-asset profit schedules and reversals.
5. Review acquisition, goodwill, NCI, equity method, ownership changes, deferred tax and translation policies with a qualified preparer. Add historical movement evidence and reserve reconciliation before permitting split periods. Gate unsupported combinations.
6. Feed dashboard, budget/prior/constant views, movements in cash and equity, board packs and read-only AI explanations from the same reconciled run. Require evidence IDs. Test cash, equity and balance-sheet identities, replay, locks, isolation and stale access before release.

Review against [NZ IFRS 10](https://standards.xrb.govt.nz/assets/dms-assets/NZ-IFRS-10-Jan25.pdf) paragraphs 7 and B86–B88 for control, intragroup elimination, uniform policies and timing. Consult the applicable versions of NZ IFRS 3 and 11 and NZ IAS 12, 21 and 28 before phases 2–5. The current difference line is an investigation aid. An unresolved amount is not an approved write-off. No claim of IFRS compliance.

## CO17 — following common practice, not yet reviewed

Reuse CO16. US marketing USD 1,000 and external rent USD 2,000 both map to 6910. At 1.70 the US column is NZD 5,100. Add the parent's 300, remove only marketing 1,700 and leave 3,700. The missing counter-entry produces a 1,700 debit difference. Profit is −700 −3,700 −1,700 = −6,100. Mark both and remove 5,100 once. For CO12 the combined profit 8,540 less 1,500 revenue plus 1,000 cost relief gives 8,040.

Six-entity demonstration in the unit suite uses fictional rates and translated contributions. NZ parent 1,000, AU 100 × 1.10, UK 50 × 2, China 500 × .20, India 5,000 × .02 and Brazil 250 × .40 total NZD 1,510. Equal internal revenue and cost of 100 cancel. A 40 expense adjustment gives 1,470. This tests workpaper arithmetic only.

## Handoff

Continue from this branch. Check the PR checks and rerun the PostgreSQL integration tests before merging. Verify migration numbering against main. Review CO17 alongside docs/ACCOUNTING-EXAMPLES.md. Start phase 2 in membership.ts, groups.ts and the Group tab. Keep groupOn and requireGroup as access boundaries. Do not bypass refuseCrossing. Re-test the workspace cache, MCP and stored snapshots whenever the report shape changes.

### Phase 1 operating notes

Open either consolidated statement and expand Intercompany reconciliation. Filter by member or code and expand each comparison. The account schedule uses signed debits less credits in the local and group currencies. Monthly lines show the month start, closing lines show the reporting date. Cents are allocated by cumulative rounding in stable account ID order within the marked subtotal of a mapped line. Any mixed-line residual stays on the unmarked portion. Contact evidence uses aggregate balances due. Agreement is at pair and category level only. It cannot rule out offsetting transaction errors. Keep the original source documents.

On the P&L, expand Profit reconciliation. A debit of 1,700 removed from expenses increases profit by 1,700. Restoring that unmatched debit reduces it by 1,700. The adjustments section shows individual profit effects with group entry IDs. Read the same details in consolidated_report under workpaper.pairs and workpaper.profit.

Save a copy as a bookkeeper or above across current and report-date entities. On Saved reports, a different admin or owner across both sets can enter a mandatory note and approve or return the copy. A fresh copy is needed after return. Old snapshots remain readable. Migration 0344 adds one append-only reviewer decision per saved report in its steward database. It does not update prior reports. Approval covers that copy only, never a journal or the period. A new run reads live books and settings. Exact source replay, close locks, transaction-level matching and approval of journal proposals are outstanding.

Local verification used the 0.78.2 dependency environment with the affected sources checked against 0.78.5. Run the current branch in CI for database, build and whole-suite results. The five focused unit files cover CO17, review and rendering, workspace, migration checksums and the human-only screen action. See the PR description for the continuation checklist.
