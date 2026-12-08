import { describe, expect, it } from "vitest";
import { furthestStatusStage, guessMetal, guessPlated, guessProductKind, guessStatusTagStage, type JobFacts, jobProgress, productKey, statusTagKey, byUrgency, jobUrgency, addWorkingDays, jobDue } from "@/lib/workshop/rules";

/** Where a workshop job is at (WK3-WK9 in docs/ACCOUNTING-EXAMPLES.md, following common practice, not yet reviewed). */
const piece = (facts: Partial<JobFacts> = {}): JobFacts => ({ kind: "piece", plated: false, invoicedOn: "2026-11-01", paidOn: "2026-11-01", lineSentOn: null, refunded: false, recorded: {}, casting: null, plating: null, kit: null, ...facts });
const names = (facts: JobFacts) => jobProgress(facts).stages.map((stage) => stage.stage);

describe("workshop job stages", () => {
  it("WK2 reads a product's kind, metal and plating from its name", () => {
    expect(productKey("Sterling Silver  Paw Necklace - Round / 45cm")).toBe("sterling silver paw necklace");
    expect(guessProductKind("impression kit")).toBe("kit");
    expect(guessProductKind("paw print necklace")).toBe("piece");
    expect(guessProductKind("kitten charm")).toBe("piece");
    expect(guessMetal("Sterling Silver Paw Necklace")).toBe("Sterling silver");
    expect(guessMetal("9ct Gold Nose Print Pendant")).toBe("9ct gold");
    expect(guessMetal("18k Gold Plated Paw Necklace")).toBeNull();
    expect(guessMetal("Gold Vermeil Paw Necklace")).toBe("Sterling silver");
    expect(guessPlated("Gold Vermeil Paw Necklace")).toBe(true);
    expect(guessPlated("Sterling Silver Paw Necklace")).toBe(false);
  });

  it("WK3 a piece with a kit runs every stage; one that isn't plated has no plating stages", () => {
    const kit = { lineSentOn: null, recorded: {} };
    expect(names(piece({ kit }))).toEqual(["invoiced", "paid", "kit_sent", "impression_received", "sent_to_casting", "casting_received", "polished", "sent_to_client"]);
    expect(names(piece({ kit, plated: true }))).toEqual(["invoiced", "paid", "kit_sent", "impression_received", "sent_to_casting", "casting_received", "polished", "sent_to_plating", "plating_received", "sent_to_client"]);
    expect(jobProgress(piece({ kit }))).toMatchObject({ reached: "paid", reachedOn: "2026-11-01", waitingOn: "kit_sent", state: "open", redo: null });
  });

  it("WK4 a kit job ends when its impression is back", () => {
    const kit: JobFacts = { ...piece(), kind: "kit", lineSentOn: "2026-11-03" };
    expect(names(kit)).toEqual(["invoiced", "paid", "kit_sent", "impression_received"]);
    expect(jobProgress(kit)).toMatchObject({ reached: "kit_sent", waitingOn: "impression_received", state: "open" });
    expect(jobProgress({ ...kit, recorded: { impression_received: "2026-11-12" } })).toMatchObject({ reached: "impression_received", waitingOn: null, state: "done" });
  });

  it("WK5 a piece follows its kit: sent when the kit's sent, impression back when the kit's is", () => {
    const progress = jobProgress(piece({ kit: { lineSentOn: "2026-11-03", recorded: { impression_received: "2026-11-12" } } }));
    expect(progress).toMatchObject({ reached: "impression_received", reachedOn: "2026-11-12", waitingOn: "sent_to_casting" });
    expect(progress.stages.find((stage) => stage.stage === "kit_sent")).toEqual({ stage: "kit_sent", on: "2026-11-03", how: "worked_out" });
    expect(progress.stages.find((stage) => stage.stage === "impression_received")).toEqual({ stage: "impression_received", on: "2026-11-12", how: "recorded" });
  });

  it("WK6 a piece with no kit has no kit stage; its own impression is recorded on it", () => {
    expect(names(piece())).toEqual(["invoiced", "paid", "impression_received", "sent_to_casting", "casting_received", "polished", "sent_to_client"]);
    expect(jobProgress(piece({ recorded: { impression_received: "2026-11-05" } }))).toMatchObject({ waitingOn: "sent_to_casting" });
  });

  it("WK7 a free kit is the same with no money: the kit can be sent before anything's invoiced or paid", () => {
    const free: JobFacts = { ...piece({ invoicedOn: null, paidOn: null }), kind: "kit", recorded: { kit_sent: "2026-11-03" } };
    expect(jobProgress(free)).toMatchObject({ reached: "kit_sent", waitingOn: "impression_received", state: "open" });
  });

  it("WK8 casting and plating stages come from the batch; a piece back to be redone waits to be sent again", () => {
    const base = { recorded: { impression_received: "2026-11-05" } };
    expect(jobProgress(piece({ ...base, casting: { sentOn: "2026-11-06", receivedOn: null, outcome: null } }))).toMatchObject({ reached: "sent_to_casting", waitingOn: "casting_received", redo: null });
    expect(jobProgress(piece({ ...base, casting: { sentOn: "2026-11-06", receivedOn: "2026-11-20", outcome: "back" } }))).toMatchObject({ reached: "casting_received", reachedOn: "2026-11-20", waitingOn: "polished" });
    expect(jobProgress(piece({ ...base, casting: { sentOn: "2026-11-06", receivedOn: "2026-11-20", outcome: "redo" } }))).toMatchObject({ reached: "impression_received", waitingOn: "sent_to_casting", redo: "casting" });
    const plated = piece({ ...base, plated: true, casting: { sentOn: "2026-11-06", receivedOn: "2026-11-20", outcome: "back" }, recorded: { impression_received: "2026-11-05", polished: "2026-11-22" } });
    expect(jobProgress(plated)).toMatchObject({ reached: "polished", waitingOn: "sent_to_plating" });
    expect(jobProgress({ ...plated, plating: { sentOn: "2026-11-23", receivedOn: "2026-11-30", outcome: "back" } })).toMatchObject({ reached: "plating_received", waitingOn: "sent_to_client" });
  });

  it("WK9 done when sent to the client; what a person recorded stands over the shop's day; a refunded line is cancelled", () => {
    const made = piece({ recorded: { impression_received: "2026-11-05", polished: "2026-11-22" }, casting: { sentOn: "2026-11-06", receivedOn: "2026-11-20", outcome: "back" } });
    expect(jobProgress({ ...made, lineSentOn: "2026-11-24" })).toMatchObject({ reached: "sent_to_client", reachedOn: "2026-11-24", waitingOn: null, state: "done" });
    const corrected = jobProgress({ ...made, lineSentOn: "2026-11-24", recorded: { ...made.recorded, sent_to_client: "2026-11-25" } });
    expect(corrected.stages.at(-1)).toEqual({ stage: "sent_to_client", on: "2026-11-25", how: "recorded" });
    expect(jobProgress({ ...made, refunded: true })).toMatchObject({ state: "cancelled" });
  });
});

