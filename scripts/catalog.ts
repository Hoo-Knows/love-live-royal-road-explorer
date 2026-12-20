import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Catalog, CatalogMetrics, CatalogOccurrence, CatalogSong } from "../src/types.ts";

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

function validateMoment(moment: CatalogOccurrence, duration: number, patterns: Set<string>) {
  fields(moment, "id exactStartSeconds exactEndSeconds playbackStartSeconds playbackEndSeconds chordLabels chordBounds patternIds romanNumeralAnalyses passingChordIndex provenance");
  const { chordBounds, chordLabels, patternIds, romanNumeralAnalyses, passingChordIndex } = moment;
  check(text(moment.id) && ["automatic", "manual"].includes(moment.provenance), "occurrence identity");
  check(names(patternIds) && patternIds.length && patternIds.every((id) => patterns.has(id))
    && names(romanNumeralAnalyses) && romanNumeralAnalyses.length === patternIds.length, "pattern analyses");
  check(names(chordLabels) && Array.isArray(chordBounds) && chordLabels.length === chordBounds.length
    && (passingChordIndex === null ? chordBounds.length === 4
      : chordBounds.length === 5 && [1, 2, 3].includes(passingChordIndex)), "chord count");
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
  check((song.releaseDate === null || text(song.releaseDate)) && (song.error === null || text(song.error)), "song metadata");
  check(Array.isArray(song.occurrences) && song.occurrenceCount === song.occurrences.length, "occurrence count");
}

export function validateCatalog(input: unknown) {
  const catalog = input as Catalog;
  fields(catalog, "schemaVersion isFixture patterns metrics songs");
  check(catalog.schemaVersion === "4.2.0" && catalog.isFixture === false, "expected a production 4.2.0 catalog");
  check(Array.isArray(catalog.patterns) && Array.isArray(catalog.songs) && catalog.songs.length, "empty catalog");
  const patterns = new Set<string>();
  for (const pattern of catalog.patterns) {
    fields(pattern, "id label");
    check(text(pattern.id) && text(pattern.label) && !patterns.has(pattern.id), "pattern");
    patterns.add(pattern.id);
  }
  check(patterns.size === 2 && patterns.has("iv-v-iii-vi") && patterns.has("iv-v-iii-substitution-vi"), "public patterns");

  const totals: CatalogMetrics = {
    catalogSongCount: catalog.songs.length, analyzedSongCount: 0, unavailableSongCount: 0,
    failedSongCount: 0, matchingSongCount: 0, totalOccurrenceCount: 0,
  };
  const songs = new Set<string>();
  const moments = new Set<string>();
  for (const song of catalog.songs) {
    validateSong(song);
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
