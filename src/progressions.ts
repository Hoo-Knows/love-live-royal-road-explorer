import type { CatalogPattern, CatalogSong } from "./types";

export const ALL_PROGRESSIONS = "all";

/**
 * Narrow each song to one progression's occurrences. Every song is kept, and
 * unchanged songs keep their identity so memoized rows do not re-render.
 */
export function songsForProgression(
  songs: CatalogSong[],
  patterns: CatalogPattern[],
  selection: string,
): CatalogSong[] {
  if (selection === ALL_PROGRESSIONS) return songs;
  const patternIds = new Set(
    patterns.filter((pattern) => pattern.progressionId === selection).map((pattern) => pattern.id),
  );
  return songs.map((song) => {
    const occurrences = song.occurrences.filter((occurrence) =>
      occurrence.patternIds.some((id) => patternIds.has(id)),
    );
    if (occurrences.length === song.occurrences.length) return song;
    return { ...song, occurrences, occurrenceCount: occurrences.length };
  });
}

export function countMatches(songs: CatalogSong[]) {
  return {
    matchingSongCount: songs.filter((song) => song.occurrenceCount > 0).length,
    totalOccurrenceCount: songs.reduce((total, song) => total + song.occurrenceCount, 0),
  };
}