describe("workshop: the shop's own status and kits sold on their own", () => {
  it("WKS2 reads a status tag past its symbols, and takes what it means from its words until a person says", () => {
    expect(statusTagKey("⋮⋮ Status ➡ In production")).toBe("in production");
    expect(statusTagKey("sterling-silver")).toBe("sterling silver");
    expect(guessStatusTagStage("in production")).toBe("impression_received");
    expect(guessStatusTagStage("impressions received")).toBe("impression_received");
    expect(guessStatusTagStage("shipping soon")).toBe("polished");
    expect(guessStatusTagStage("completed")).toBe("sent_to_client");
    expect(guessStatusTagStage("kit sent")).toBe("kit_sent");
    expect(guessStatusTagStage("sterling silver")).toBe("none");
    expect(guessStatusTagStage("gold vermeil")).toBe("none");
    expect(furthestStatusStage(["none", "impression_received", "polished"])).toBe("polished");
    expect(furthestStatusStage(["none"])).toBeNull();
  });

  it("WKS6 a kit sold on its own is finished when it's sent; one a piece uses waits for its impression", () => {
    const kit: JobFacts = { ...piece(), kind: "kit", lineSentOn: "2026-11-03" };
    expect(jobProgress({ ...kit, kitUnused: true })).toMatchObject({ reached: "kit_sent", waitingOn: null, state: "done" });
    expect(jobProgress({ ...kit, kitUnused: false })).toMatchObject({ reached: "kit_sent", waitingOn: "impression_received", state: "open" });
    // Not sent yet: still open, either way.
    expect(jobProgress({ ...kit, lineSentOn: null, kitUnused: true })).toMatchObject({ waitingOn: "kit_sent", state: "open" });
  });
});

