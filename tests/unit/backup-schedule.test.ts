import { describe, expect, it } from "vitest";
import { dueThisHour, dueToday } from "@/lib/backups/scheduler";
import { backupsToKeep, KEEP_RECENT_HOURLY } from "@/lib/backups/retention";

describe("which backups are kept (14 daily + 12 monthly)", () => {
  const name = (stamp: string) => `harbour-club_${stamp}.tohyee-backup`;

  it("keeps the newest backup of each of the last 14 days that have one, and the first of each of the last 12 months", () => {
    // One a night from 1 Jan to 28 Sep 2026 (271 nights), plus a second on 28 Sep.
    const stamps: string[] = [];
    for (let day = new Date(Date.UTC(2026, 0, 1)); day <= new Date(Date.UTC(2026, 8, 28)); day.setUTCDate(day.getUTCDate() + 1)) {
      stamps.push(`${day.toISOString().slice(0, 10)}_020000`);
    }
    stamps.push("2026-09-28_143000");
    const keep = backupsToKeep(stamps.map((stamp) => ({ name: name(stamp), stamp })));

    const daily = [...Array(14).keys()].map((i) => {
      const day = new Date(Date.UTC(2026, 8, 28 - i)).toISOString().slice(0, 10);
      return name(`${day}_${i === 0 ? "143000" : "020000"}`);
    });
    const monthly = ["01", "02", "03", "04", "05", "06", "07", "08", "09"].map((m) => name(`2026-${m}-01_020000`));
    expect([...keep].sort()).toEqual([...new Set([...daily, ...monthly])].sort());
    expect(keep.has(name("2026-09-28_020000"))).toBe(false); // the earlier one that day goes
    expect(keep.size).toBe(23);
  });

  it("counts days that have a backup, so a server that was off keeps 14 anyway", () => {
    const stamps = ["2026-01-05", "2026-03-10", "2026-03-11", "2026-09-01"].map((d) => `${d}_020000`);
    const keep = backupsToKeep(stamps.map((stamp) => ({ name: stamp, stamp })));
    expect(keep.size).toBe(4);
  });

  it("drops months beyond 12", () => {
    const stamps = [...Array(15).keys()].map((i) => {
      const d = new Date(Date.UTC(2025, i, 1));
      return `${d.toISOString().slice(0, 10)}_020000`;
    });
    const keep = backupsToKeep(stamps.map((stamp) => ({ name: stamp, stamp })), 1, 12);
    expect(keep.size).toBe(12);
    expect(keep.has("2025-01-01_020000")).toBe(false);
    expect(keep.has("2026-03-01_020000")).toBe(true);
  });
});

describe("when the nightly backup is due (NZ time)", () => {
  // 28 Sep 2026 in Auckland is NZDT, UTC+13: 02:00 local = 27 Sep 13:00 UTC.
  const at = (iso: string) => new Date(iso);
  const settings = { enabled: true, time: "02:00" };
  const targets = [null, "harbour-club"];

  it("isn't due before the set time, and is due for everything after it", () => {
    expect(dueToday(at("2026-09-27T12:59:00Z"), settings, targets, [])).toEqual([]);
    expect(dueToday(at("2026-09-27T13:05:00Z"), settings, targets, [])).toEqual(targets);
    expect(dueToday(at("2026-09-27T13:05:00Z"), { ...settings, enabled: false }, targets, [])).toEqual([]);
  });

  it("isn't due again once there's a good backup since the set time (a manual one counts)", () => {
    const runs = [
      { organisationId: null, trigger: "schedule" as const, status: "ok", startedAt: at("2026-09-27T13:01:00Z") },
      { organisationId: "harbour-club", trigger: "manual" as const, status: "ok", startedAt: at("2026-09-27T20:00:00Z") },
    ];
    expect(dueToday(at("2026-09-27T21:00:00Z"), settings, targets, runs)).toEqual([]);
    // Yesterday's backups don't count for today.
    expect(dueToday(at("2026-09-28T13:10:00Z"), settings, targets, runs)).toEqual(targets);
  });

  it("tries a failed one again an hour later", () => {
    const runs = [{ organisationId: "harbour-club", trigger: "schedule" as const, status: "failed", startedAt: at("2026-09-27T13:01:00Z") }];
    expect(dueToday(at("2026-09-27T13:30:00Z"), settings, targets, runs)).toEqual([null]);
    expect(dueToday(at("2026-09-27T14:02:00Z"), settings, targets, runs)).toEqual(targets);
  });
});

