import { afterAll, beforeAll, expect, it } from "vitest";
import * as costsRoute from "@/app/api/workshop/costs/route";
import { createAccount } from "@/lib/accounts/service";
import { findAiTool } from "@/lib/ai/catalogue";
import type { SessionUser } from "@/lib/auth/sessions";
import { approveBill, createBill, voidBill } from "@/lib/bills/service";
import { createContact } from "@/lib/contacts/service";
import type { OrgTx } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import { correctJournal } from "@/lib/ledger/journals";
import { listCostLines, listCostSplits, removeCostSplit, splitBillLine, workInProgress } from "@/lib/workshop/costs";
import { receiveBatch, removeBatch, sendBatch } from "@/lib/workshop/batches";
import { addJob, getJob, recordJobStage, removeJob, undoJobStage, updateJobSettings } from "@/lib/workshop/jobs";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, key, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "workshop-costing-co";
type Handler = (request: Request, context: never) => Promise<Response>;

/** Workshop costing (WKC1-WKC12 in docs/ACCOUNTING-EXAMPLES.md, following common practice, not yet reviewed). */
describeWithDatabase("workshop costing and work in progress", () => {
  let server: TestServer;
  let owner: SessionUser;
  let viewer: SessionUser;
  const w = {} as Record<string, string>;
  const as = (user: SessionUser) => <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(ORG, { userId: user.id, email: user.email }, work);
  const run = <T>(work: (tx: OrgTx) => Promise<T>) => as(owner)(work);
  const context = { source: "ai:test", role: "owner" } as never;
  const balance = async (code: string) =>
    (
      await run((tx) =>
        tx.query<{ net: string }>(
          `select to_char(coalesce(sum(l.debit_amount - l.credit_amount), 0), 'FM999999990.00') as net from ledger_journal_lines l join accounts a on a.id = l.account_id where a.code = $1`,
          [code],
        ),
      )
    ).rows[0].net;
  const books = async () => ({ wip: await balance("1450"), cost: await balance("5010") });
  const moves = async () =>
    (await run((tx) => tx.query<{ posting_date: string; reference: string }>("select posting_date::text, reference from ledger_journals where origin = 'workshop' order by id"))).rows.map((row) => `${row.posting_date} ${row.reference}`);
  /** The caster's bill of 28 Nov (WKC2): silver 40.00, gold 300.00, casting fees 45.00, set-up 30.00, freight 12.00, all to work in progress. */
  const bill = async (date: string, number: string, lines: Array<[string, string]>, account = "1450") => {
    const saved = await run((tx) =>
      createBill(tx, {
        idempotencyKey: key("bill"),
        contactId: w.caster,
        billDate: date,
        dueDate: date,
        supplierInvoiceNumber: number,
        amountsMode: "exclusive",
        lines: lines.map(([description, unitPrice]) => ({ description, quantity: "1", unitPrice, accountCode: account, taxCode: "GST" })),
      }),
    );
    await run((tx) => approveBill(tx, saved.bill.id, { idempotencyKey: key("approve") }));
    return saved.bill.id;
  };

  beforeAll(async () => {
    server = await startTestServer();
    owner = await createTestUser("jade@workshop-costing.nz", { serverAdmin: true });
    viewer = await createTestUser("viewer@workshop-costing.nz");
    await createTestOrganisation(owner, ORG);
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'viewer')", [ORG, viewer.id]);
    w.caster = (await run((tx) => createContact(tx, { idempotencyKey: key("c"), name: "Silver Co", isSupplier: true }))).contact.id;
    await run((tx) => createAccount(tx, { code: "1450", name: "Work in progress", accountType: "current_asset" }));
    await run((tx) => createAccount(tx, { code: "5010", name: "Casting and metals", accountType: "direct_costs" }));
    await run((tx) => updateJobSettings(tx, { enabled: true }));
    // Three pieces whose impressions are in, sent to casting on 14 Nov and back on 28 Nov with their weights.
    for (const [name, description, metal] of [
      ["a", "Paw pendant A", "Sterling silver"],
      ["b", "Paw pendant B", "Sterling silver"],
      ["c", "Nose print pendant C", "9ct gold"],
    ]) {
      w[name] = (await run((tx) => addJob(tx, { description, metal }))).job.id;
      await run((tx) => recordJobStage(tx, w[name], { stage: "impression_received", on: "2026-11-12" }));
    }
    w.batch = (await run((tx) => sendBatch(tx, { kind: "casting", jobIds: [w.a, w.b, w.c], sentOn: "2026-11-14" }))).batch.id;
    await run((tx) =>
      receiveBatch(tx, w.batch, {
        receivedOn: "2026-11-28",
        items: [
          { jobId: w.a, outcome: "back", weightGrams: "4.80" },
          { jobId: w.b, outcome: "back" },
          { jobId: w.c, outcome: "back", weightGrams: "2.00" },
        ],
      }),
    );
  });
  afterAll(async () => {
    await server?.teardown();
  });

  it("WKC1 costing is off until an admin chooses a work in progress account and a cost of sales account", async () => {
    await expect(run((tx) => listCostLines(tx))).rejects.toThrow("Costing isn't set up");
    await expect(run((tx) => updateJobSettings(tx, { wipAccountCode: "5010", costAccountCode: "5010" }))).rejects.toThrow("must be an asset account");
    await expect(run((tx) => updateJobSettings(tx, { wipAccountCode: "1450", costAccountCode: "1450" }))).rejects.toThrow("must be an expense account");
    await expect(run((tx) => updateJobSettings(tx, { wipAccountCode: "1000", costAccountCode: "5010" }))).rejects.toThrow("kept for something else");
    await expect(run((tx) => updateJobSettings(tx, { wipAccountCode: "9999", costAccountCode: "5010" }))).rejects.toThrow("there's no account 9999");
    const set = await run((tx) => updateJobSettings(tx, { wipAccountCode: "1450", costAccountCode: "5010" }));
    expect(set.costing).toMatchObject({ wip: { code: "1450", name: "Work in progress" }, cost: { code: "5010", name: "Casting and metals" } });
  });

  it("WKC2, WKC3, WKC5 the caster's bill goes into work in progress; its lines are put on the batch by weight and evenly", async () => {
    w.bill = await bill("2026-11-28", "SC-1", [
      ["Silver", "40.00"],
      ["9ct gold", "300.00"],
      ["Casting fee x 3", "45.00"],
      ["Set-up", "30.00"],
      ["Freight", "12.00"],
    ]);
    expect(await books()).toEqual({ wip: "427.00", cost: "0.00" });
    const lines = await run((tx) => listCostLines(tx));
    expect(lines.map((line) => [line.description, line.amount, line.supplierInvoiceNumber, line.billDate])).toEqual([
      ["Silver", "40.00", "SC-1", "2026-11-28"],
      ["9ct gold", "300.00", "SC-1", "2026-11-28"],
      ["Casting fee x 3", "45.00", "SC-1", "2026-11-28"],
      ["Set-up", "30.00", "SC-1", "2026-11-28"],
      ["Freight", "12.00", "SC-1", "2026-11-28"],
    ]);
    const silver = lines[0].billLineId;
    // Piece B has no weight yet, so the silver can't be split.
    await expect(run((tx) => splitBillLine(tx, { billLineId: silver, method: "weight", batchId: w.batch, metal: "Sterling silver" }))).rejects.toThrow("Every Sterling silver piece in the batch needs a weight first. Missing: Paw pendant B.");
    await run((tx) => receiveBatch(tx, w.batch, { items: [{ jobId: w.b, weightGrams: "3.20" }] }));
    await expect(run((tx) => splitBillLine(tx, { billLineId: silver, method: "weight", batchId: w.batch, metal: "Platinum" }))).rejects.toThrow("No piece in that batch is Platinum. Its metals: Sterling silver, 9ct gold.");
    await expect(run((tx) => splitBillLine(tx, { billLineId: silver, method: "weight", batchId: w.batch }))).rejects.toThrow();
    await expect(as(viewer)((tx) => splitBillLine(tx, { billLineId: silver, method: "even", batchId: w.batch }))).rejects.toThrow();
    const split = await run((tx) => splitBillLine(tx, { billLineId: silver, method: "weight", batchId: w.batch, metal: "sterling silver", operationKey: "screen:s1" }));
    expect(split).toMatchObject({ created: true, split: { method: "weight", metal: "sterling silver", amount: "40.00", description: "Silver", status: "active" } });
    expect(split.split.shares.map((share) => [share.jobId, share.amount, share.movedOn])).toEqual([
      [w.a, "24.00", null],
      [w.b, "16.00", null],
    ]);
    w.silverSplit = split.split.id;
    expect(await run((tx) => splitBillLine(tx, { billLineId: silver, method: "even", batchId: w.batch, operationKey: "screen:s1" }))).toMatchObject({ created: false, split: { id: w.silverSplit } });
    await expect(run((tx) => splitBillLine(tx, { billLineId: silver, method: "even", batchId: w.batch }))).rejects.toThrow("on jobs already");
    await run((tx) => splitBillLine(tx, { billLineId: lines[1].billLineId, method: "weight", batchId: w.batch, metal: "9ct gold" }));
    for (const line of lines.slice(2)) await run((tx) => splitBillLine(tx, { billLineId: line.billLineId, method: "even", batchId: w.batch }));
    expect((await run((tx) => getJob(tx, w.a))).costTotal).toBe("53.00");
    expect((await run((tx) => getJob(tx, w.b))).costTotal).toBe("45.00");
    const c = await run((tx) => getJob(tx, w.c));
    expect(c).toMatchObject({ costTotal: "329.00", inWorkInProgress: "329.00" });
    expect(c.costs.map((cost) => [cost.description, cost.method, cost.amount])).toEqual([
      ["9ct gold", "weight", "300.00"],
      ["Casting fee x 3", "even", "15.00"],
      ["Set-up", "even", "10.00"],
      ["Freight", "even", "4.00"],
    ]);
    // Nothing has moved: the bill put it all in work in progress and it's all still there.
    expect(await books()).toEqual({ wip: "427.00", cost: "0.00" });
    expect(await run((tx) => listCostLines(tx))).toEqual([]);
    // A weight used by a split can't change under it.
    await expect(run((tx) => receiveBatch(tx, w.batch, { items: [{ jobId: w.a, weightGrams: "5.00" }] }))).rejects.toThrow("a bill has been split by weight across this batch");
  });

  it("WKC11 work in progress at month end lists each unsent job and ties to the ledger", async () => {
    const report = await run((tx) => workInProgress(tx, { asAt: "2026-11-30" }));
    expect(report).toMatchObject({ asAt: "2026-11-30", account: { code: "1450" }, onJobs: "427.00", notOnJobs: "0.00", ledgerBalance: "427.00", difference: "0.00" });
    expect(report.jobs.map((job) => [job.description, job.waitingOn, job.amount])).toEqual([
      ["Paw pendant A", "polished", "53.00"],
      ["Paw pendant B", "polished", "45.00"],
      ["Nose print pendant C", "polished", "329.00"],
    ]);
    expect(await run((tx) => workInProgress(tx, { asAt: "2026-11-27" }))).toMatchObject({ jobs: [], onJobs: "0.00", ledgerBalance: "0.00", difference: "0.00" });
  });

  it("WKC6 a piece sent to the client has its cost moved to cost of sales on the day it was sent", async () => {
    await run((tx) => recordJobStage(tx, w.a, { stage: "polished", on: "2026-11-30" }));
    expect(await books()).toEqual({ wip: "427.00", cost: "0.00" });
    await run((tx) => recordJobStage(tx, w.a, { stage: "sent_to_client", on: "2026-12-01" }));
    expect(await books()).toEqual({ wip: "374.00", cost: "53.00" });
    expect(await moves()).toEqual([`2026-12-01 Job ${w.a} sent`]);
    expect(await run((tx) => getJob(tx, w.a))).toMatchObject({ state: "done", costTotal: "53.00", inWorkInProgress: "0.00" });
    // Month end before it was sent still shows it; after, it's gone.
    expect(await run((tx) => workInProgress(tx, { asAt: "2026-11-30" }))).toMatchObject({ onJobs: "427.00", ledgerBalance: "427.00", difference: "0.00" });
    expect(await run((tx) => workInProgress(tx, { asAt: "2026-12-01" }))).toMatchObject({ onJobs: "374.00", ledgerBalance: "374.00", difference: "0.00" });
    const journal = (await run((tx) => tx.query<{ id: string }>("select id::text from ledger_journals where origin = 'workshop'"))).rows[0].id;
    await expect(run((tx) => correctJournal(tx, { idempotencyKey: key("fix"), originalJournalId: journal, postingDate: "2026-12-01", reference: "x", lines: [] }))).rejects.toThrow("posted by Workshop");
  });

  it("WKC7 a bill that arrives after its piece was sent goes straight to cost of sales, on the bill's date", async () => {
    await bill("2026-12-03", "SC-2", [["Engraving, pendant A", "8.00"]]);
    expect(await books()).toEqual({ wip: "382.00", cost: "53.00" });
    expect(await run((tx) => workInProgress(tx))).toMatchObject({ onJobs: "374.00", notOnJobs: "8.00", ledgerBalance: "382.00", difference: "0.00" });
    const late = await run(async (tx) => splitBillLine(tx, { billLineId: (await listCostLines(tx))[0].billLineId, method: "job", jobId: w.a }));
    expect(late.split.shares).toEqual([expect.objectContaining({ jobId: w.a, amount: "8.00", movedOn: "2026-12-03" })]);
    w.lateSplit = late.split.id;
    expect(await books()).toEqual({ wip: "374.00", cost: "61.00" });
    expect(await moves()).toEqual([`2026-12-01 Job ${w.a} sent`, `2026-12-03 Job ${w.a} sent`]);
  });

  it("WKC8 undoing 'sent' moves the cost back to work in progress; sending again moves it out again", async () => {
    await run((tx) => undoJobStage(tx, w.a, { stage: "sent_to_client" }));
    expect(await books()).toEqual({ wip: "435.00", cost: "0.00" });
    expect((await moves()).slice(2)).toEqual([`2026-12-01 Job ${w.a} cost back`, `2026-12-03 Job ${w.a} cost back`]);
    expect(await run((tx) => getJob(tx, w.a))).toMatchObject({ state: "open", costTotal: "61.00", inWorkInProgress: "61.00" });
    await run((tx) => recordJobStage(tx, w.a, { stage: "sent_to_client", on: "2026-12-02" }));
    expect(await books()).toEqual({ wip: "374.00", cost: "61.00" });
    // The engraving bill is dated after the day it was sent, so its share is dated the bill's day.
    expect((await moves()).slice(4)).toEqual([`2026-12-02 Job ${w.a} sent`, `2026-12-03 Job ${w.a} sent`]);
  });

  it("WKC9 a cost is taken off its jobs with a reason; a bill, job or batch with costs on it can't be voided or removed first", async () => {
    await expect(run((tx) => voidBill(tx, w.bill, { idempotencyKey: key("void"), voidDate: "2026-12-04" }))).rejects.toThrow("has costs on Workshop jobs");
    await expect(run((tx) => removeJob(tx, w.b, { reason: "wrong" }))).rejects.toThrow("has costs on it");
    await expect(run((tx) => updateJobSettings(tx, { wipAccountCode: "1400" }))).rejects.toThrow();
    await expect(run((tx) => removeCostSplit(tx, w.lateSplit, { reason: "" }))).rejects.toThrow();
    // The engraving was for pendant B, not A: off A (back out of cost of sales), then onto B (work in progress).
    const removed = await run((tx) => removeCostSplit(tx, w.lateSplit, { reason: "Wrong pendant" }));
    expect(removed).toMatchObject({ status: "removed", removedReason: "Wrong pendant" });
    expect(await books()).toEqual({ wip: "382.00", cost: "53.00" });
    await expect(run((tx) => removeCostSplit(tx, w.lateSplit, { reason: "again" }))).rejects.toThrow("removed already");
    const again = await run(async (tx) => splitBillLine(tx, { billLineId: (await listCostLines(tx))[0].billLineId, method: "job", jobId: w.b }));
    expect(again.split.shares).toEqual([expect.objectContaining({ jobId: w.b, amount: "8.00", movedOn: null })]);
    expect(await books()).toEqual({ wip: "382.00", cost: "53.00" });
    expect((await run((tx) => getJob(tx, w.b))).costTotal).toBe("53.00");
    expect(await run((tx) => listCostSplits(tx))).toHaveLength(6);
    expect(await run((tx) => listCostSplits(tx, { includeRemoved: true }))).toHaveLength(7);
  });

  it("WKC10 a recast's cost goes on the same job; a line not coded to work in progress can't be put on a job", async () => {
    // Pendant C is recast: it goes again on 4 Dec and the recast is billed.
    const again = await run((tx) => addJob(tx, { description: "Paw ring D", metal: "9ct gold" }));
    await run((tx) => recordJobStage(tx, again.job.id, { stage: "impression_received", on: "2026-12-01" }));
    const recast = await run((tx) => sendBatch(tx, { kind: "casting", jobIds: [again.job.id], sentOn: "2026-12-04" }));
    await bill("2026-12-05", "SC-3", [["Recast", "20.00"]]);
    await run(async (tx) => splitBillLine(tx, { billLineId: (await listCostLines(tx))[0].billLineId, method: "even", batchId: recast.batch.id }));
    expect((await run((tx) => getJob(tx, again.job.id))).costTotal).toBe("20.00");
    await expect(run((tx) => removeBatch(tx, recast.batch.id, { reason: "wrong" }))).rejects.toThrow("A bill has been split across that batch");
    const other = await bill("2026-12-05", "SC-4", [["Polishing cloths", "15.00"]], "5010");
    const otherLine = (await run((tx) => tx.query<{ id: string }>("select id::text from bill_lines where bill_id = $1", [other]))).rows[0].id;
    await expect(run((tx) => splitBillLine(tx, { billLineId: otherLine, method: "job", jobId: w.b }))).rejects.toThrow("isn't coded to 1450 Work in progress");
    expect(await run((tx) => workInProgress(tx))).toMatchObject({ onJobs: "402.00", notOnJobs: "0.00", ledgerBalance: "402.00", difference: "0.00" });
  });

  it("WKC12 a move is never dated in a locked period: it takes the day after the lock date", async () => {
    await run((tx) => tx.query("update accounting_period_controls set lock_date = '2026-12-03' where id = true"));
    await run((tx) => recordJobStage(tx, w.b, { stage: "polished", on: "2026-12-01" }));
    await run((tx) => recordJobStage(tx, w.b, { stage: "sent_to_client", on: "2026-12-02" }));
    const last = (await run((tx) => tx.query<{ posting_date: string; description: string }>("select posting_date::text, description from ledger_journals where origin = 'workshop' order by id desc limit 1"))).rows[0];
    expect(last.posting_date).toBe("2026-12-04");
    expect(last.description).toContain("because the books are locked");
    expect(await run((tx) => workInProgress(tx))).toMatchObject({ onJobs: "349.00", ledgerBalance: "349.00", difference: "0.00" });
    await run((tx) => tx.query("update accounting_period_controls set lock_date = null where id = true"));
  });

  it("the AI's tools and the screen's route do the same, with the same rules", async () => {
    await bill("2026-12-05", "SC-5", [["Courier", "9.00"]]);
    const listed = (await run((tx) => findAiTool("list_workshop_cost_lines")!.run(tx, {}, context))) as { lines: Array<{ billLineId: string; description: string }> };
    expect(listed.lines.map((line) => line.description)).toEqual(["Courier"]);
    expect(findAiTool("split_workshop_bill_line")).toMatchObject({ level: "post" });
    expect(findAiTool("remove_workshop_cost_split")).toMatchObject({ level: "full" });
    const split = (await run((tx) => findAiTool("split_workshop_bill_line")!.run(tx, { billLineId: listed.lines[0].billLineId, method: "job", jobId: w.c, idempotencyKey: "ai-split-0001" }, context))) as { created: boolean; split: { source: string } };
    expect(split).toMatchObject({ created: true, split: { source: "ai" } });
    expect(await run((tx) => findAiTool("workshop_work_in_progress")!.run(tx, {}, context))).toMatchObject({ onJobs: "358.00", difference: "0.00" });
    const cookie = await sessionCookieFor(viewer);
    const read = await (costsRoute.GET as Handler)(apiRequest(`/api/workshop/costs?organisationId=${ORG}`, { cookie }), {} as never);
    expect(read.status).toBe(200);
    expect(await read.json()).toMatchObject({ setUp: true, workInProgress: { onJobs: "358.00" }, lines: [] });
    const refused = await (costsRoute.POST as Handler)(apiRequest("/api/workshop/costs", { method: "POST", cookie, body: { organisationId: ORG, billLineId: "1", method: "job", jobId: w.c } }), {} as never);
    expect(refused.status).toBe(403);
  });
});
