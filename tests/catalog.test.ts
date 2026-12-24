import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { catalogModule, validateCatalog } from "../scripts/catalog";
import { importCatalog } from "../scripts/import-catalog";
import { fixtureCatalog, fixtureOccurrence } from "./app-fixtures";

function sample() {
  const catalog = structuredClone(fixtureCatalog);
  catalog.isFixture = false;
  for (const song of catalog.songs) song.releaseDate = null;
  catalog.songs[3].audioUrl = catalog.songs[0].audioUrl;
  return catalog;
}

type Sample = ReturnType<typeof sample>;

/** Validate the sample after one edit. */
function validating(edit: (catalog: Sample) => void) {
  const catalog = sample();
  edit(catalog);
  return () => validateCatalog(catalog);
}

function occurrenceById(catalog: Sample, id: string) {
  const occurrence = catalog.songs.flatMap((song) => song.occurrences).find((entry) => entry.id === id);
  if (!occurrence) throw new Error(`Missing fixture occurrence: ${id}`);
  return occurrence;
}

/** Exact and passing occurrences for each supported anchor count. */
const shapes = [
  { anchors: 3, patternId: "iv-iii-vi" },
  { anchors: 4, patternId: "vi-iv-v-i" },
  { anchors: 5, patternId: "iv-iii-vi-v-i" },
  { anchors: 6, patternId: "i-v-vi-v-iv-i" },
  { anchors: 8, patternId: "i-v-vi-iii-iv-i-iv-v" },
];

function withPassing(catalog: Sample, patternId: string, anchors: number, passingChordIndices: number[]) {
  const chords = Array.from({ length: anchors + passingChordIndices.length }, () => "C:maj");
  catalog.songs[0].occurrences[0] = fixtureOccurrence("passing-shape", 10, patternId, chords, passingChordIndices);
}

describe("catalog import", () => {
  const root = mkdtempSync(join(tmpdir(), "explorer-"));
  const file = join(root, "data/catalog.json");
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("allows a fresh development checkout but never builds the sample site", () => {
    expect(catalogModule("serve", root)).toBe(join(root, "tests/app-fixtures.ts"));
    expect(() => catalogModule("build", root)).toThrow("Missing data/catalog.json");
    expect(() => validateCatalog(fixtureCatalog)).toThrow("production");
  });

  it("uses a valid import and refuses to fall back on a malformed one", () => {
    mkdirSync(join(root, "data"), { recursive: true });
    writeFileSync(file, JSON.stringify(sample()));
    expect(catalogModule("build", root)).toBe(file);
    expect(catalogModule("serve", root)).toBe(file);
    writeFileSync(file, "private invalid input");
    expect(() => catalogModule("serve", root)).toThrow("Could not read data/catalog.json");
    expect(() => catalogModule("build", root)).toThrow("Could not read data/catalog.json");
  });

  it("rejects unexpected private fields, even deep inside the catalog", () => {
    const catalog = sample();
    expect(() => validateCatalog({ ...catalog, sourceSnapshot: "private" })).toThrow("field");
    Object.assign(catalog.songs[0].occurrences[0].chordBounds[0], { rawIndex: 42 });
    expect(() => validateCatalog(catalog)).toThrow("field");
  });

  it("requires valid song IDs, totals, URLs and playback boundaries", () => {
    const catalog = sample();
    catalog.songs[1].id = catalog.songs[0].id;
    expect(() => validateCatalog(catalog)).toThrow("duplicate song");
    catalog.songs[1].id = "2";
    catalog.metrics.totalOccurrenceCount++;
    expect(() => validateCatalog(catalog)).toThrow("totalOccurrenceCount");
    const song = catalog.songs[0];
    song.occurrences[0].playbackEndSeconds = 999;
    expect(() => validateCatalog(catalog)).toThrow("playback bounds");
    song.audioUrl = "https://example.invalid/private";
    expect(() => validateCatalog(catalog)).toThrow("wiki audio URL");
  });

  it("imports a validated catalog from canonical producer data/analysis/catalog.json", () => {
    const producerRoot = mkdtempSync(join(tmpdir(), "producer-"));
    try {
      const producerFile = join(producerRoot, "data/analysis/catalog.json");
      mkdirSync(join(producerRoot, "data/analysis"), { recursive: true });
      const payload = JSON.stringify(sample(), null, 2);
      writeFileSync(producerFile, payload);

      const result = importCatalog({ source: producerRoot, targetRoot: root });
      expect(result.sourceFile).toBe(producerFile);
      expect(result.targetFile).toBe(file);
      expect(readFileSync(file, "utf8")).toBe(payload);
      expect(catalogModule("build", root)).toBe(file);
    } finally {
      rmSync(producerRoot, { recursive: true, force: true });
    }
  });

  it("refuses invalid catalogs and symlinks without modifying an existing export", () => {
    const producerRoot = mkdtempSync(join(tmpdir(), "producer-"));
    try {
      mkdirSync(join(root, "data"), { recursive: true });
      const existing = JSON.stringify(sample());
      writeFileSync(file, existing);

      const badProducerFile = join(producerRoot, "data/analysis/catalog.json");
      mkdirSync(join(producerRoot, "data/analysis"), { recursive: true });
      writeFileSync(badProducerFile, JSON.stringify(fixtureCatalog));
      expect(() => importCatalog({ source: producerRoot, targetRoot: root })).toThrow("production");
      expect(readFileSync(file, "utf8")).toBe(existing);

      const linkPath = join(producerRoot, "link.json");
      symlinkSync(badProducerFile, linkPath);
      expect(() => importCatalog({ source: linkPath, targetRoot: root })).toThrow("symlink");
    } finally {
      rmSync(producerRoot, { recursive: true, force: true });
    }
  });
});

