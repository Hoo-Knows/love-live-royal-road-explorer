import { describe, expect, it } from "vitest";
import { buildCreatorStatistics, buildSeriesStatistics, buildYearStatistics, rankStatistics, yearCounts } from "../src/statistics";
import { countMatches, songsForProgression } from "../src/progressions";
import type { CatalogSong } from "../src/types";
import { fixtureCatalog, snowSong, unavailableSong } from "./app-fixtures";

function song(overrides: Partial<CatalogSong>): CatalogSong {
  return {
    id: "song",
    titles: { en: "Song" },
    artistNames: ["Unit A"],
    artistAliases: [],
    seriesNames: ["Series A"],
    seriesAliases: [],
    creators: [],
    audioUrl: null,
    releaseDate: null,
    status: "analyzed",
    durationSeconds: 100,
    error: null,
    occurrenceCount: 0,
    occurrences: [],
    ...overrides,
  };
}

describe("chart statistics", () => {
  const series = [
    { id: "2", name: "シリーズB", alias: "Series B", color: "#0098f0" },
    { id: "1", name: "シリーズA", alias: "Series A", color: null },
    { id: "3", name: "未解析", alias: "Not analyzed", color: null },
  ];

  it("counts each series, crediting shared songs to every series once", () => {
    const songs = [
      song({ id: "shared", seriesNames: ["シリーズA", "シリーズB", "シリーズA"], occurrenceCount: 3 }),
      song({ id: "match", seriesNames: ["シリーズA"], occurrenceCount: 2 }),
      song({ id: "zero", seriesNames: ["シリーズA"] }),
      song({ id: "silent", seriesNames: ["未解析"], status: "unavailable" }),
    ];
    expect(buildSeriesStatistics(series, songs, "en")).toEqual([
      { id: "シリーズB", name: "Series B", color: "#0098f0", analyzedSongCount: 1, matchingSongCount: 1, occurrenceCount: 3 },
      { id: "シリーズA", name: "Series A", color: null, analyzedSongCount: 3, matchingSongCount: 2, occurrenceCount: 5 },
    ]);
    expect(buildSeriesStatistics(series, songs, "ja").map(({ name }) => name)).toEqual(["シリーズB", "シリーズA"]);
  });

  it("ranks creators by staff ID, counting each once per song and sharing tied ranks", () => {
    const creator = (id: string, name: string) => ({ id, name, aliases: [] });
    const statistics = buildCreatorStatistics([
      song({ creators: [creator("1", "Same"), creator("1", "Same"), creator("2", "Same")], occurrenceCount: 2 }),
      song({ creators: [creator("1", "Same"), creator("3", "Alone")] }),
      song({ creators: [creator("4", "Alpha")], occurrenceCount: 5 }),
      song({ creators: [creator("5", "Silent")], status: "unavailable" }),
    ]);
    expect(rankStatistics(statistics, "occurrenceCount").map(({ id, rank, occurrenceCount }) => [id, rank, occurrenceCount]))
      .toEqual([["4", 1, 5], ["1", 2, 2], ["2", 2, 2]]);
    expect(rankStatistics(statistics, "matchingSongCount").map(({ id, rank, analyzedSongCount }) => [id, rank, analyzedSongCount]))
      .toEqual([["4", 1, 1], ["1", 1, 2], ["2", 1, 1]]);
  });

  it("averages occurrences over analyzed songs, with too few songs last and unranked", () => {
    const entry = (id: string, occurrenceCount: number, analyzedSongCount: number) =>
      ({ id, name: id, color: null, matchingSongCount: 1, analyzedSongCount, occurrenceCount });
    const statistics = [entry("few", 40, 4), entry("low", 5, 10), entry("b", 10, 5), entry("a", 20, 10)];
    expect(rankStatistics(statistics, "occurrencesPerSong", 5).map(({ id, rank, value }) => [id, rank, value]))
      .toEqual([["a", 1, 2], ["b", 1, 2], ["low", 3, 0.5], ["few", null, 10]]);
    expect(rankStatistics(statistics, "occurrenceCount", 5).map(({ rank }) => rank)).toEqual([1, 2, 3, 4]);
  });

  it("counts songs and occurrences per progression and release year, keeping empty years", () => {
    const years = buildYearStatistics(fixtureCatalog.songs, fixtureCatalog.patterns);
    expect(years.map(({ year, analyzedSongCount }) => [year, analyzedSongCount])).toEqual([[2014, 1], [2015, 0], [2016, 1]]);
    // Two Royal Road moments in one song still count as one song.
    expect(yearCounts(years[0], "royal-road")).toEqual({ analyzedSongCount: 1, matchingSongCount: 1, occurrenceCount: 2 });
    expect(yearCounts(years[0], "canon")).toEqual({ analyzedSongCount: 1, matchingSongCount: 0, occurrenceCount: 0 });
    expect(yearCounts(years[1], "royal-road")).toBeNull();
    expect(yearCounts(years[2], "canon")?.occurrenceCount).toBe(3);
  });

  it("leaves out songs without a release date or an analysis", () => {
    expect(buildYearStatistics([
      song({ releaseDate: null }),
      song({ releaseDate: "2027-01-01", status: "unavailable" }),
    ], fixtureCatalog.patterns)).toEqual([]);
  });
});

describe("progression scoping", () => {
  const scoped = (selection: string) => songsForProgression(fixtureCatalog.songs, fixtureCatalog.patterns, selection);

  it("narrows occurrences and counts without dropping or mutating songs", () => {
    const marusa = scoped("marusa");
    expect(marusa.map(({ id }) => id)).toEqual(fixtureCatalog.songs.map(({ id }) => id));
    expect(marusa.map(({ occurrenceCount }) => occurrenceCount)).toEqual([1, 1, 0, 0]);
    expect(marusa[0].occurrences.map(({ id }) => id)).toEqual(["snow-fixture-marusa"]);
    expect(marusa[2]).toBe(unavailableSong);
    expect(snowSong.occurrences).toHaveLength(4);
    expect(scoped("all")).toBe(fixtureCatalog.songs);
  });

  it("totals and ranks only the selected progression", () => {
    expect(countMatches(scoped("royal-road"))).toEqual({ matchingSongCount: 1, totalOccurrenceCount: 2 });
    expect(countMatches(scoped("canon"))).toEqual({ matchingSongCount: 1, totalOccurrenceCount: 3 });
    expect(countMatches(scoped("all"))).toEqual({ matchingSongCount: 2, totalOccurrenceCount: 10 });

    const occurrences = (selection: string) =>
      buildSeriesStatistics(fixtureCatalog.series, scoped(selection), "en").map(({ occurrenceCount }) => occurrenceCount);
    expect(occurrences("canon")).toEqual([0, 3]);
    expect(occurrences("all")).toEqual([4, 6]);
  });
});
