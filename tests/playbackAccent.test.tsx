import { act, fireEvent, render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { isPlaybackCue } from "../src/audio";
import type { Catalog, CatalogOccurrence, CatalogSong } from "../src/types";

const fixturePattern = { id: "iv-v-iii-vi", progressionId: "royal-road", label: "IV–V–iii–vi", anchorCount: 4 };
function cueOccurrence(start: number, id: string): CatalogOccurrence {
  return {
    id,
    exactStartSeconds: start,
    exactEndSeconds: start + 4,
    playbackStartSeconds: start - 0.5,
    playbackEndSeconds: start + 4.5,
    chordLabels: ["F:maj", "G:maj", "E:min", "A:min"],
    chordBounds: Array.from({ length: 4 }, (_, index) => ({
      startSeconds: start + index,
      endSeconds: start + index + 1,
    })),
    patternIds: [fixturePattern.id],
    romanNumeralAnalyses: ["IV → V → iii → vi"],
    passingChordIndices: [],
    provenance: "automatic",
  };
}
const targetOccurrence = cueOccurrence(196.4, "fixture-marked-moment");
const targetSong: CatalogSong = {
  id: "579",
  titles: { ja: "眩耀夜行", en: "Genyou Yakou" },
  artistNames: ["スリーズブーケ"],
  artistAliases: ["Cerise Bouquet"],
  seriesNames: ["蓮ノ空女学院スクールアイドルクラブ"],
  seriesAliases: ["Hasunosora"],
  creators: [],
  audioUrl: "https://example.invalid/fixture.ogg",
  releaseDate: null,
  status: "analyzed",
  durationSeconds: 240,
  error: null,
  occurrenceCount: 2,
  occurrences: [cueOccurrence(10, "fixture-earlier-moment"), targetOccurrence],
};

const fixtureCatalog: Catalog = {
  schemaVersion: "6.1.0",
  isFixture: true,
  progressions: [{ id: "royal-road", label: "Royal Road" }, { id: "marusa", label: "Marusa" }],
  patterns: [fixturePattern, { id: "iv-iii-vi-v", progressionId: "marusa", label: "IV–III–vi–v", anchorCount: 4 }],
  series: [{ id: "6", name: targetSong.seriesNames[0], alias: "Hasunosora", color: "#fb8a9b" }],
  metrics: {
    matchingSongCount: 1,
    totalOccurrenceCount: targetSong.occurrenceCount,
    analyzedSongCount: 1,
    catalogSongCount: 1,
    unavailableSongCount: 0,
    failedSongCount: 0,
  },
  songs: [targetSong],
};

function songButton(): HTMLButtonElement {
  const button = document.querySelector<HTMLButtonElement>(
    `button.song-summary[aria-controls="song-detail-${targetSong.id}"]`,
  );
  if (!button) {
    throw new Error("Expected the playback fixture song button.");
  }
  return button;
}

function momentButton(): HTMLButtonElement {
  const occurrenceIndex = targetSong.occurrences.indexOf(targetOccurrence);
  const button = document.querySelectorAll<HTMLButtonElement>(".occurrence-button")[occurrenceIndex];
  if (!button) {
    throw new Error("Expected the marked occurrence button.");
  }
  return button;
}

describe("playback accent", () => {
  it("recognizes only the marked song's 3:16.4 moment", () => {
    expect(isPlaybackCue(targetSong, targetOccurrence)).toBe(true);
    expect(isPlaybackCue(targetSong, targetSong.occurrences[0])).toBe(false);
  });

  it("cues only the Royal Road match when another progression starts at the same time", () => {
    expect(isPlaybackCue(targetSong, { ...targetOccurrence, patternIds: ["iv-v-iii-substitution-vi"] })).toBe(true);
    expect(isPlaybackCue(targetSong, { ...targetOccurrence, patternIds: ["iv-iii-vi-v"] })).toBe(false);
  });

  it("starts the orange transition when the target chord plays and clears the moment on playback handoff", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, blob: async () => new Blob(["audio"]) });
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:genyou");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
    render(<App catalog={fixtureCatalog} />);

    fireEvent.click(songButton());
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const audio = document.querySelector("audio");
    expect(audio).toBeInTheDocument();
    fireEvent.loadedMetadata(audio!);
    Object.defineProperty(audio, "paused", { configurable: true, value: false });
    const target = momentButton();
    expect(target).toBeEnabled();

    fireEvent.click(target);
    await act(async () => {
      await Promise.resolve();
    });
    fireEvent.play(audio!);
    const shell = document.querySelector(".app-shell");
    expect(shell).not.toHaveClass("app-shell-orange-highlights");
    expect(target).toHaveClass("occurrence-selected");

    audio!.currentTime = targetOccurrence.chordBounds[0].startSeconds - 0.01;
    act(() => fireEvent.timeUpdate(audio!));
    expect(shell).not.toHaveClass("app-shell-orange-highlights");

    audio!.currentTime = targetOccurrence.chordBounds[0].startSeconds + 0.01;
    act(() => fireEvent.timeUpdate(audio!));
    expect(shell).toHaveClass("app-shell-orange-highlights");

    act(() => fireEvent.pause(audio!));
    expect(shell).not.toHaveClass("app-shell-orange-highlights");
    expect(target).not.toHaveClass("occurrence-selected");

    fireEvent.click(target);
    await act(async () => {
      await Promise.resolve();
    });
    expect(shell).not.toHaveClass("app-shell-orange-highlights");
    act(() => fireEvent.play(audio!));
    expect(shell).not.toHaveClass("app-shell-orange-highlights");
    expect(target).toHaveClass("occurrence-selected");

    fireEvent.click(target);
    await act(async () => {
      await Promise.resolve();
    });
    expect(shell).not.toHaveClass("app-shell-orange-highlights");
    fireEvent.play(audio!);
    audio!.currentTime = targetOccurrence.playbackEndSeconds + 1;
    act(() => fireEvent.seeking(audio!));
    expect(shell).not.toHaveClass("app-shell-orange-highlights");
    expect(target).not.toHaveClass("occurrence-selected");

    fireEvent.click(target);
    await act(async () => {
      await Promise.resolve();
    });
    expect(shell).not.toHaveClass("app-shell-orange-highlights");
    act(() => fireEvent.click(songButton()));
    expect(shell).not.toHaveClass("app-shell-orange-highlights");
    expect(document.querySelector("audio")).not.toBeInTheDocument();
  });

  it("keeps the orange highlight when a playing target moment blurs", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, blob: async () => new Blob(["audio"]) });
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:genyou");
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
    render(<App catalog={fixtureCatalog} />);

    fireEvent.click(songButton());
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const audio = document.querySelector("audio");
    expect(audio).toBeInTheDocument();
    fireEvent.loadedMetadata(audio!);
    Object.defineProperty(audio, "paused", { configurable: true, value: false });
    const target = momentButton();
    fireEvent.click(target);
    audio!.currentTime = targetOccurrence.chordBounds[0].startSeconds + 0.01;
    act(() => fireEvent.timeUpdate(audio!));

    const shell = document.querySelector(".app-shell");
    expect(shell).toHaveClass("app-shell-orange-highlights");
    fireEvent.blur(target);
    expect(shell).toHaveClass("app-shell-orange-highlights");
    fireEvent.play(audio!);
    expect(shell).toHaveClass("app-shell-orange-highlights");
    expect(document.querySelector(".player-label")).toHaveTextContent("Playing song");

    act(() => fireEvent.pause(audio!));
    expect(shell).not.toHaveClass("app-shell-orange-highlights");
  });
});
