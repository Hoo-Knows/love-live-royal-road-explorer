export type AnalysisStatus = "analyzed" | "unavailable" | "failed";
export type OccurrenceProvenance = "automatic" | "manual";

export interface SongTitles {
  ja?: string;
  en?: string | null;
  phonetic?: string | null;
}

export interface CatalogCreator {
  id: string;
  name: string;
  aliases: string[];
}

export interface CatalogChordBound {
  startSeconds: number;
  endSeconds: number;
}

export interface CatalogOccurrence {
  id: string;
  exactStartSeconds: number;
  exactEndSeconds: number;
  playbackStartSeconds: number;
  playbackEndSeconds: number;
  chordLabels: string[];
  chordBounds: CatalogChordBound[];
  patternIds: string[];
  romanNumeralAnalyses: string[];
  /** Sorted internal positions of passing chords, empty for exact matches. */
  passingChordIndices: number[];
  provenance: OccurrenceProvenance;
}

export interface CatalogSong {
  id: string;
  titles: SongTitles;
  artistNames: string[];
  artistAliases: string[];
  seriesNames: string[];
  seriesAliases: string[];
  creators: CatalogCreator[];
  audioUrl: string | null;
  releaseDate: string | null;
  status: AnalysisStatus;
  durationSeconds: number | null;
  error: string | null;
  occurrenceCount: number;
  occurrences: CatalogOccurrence[];
}

export interface CatalogSeries {
  id: string;
  name: string;
  alias: string;
  /** Official color, as #rrggbb. */
  color: string | null;
}

export interface CatalogProgression {
  id: string;
  label: string;
}

export interface CatalogPattern {
  id: string;
  progressionId: string;
  label: string;
  /** Chords in an exact match; a passing match may have multiple extra chords. */
  anchorCount: number;
}

export interface CatalogMetrics {
  matchingSongCount: number;
  totalOccurrenceCount: number;
  analyzedSongCount: number;
  catalogSongCount: number;
  unavailableSongCount: number;
  failedSongCount: number;
}

export interface Catalog {
  schemaVersion: string;
  isFixture: boolean;
  progressions: CatalogProgression[];
  patterns: CatalogPattern[];
  series: CatalogSeries[];
  metrics: CatalogMetrics;
  songs: CatalogSong[];
}
