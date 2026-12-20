import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { catalogModule, validateCatalog } from "../scripts/catalog";
import { fixtureCatalog } from "./app-fixtures";

function sample() {
  const catalog = structuredClone(fixtureCatalog);
  catalog.isFixture = false;
  for (const song of catalog.songs) song.releaseDate = null;
  catalog.songs[2].audioUrl = catalog.songs[0].audioUrl;
  return catalog;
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
});
