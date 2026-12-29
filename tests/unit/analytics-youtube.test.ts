import { describe, expect, it } from "vitest";
import { loadKeyOf } from "@/lib/analytics/freshness";
import { newestVideoIds, YT_METRICS, ytCount, ytDailyQuery, ytDayRows, ytSeconds, ytVideoRows, ytWindow } from "@/lib/analytics/youtube-reports";

/** Examples YT3-YT5 and YT8 in docs/examples/analytics-sources.md (following common practice, not yet reviewed). Made-up figures. */
describe("YouTube rows", () => {
  it("YT3 asks for 400 days up to today in Pacific time, by day", () => {
    // 9am on 30 December in New Zealand is still 29 December in California.
    const window = ytWindow(new Date("2026-12-29T20:00:00Z"));
    expect(window).toEqual({ from: "2025-11-24", to: "2026-12-29" });
    expect(ytWindow(new Date("2026-12-30T07:00:00Z")).to).toBe("2026-12-29");
    const query = new URLSearchParams(ytDailyQuery("UC-one", window));
    expect(Object.fromEntries(query)).toEqual({
      ids: "channel==UC-one",
      startDate: "2025-11-24",
      endDate: "2026-12-29",
      metrics: "views,estimatedMinutesWatched,averageViewDuration,likes,comments,shares,subscribersGained,subscribersLost",
      dimensions: "day",
      sort: "day",
    });
  });

  it("YT4 a day's figures are read by column name, whatever order they come in", () => {
    const columnHeaders = [...YT_METRICS.map((entry) => ({ name: entry.metric })).reverse(), { name: "day" }];
    expect(ytDayRows({ columnHeaders, rows: [[1, 4, 3, 2, 12, 95, 190, 120, "2026-12-26"]] }, "Silver Leaf NZ")).toEqual([["2026-12-26", "Silver Leaf NZ", "120", "190", "95", "12", "2", "3", "4", "1"]]);
    expect(ytDayRows({ columnHeaders }, "Silver Leaf NZ")).toEqual([]);
    expect(() => ytDayRows({ columnHeaders: [{ name: "day" }, { name: "views" }], rows: [["2026-12-26", 1]] }, "x")).toThrow("without all the columns");
  });

  it("YT5 videos: Pacific day, length, visibility, and blanks where YouTube gives nothing", () => {
    expect(
      ytVideoRows(
        [
          { id: "abc_DEF-123", snippet: { title: "Casting a leaf pendant", publishedAt: "2026-12-20T02:30:00Z" }, contentDetails: { duration: "PT1H2M3S" }, status: { privacyStatus: "public" }, statistics: { viewCount: "840", likeCount: "31", commentCount: "4" } },
          { id: "live0000001", snippet: { title: "Studio live", publishedAt: "2026-12-19T20:00:00Z" }, contentDetails: { duration: "P0D" }, status: { privacyStatus: "unlisted" }, statistics: { viewCount: "0" } },
          { id: "bad id&x=1" },
        ],
        "Silver Leaf NZ",
      ),
    ).toEqual([
      ["2026-12-19", "abc_DEF-123", "Silver Leaf NZ", "Casting a leaf pendant", "2026-12-20 02:30:00", "Public", "3723", "https://www.youtube.com/watch?v=abc_DEF-123", "840", "31", "4"],
      ["2026-12-19", "live0000001", "Silver Leaf NZ", "Studio live", "2026-12-19 20:00:00", "Unlisted", null, "https://www.youtube.com/watch?v=live0000001", "0", null, null],
    ]);
    expect([ytSeconds("PT45S"), ytSeconds("P1DT1S"), ytSeconds("soon"), ytSeconds(undefined)]).toEqual(["45", "86401", null, null]);
    expect([ytCount(12), ytCount(12.0), ytCount("7"), ytCount("x"), ytCount(null)]).toEqual(["12", "12", "7", null, null]);
  });

  it("YT5 keeps the newest videos, whatever order the uploads come in", () => {
    const upload = (videoId: string, videoPublishedAt?: string) => ({ contentDetails: { videoId, videoPublishedAt } });
    expect(newestVideoIds([upload("old", "2024-01-01T00:00:00Z"), upload("new", "2026-01-01T00:00:00Z"), upload("mid", "2025-01-01T00:00:00Z"), upload("none"), {}], 2)).toEqual(["new", "mid"]);
  });

  it("YT8 its tables' loads are YouTube's; someone's own youtube_ table keeps its own", () => {
    expect(loadKeyOf("youtube_daily")).toEqual({ tableName: "youtube_*", sourceless: true });
    expect(loadKeyOf("youtube_exports")).toEqual({ tableName: "youtube_exports", sourceless: false });
  });
});
