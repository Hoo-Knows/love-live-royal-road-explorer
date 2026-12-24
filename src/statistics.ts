import { localizedSeriesNames, normalizeSearchText, titleCollator } from "./search";
import type { Language } from "./i18n";
import type { CatalogPattern, CatalogSeries, CatalogSong } from "./types";

export type StatisticMetric = "occurrenceCount" | "occurrencesPerSong" | "matchingSongCount";

export interface MetricCounts {
  analyzedSongCount: number;
  matchingSongCount: number;
  occurrenceCount: number;
}

export interface CategoryStatistic extends MetricCounts {
  id: string;
  name: string;
  /** Official series color, when there is one. */
  color: string | null;
}

/** Count analyzed songs, matching songs and occurrences per credit. A song counts once for each. */
function countByCredit(songs: CatalogSong[], credits: (song: CatalogSong) => string[]): Map<string, MetricCounts> {
  const counts = new Map<string, MetricCounts>();
  for (const song of songs) {
    if (song.status !== "analyzed") continue;
    for (const id of new Set(credits(song))) {
      const entry = counts.get(id) ?? { analyzedSongCount: 0, matchingSongCount: 0, occurrenceCount: 0 };
      entry.analyzedSongCount += 1;
      entry.matchingSongCount += Number(song.occurrenceCount > 0);
      entry.occurrenceCount += song.occurrenceCount;
      counts.set(id, entry);
    }
  }
  return counts;
}

/** Songs credit series by name, so that is also the ID. */
export function buildSeriesStatistics(
  series: CatalogSeries[],
  songs: CatalogSong[],
  language: Language = "ja",
): CategoryStatistic[] {
  const counts = countByCredit(songs, (song) => song.seriesNames);
  return series.flatMap(({ name, alias, color }) => {
    const entry = counts.get(name);
    return entry ? [{ id: name, name: localizedSeriesNames([name], [alias], language)[0] ?? name, color, ...entry }] : [];
  });
}

/** Composers and arrangers with a match. Staff IDs keep namesakes apart. */
export function buildCreatorStatistics(songs: CatalogSong[]): CategoryStatistic[] {
  const names = new Map(songs.flatMap((song) => song.creators.map(({ id, name }) => [id, name] as const)));
  return [...countByCredit(songs, (song) => song.creators.map(({ id }) => id))]
    .filter(([, { matchingSongCount }]) => matchingSongCount > 0)
    .map(([id, entry]) => ({ id, name: names.get(id) ?? id, color: null, ...entry }));
}

/** Occurrences per song average over every analyzed song, with or without a match. */
export function statisticValue(statistic: MetricCounts, metric: StatisticMetric): number {
  return metric === "occurrencesPerSong"
    ? statistic.occurrenceCount / statistic.analyzedSongCount
    : statistic[metric];
}

/**
 * Sort by a metric, then name and ID, giving tied entries the same rank. An
 * average over fewer than `minimumSongs` songs says little, so those entries go
 * last without a rank.
 */
export function rankStatistics(
  statistics: CategoryStatistic[],
  metric: StatisticMetric,
  minimumSongs = 1,
): (CategoryStatistic & { value: number; rank: number | null })[] {
  const sorted = statistics
    .map((entry) => ({
      ...entry,
      value: statisticValue(entry, metric),
      isRanked: metric !== "occurrencesPerSong" || entry.analyzedSongCount >= minimumSongs,
    }))
    .sort((left, right) => Number(right.isRanked) - Number(left.isRanked)
      || right.value - left.value
      || titleCollator.compare(normalizeSearchText(left.name), normalizeSearchText(right.name))
      || left.id.localeCompare(right.id));
  let rank = 0;
  return sorted.map(({ isRanked, ...entry }, index) => {
    if (entry.value !== sorted[index - 1]?.value) rank = index + 1;
    return { ...entry, rank: isRanked ? rank : null };
  });
}

export interface YearStatistic {
  year: number;
  analyzedSongCount: number;
  /** Songs and occurrences of each progression found that year, by progression ID. */
  progressions: ReadonlyMap<string, { matchingSongCount: number; occurrenceCount: number }>;
}

/** Count songs and occurrences per progression by release year, including years without songs. */
export function buildYearStatistics(songs: CatalogSong[], patterns: CatalogPattern[]): YearStatistic[] {
  const progressionByPattern = new Map(patterns.map((pattern) => [pattern.id, pattern.progressionId]));
  const years = new Map<number, {
    analyzedSongCount: number;
    progressions: Map<string, { matchingSongCount: number; occurrenceCount: number }>;
  }>();
  for (const song of songs) {
    const year = Number(song.releaseDate?.slice(0, 4));
    if (song.status !== "analyzed" || !year) continue;
    const entry = years.get(year) ?? { analyzedSongCount: 0, progressions: new Map() };
    entry.analyzedSongCount += 1;
    const found = new Map<string, number>();
    for (const { patternIds } of song.occurrences) {
      for (const id of new Set(patternIds.flatMap((patternId) => progressionByPattern.get(patternId) ?? []))) {
        found.set(id, (found.get(id) ?? 0) + 1);
      }
    }
    for (const [id, count] of found) {
      const totals = entry.progressions.get(id);
      entry.progressions.set(id, {
        matchingSongCount: (totals?.matchingSongCount ?? 0) + 1,
        occurrenceCount: (totals?.occurrenceCount ?? 0) + count,
      });
    }
    years.set(year, entry);
  }
  if (!years.size) return [];
  const first = Math.min(...years.keys());
  const last = Math.max(...years.keys());
  return Array.from({ length: last - first + 1 }, (_, index) => ({
    year: first + index,
    analyzedSongCount: 0,
    progressions: new Map(),
    ...years.get(first + index),
  }));
}

/** A progression's counts for one year, or null when no song was analyzed. */
export function yearCounts({ analyzedSongCount, progressions }: YearStatistic, progressionId: string): MetricCounts | null {
  if (!analyzedSongCount) return null;
  return { analyzedSongCount, matchingSongCount: 0, occurrenceCount: 0, ...progressions.get(progressionId) };
}
