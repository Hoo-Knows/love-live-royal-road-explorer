import type { Catalog, CatalogOccurrence, CatalogPattern, CatalogProgression, CatalogSong } from "../src/types";

export const fixtureProgressions: CatalogProgression[] = [
  { id: "royal-road", label: "Royal Road" },
  { id: "marusa", label: "Marusa" },
  { id: "komuro", label: "Komuro" },
  { id: "hopscotch", label: "4561 / Hopscotch" },
  { id: "canon", label: "Canon" },
];

export const fixturePatterns: CatalogPattern[] = [
  { id: "iv-v-iii-vi", progressionId: "royal-road", label: "IV–V–iii–vi", anchorCount: 4 },
  { id: "iv-v-iii-substitution-vi", progressionId: "royal-road", label: "IV–V–III–vi", anchorCount: 4 },
  { id: "iv-iii-vi-v-i", progressionId: "marusa", label: "IV–III–vi–v–I", anchorCount: 5 },
  { id: "iv-iii-vi-v", progressionId: "marusa", label: "IV–III–vi–v", anchorCount: 4 },
  { id: "iv-iii-vi-major-v", progressionId: "marusa", label: "IV–III–vi–V", anchorCount: 4 },
  { id: "iv-iii-vi-i", progressionId: "marusa", label: "IV–III–vi–I", anchorCount: 4 },
  { id: "iv-iii-vi", progressionId: "marusa", label: "IV–III–vi", anchorCount: 3 },
  { id: "vi-iv-v-i", progressionId: "komuro", label: "vi–IV–V–I", anchorCount: 4 },
  { id: "iv-v-vi-i", progressionId: "hopscotch", label: "IV–V–vi–I", anchorCount: 4 },
  { id: "i-v-vi-iii-iv-i-iv-v", progressionId: "canon", label: "I–V–vi–iii–IV–I–IV–V", anchorCount: 8 },
  { id: "i-v-vi-iii-iv-i-ii-v", progressionId: "canon", label: "I–V–vi–iii–IV–I–ii–V", anchorCount: 8 },
  { id: "i-v-vi-v-iv-i", progressionId: "canon", label: "I–V–vi–V–IV–I", anchorCount: 6 },
];

/** One second per chord, with half a second of playback padding on each side. */
export function fixtureOccurrence(
  id: string,
  startSeconds: number,
  patternId: string,
  chordLabels: string[],
  passingChordIndices: number[] = [],
): CatalogOccurrence {
  const pattern = fixturePatterns.find((entry) => entry.id === patternId);
  if (!pattern) throw new Error(`Unknown fixture pattern: ${patternId}`);
  return {
    id,
    exactStartSeconds: startSeconds,
    exactEndSeconds: startSeconds + chordLabels.length,
    playbackStartSeconds: startSeconds - 0.5,
    playbackEndSeconds: startSeconds + chordLabels.length + 0.5,
    chordLabels,
    chordBounds: chordLabels.map((_, index) => ({
      startSeconds: startSeconds + index,
      endSeconds: startSeconds + index + 1,
    })),
    patternIds: [pattern.id],
    romanNumeralAnalyses: [pattern.label.replaceAll("–", " → ")],
    passingChordIndices,
    provenance: "automatic",
  };
}

const royalRoadChords = ["C:maj", "D:maj", "B:min", "E:min"];
const snowOccurrences = [
  fixtureOccurrence("snow-fixture-1", 10, "iv-v-iii-vi", royalRoadChords),
  fixtureOccurrence("snow-fixture-2", 30, "iv-v-iii-substitution-vi", ["C:maj", "D:maj", "B:maj", "E:min"]),
  fixtureOccurrence("snow-fixture-marusa", 50, "iv-iii-vi-v", ["C:maj7", "B:7", "E:min7", "D:min7"]),
  fixtureOccurrence("snow-fixture-komuro", 70, "vi-iv-v-i", ["E:min", "C:maj", "D:maj", "G:maj"]),
];

export const snowSong: CatalogSong = {
  id: "snow-fixture",
  titles: { ja: "Snow halation JP", en: "Snow halation", phonetic: "snow halation phonetic" },
  artistNames: ["Muse"],
  artistAliases: ["Muse English"],
  seriesNames: ["Love Live! JP"],
  seriesAliases: ["Love Live!"],
  creators: [{ id: "creator-snow", name: "Snow Creator", aliases: ["Snow Creator Alias"] }],
  releaseDate: "2014-12-22",
  audioUrl: "https://static.wikia.nocookie.net/love-live/images/3/35/Snow_halation.ogg",
  status: "analyzed",
  durationSeconds: 240,
  error: null,
  occurrenceCount: snowOccurrences.length,
  occurrences: snowOccurrences,
};