describe("WKB9, WKD5 how pressing a job is", () => {
  const base: Parameters<typeof jobUrgency>[0] = { open: true, dueOn: null, dueIn: null, redo: null, reached: "impression_received", waitingOn: "sent_to_casting", kitOut: false, daysAtStage: 2 };
  it("ranks overdue, then a rush, then to redo, then due soon, then sitting too long", () => {
    expect(jobUrgency({ ...base, dueOn: "2026-12-01", dueIn: -6 })).toEqual({ level: "overdue", rank: 0, why: "Promised by 2026-12-01, 6 days ago", dueIn: -6, rush: false });
    expect(jobUrgency({ ...base, dueOn: "2026-12-01", promised: false, dueIn: -6 })).toMatchObject({ level: "overdue", why: "Due by 2026-12-01, 6 days ago" });
    expect(jobUrgency({ ...base, dueOn: "2026-12-01", dueIn: -1, redo: "casting", rush: true })).toMatchObject({ level: "overdue", why: "Promised by 2026-12-01, 1 day ago", rush: true });
    expect(jobUrgency({ ...base, rush: true, redo: "casting" })).toMatchObject({ level: "rush", rank: 1, why: "Rush", rush: true });
    expect(jobUrgency({ ...base, rush: true, dueOn: "2026-12-09", dueIn: 2 })).toMatchObject({ level: "rush", why: "Rush, due in 2 days" });
    expect(jobUrgency({ ...base, redo: "casting" })).toMatchObject({ level: "soon", rank: 2, why: "Casting came back to be redone" });
    expect(jobUrgency({ ...base, dueOn: "2026-12-07", dueIn: 0 })).toMatchObject({ level: "soon", rank: 3, why: "Promised for today" });
    expect(jobUrgency({ ...base, dueOn: "2026-12-10", promised: false, dueIn: 3 })).toMatchObject({ level: "soon", why: "Due by 2026-12-10, in 3 days" });
    expect(jobUrgency({ ...base, dueOn: "2026-12-11", dueIn: 4 })).toMatchObject({ level: "normal", rank: 9, why: null, dueIn: 4 });
    expect(jobUrgency({ ...base, reached: "sent_to_casting", waitingOn: "casting_received", daysAtStage: 22 })).toMatchObject({ level: "slow", rank: 4, why: "Away at casting for 22 days" });
    expect(jobUrgency({ ...base, reached: "sent_to_casting", waitingOn: "casting_received", daysAtStage: 21 })).toMatchObject({ level: "normal" });
    expect(jobUrgency({ ...base, reached: "kit_sent", waitingOn: "impression_received", kitOut: true, daysAtStage: 30 })).toMatchObject({ level: "slow", rank: 5, why: "Kit out for 30 days, no impression back" });
    expect(jobUrgency({ ...base, daysAtStage: 8 })).toMatchObject({ level: "slow", rank: 6, why: 'Waiting on "Sent to casting" for 8 days' });
    expect(jobUrgency({ ...base, daysAtStage: 7 })).toMatchObject({ level: "normal" });
    // A finished job is never pressing, whatever its due day was or however it was marked.
    expect(jobUrgency({ ...base, open: false, dueOn: "2026-12-01", dueIn: -6, rush: true })).toEqual({ level: "normal", rank: 9, why: null, dueIn: null, rush: false });
  });
  it("orders cards most pressing first", () => {
    const job = (id: string, facts: Partial<typeof base>) => ({ id, daysAtStage: facts.daysAtStage ?? base.daysAtStage, urgency: jobUrgency({ ...base, ...facts }) });
    const jobs = [
      job("1", {}),
      job("2", { daysAtStage: 5 }),
      job("3", { daysAtStage: 9 }),
      job("4", { dueOn: "2026-12-09", dueIn: 2 }),
      job("5", { redo: "plating" }),
      job("6", { dueOn: "2026-12-05", dueIn: -2 }),
      job("7", { dueOn: "2026-11-30", dueIn: -7 }),
      job("8", { dueOn: "2026-12-07", dueIn: 0 }),
      job("9", { dueOn: "2026-12-20", dueIn: 13 }),
      job("10", { rush: true }),
      job("11", { rush: true, dueOn: "2026-12-06", dueIn: -1 }),
    ];
    // An overdue rush, longest overdue, overdue, a rush, to redo, due today, due in 2, sitting too long, then a due day before none, then longest waiting.
    expect(jobs.sort(byUrgency).map((entry) => entry.id)).toEqual(["11", "7", "6", "10", "5", "8", "4", "3", "9", "2", "1"]);
  });
});

