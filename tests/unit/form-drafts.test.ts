import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { forgetAccount, recordOnlineSignIn } from "@/lib/offline/device";
import { dropFormDraft, type FormDraftId, keepFormDraft, readFormDraft } from "@/lib/offline/form-drafts";
import { openOfflineDb } from "@/lib/offline/idb";

const server = "https://books.example.nz";
const at = (day: string) => new Date(`2026-12-${day}T09:00:00Z`);
const invoice = (userId: string, organisationId: string, record = "new"): FormDraftId => ({ scope: { server, userId, organisationId }, form: "invoice", record });
const typed = { contactId: "7", lines: [{ description: "Hay, 40 bales", unitPrice: "1250.50" }] };

async function device(userId = "ana") {
  const factory = new IDBFactory();
  await recordOnlineSignIn(server, userId, at("01"), factory);
  return factory;
}

describe("a half-typed form kept on the device", () => {
  it("comes back as it was, and is gone once it's saved", async () => {
    const factory = await device();
    expect(await keepFormDraft(invoice("ana", "farm"), "new", typed, { now: at("01"), factory })).toBe(true);
    expect(await readFormDraft(invoice("ana", "farm"), "new", { now: at("02"), factory })).toEqual(typed);
    await dropFormDraft(invoice("ana", "farm"), factory);
    expect(await readFormDraft(invoice("ana", "farm"), "new", { now: at("02"), factory })).toBeNull();
  });

  it("is only for the same person, organisation and record", async () => {
    const factory = await device();
    await keepFormDraft(invoice("ana", "farm"), "new", typed, { now: at("01"), factory });
    for (const other of [invoice("ben", "farm"), invoice("ana", "shop"), invoice("ana", "farm", "12"), { ...invoice("ana", "farm"), form: "bill" }]) {
      expect(await readFormDraft(other, "new", { now: at("01"), factory })).toBeNull();
    }
  });

  it("isn't given back over a newer saved version, or after 30 days", async () => {
    const factory = await device();
    await keepFormDraft(invoice("ana", "farm", "12"), "saved-at-9", typed, { now: at("01"), factory });
    expect(await readFormDraft(invoice("ana", "farm", "12"), "saved-at-9", { now: at("30"), factory })).toEqual(typed);
    expect(await readFormDraft(invoice("ana", "farm", "12"), "saved-at-10", { now: at("01"), factory })).toBeNull();
    expect(await readFormDraft(invoice("ana", "farm", "12"), "saved-at-9", { now: at("31"), factory })).toBeNull();
  });

  it("goes when the person signs out, and a form left open can't put it back", async () => {
    const factory = await device();
    await keepFormDraft(invoice("ana", "farm"), "new", typed, { now: at("01"), factory });
    await forgetAccount(server, "ana", factory);
    expect(await readFormDraft(invoice("ana", "farm"), "new", { now: at("01"), factory })).toBeNull();
    expect(await keepFormDraft(invoice("ana", "farm"), "new", typed, { now: at("01"), factory })).toBe(false);
    expect((await (await openOfflineDb(factory)).all<{ key: string }>("meta")).map((entry) => entry.key)).toEqual([]);
  });

  it("goes when someone else signs in on the device", async () => {
    const factory = await device();
    await keepFormDraft(invoice("ana", "farm"), "new", typed, { now: at("01"), factory });
    await recordOnlineSignIn(server, "ben", at("02"), factory);
    await recordOnlineSignIn(server, "ana", at("03"), factory);
    expect(await readFormDraft(invoice("ana", "farm"), "new", { now: at("03"), factory })).toBeNull();
  });

  it("says when the device wouldn't keep it", async () => {
    expect(await keepFormDraft(invoice("ana", "farm"), "new", typed, { factory: null })).toBe(false);
    expect(await readFormDraft(invoice("ana", "farm"), "new", { factory: null })).toBeNull();
  });
});