describe("schema 6.1.0 validation", () => {
  it("accepts the production sample with all five progressions", () => {
    const catalog = sample();
    expect(() => validateCatalog(catalog)).not.toThrow();
    expect(catalog.progressions).toHaveLength(5);
    expect(new Set(catalog.patterns.map(({ anchorCount }) => anchorCount))).toEqual(new Set([3, 4, 5, 6, 8]));
  });

  it("rejects the previous schema version", () => {
    expect(validating((catalog) => { catalog.schemaVersion = "6.0.0"; })).toThrow("production 6.1.0");
  });

  it("requires a complete series list with safe colors and real release dates", () => {
    expect(validating((catalog) => { catalog.series = []; })).toThrow("empty series");
    expect(validating((catalog) => { catalog.series.shift(); })).toThrow("unknown series");
    expect(validating((catalog) => { catalog.series[1].id = catalog.series[0].id; })).toThrow("series");
    expect(validating((catalog) => { catalog.series[0].color = "url(https://example.invalid)"; })).toThrow("series");
    expect(validating((catalog) => { catalog.songs[0].releaseDate = "2014"; })).toThrow("song metadata");
    expect(validating((catalog) => { catalog.songs[0].releaseDate = "2014-12-22"; })).not.toThrow();
  });

  it.each(shapes)("validates $anchors-chord exact and passing occurrences", ({ anchors, patternId }) => {
    const exact = (catalog: Sample) => {
      withPassing(catalog, patternId, anchors, []);
      return catalog.songs[0].occurrences[0];
    };
    expect(validating(exact)).not.toThrow();
    for (const indices of [[1], [anchors - 1], [1, 2, 4], [2, anchors]]) {
      expect(validating((catalog) => withPassing(catalog, patternId, anchors, indices))).not.toThrow();
    }
    // Passing chords are internal, ordered and distinct.
    for (const indices of [[0], [anchors], [1.5], [2, 1], [1, 1], [1, anchors + 1]]) {
      expect(validating((catalog) => withPassing(catalog, patternId, anchors, indices)))
        .toThrow("passing chord index");
    }
    expect(validating((catalog) => {
      withPassing(catalog, patternId, anchors, [1]);
      (catalog.songs[0].occurrences[0] as { passingChordIndices: unknown }).passingChordIndices = null;
    })).toThrow("passing chord indices");
    expect(validating((catalog) => {
      const occurrence = exact(catalog);
      occurrence.chordLabels.pop();
      occurrence.chordBounds.pop();
    })).toThrow("chord count");
    expect(validating((catalog) => { exact(catalog).chordLabels.push("C:maj"); })).toThrow("chord count");
    // An exact match may not carry the extra passing chord, nor a passing match omit it.
    expect(validating((catalog) => { exact(catalog).passingChordIndices = [1]; })).toThrow("chord count");
    expect(validating((catalog) => {
      withPassing(catalog, patternId, anchors, [1, 2]);
      catalog.songs[0].occurrences[0].passingChordIndices = [1];
    })).toThrow("chord count");
  });

  it("requires one anchor count and known patterns on each occurrence", () => {
    const addPattern = (patternId: string) => (catalog: Sample) => {
      const occurrence = occurrenceById(catalog, "snow-fixture-1");
      occurrence.patternIds.push(patternId);
      occurrence.romanNumeralAnalyses.push("second analysis");
    };
    expect(validating(addPattern("iv-v-iii-substitution-vi"))).not.toThrow();
    expect(validating(addPattern("i-v-vi-iii-iv-i-iv-v"))).toThrow("mismatched pattern anchor counts");
    expect(validating(addPattern("unknown"))).toThrow("pattern analyses");
  });

  it("rejects duplicate pattern IDs within one occurrence", () => {
    expect(validating((catalog) => {
      const occurrence = occurrenceById(catalog, "snow-fixture-1");
      occurrence.patternIds.push(occurrence.patternIds[0]);
      occurrence.romanNumeralAnalyses.push(occurrence.romanNumeralAnalyses[0]);
    })).toThrow("duplicate occurrence pattern");
  });

  it.each([2, 4.5, "4", null])("rejects the pattern anchor count %s", (anchorCount) => {
    expect(validating((catalog) => { catalog.patterns[0].anchorCount = anchorCount as number; }))
      .toThrow("pattern anchor count");
  });

  it("rejects empty, duplicate, unknown or uncovered progressions and patterns", () => {
    expect(validating((catalog) => { catalog.progressions = []; })).toThrow("empty progressions");
    expect(validating((catalog) => { catalog.patterns = []; })).toThrow("empty patterns");
    expect(validating((catalog) => { catalog.progressions.push({ ...catalog.progressions[0] }); })).toThrow("progression");
    expect(validating((catalog) => { catalog.progressions[0].label = " "; })).toThrow("progression");
    expect(validating((catalog) => { catalog.progressions[0].id = "all"; })).toThrow("progression");
    expect(validating((catalog) => { catalog.patterns.push({ ...catalog.patterns[0] }); })).toThrow("pattern");
    expect(validating((catalog) => { catalog.patterns[0].progressionId = "unknown"; })).toThrow("unknown progression");
    expect(validating((catalog) => { catalog.progressions.push({ id: "extra", label: "Extra" }); }))
      .toThrow("progression without a pattern");
  });

  it("rejects unexpected fields on progressions and patterns", () => {
    expect(validating((catalog) => { Object.assign(catalog.progressions[0], { regex: "private" }); })).toThrow("field");
    expect(validating((catalog) => { Object.assign(catalog.patterns[0], { degrees: [4, 5] }); })).toThrow("field");
  });
});
