import { afterAll, beforeAll, expect, it } from "vitest";
import type { SessionUser } from "@/lib/auth/sessions";
import { migration as classesMigration } from "@/lib/db/migrations/tenant/0347-mob-classes-and-returned-animals";
import type { OrgTx } from "@/lib/db/org-transaction";
import { classToday } from "@/lib/farming/mob-classes";
import { moveMobToFarm } from "@/lib/farming/mob-farm-move";
import { createMob, getMob, listMobs, mobAction } from "@/lib/farming/mobs";
import { saveFarm, setFarmingEnabled } from "@/lib/farming/paddocks";
import { LIVESTOCK_CLASSES } from "@/lib/livestock/classes";
import { headCount, listMovements, recordMovement, setAgeingSplit, setOpenings, updateLivestockSettings } from "@/lib/livestock/movements";
import { updateOrganisationSettings } from "@/lib/organisation-settings/update";
import { createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, key, startTestServer, type TestServer } from "../helpers/test-server";

/** A mob's class ages with the books, once (MOB6, LV1; following common practice, not yet reviewed). 31 May balance date, two years of books. */
describeWithDatabase("mobs' classes and the books' ageing", () => {
  let server: TestServer;
  let owner: SessionUser;
  let organisations = 0;

  beforeAll(async () => {
    server = await startTestServer();
    owner = await createTestUser("mob-classes@example.com", { serverAdmin: true });
  });

  afterAll(async () => {
    await server?.teardown();
  });

  async function setup(livestock = true) {
    organisations += 1;
    const org = `mobclass-${organisations}-co`;
    await createTestOrganisation(owner, org);
    const as = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(org, { userId: owner.id, email: owner.email }, work);
    await as((tx) => setFarmingEnabled(tx, { enabled: true }));
    await as((tx) => updateOrganisationSettings(tx, { financialYearEndMonth: 5 }));
    if (livestock) {
      await as((tx) => updateLivestockSettings(tx, { enabled: true, firstYearStart: "2025-06-01" }));
      await as((tx) =>
        setOpenings(tx, {
          lines: [
            { kind: "dairy_cattle", classCode: "ma_cows", head: 300, value: "750000.00" },
            { kind: "dairy_cattle", classCode: "r2_heifers", head: 70, value: "154000.00" },
            { kind: "dairy_cattle", classCode: "r1_heifers", head: 75, value: "86250.00" },
            { kind: "sheep", classCode: "ma_ewes", head: 500, value: "80000.00" },
          ],
        }),
      );
    }
    const farm = (await as((tx) => saveFarm(tx, { name: "Home" })))[0];
    // A mob whose class was given on a day, as one added that day was.
    const mob = async (name: string, classCode: string, head: number, givenOn: string, kind = "dairy_cattle") => {
      const made = (await as((tx) => createMob(tx, { farmId: farm.id, name, kind, classCode, head, onDate: givenOn }))).mob;
      await as((tx) => tx.query("update mobs set class_on = $2 where id = $1", [made.id, givenOn]));
      return made.id;
    };
    const act = (id: string, body: Record<string, unknown>) => as((tx) => mobAction(tx, id, body));
    const classOf = async (id: string) => (await as((tx) => getMob(tx, id))).mob.classCode;
    /** Head by class: the mobs' and the books' at the end of this year. */
    const both = async (kind = "dairy_cattle") => {
      const mobs: Record<string, number> = {};
      for (const entry of await as((tx) => listMobs(tx, { farmId: farm.id }))) if (entry.kind === kind) mobs[entry.classCode] = (mobs[entry.classCode] ?? 0) + entry.head;
      const books = Object.fromEntries((await as((tx) => headCount(tx, { yearEnd: "2027-05-31" }))).rows.filter((row) => row.kind === kind && row.closing).map((row) => [row.classCode, row.closing]));
      return { mobs, books };
    };
    const event = async (id: string, type: string) => (await as((tx) => getMob(tx, id))).events.find((entry) => entry.eventType === type)!.id;
    return { as, farm, mob, act, classOf, both, event };
  }

  it("MOB6 mobs move up at the start of the year with the books, so nobody changes them and nothing is counted twice", async () => {
    const w = await setup();
    await w.mob("Milkers", "ma_cows", 370, "2025-07-01");
    const heifers = await w.mob("Heifers", "r2_heifers", 75, "2025-07-01");
    const calves = (await w.as((tx) => createMob(tx, { farmId: w.farm.id, name: "Calves", kind: "dairy_cattle", classCode: "r1_heifers", head: 80, how: "born", onDate: "2025-08-15" }))).mob;
    expect(calves.classCode).toBe("r2_heifers");
    expect(await w.classOf(heifers)).toBe("ma_cows");
    const expected = { ma_cows: 445, r2_heifers: 80 };
    expect(await w.both()).toEqual({ mobs: expected, books: expected });
    // The change people used to make by hand has nothing to do now.
    await expect(w.act(heifers, { action: "reclass", toClassCode: "ma_cows", onDate: "2026-06-02" })).rejects.toThrow("That's the class it's in now.");
    // Calves born in a new season don't go in last year's.
    await expect(w.act(calves.id, { action: "births", head: 3, onDate: "2026-08-20" })).rejects.toThrow("youngest classes");
    expect((await w.as((tx) => listMovements(tx))).map((movement) => movement.movementType)).toEqual(["birth"]);
  });

  it("MOB6 a movement is in the class the stock were that day; reversed later, they go back as what they are now", async () => {
    const w = await setup();
    const milkers = await w.mob("Milkers", "ma_cows", 370, "2025-07-01");
    const heifers = await w.mob("Heifers", "r2_heifers", 75, "2025-07-01");
    await w.act(heifers, { action: "sell", head: 5, onDate: "2026-05-30" });
    await w.act(heifers, { action: "deaths", head: 1, onDate: "2026-06-02" });
    expect((await w.as((tx) => listMovements(tx))).map((movement) => [movement.movementDate, movement.classCode]).sort()).toEqual([["2026-05-30", "r2_heifers"], ["2026-06-02", "ma_cows"]]);
    expect(await w.both()).toEqual({ mobs: { ma_cows: 439 }, books: { ma_cows: 439 } });
    await w.act(heifers, { action: "reverse", eventId: await w.event(heifers, "sold"), intoMobId: milkers, reason: "Fell through", onDate: "2026-06-10" });
    expect(await w.both()).toEqual({ mobs: { ma_cows: 444 }, books: { ma_cows: 444 } });
  });

  it("a split and a farm move keep the class in step", async () => {
    const w = await setup();
    const heifers = await w.mob("Heifers", "r2_heifers", 75, "2025-07-01");
    await w.act(heifers, { action: "split", head: 10, name: "Late", onDate: "2026-05-20" });
    const late = (await w.as((tx) => listMobs(tx, { farmId: w.farm.id }))).find((entry) => entry.name === "Late")!;
    expect(late.classCode).toBe("ma_cows");
    const runoff = (await w.as((tx) => saveFarm(tx, { name: "Runoff" }))).find((entry) => entry.name === "Runoff")!;
    expect((await w.as((tx) => moveMobToFarm(tx, late.id, { toFarmId: runoff.id, onDate: "2026-05-25" }))).to.classCode).toBe("ma_cows");
  });

  it("MOB6 a real class change still changes the books, and one made early for age says so", async () => {
    const w = await setup();
    const young = (await w.as((tx) => createMob(tx, { farmId: w.farm.id, name: "Young", kind: "dairy_cattle", classCode: "r1_heifers", head: 20, how: "born", onDate: "2026-08-15" }))).mob;
    const early = await w.act(young.id, { action: "reclass", toClassCode: "r2_heifers", onDate: "2026-09-01" });
    expect(early.livestock).toBe("recorded");
    expect(early.message).toContain("reverse it: they change class by themselves");
    await w.act(young.id, { action: "reverse", eventId: await w.event(young.id, "reclass"), reason: "Only age", onDate: "2026-09-02" });
    expect(await w.classOf(young.id)).toBe("r1_heifers");
    const real = await w.act(young.id, { action: "reclass", toClassCode: "r1_steers_bulls", onDate: "2026-09-03" });
    expect(real.livestock).toBe("recorded");
    expect(real.message).not.toContain("reverse it");
    expect((await w.both()).books).toMatchObject({ r1_steers_bulls: 20 });
  });

  it("MOB6 a class change an earlier version made on top of the books' ageing is put right by reversing it", async () => {
    const w = await setup();
    await w.mob("Milkers", "ma_cows", 370, "2025-07-01");
    const heifers = await w.mob("Heifers", "r2_heifers", 75, "2025-07-01");
    await w.as((tx) => tx.query("update mobs set created_at = '2025-07-01T00:00:00Z' where id = $1", [heifers]));
    await w.as((tx) => createMob(tx, { farmId: w.farm.id, name: "Calves", kind: "dairy_cattle", classCode: "r1_heifers", head: 80, how: "born", onDate: "2025-08-15" }));
    // As it was recorded then: from the class the mob still showed.
    await w.as(async (tx) => {
      const { movement } = await recordMovement(tx, { source: "mobs", idempotencyKey: key("old"), movementType: "reclass", movementDate: "2026-06-02", kind: "dairy_cattle", classCode: "r2_heifers", toClassCode: "ma_cows", head: 75 });
      await tx.query("update mobs set class_code = 'ma_cows', class_on = '2026-06-02' where id = $1", [heifers]);
      await tx.query("insert into mob_events (mob_id, farm_id, event_type, event_date, head_after, from_class_code, to_class_code, livestock_movement_id, created_by_email) values ($1, $2, 'reclass', '2026-06-02', 75, 'r2_heifers', 'ma_cows', $3, 'mob-classes@example.com')", [heifers, w.farm.id, movement.id]);
    });
    expect((await w.both()).books).toEqual({ ma_cows: 520, r2_heifers: 5 });
    await w.act(heifers, { action: "reverse", eventId: await w.event(heifers, "reclass"), reason: "Aged twice", onDate: "2026-06-20" });
    const expected = { ma_cows: 445, r2_heifers: 80 };
    expect(await w.both()).toEqual({ mobs: expected, books: expected });
  });

  it("MOB6 ewes the year's split moved in the books are changed on the mob only, up to the split", async () => {
    const w = await setup();
    await w.as((tx) => setAgeingSplit(tx, { yearEnd: "2026-05-31", kind: "sheep", classCode: "ma_ewes", head: 0 }));
    await w.as((tx) => setAgeingSplit(tx, { yearEnd: "2027-05-31", kind: "sheep", classCode: "ma_ewes", head: 200 }));
    const ewes = await w.mob("Ewes", "ma_ewes", 500, "2025-07-01", "sheep");
    expect(await w.classOf(ewes)).toBe("ma_ewes");
    await expect(w.act(ewes, { action: "reclass", toClassCode: "r5_ewes", onDate: "2026-06-10" })).rejects.toThrow("Split 200 off first");
    const split = async (head: number, name: string) => {
      await w.act(ewes, { action: "split", head, name, onDate: "2026-06-10" });
      return (await w.as((tx) => listMobs(tx, { farmId: w.farm.id }))).find((entry) => entry.name === name)!.id;
    };
    const old = await w.act(await split(200, "Old ewes"), { action: "reclass", toClassCode: "r5_ewes", onDate: "2026-06-10" });
    expect(old.livestock).toBe("none");
    expect(old.message).toContain("The books moved them at the start of the year");
    expect(await w.both("sheep")).toEqual({ mobs: { ma_ewes: 300, r5_ewes: 200 }, books: { ma_ewes: 300, r5_ewes: 200 } });
    // More than the split said: the books change too.
    expect((await w.act(await split(50, "More"), { action: "reclass", toClassCode: "r5_ewes", onDate: "2026-06-11" })).livestock).toBe("recorded");
    expect(await w.both("sheep")).toEqual({ mobs: { ma_ewes: 250, r5_ewes: 250 }, books: { ma_ewes: 250, r5_ewes: 250 } });
  });

  it("mobs from before get the day their class was given: its last change that stands, when bought or born, else when they were added", async () => {
    const w = await setup();
    const ids = {
      born: (await w.as((tx) => createMob(tx, { farmId: w.farm.id, name: "Born", kind: "dairy_cattle", classCode: "r1_heifers", head: 80, how: "born", onDate: "2025-08-15" }))).mob.id,
      here: await w.mob("Here", "ma_cows", 10, "2025-07-01"),
      changed: await w.mob("Changed", "ma_cows", 10, "2025-07-01"),
      undone: await w.mob("Undone", "ma_cows", 10, "2025-07-01"),
    };
    for (const id of [ids.changed, ids.undone]) await w.act(id, { action: "reclass", toClassCode: "r2_heifers", onDate: "2026-07-05" });
    await w.act(ids.undone, { action: "reverse", eventId: await w.event(ids.undone, "reclass"), reason: "Wrong", onDate: "2026-07-06" });
    await w.as(async (tx) => {
      await tx.query("update mobs set created_at = '2025-11-20T12:00:00Z'");
      await tx.query("alter table mobs drop column class_on; alter table mob_events drop column from_class_on; drop index animal_mobs_out_event; drop index animal_mobs_animal");
      await tx.query(classesMigration.sql);
      const rows = await tx.query<{ id: string; on: string }>('select id::text, class_on::text as "on" from mobs');
      const on = Object.fromEntries(rows.rows.map((row) => [row.id, row.on]));
      // 12:00 UTC on 20 Nov is 21 Nov in New Zealand.
      expect([on[ids.born], on[ids.here], on[ids.changed], on[ids.undone]]).toEqual(["2025-08-15", "2025-11-21", "2026-07-05", "2025-11-21"]);
    });
  });

  it("with Livestock never set up there's no yearly ageing: classes are changed by hand, and the books aren't touched", async () => {
    const w = await setup(false);
    const heifers = await w.mob("Heifers", "r2_heifers", 75, "2025-07-01");
    expect(await w.classOf(heifers)).toBe("r2_heifers");
    const changed = await w.act(heifers, { action: "reclass", toClassCode: "ma_cows", onDate: "2026-06-02" });
    expect(changed).toMatchObject({ livestock: "off", mob: { classCode: "ma_cows" } });
  });

  it("every class ages as the books say, only from Livestock's first year", async () => {
    const w = await setup();
    const next = (kind: string, code: string) => {
      const found = LIVESTOCK_CLASSES.find((entry) => entry.kind === kind && entry.code === code)!;
      return found.agesTo && !found.agesInPart ? found.agesTo : code;
    };
    await w.as(async (tx) => {
      for (const { kind, code } of LIVESTOCK_CLASSES) {
        // This year; one year start since (1 Jun 2026); and two (before the first year, 1 Jun 2025 is the first counted).
        expect(await classToday(tx, kind, code, "2026-06-01")).toBe(code);
        expect(await classToday(tx, kind, code, "2026-05-31"), `${kind} ${code}`).toBe(next(kind, code));
        expect(await classToday(tx, kind, code, "2023-07-01"), `${kind} ${code}`).toBe(next(kind, next(kind, code)));
      }
    });
  });
});