// Has no Royal Road match, so the default view lists it as a zero-match song.
const medleyOccurrences = [
  fixtureOccurrence("medley-fixture-hopscotch", 10, "iv-v-vi-i", ["C:maj", "D:maj", "E:min", "G:maj"]),
  fixtureOccurrence("medley-fixture-marusa", 20, "iv-iii-vi-v", ["C:maj7", "B:7", "E:min7", "D:min7"]),
  fixtureOccurrence("medley-fixture-canon-short", 40, "i-v-vi-v-iv-i",
    ["G:maj", "D:maj", "E:min", "D:maj", "C:maj", "G:maj"]),
  fixtureOccurrence("medley-fixture-canon", 60, "i-v-vi-iii-iv-i-iv-v",
    ["G:maj", "D:maj", "E:min", "B:min", "C:maj", "G:maj", "C:maj", "D:maj"]),
  fixtureOccurrence("medley-fixture-canon-passing", 90, "i-v-vi-iii-iv-i-ii-v",
    ["G:maj", "D:maj", "E:min", "B:min", "C:maj", "G:maj", "G#:dim", "A:min", "D:maj"], [6]),
  fixtureOccurrence("medley-fixture-komuro-passing", 120, "vi-iv-v-i",
    ["E:min", "C:maj", "C#:dim", "D:maj", "G:maj"], [2]),
];

export const medleySong: CatalogSong = {
  id: "medley-fixture",
  titles: { ja: "Medley fixture JP", en: "Medley fixture" },
  artistNames: ["Medley Unit"],
  artistAliases: ["Medley Unit"],
  seriesNames: ["ラブライブ！サンシャイン!!"],
  seriesAliases: ["Love Live! Sunshine!!"],
  creators: [{ id: "creator-medley", name: "Medley Creator", aliases: [] }],
  releaseDate: "2016-04-27",
  audioUrl: "https://static.wikia.nocookie.net/love-live/images/3/35/Snow_halation.ogg",
  status: "analyzed",
  durationSeconds: 240,
  error: null,
  occurrenceCount: medleyOccurrences.length,
  occurrences: medleyOccurrences,
};

export const unavailableSong: CatalogSong = {
  id: "unavailable-fixture",
  titles: { ja: "Unavailable fixture JP", en: "Unavailable fixture" },
  artistNames: ["Fixture Unit"],
  artistAliases: ["Fixture Unit"],
  seriesNames: ["Fixture Series"],
  seriesAliases: ["Fixture Series"],
  creators: [],
  releaseDate: null,
  audioUrl: null,
  status: "unavailable",
  durationSeconds: null,
  error: "No fixture audio URL.",
  occurrenceCount: 0,
  occurrences: [],
};

export const failedSong: CatalogSong = {
  id: "failed-fixture",
  titles: { ja: "Failed fixture JP", en: "Failed fixture" },
  artistNames: ["Failed Unit"],
  artistAliases: ["Failed Unit"],
  seriesNames: ["Failed Series"],
  seriesAliases: ["Failed Series"],
  creators: [],
  releaseDate: null,
  audioUrl: "https://example.invalid/failed-fixture.ogg",
  status: "failed",
  durationSeconds: null,
  error: "Fixture analysis failure.",
  occurrenceCount: 0,
  occurrences: [],
};

export const fixtureCatalog: Catalog = {
  schemaVersion: "6.1.0",
  isFixture: true,
  progressions: fixtureProgressions,
  patterns: fixturePatterns,
  series: [
    { id: "1", name: "Love Live! JP", alias: "Love Live!", color: "#f200b5" },
    { id: "2", name: "ラブライブ！サンシャイン!!", alias: "Love Live! Sunshine!!", color: "#0098f0" },
    { id: "3", name: "Fixture Series", alias: "Fixture Series", color: null },
    { id: "4", name: "Failed Series", alias: "Failed Series", color: null },
  ],
  metrics: {
    matchingSongCount: 2,
    totalOccurrenceCount: snowOccurrences.length + medleyOccurrences.length,
    analyzedSongCount: 2,
    catalogSongCount: 4,
    unavailableSongCount: 1,
    failedSongCount: 1,
  },
  songs: [snowSong, medleySong, unavailableSong, failedSong],
};

export default fixtureCatalog;

export const snowOccurrence = snowSong.occurrences[0];