describe("WKD1-WKD4 when a job is due", () => {
  const usual = { pieceWeeks: 6, platedExtraWeeks: 2, kitWorkingDays: 2 };
  const piece = { kind: "piece" as const, plated: false, promisedOn: null, orderedOn: "2026-10-31", impressionOn: "2026-11-05" };
  it("a piece is due so many weeks after its impression arrives, more when plated", () => {
    expect(jobDue(piece, usual)).toEqual({ on: "2026-12-17", from: "turnaround" });
    expect(jobDue({ ...piece, plated: true }, usual)).toEqual({ on: "2026-12-31", from: "turnaround" });
    expect(jobDue({ ...piece, plated: true }, { ...usual, platedExtraWeeks: null })).toEqual({ on: "2026-12-17", from: "turnaround" });
    // Not before the impression is in, and not when no turnaround is set.
    expect(jobDue({ ...piece, impressionOn: null }, usual)).toBeNull();
    expect(jobDue(piece, { ...usual, pieceWeeks: null })).toBeNull();
  });
  it("a promised day wins", () => {
    expect(jobDue({ ...piece, promisedOn: "2026-11-20" }, usual)).toEqual({ on: "2026-11-20", from: "promised" });
    expect(jobDue({ ...piece, impressionOn: null, promisedOn: "2026-11-20" }, { pieceWeeks: null, platedExtraWeeks: null, kitWorkingDays: null })).toEqual({ on: "2026-11-20", from: "promised" });
  });
  it("a kit is due so many working days after the order, until it's sent", () => {
    const kit = { kind: "kit" as const, plated: false, promisedOn: null, impressionOn: null };
    // Ordered Saturday 31 Oct: Monday and Tuesday are the two working days.
    expect(jobDue({ ...kit, orderedOn: "2026-10-31" }, usual)).toEqual({ on: "2026-11-03", from: "turnaround" });
    // Ordered Thursday: Friday and Monday.
    expect(jobDue({ ...kit, orderedOn: "2026-11-05" }, usual)).toEqual({ on: "2026-11-09", from: "turnaround" });
    expect(jobDue({ ...kit, orderedOn: "2026-10-31", kitSent: true }, usual)).toBeNull();
    expect(jobDue({ ...kit, orderedOn: "2026-10-31" }, { ...usual, kitWorkingDays: null })).toBeNull();
    expect(addWorkingDays("2026-11-06", 1)).toBe("2026-11-09");
  });
  it("a tag that says rush is one", () => {
    expect(guessStatusTagStage(statusTagKey("RUSH"))).toBe("rush");
    expect(guessStatusTagStage(statusTagKey("⋮⋮ Status ➡ Urgent order"))).toBe("rush");
    expect(guessStatusTagStage(statusTagKey("express shipping"))).toBe("none");
    expect(furthestStatusStage(["rush", "impression_received"])).toBe("impression_received");
    expect(furthestStatusStage(["rush"])).toBeNull();
  });
});

describe("WKL3 a piece with its kit in the one line", () => {
  it("is told from a kit and from a piece by the product's name", () => {
    expect(guessProductKind("gold vermeil necklace (impression kit included)")).toBe("piece_with_kit");
    expect(guessProductKind("sterling silver necklace with impression kit")).toBe("piece_with_kit");
    expect(guessProductKind("impression kit only (no jewellery included)")).toBe("kit");
    expect(guessProductKind("impression kit")).toBe("kit");
    expect(guessProductKind("sterling silver impression necklace")).toBe("piece");
  });
});