describe("hourly backups, for a server with a backup server (BKS1-BKS2)", () => {
  const at = (iso: string) => new Date(iso);
  const targets = [null, "harbour-club"];
  const hourly = { enabled: true, time: "02:00", frequency: "hourly" as const };

  it("BKS1 keeps the newest 24 as well as a day's newest and a month's first", () => {
    // Three days of hourly backups, 00:10 to 23:10, in October 2026.
    const stamps: string[] = [];
    for (const day of ["2026-10-05", "2026-10-06", "2026-10-07"]) for (let hour = 0; hour < 24; hour += 1) stamps.push(`${day}_${String(hour).padStart(2, "0")}1000`);
    const all = stamps.map((stamp) => ({ name: stamp, stamp }));
    const kept = [...backupsToKeep(all, 14, 12, KEEP_RECENT_HOURLY)].sort();
    // All 24 of the 7th, the last of the 5th and 6th, and the month's first (5 Oct 00:10): 27 files.
    expect(kept).toHaveLength(27);
    expect(kept.filter((name) => name.startsWith("2026-10-07"))).toHaveLength(24);
    expect(kept.filter((name) => !name.startsWith("2026-10-07"))).toEqual(["2026-10-05_001000", "2026-10-05_231000", "2026-10-06_231000"]);
    // Part way through a day the 24 reach back into yesterday.
    const toTen = all.filter((backup) => backup.stamp <= "2026-10-07_101000");
    const keptAtTen = backupsToKeep(toTen, 14, 12, KEEP_RECENT_HOURLY);
    expect(keptAtTen.has("2026-10-06_111000")).toBe(true);
    expect(keptAtTen.has("2026-10-06_101000")).toBe(false);
    // Nightly backups are kept as before.
    expect([...backupsToKeep(all)].sort()).toEqual(["2026-10-05_001000", "2026-10-05_231000", "2026-10-06_231000", "2026-10-07_231000"]);
  });

  it("BKS2 is due once in each clock hour, whatever the time of day", () => {
    // 10:05 NZDT on 28 Sep is 27 Sep 21:05 UTC.
    expect(dueToday(at("2026-09-27T21:05:00Z"), hourly, targets, [])).toEqual(targets);
    const runs = [
      { organisationId: null, trigger: "schedule" as const, status: "ok", startedAt: at("2026-09-27T21:06:00Z") },
      { organisationId: "harbour-club", trigger: "manual" as const, status: "ok", startedAt: at("2026-09-27T21:20:00Z") },
    ];
    expect(dueToday(at("2026-09-27T21:55:00Z"), hourly, targets, runs)).toEqual([]);
    expect(dueToday(at("2026-09-27T22:00:00Z"), hourly, targets, runs)).toEqual(targets);
    expect(dueThisHour(at("2026-09-27T22:00:00Z"), targets, runs)).toEqual(targets);
    expect(dueToday(at("2026-09-27T21:05:00Z"), { ...hourly, enabled: false }, targets, [])).toEqual([]);
  });

  it("BKS2 a failed try waits for the next hour; a running one isn't started twice", () => {
    const runs = [
      { organisationId: "harbour-club", trigger: "schedule" as const, status: "failed", startedAt: at("2026-09-27T21:06:00Z") },
      { organisationId: null, trigger: "schedule" as const, status: "running", startedAt: at("2026-09-27T21:06:00Z") },
    ];
    expect(dueToday(at("2026-09-27T21:40:00Z"), hourly, targets, runs)).toEqual([]);
    expect(dueToday(at("2026-09-27T22:01:00Z"), hourly, targets, runs)).toEqual(targets);
  });

  it("BKL2 with fewer days and no months, only the newest backup of each of those days is kept", () => {
    const stamps = ["2026-09-01_020000", "2026-10-01_020000", "2026-11-01_020000", "2026-12-01_020000", "2026-12-02_020000", "2026-12-03_020000", "2026-12-04_020000", "2026-12-04_150000", "2026-12-05_020000"];
    const all = stamps.map((stamp) => ({ name: stamp, stamp }));
    expect([...backupsToKeep(all, 3, 0)].sort()).toEqual(["2026-12-03_020000", "2026-12-04_150000", "2026-12-05_020000"]);
    // Three days and two months: the first backup of December and of November as well.
    expect([...backupsToKeep(all, 3, 2)].sort()).toEqual(["2026-11-01_020000", "2026-12-01_020000", "2026-12-03_020000", "2026-12-04_150000", "2026-12-05_020000"]);
  });
});
