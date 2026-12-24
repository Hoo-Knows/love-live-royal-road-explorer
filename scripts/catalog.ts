import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Catalog, CatalogMetrics, CatalogOccurrence, CatalogPattern, CatalogSong } from "../src/types.ts";

function check(valid: unknown, message: string): asserts valid {
  if (!valid) throw new Error(`Invalid catalog: ${message}`);
}

// The entire input becomes public. Reject unexpected fields at every object boundary.
function fields(value: object, allowed: string) {
  const names = allowed.split(" ");
  check(value && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).every((key) => names.includes(key)), "unexpected object or field");
}

function text(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function names(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(text);
}

// Returns the pattern lookup that every occurrence is validated against.
function validatePatterns(catalog: Catalog) {
  check(Array.isArray(catalog.progressions) && catalog.progressions.length, "empty progressions");
  const progressions = new Set<string>();
  for (const progression of catalog.progressions) {
    fields(progression, "id label");
    // "all" is reserved for the unscoped view.
    check(text(progression.id) && text(progression.label) && progression.id !== "all"
      && !progressions.has(progression.id), "progression");
    progressions.add(progression.id);
  }
  check(Array.isArray(catalog.patterns) && catalog.patterns.length, "empty patterns");
  const patterns = new Map<string, CatalogPattern>();
  for (const pattern of catalog.patterns) {
    fields(pattern, "id progressionId label anchorCount");
    check(text(pattern.id) && text(pattern.label) && !patterns.has(pattern.id), "pattern");
    check(progressions.has(pattern.progressionId), "unknown progression");
    check(Number.isInteger(pattern.anchorCount) && pattern.anchorCount >= 3, "pattern anchor count");
    patterns.set(pattern.id, pattern);
  }
  const covered = new Set(catalog.patterns.map((pattern) => pattern.progressionId));
  check(covered.size === progressions.size, "progression without a pattern");
  return patterns;
}

// Returns the names that song credits may use.
function validateSeries(catalog: Catalog) {
  check(Array.isArray(catalog.series) && catalog.series.length, "empty series");
  const ids = new Set<string>();
  const seriesNames = new Set<string>();
  for (const series of catalog.series) {
    fields(series, "id name alias color");
    check(text(series.id) && text(series.name) && text(series.alias) && !ids.has(series.id)
      && !seriesNames.has(series.name)
      && (series.color === null || /^#[0-9a-f]{6}$/i.test(series.color)), "series");
    ids.add(series.id);
    seriesNames.add(series.name);
  }
  return seriesNames;
}

function validateMoment(moment: CatalogOccurrence, duration: number, patterns: Map<string, CatalogPattern>) {
  fields(moment, "id exactStartSeconds exactEndSeconds playbackStartSeconds playbackEndSeconds chordLabels chordBounds patternIds romanNumeralAnalyses passingChordIndices provenance");
  const { chordBounds, chordLabels, patternIds, romanNumeralAnalyses, passingChordIndices } = moment;
  check(text(moment.id) && ["automatic", "manual"].includes(moment.provenance), "occurrence identity");
  check(names(patternIds) && patternIds.length && patternIds.every((id) => patterns.has(id))
    && names(romanNumeralAnalyses) && romanNumeralAnalyses.length === patternIds.length, "pattern analyses");
  check(new Set(patternIds).size === patternIds.length, "duplicate occurrence pattern");
  const anchorCounts = new Set(patternIds.map((id) => patterns.get(id)?.anchorCount));
  check(anchorCounts.size === 1, "mismatched pattern anchor counts");
  const [anchorCount] = anchorCounts as Set<number>;
  check(Array.isArray(passingChordIndices), "passing chord indices");
  const chordCount = anchorCount + passingChordIndices.length;
  check(names(chordLabels) && Array.isArray(chordBounds)
    && chordLabels.length === chordCount && chordBounds.length === chordCount, "chord count");
  // Passing chords sit strictly between the first and last anchors, in order.
  check(passingChordIndices.every((index, position) => Number.isInteger(index)
    && index >= 1 && index <= chordCount - 2
    && (position === 0 || index > passingChordIndices[position - 1])), "passing chord index");
  let previousEnd = 0;
  for (const bound of chordBounds) {
    fields(bound, "startSeconds endSeconds");
    check(Number.isFinite(bound.startSeconds) && Number.isFinite(bound.endSeconds)
      && previousEnd <= bound.startSeconds && bound.startSeconds < bound.endSeconds, "chord bounds");
    previousEnd = bound.endSeconds;
  }
  check(Number.isFinite(moment.playbackStartSeconds) && Number.isFinite(moment.playbackEndSeconds)
    && moment.exactStartSeconds === chordBounds[0].startSeconds && moment.exactEndSeconds === previousEnd
    && 0 <= moment.playbackStartSeconds && moment.playbackStartSeconds <= moment.exactStartSeconds
    && previousEnd <= moment.playbackEndSeconds && moment.playbackEndSeconds <= duration, "playback bounds");
}

function validateSong(song: CatalogSong) {
  fields(song, "id titles artistNames artistAliases seriesNames seriesAliases creators audioUrl releaseDate status durationSeconds error occurrenceCount occurrences");
  fields(song.titles, "ja en phonetic");
  check(text(song.id) && text(song.titles.ja)
    && Object.values(song.titles).every((value) => value === null || typeof value === "string"), "song titles");
  check(names(song.artistNames) && names(song.artistAliases) && song.artistNames.length === song.artistAliases.length
    && names(song.seriesNames) && names(song.seriesAliases) && song.seriesNames.length === song.seriesAliases.length
    && Array.isArray(song.creators), "credits");
  for (const creator of song.creators) {
    fields(creator, "id name aliases");
    check(text(creator.id) && text(creator.name) && names(creator.aliases), "creator");
  }
  check(song.audioUrl === null || (text(song.audioUrl) && song.audioUrl.startsWith("https://static.wikia.nocookie.net/love-live/")), "wiki audio URL");
  check((song.releaseDate === null || /^\d{4}-\d{2}-\d{2}$/.test(song.releaseDate ?? "")) && (song.error === null || text(song.error)), "song metadata");
  check(Array.isArray(song.occurrences) && song.occurrenceCount === song.occurrences.length, "occurrence count");
}

export function validateCatalog(input: unknown) {
  const catalog = input as Catalog;
  fields(catalog, "schemaVersion isFixture progressions patterns series metrics songs");
  check(catalog.schemaVersion === "6.1.0" && catalog.isFixture === false, "expected a production 6.1.0 catalog");
  check(Array.isArray(catalog.songs) && catalog.songs.length, "empty catalog");
  const patterns = validatePatterns(catalog);
  const series = validateSeries(catalog);

  const totals: CatalogMetrics = {
    catalogSongCount: catalog.songs.length, analyzedSongCount: 0, unavailableSongCount: 0,
    failedSongCount: 0, matchingSongCount: 0, totalOccurrenceCount: 0,
  };
  const songs = new Set<string>();
  const moments = new Set<string>();
  for (const song of catalog.songs) {
    validateSong(song);
    check(song.seriesNames.every((name) => series.has(name)), "unknown series");
    check(!songs.has(song.id), "duplicate song");
    songs.add(song.id);
    if (song.status === "analyzed") {
      check(song.audioUrl && song.durationSeconds && Number.isFinite(song.durationSeconds)
        && song.durationSeconds > 0, "missing recording or duration");
      totals.analyzedSongCount++;
      if (song.occurrenceCount) totals.matchingSongCount++;
      for (const moment of song.occurrences) {
        validateMoment(moment, song.durationSeconds, patterns);
        check(!moments.has(moment.id), "duplicate occurrence");
        moments.add(moment.id);
      }
    } else {
      check(song.durationSeconds === null && !song.occurrenceCount, "unplayable song with analysis");
      if (song.status === "unavailable") totals.unavailableSongCount++;
      else if (song.status === "failed") totals.failedSongCount++;
      else throw new Error("Invalid catalog: song status");
    }
  }
  totals.totalOccurrenceCount = moments.size;
  check(totals.analyzedSongCount > 0, "no analyzed songs");
  fields(catalog.metrics, Object.keys(totals).join(" "));
  for (const key of Object.keys(totals) as (keyof CatalogMetrics)[]) {
    check(catalog.metrics[key] === totals[key], key);
  }
}

export function catalogModule(command: "serve" | "build", root = process.cwd()) {
  const file = resolve(root, "data/catalog.json");
  if (!existsSync(file)) {
    if (command === "serve") return resolve(root, "tests/app-fixtures.ts");
    throw new Error("Missing data/catalog.json. Import the production catalog before building.");
  }
  let input: unknown;
  try {
    input = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    throw new Error("Could not read data/catalog.json as JSON.");
  }
  validateCatalog(input);
  return file;
}
