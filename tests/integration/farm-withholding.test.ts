import { afterAll, beforeAll, expect, it } from "vitest";
import type { SessionUser } from "@/lib/auth/sessions";
import { coreQuery } from "@/lib/db/transactions";
import type { OrgTx } from "@/lib/db/org-transaction";
import { todayIsoDate } from "@/lib/dates";
import { migration as pastTags } from "@/lib/db/migrations/tenant/0362-animal-past-tags";
import { addDays } from "@/lib/payroll/leave/dates";
import { setMemberFarmAccess } from "@/lib/farming/access";
import { getAnimal } from "@/lib/farming/animal-detail";
import { createAnimal, moveAnimals, placeAnimal, updateAnimal } from "@/lib/farming/animals";
import { moveMobToFarm } from "@/lib/farming/mob-farm-move";
import { createMob, getMob, listMobs, type Mob, mobAction } from "@/lib/farming/mobs";
import { saveFarm, setFarmingEnabled } from "@/lib/farming/paddocks";
import { looseTreatments } from "@/lib/farming/treated-animals";
import { listTreatments, recordTreatment } from "@/lib/farming/treatments";
import { createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, startTestServer, type TestServer } from "../helpers/test-server";

/** Withholding follows the animals (TRT3, TRT9-TRT12, AN10, OPF10; following common practice, not yet reviewed). Made-up stock and products. */
describeWithDatabase("withholding follows the animals", () => {
  let server: TestServer;
  let owner: SessionUser;
  let worker: SessionUser;
  let organisations = 0;

  beforeAll(async () => {
    server = await startTestServer();
    owner = await createTestUser("whp-owner@example.com", { serverAdmin: true });
    worker = await createTestUser("whp-worker@example.com");
  });

  afterAll(async () => {
    await server?.teardown();
  });

  async function setup() {
    organisations += 1;
    const org = `whp-${organisations}-co`;
    await createTestOrganisation(owner, org);
    const as = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(org, { userId: owner.id, email: owner.email }, work);
    await as((tx) => setFarmingEnabled(tx, { enabled: true }));
    const home = (await as((tx) => saveFarm(tx, { name: "Home" })))[0];
    const runoff = (await as((tx) => saveFarm(tx, { name: "Runoff" }))).find((farm) => farm.name === "Runoff")!;
    const mob = async (name: string, head: number, farmId = home.id, kind = "dairy_cattle", classCode = "ma_cows") => (await as((tx) => createMob(tx, { farmId, name, kind, classCode, head, onDate: "2026-01-01" }))).mob;
    const cow = (tag: string, mobId: string | null, onDate = "2026-01-01", farmId = home.id) => as((tx) => createAnimal(tx, { farmId, kind: "dairy_cattle", tag, ...(mobId ? { mobId, onDate } : {}) }));
    const treat = (fields: Record<string, unknown>) => as((tx) => recordTreatment(tx, { farmId: home.id, dose: "20 mL", givenBy: "Sam", product: "Pour-on", milkWithholdingHours: 0, ...fields }));
    const act = (id: string, body: Record<string, unknown>) => as((tx) => mobAction(tx, id, body));
    const held = async (id: string) => (await as((tx) => getMob(tx, id))).mob.withholding;
    const event = async (id: string, type: string) => (await as((tx) => getMob(tx, id))).events.find((entry) => entry.eventType === type)!.id;
    const page = (id: string) => as((tx) => getAnimal(tx, id));
    return { org, as, home, runoff, mob, cow, treat, act, held, event, page };
  }

  it("TRT12 a treated cow joining after 300 earlier moves brings its withholding", async () => {
    const w = await setup();
    const [milkers, hospital] = [await w.mob("Milkers", 200), await w.mob("Hospital", 100)];
    // 300 earlier moves in, each way, one a day.
    await w.as((tx) =>
      tx.query(
        `insert into mob_events (mob_id, farm_id, event_type, event_date, head_change, head_after, other_mob_id, created_by_email)
         select case when way = 0 then $1::bigint else $2::bigint end, $3, 'animals_in', date '2026-01-02' + day, 1, 100, case when way = 0 then $2::bigint else $1::bigint end, 'whp-owner@example.com'
           from generate_series(0, 299) as day cross join generate_series(0, 1) as way`,
        [milkers.id, hospital.id, w.home.id],
      ),
    );
    await w.treat({ mobId: milkers.id, treatedOn: "2026-02-01", meatWithholdingDays: 10 });
    await w.treat({ mobId: hospital.id, treatedOn: "2026-11-20", meatWithholdingDays: 60 });
    expect((await w.held(milkers.id))?.meatSafeOn).toBe("2026-02-12");
    await w.act(hospital.id, { action: "split", head: 1, name: "Going back", onDate: "2026-11-20" });
    const back = (await w.as((tx) => listMobs(tx, { farmId: w.home.id }))).find((mob: Mob) => mob.name === "Going back")!;
    await w.act(back.id, { action: "merge", intoMobId: milkers.id, onDate: "2026-11-21" });
    expect((await w.held(milkers.id))?.meatSafeOn).toBe("2027-01-20");
  });

  it("TRT12 follows 60 daily drafts through three mobs", async () => {
    const w = await setup();
    const [springers, colostrum, milkers] = [await w.mob("Springers", 500), await w.mob("Colostrum", 100), await w.mob("Milkers", 100)];
    await w.as((tx) =>
      tx.query(
        `insert into mob_events (mob_id, farm_id, event_type, event_date, head_change, head_after, other_mob_id, created_by_email)
         select t.mob_id, $4, 'animals_in', date '2026-07-01' + day, 5, 100, t.from_id, 'whp-owner@example.com'
           from generate_series(0, 59) as day cross join (values ($2::bigint, $1::bigint), ($3::bigint, $2::bigint)) as t(mob_id, from_id)`,
        [springers.id, colostrum.id, milkers.id, w.home.id],
      ),
    );
    await w.treat({ mobId: springers.id, treatedOn: "2026-07-18", meatWithholdingDays: 60 });
    expect((await w.held(milkers.id))?.meatSafeOn).toBe("2026-09-17");
  });

  it("TRT12 follows stock through more farms than any limit would allow for", async () => {
    const w = await setup();
    let before = await w.mob("Mob 0", 10);
    await w.treat({ mobId: before.id, treatedOn: "2026-02-01", meatWithholdingDays: 90 });
    for (let index = 1; index <= 24; index += 1) {
      const farm = (await w.as((tx) => saveFarm(tx, { name: `Farm ${index}` }))).find((entry) => entry.name === `Farm ${index}`)!;
      const next = await w.mob(`Mob ${index}`, 10, farm.id);
      await w.as((tx) => tx.query("insert into mob_events (mob_id, farm_id, event_type, event_date, head_change, head_after, other_mob_id, created_by_email) values ($1, $2, 'farm_in', $3, 5, 15, $4, 'whp-owner@example.com')", [next.id, farm.id, `2026-03-${String(index).padStart(2, "0")}`, before.id]));
      before = next;
    }
    expect((await w.held(before.id))?.meatSafeOn).toBe("2026-05-03");
  });

  it("TRT3 a sale or death reversed into another mob brings its withholding; stock taken out again doesn't", async () => {
    const w = await setup();
    const milkers = await w.mob("Milkers", 100);
    for (const [name, action, type] of [["Sold", "sell", "sold"], ["Died", "deaths", "died"]] as const) {
      const mob = await w.mob(name, 20);
      await w.treat({ mobId: mob.id, treatedOn: "2026-12-01", meatWithholdingDays: 60 });
      await w.act(mob.id, { action, head: 20, onDate: "2026-12-05" });
      expect(await w.held(milkers.id)).toBeNull();
      const reversal = await w.act(mob.id, { action: "reverse", eventId: await w.event(mob.id, type), intoMobId: milkers.id, reason: "Wrong mob", onDate: "2026-12-06" });
      expect(reversal.message).toContain("back into Milkers");
      expect((await w.held(milkers.id))?.meatSafeOn).toBe("2027-01-31");
      const sale = await w.act(milkers.id, { action: "sell", head: 1, onDate: "2026-12-10" });
      expect(sale.message).toContain("Milkers is within a withholding period (safe for slaughter from 2027-01-31)");
      // Undone for the next round: a purchase reversed out of a mob brings nothing in.
      await w.as((tx) => tx.query("update animal_treatments set status = 'removed', removed_reason = 'test' where mob_id = $1", [mob.id]));
    }
    const bought = (await w.as((tx) => createMob(tx, { farmId: w.home.id, name: "Bought", kind: "dairy_cattle", classCode: "ma_cows", head: 5, how: "bought", onDate: "2026-12-01" }))).mob;
    await w.treat({ mobId: bought.id, treatedOn: "2026-12-02", meatWithholdingDays: 30 });
    await w.act(bought.id, { action: "reverse", eventId: await w.event(bought.id, "created"), intoMobId: milkers.id, reason: "Never came", onDate: "2026-12-12" });
    expect(await w.held(milkers.id)).toBeNull();
  });

  it("AN10 a reversed sale or death puts its tagged animals back on the register, once, and leaves later facts alone", async () => {
    const w = await setup();
    const [milkers, dry] = [await w.mob("Milkers", 50), await w.mob("Dry", 50)];
    const [a, b, c] = [await w.cow("104", milkers.id), await w.cow("105", milkers.id), await w.cow("106", milkers.id)];
    // Back into the same mob, as if it never left.
    await w.act(milkers.id, { action: "sell", head: 1, animalIds: [a.id], onDate: "2026-12-01" });
    const sold = await w.event(milkers.id, "sold");
    const back = await w.act(milkers.id, { action: "reverse", eventId: sold, reason: "Wrong tag", onDate: "2026-12-03" });
    expect(back.message).toContain("Back on the register: 104.");
    expect(back.mob).toMatchObject({ head: 50, tagged: 3 });
    const page = await w.page(a.id);
    expect(page.animal).toMatchObject({ status: "on_farm", statusOn: null, mob: { id: milkers.id, since: "2026-12-01" } });
    expect(page.mobs.map((spell) => [spell.howIn, spell.fromOn, spell.toOn])).toEqual([["returned", "2026-12-01", null], ["tagged", "2026-01-01", "2026-12-01"]]);
    await expect(w.act(milkers.id, { action: "reverse", eventId: sold, reason: "Again", onDate: "2026-12-04" })).rejects.toThrow("already reversed");
    expect((await w.page(a.id)).mobs).toHaveLength(2);
    // Into another mob.
    await w.act(milkers.id, { action: "deaths", head: 2, animalIds: [b.id, c.id], onDate: "2026-12-05" });
    // 106's tag has gone on a new cow since: the old one isn't brought back over it.
    const newer = await w.cow("106", dry.id, "2026-12-06");
    const alive = await w.act(milkers.id, { action: "reverse", eventId: await w.event(milkers.id, "died"), intoMobId: dry.id, reason: "Alive", onDate: "2026-12-07" });
    expect(alive.message).toContain("Back on the register: 105. 106 wasn't put back on the register: its tag or EID is on another animal now.");
    expect((await w.page(b.id)).animal).toMatchObject({ status: "on_farm", mob: { id: dry.id, since: "2026-12-07" } });
    expect((await w.page(c.id)).animal).toMatchObject({ status: "dead", mob: null });
    expect((await w.page(newer.id)).animal).toMatchObject({ status: "on_farm", mob: { id: dry.id } });
    // One that has moved on since its sale (put right by hand): where it is now stands.
    await w.act(milkers.id, { action: "sell", head: 1, animalIds: [a.id], onDate: "2026-12-08" });
    const again = await w.event(milkers.id, "sold");
    await w.as(async (tx) => {
      await tx.query("update animals set status = 'on_farm', status_on = null, status_event_id = null where id = $1", [a.id]);
      await tx.query("insert into animal_mobs (animal_id, mob_id, from_on, how_in, created_by_email) values ($1, $2, '2026-12-09', 'tagged', 'whp-owner@example.com')", [a.id, dry.id]);
    });
    const late = await w.act(milkers.id, { action: "reverse", eventId: again, reason: "Not sold", onDate: "2026-12-10" });
    expect(late.message).toContain("104 wasn't put back on the register: it has changed since.");
    expect((await w.page(a.id)).animal.mob?.id).toBe(dry.id);
  });

  it("TRT9 a treatment by tag shows on the mob the animal was in that day and wherever it goes; one that matches nothing is reported", async () => {
    const w = await setup();
    const [milkers, dry] = [await w.mob("Milkers", 50), await w.mob("Dry", 50)];
    const cow = await w.cow("104", milkers.id);
    const loose = await w.cow("200", null);
    // The mob it was in on the day, though it had moved by the time this was recorded.
    await w.as((tx) => moveAnimals(tx, { animalIds: [cow.id], toMobId: dry.id, onDate: "2026-12-22" }));
    const recorded = await w.treat({ animals: "104", head: 1, treatedOn: "2026-12-20", meatWithholdingDays: 30 });
    expect(recorded.treatment.unmatchedTags).toBeUndefined();
    expect((await w.held(milkers.id))?.meatSafeOn).toBe("2027-01-20");
    expect((await w.held(dry.id))?.meatSafeOn).toBe("2027-01-20");
    const sale = await w.act(dry.id, { action: "sell", head: 1, animalIds: [cow.id], onDate: "2026-12-23" });
    expect(sale.message).toContain("Warning: Dry is within a withholding period (safe for slaughter from 2027-01-20)");
    // Put into a mob later: it brings its withholding then, and a correction to which mob it's in does too.
    await w.treat({ animals: "200", head: 1, treatedOn: "2026-12-20", product: "Drench", meatWithholdingDays: 90 });
    const heifers = await w.mob("Heifers", 10);
    expect((await w.as((tx) => looseTreatments(tx, w.home.id))).map((entry) => [entry.animals, entry.unmatchedTags])).toEqual([["200", []]]);
    expect((await w.act(heifers.id, { action: "sell", head: 1, onDate: "2026-12-23" })).message).toContain("Treatments by tag that aren't on any mob: 200 (Drench on 2026-12-20; safe for slaughter from 2027-03-21).");
    await w.as((tx) => placeAnimal(tx, loose.id, { mobId: heifers.id, onDate: "2026-12-24" }));
    expect((await w.held(heifers.id))?.meatSafeOn).toBe("2027-03-21");
    // A mistyped tag.
    const wrong = await w.treat({ animals: "104, 999", head: 2, treatedOn: "2026-12-21", meatWithholdingDays: 5 });
    expect(wrong.treatment.unmatchedTags).toEqual(["999"]);
    expect(wrong.message).toContain("No animal on this farm's register matches 999");
    expect((await w.as((tx) => listTreatments(tx, { farmId: w.home.id }))).find((entry) => entry.id === wrong.treatment.id)?.unmatchedTags).toEqual(["999"]);
  });

  it("TRT13 a changed tag or EID keeps the animal's treatments, and the old tag's next animal doesn't get them", async () => {
    const w = await setup();
    const milkers = await w.mob("Milkers", 50);
    const dry = await w.mob("Dry", 50);
    const cow = await w.cow("104", milkers.id);
    const retag = (id: string, fields: Record<string, unknown>) => w.as((tx) => updateAnimal(tx, id, fields));
    // Tag changes are dated the day they're made, so dates here are around today.
    const day = (offset: number) => addDays(todayIsoDate(), offset);
    await retag(cow.id, { eid: "982 000123" });
    const byTag = await w.treat({ animals: "104", head: 1, treatedOn: day(-3), meatWithholdingDays: 30 });
    const byEid = await w.treat({ animals: "982000123", head: 1, treatedOn: day(-2), product: "Drench", meatWithholdingDays: 5 });
    const before = await w.held(milkers.id);
    expect(before?.meatSafeOn).toBe(day(28));

    await retag(cow.id, { tag: "105", eid: "982 000999" });
    await retag(cow.id, { tag: "106", eid: null });
    const unmatched = async () => (await w.as((tx) => listTreatments(tx, { farmId: w.home.id }))).filter((entry) => entry.unmatchedTags?.length).map((entry) => entry.animals);
    const treated = async (id: string) => (await w.page(id)).treatments.map((entry) => entry.id).sort();
    expect(await w.held(milkers.id)).toEqual(before);
    expect(await treated(cow.id)).toEqual([byTag.treatment.id, byEid.treatment.id].sort());
    expect(await unmatched()).toEqual([]);

    // Another animal gets the old tag: earlier treatments stay with the first, even one recorded late; later ones are the new animal's.
    const next = await w.cow("104", dry.id, day(0));
    const swapped = await w.cow("300", dry.id);
    await retag(swapped.id, { tag: "105" });
    const late = await w.treat({ animals: "104", head: 1, treatedOn: day(-1), product: "Bolus", meatWithholdingDays: 2 });
    const now = await w.treat({ animals: "104", head: 1, treatedOn: day(0), product: "Dip", meatWithholdingDays: 1 });
    expect(await treated(cow.id)).toEqual([byTag.treatment.id, byEid.treatment.id, late.treatment.id].sort());
    expect(await treated(next.id)).toEqual([now.treatment.id]);
    expect(await treated(swapped.id)).toEqual([]);

    // The warning goes with it to another farm, and a tag nobody had is still reported, not guessed.
    await w.as((tx) => moveMobToFarm(tx, milkers.id, { toFarmId: w.runoff.id, onDate: day(0) }));
    expect(await treated(cow.id)).toEqual([byTag.treatment.id, byEid.treatment.id, late.treatment.id].sort());
    await retag(cow.id, { tag: "107" });
    expect((await w.held(milkers.id))?.meatSafeOn).toBe(day(28));
    await w.treat({ animals: "999", head: 1, treatedOn: day(0), meatWithholdingDays: 1 });
    expect(await unmatched()).toEqual(["999"]);
  });

  it("TRT13 a tag put right after the treatment was recorded still finds it", async () => {
    const w = await setup();
    const milkers = await w.mob("Milkers", 50);
    const cow = await w.cow("1044", milkers.id);
    await w.treat({ animals: "104", head: 1, treatedOn: "2026-12-20", meatWithholdingDays: 30 });
    expect(await w.held(milkers.id)).toBeNull();
    await w.as((tx) => updateAnimal(tx, cow.id, { tag: "104" }));
    expect((await w.held(milkers.id))?.meatSafeOn).toBe("2027-01-20");
    await w.as((tx) => updateAnimal(tx, cow.id, { tag: "104A" }));
    expect((await w.held(milkers.id))?.meatSafeOn).toBe("2027-01-20");
  });

  it("TRT13 changes made before past tags were kept come back from the audit log", async () => {
    const w = await setup();
    const cow = await w.cow("104", null);
    await w.as((tx) => updateAnimal(tx, cow.id, { tag: "105", eid: "982 1" }));
    await w.as((tx) => updateAnimal(tx, cow.id, { note: "Quiet" }));
    await w.as((tx) => updateAnimal(tx, cow.id, { tag: "106" }));
    const insert = /insert into animal_past_tags[\s\S]*?order by seen\.event_id;/.exec(pastTags.sql)![0];
    const rows = await w.as(async (tx) => {
      const kept = await tx.query("select what, value, changed_on::text from animal_past_tags order by what, animal_past_tags.id");
      await tx.query(insert);
      const all = await tx.query("select what, value, changed_on::text from animal_past_tags order by what, animal_past_tags.id");
      return { kept: kept.rows, all: all.rows };
    });
    const of = (what: string) => (row: { what?: unknown }) => row.what === what;
    expect(rows.kept.map((row) => [row.what, row.value])).toEqual([["eid", null], ["tag", "104"], ["tag", "105"]]);
    for (const what of ["eid", "tag"]) expect(rows.all.filter(of(what)).slice(rows.kept.filter(of(what)).length)).toEqual(rows.kept.filter(of(what)));
  });

  it("TRT10 a blank withholding warns on the mob, a sale and a farm move, with the product and date", async () => {
    const w = await setup();
    const milkers = await w.mob("Milkers", 50);
    const recorded = await w.treat({ mobId: milkers.id, treatedOn: "2026-12-20", milkWithholdingHours: null });
    expect(recorded.message).toBe("Treatment recorded. No withholding was entered, so it shows as not entered.");
    expect(await w.held(milkers.id)).toEqual({ meatSafeOn: null, milkSafeFrom: null, notEntered: [{ treatmentId: recorded.treatment.id, product: "Pour-on", treatedOn: "2026-12-20", missing: "both" }] });
    expect((await w.act(milkers.id, { action: "sell", head: 1, onDate: "2026-12-21" })).message).toContain("Warning: The withholding wasn't entered for Pour-on on 2026-12-20 (meat and milk), so check the label.");
    const moved = await w.as((tx) => moveMobToFarm(tx, milkers.id, { toFarmId: w.runoff.id, head: 10, onDate: "2026-12-21" }));
    expect(moved.warning).toBe("The withholding wasn't entered for Pour-on on 2026-12-20 (meat and milk), so check the label. It goes with them to Runoff.");
    expect(moved.to.withholding?.notEntered).toHaveLength(1);
  });

  it("TRT11 an animal's page keeps its treatments after a farm move, never another animal's with the same tag, and says when some can't be opened", async () => {
    const w = await setup();
    const [milkers, there] = [await w.mob("Milkers", 50), await w.mob("Runoff cows", 50, w.runoff.id)];
    const cow = await w.cow("104", milkers.id);
    await w.treat({ mobId: milkers.id, treatedOn: "2026-11-01", product: "Whole mob", meatWithholdingDays: 60 });
    await w.treat({ mobId: milkers.id, animals: "104", head: 1, treatedOn: "2026-11-02", product: "By tag", meatWithholdingDays: 10 });
    // Another 104 on Runoff, treated there and gone before ours came.
    const other = await w.cow("104", there.id, "2026-01-01", w.runoff.id);
    await w.treat({ farmId: w.runoff.id, animals: "104", head: 1, treatedOn: "2026-10-01", product: "The other 104", meatWithholdingDays: 365 });
    await w.act(there.id, { action: "deaths", head: 1, animalIds: [other.id], onDate: "2026-10-15" });
    const before = (await w.page(cow.id)).treatments.map((entry) => entry.product);
    expect(before).toEqual(["By tag", "Whole mob"]);
    await w.as((tx) => moveMobToFarm(tx, milkers.id, { toFarmId: w.runoff.id, onDate: "2026-11-10" }));
    // A new 104 on Home after ours left.
    const fresh = await w.mob("Fresh", 5);
    await w.cow("104", fresh.id, "2026-11-20");
    await w.treat({ animals: "104", head: 1, treatedOn: "2026-11-21", product: "The new 104", meatWithholdingDays: 365 });
    const page = await w.page(cow.id);
    expect(page.treatments.map((entry) => [entry.product, entry.how, entry.farmName])).toEqual([["By tag", "tag", "Home"], ["Whole mob", "mob", "Home"]]);
    expect(page.treatmentsElsewhere).toBe(0);
    expect(page.withholding).toEqual({ meatSafeOn: "2027-01-01", milkSafeFrom: "2026-11-02" });
    expect((await w.page(other.id)).treatments.map((entry) => entry.product)).toEqual(["The other 104"]);
    // Someone who only works on Runoff sees the dates, not Home's records.
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'farm_worker')", [w.org, worker.id]);
    await w.as((tx) => setMemberFarmAccess(tx, { userId: worker.id, role: "farm_worker", access: "farms", farmIds: [w.runoff.id] }));
    const theirs = await inOrganisation(w.org, { userId: worker.id, email: worker.email, role: "farm_worker" }, (tx) => getAnimal(tx, cow.id));
    expect(theirs.treatments).toEqual([]);
    expect(theirs.treatmentsElsewhere).toBe(2);
    expect(theirs.withholding?.meatSafeOn).toBe("2027-01-01");
  });
});
