import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import App from "../src/App";
import type { CatalogSong } from "../src/types";
import { failedSong, fixtureCatalog, fixtureOccurrence, medleySong, snowOccurrence, snowSong, unavailableSong } from "./app-fixtures";

function stubPendingAudioFetch() {
  vi.stubGlobal("fetch", vi.fn().mockReturnValue(new Promise<Response>(() => undefined)));
}

/** Expand Snow halation with a loaded recording and return its audio element. */
async function expandWithAudio(catalog = fixtureCatalog): Promise<HTMLAudioElement> {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, blob: async () => new Blob(["audio"]) }));
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:fixture");
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  render(<App catalog={catalog} />);
  fireEvent.click(songButton());
  const audio = document.querySelector("audio");
  if (!audio) throw new Error("Expected the expanded song to contain an audio element.");
  await waitFor(() => expect(audio).toHaveAttribute("src", "blob:fixture"));
  fireEvent.loadedMetadata(audio);
  return audio;
}

// The default view shows Royal Road only.
const snowCount = 2;

function buttonAt(selector: string, index: number, description: string): HTMLButtonElement {
  const button = document.querySelectorAll<HTMLButtonElement>(selector)[index];
  if (!button) {
    throw new Error(`Expected ${description} to match ${selector} at index ${index}.`);
  }
  return button;
}

function songButton(song?: CatalogSong): HTMLButtonElement {
  const selectedSong = song ?? snowSong;
  if (!selectedSong) {
    throw new Error("Expected the fixture song.");
  }
  return buttonAt(
    `button.song-summary[aria-controls="song-detail-${selectedSong.id}"]`,
    0,
    `song ${selectedSong.id}`,
  );
}

function occurrenceButton(index = 0): HTMLButtonElement {
  return buttonAt(".occurrence-button", index, `occurrence ${index}`);
}

function controlButton(selector: string, index: number): HTMLButtonElement {
  return buttonAt(`${selector} button`, index, `control ${selector}`);
}

function progressionButton(name: string): HTMLButtonElement {
  const group = document.querySelector<HTMLElement>("fieldset.progression-toggle");
  if (!group) throw new Error("Expected the progression switcher.");
  return within(group).getByRole<HTMLButtonElement>("button", { name });
}

function metricValues(): string[] {
  return Array.from(document.querySelectorAll(".metrics .metric strong"), (node) => node.textContent ?? "");
}

function songOrder(): string[] {
  return Array.from(document.querySelectorAll("button.song-summary"), (button) =>
    (button.getAttribute("aria-controls") ?? "").replace("song-detail-", ""));
}

function songCount(song: CatalogSong): string {
  return songButton(song).querySelector(".song-count strong")?.textContent ?? "";
}

/** Switch one chart (0 series, 1 creators, 2 years) to a metric. */
function chartMetric(metric: "Occurrences" | "Per song" | "Songs", chart = 0) {
  const toggle = document.querySelectorAll<HTMLElement>(".metric-toggle")[chart];
  if (!toggle) throw new Error("Expected the chart metric toggle.");
  fireEvent.click(within(toggle).getByRole("button", { name: metric }));
}

/** Switch metric and return a chart's (0 series, 1 creators) "rank, name: value" rows. */
function chartRows(metric: "Occurrences" | "Per song" | "Songs", chart = 0): string[] {
  chartMetric(metric, chart);
  return Array.from(document.querySelectorAll(".bar-list")[chart].querySelectorAll("li"), (row) =>
    `${row.querySelector(".bar-name")?.textContent?.trim()}: ${row.querySelector(".bar-value")?.textContent}`);
}

function yearSlider(): HTMLElement {
  return screen.getByRole("slider", { name: "Release year" });
}

describe("catalog browser", () => {
  it("renders every status and does not fetch audio until a row expands", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<App catalog={fixtureCatalog} />);

    expect(document.querySelector("header")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(document.querySelector("#catalog-heading")).toBeInTheDocument();
    expect(document.querySelector(".hero-diagram")).not.toBeInTheDocument();
    expect(songButton()).toBeInTheDocument();
    expect(document.querySelectorAll(".status-unavailable").length).toBeGreaterThan(0);
    expect(document.querySelectorAll(".status-failed").length).toBeGreaterThan(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows direct totals without key-confidence controls", () => {
    render(<App catalog={fixtureCatalog} />);
    expect(document.querySelectorAll("fieldset")).toHaveLength(7);
    const metrics = document.querySelector(".metrics");
    expect(metrics).toBeInTheDocument();
    expect(metrics?.querySelectorAll(".metric")).toHaveLength(4);
    expect(metrics?.querySelectorAll(".metric strong")[1]).toHaveTextContent(String(snowCount));
    expect(songButton().querySelector(".song-count strong")).toHaveTextContent(String(snowCount));
  });

  it("ranks series and refreshes after a catalog update", () => {
    const { rerender } = render(<App catalog={fixtureCatalog} />);
    fireEvent.click(progressionButton("Royal Road"));
    expect(chartRows("Songs")).toEqual(["1 Love Live!: 1 / 1", "2 Love Live! Sunshine!!: 0 / 1"]);
    expect(chartRows("Occurrences")).toEqual(["1 Love Live!: 2", "2 Love Live! Sunshine!!: 0"]);

    rerender(<App catalog={{
      ...fixtureCatalog,
      songs: fixtureCatalog.songs.map((song) => song.id === snowSong.id
        ? { ...song, seriesNames: ["Fixture Series"], seriesAliases: ["Fixture Series"] }
        : song),
    }} />);
    expect(chartRows("Occurrences")).toEqual(["1 Fixture Series: 2", "2 Love Live! Sunshine!!: 0"]);
  });

  it("ranks composers and arrangers for the selected progression", () => {
    render(<App catalog={fixtureCatalog} />);
    fireEvent.click(progressionButton("All progressions"));
    expect(document.querySelector(".metric-toggle [aria-pressed=true]")).toHaveTextContent("Occurrences");
    expect(chartRows("Occurrences", 1)).toEqual(["1 Medley Creator: 6", "2 Snow Creator: 4"]);
    expect(chartRows("Songs", 1)).toEqual(["1 Medley Creator: 1 / 1", "1 Snow Creator: 1 / 1"]);
    // One song each is too few to rank an average.
    expect(chartRows("Per song", 1)).toEqual(["– Medley Creator: 6.00 · 1 song", "– Snow Creator: 4.00 · 1 song"]);
    expect(chartRows("Per song")).toEqual(["1 Love Live! Sunshine!!: 6.00 · 1 song", "2 Love Live!: 4.00 · 1 song"]);
    expect(screen.getByRole("region", { name: "By composer / arranger" })).toHaveAttribute("tabindex", "0");

    fireEvent.click(progressionButton("Royal Road"));
    expect(chartRows("Songs", 1)).toEqual(["1 Snow Creator: 1 / 1"]);
  });

  it("charts every progression by release year and picks a year from the keyboard", () => {
    render(<App catalog={fixtureCatalog} />);
    fireEvent.click(progressionButton("Royal Road"));
    const slider = yearSlider();
    const readout = () => document.querySelector(".timeline-readout")?.textContent ?? "";
    expect(slider).toHaveAttribute("aria-valuenow", "2016");
    expect(readout()).toContain("2016 1 song");
    expect(readout()).toContain("Canon3");
    expect(document.querySelectorAll(".timeline-plot path.timeline-faded")).toHaveLength(4);
    const highest = () => [...document.querySelectorAll(".timeline-highest")].map((value) => value.closest("li")?.textContent);
    expect(highest()).toEqual(["Canon3"]);

    fireEvent.keyDown(slider, { key: "ArrowLeft" });
    expect(readout()).toContain("2015 0 songs");
    expect(readout()).toContain("Canon–");
    expect(highest()).toEqual([]);
    fireEvent.keyDown(slider, { key: "Home" });
    fireEvent.keyDown(slider, { key: "ArrowLeft" });
    expect(slider).toHaveAttribute("aria-valuenow", "2014");
    expect(slider.getAttribute("aria-valuetext")).toContain("Royal Road 2,");
    chartMetric("Per song", 2);
    expect(slider.getAttribute("aria-valuetext")).toContain("Royal Road 2.00,");
    chartMetric("Songs", 2);
    expect(slider.getAttribute("aria-valuetext")).toContain("Royal Road 1 (100%),");

    fireEvent.click(progressionButton("All progressions"));
    expect(document.querySelectorAll(".timeline-plot path.timeline-faded")).toHaveLength(0);
    expect(document.querySelectorAll(".chart-table tbody tr")).toHaveLength(3);
  });

  it("switches each chart on its own", () => {
    render(<App catalog={fixtureCatalog} />);
    const pressed = () => Array.from(document.querySelectorAll(".metric-toggle [aria-pressed=true]"), (button) => button.textContent);
    expect(pressed()).toEqual(["Occurrences", "Occurrences", "Occurrences"]);
    chartMetric("Per song", 2);
    expect(pressed()).toEqual(["Occurrences", "Occurrences", "Per song"]);
    chartMetric("Songs", 0);
    expect(pressed()).toEqual(["Songs", "Occurrences", "Per song"]);
    // Changing the progression keeps each chart's choice.
    fireEvent.click(progressionButton("Canon"));
    expect(pressed()).toEqual(["Songs", "Occurrences", "Per song"]);
  });

  it("filters the song list and scrolls to it from a chart", () => {
    const scrollBy = vi.fn();
    vi.stubGlobal("scrollBy", scrollBy);
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      return new DOMRect(0, this.classList.contains("results-line") ? 900 : 0, 300, 40);
    });
    render(<App catalog={fixtureCatalog} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "no such song" } });
    const results = document.querySelector(".results-line");

    fireEvent.click(screen.getByRole("button", { name: /^1\s*Snow Creator/ }));
    expect(songOrder()).toEqual(["snow-fixture"]);
    expect(screen.getByRole("searchbox")).toHaveValue("");
    expect(results).toHaveTextContent("Snow Creator");
    expect(results).toHaveFocus();
    expect(scrollBy).toHaveBeenCalledWith({ top: 900 - 48, behavior: "smooth" });

    fireEvent.click(screen.getByRole("button", { name: /^2\s*Love Live! Sunshine!!/ }));
    expect(songOrder()).toEqual(["medley-fixture"]);
    expect(within(document.querySelector<HTMLElement>(".filter-options")!).getByRole("button", { name: "Love Live! Sunshine!!" }))
      .toHaveAttribute("aria-pressed", "true");
  });

  it("offers a way back to the top of the list once it is scrolled past", () => {
    let report: (isIntersecting: boolean) => void = () => undefined;
    vi.stubGlobal("IntersectionObserver", class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        report = (isIntersecting) => callback([{ isIntersecting }]);
      }
      observe() {}
      disconnect() {}
    });
    const scrollBy = vi.fn();
    vi.stubGlobal("scrollBy", scrollBy);
    render(<App catalog={fixtureCatalog} />);
    const button = () => screen.queryByRole("button", { name: "Back to the top of the song list" });
    act(() => report(true));
    expect(button()).not.toBeInTheDocument();

    act(() => report(false));
    // Pointer presses must not take focus from a playing moment.
    expect(fireEvent.mouseDown(button()!)).toBe(false);
    fireEvent.click(button()!);
    expect(scrollBy).toHaveBeenCalledOnce();
    expect(document.querySelector(".results-line")).not.toHaveFocus();
    button()!.focus();
    fireEvent.click(button()!);
    expect(document.querySelector(".results-line")).toHaveFocus();
  });

  it("marks each song with the colors of every series it credits", () => {
    const songs = fixtureCatalog.songs.map((song) => song.id === snowSong.id
      ? { ...song, seriesNames: [...song.seriesNames, ...medleySong.seriesNames], seriesAliases: [...song.seriesAliases, ...medleySong.seriesAliases] }
      : song);
    render(<App catalog={{ ...fixtureCatalog, songs }} />);
    const stripe = (song: CatalogSong) => songButton(song).closest<HTMLElement>(".song-card")?.style.getPropertyValue("--stripe");
    expect(stripe(snowSong)).toBe("linear-gradient(#f200b5 0% 50%, #0098f0 50% 100%)");
    expect(stripe(medleySong)).toBe("linear-gradient(#0098f0 0% 100%)");
    expect(stripe(failedSong)).toBe("");
  });

  it("picks a year with the pointer", () => {
    render(<App catalog={fixtureCatalog} />);
    const slider = yearSlider();
    vi.spyOn(slider, "getBoundingClientRect").mockReturnValue({ left: 100, width: 200 } as DOMRect);
    fireEvent(slider, new MouseEvent("pointerdown", { bubbles: true, clientX: 110 }));
    expect(slider).toHaveAttribute("aria-valuenow", "2014");
    fireEvent(slider, new MouseEvent("pointermove", { bubbles: true, clientX: 190 }));
    expect(slider).toHaveAttribute("aria-valuenow", "2015");
  });

  it("keeps pointer selection inside a single-year timeline", () => {
    const songs = fixtureCatalog.songs.map((song) => ({
      ...song,
      releaseDate: song.id === snowSong.id ? "2014-12-22" : null,
    }));
    render(<App catalog={{ ...fixtureCatalog, songs }} />);
    const slider = yearSlider();
    vi.spyOn(slider, "getBoundingClientRect").mockReturnValue({ left: 100, width: 200 } as DOMRect);

    expect(slider).toHaveAttribute("aria-valuemin", "2014");
    expect(slider).toHaveAttribute("aria-valuemax", "2014");
    fireEvent.pointerDown(slider, { pointerId: 4, pointerType: "touch", clientX: 295 });
    expect(slider).toHaveAttribute("aria-valuenow", "2014");
    fireEvent.pointerMove(slider, { pointerId: 4, pointerType: "touch", clientX: 105 });
    expect(slider).toHaveAttribute("aria-valuenow", "2014");
    expect(document.querySelector<HTMLElement>(".timeline-cursor")?.style.left).toBe("50%");
  });

  it("clamps the chosen year when the timeline range shrinks", () => {
    const { rerender } = render(<App catalog={fixtureCatalog} />);
    const slider = yearSlider();
    fireEvent.keyDown(slider, { key: "Home" });
    expect(slider).toHaveAttribute("aria-valuenow", "2014");

    const songs = fixtureCatalog.songs.map((song) => ({
      ...song,
      releaseDate: song.id === snowSong.id ? "2016-04-27" : null,
    }));
    rerender(<App catalog={{ ...fixtureCatalog, songs }} />);
    expect(yearSlider()).toHaveAttribute("aria-valuenow", "2016");
  });

  it("omits the timeline when no song has a release date", () => {
    render(<App catalog={{ ...fixtureCatalog, songs: fixtureCatalog.songs.map((song) => ({ ...song, releaseDate: null })) }} />);
    expect(document.querySelector(".timeline")).not.toBeInTheDocument();
    expect(chartRows("Songs")).toHaveLength(2);
  });

  it("filters the catalog with artist and series facet toggles", () => {
    render(<App catalog={fixtureCatalog} />);

    const filterGroup = document.querySelector<HTMLElement>("fieldset.filter-control");
    if (!filterGroup) throw new Error("Expected the catalog filter controls.");
    const artistsToggle = controlButton(".filter-control", 1);
    const allSongsToggle = controlButton(".filter-control", 0);
    expect(allSongsToggle).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(artistsToggle);
    expect(artistsToggle).toHaveAttribute("aria-pressed", "true");
    expect(document.querySelector("fieldset.filter-options")).toBeInTheDocument();

    const artistOption = screen.getByRole("button", { name: snowSong.artistAliases[0] || snowSong.artistNames[0] });
    fireEvent.click(artistOption);
    expect(artistOption).toHaveAttribute("aria-pressed", "true");
    expect(songButton()).toBeInTheDocument();

    const seriesToggle = controlButton(".filter-control", 2);
    fireEvent.click(seriesToggle);
    expect(document.querySelector("fieldset.filter-options")).toBeInTheDocument();
    const seriesOption = screen.getByRole("button", { name: "Love Live!" });
    fireEvent.click(seriesOption);
    expect(seriesOption).toHaveAttribute("aria-pressed", "true");

    const creatorsToggle = controlButton(".filter-control", 3);
    fireEvent.click(creatorsToggle);
    const creatorOption = screen.getByRole("button", { name: "Snow Creator" });
    fireEvent.click(creatorOption);
    expect(creatorOption).toHaveAttribute("aria-pressed", "true");
    expect(songButton()).toBeInTheDocument();

    expect(filterGroup.querySelectorAll("button")).toHaveLength(4);
  });

  it("shows only the result count after a search", () => {
    render(<App catalog={fixtureCatalog} />);

    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "Snow" },
    });

    const resultsLine = document.querySelector<HTMLElement>(".results-line");
    if (!resultsLine) throw new Error("Expected the catalog results summary.");
    expect(resultsLine.querySelector("strong")).toHaveTextContent("1");
  });

  it("switches the interface between English and Japanese", () => {
    render(<App catalog={fixtureCatalog} />);

    expect(document.documentElement).toHaveAttribute("lang", "en");
    const japaneseToggle = controlButton(".language-toggle", 1);
    fireEvent.click(japaneseToggle);

    expect(japaneseToggle).toHaveAttribute("aria-pressed", "true");
    expect(document.documentElement).toHaveAttribute("lang", "ja");
    const pageTitle = screen.getByRole("heading", { level: 1 });
    expect(document.title).toBe(pageTitle.textContent);
    expect(document.querySelector("#catalog-heading")).toBeInTheDocument();
    expect(within(songButton(failedSong)).getAllByText(failedSong.artistNames[0])[0]).toBeInTheDocument();

    fireEvent.click(controlButton(".language-toggle", 0));
    expect(document.documentElement).toHaveAttribute("lang", "en");
    expect(document.querySelector("#catalog-heading")).toBeInTheDocument();
    expect(within(songButton(failedSong)).getAllByText(failedSong.artistAliases[0])[0]).toBeInTheDocument();
  });

  it("shows Japanese song subtitles only in English mode", () => {
    render(<App catalog={fixtureCatalog} />);

    const japaneseTitle = failedSong.titles.ja;
    if (!japaneseTitle) throw new Error("Expected the fixture song to have a Japanese title.");
    expect(songButton(failedSong).querySelector(".song-subtitle")).toHaveTextContent(japaneseTitle);

    fireEvent.click(controlButton(".language-toggle", 1));

    expect(songButton(failedSong).querySelector(".song-title")).toHaveTextContent(japaneseTitle);
    expect(document.querySelector(".song-subtitle")).not.toBeInTheDocument();
  });

  it("loads an expanded song with a no-referrer blob request and enables moments after metadata", async () => {
    const blob = new Blob(["fixture audio"], { type: "audio/ogg" });
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, blob: async () => blob });
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:fixture");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
    render(<App catalog={fixtureCatalog} />);

    fireEvent.click(songButton());
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("Snow_halation.ogg"),
      expect.objectContaining({ referrerPolicy: "no-referrer", credentials: "omit" }),
    ));
    const audio = document.querySelector("audio");
    expect(audio).toBeInTheDocument();
    const moment = occurrenceButton();
    expect(moment).toBeDisabled();
    fireEvent.loadedMetadata(audio!);
    expect(moment).toBeEnabled();
    expect(moment).toHaveTextContent(snowOccurrence.romanNumeralAnalyses[0]);
    expect(moment.querySelector(".occurrence-analysis")).not.toBeInTheDocument();
    fireEvent.click(moment);
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled();
  });

  it("highlights the chord whose detector segment contains the playback position", async () => {
    let playbackFrame: FrameRequestCallback | undefined;
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      playbackFrame = callback;
      return 1;
    });
    const audio = await expandWithAudio();
    const moment = occurrenceButton();
    fireEvent.click(moment);
    await act(async () => {
      await Promise.resolve();
    });

    const chordElements = Array.from(moment.querySelectorAll(".occurrence-chord"));
    expect(chordElements).toHaveLength(snowOccurrence.chordLabels.length);
    audio.currentTime = snowOccurrence.chordBounds[1].startSeconds + 0.01;
    act(() => playbackFrame?.(0));

    expect(chordElements[0]).not.toHaveClass("occurrence-chord-active");
    expect(chordElements[1]).toHaveClass("occurrence-chord-active");
  });

  it("highlights the current occurrence and chord during ordinary song playback", async () => {
    const audio = await expandWithAudio();

    const firstMoment = occurrenceButton();
    const secondMoment = occurrenceButton(1);
    audio.currentTime = snowOccurrence.chordBounds[0].startSeconds + 0.01;
    fireEvent.play(audio);

    expect(firstMoment).toHaveClass("occurrence-selected");
    expect(firstMoment.querySelectorAll(".occurrence-chord-active")).toHaveLength(1);
    expect(secondMoment).not.toHaveClass("occurrence-selected");

    audio.currentTime = snowOccurrence.chordBounds[1].startSeconds + 0.01;
    fireEvent.timeUpdate(audio);
    const firstChords = Array.from(firstMoment.querySelectorAll(".occurrence-chord"));
    expect(firstChords[0]).not.toHaveClass("occurrence-chord-active");
    expect(firstChords[1]).toHaveClass("occurrence-chord-active");

    audio.currentTime = snowSong.occurrences[1].chordBounds[0].startSeconds + 0.01;
    fireEvent.timeUpdate(audio);
    expect(firstMoment).not.toHaveClass("occurrence-selected");
    expect(secondMoment).toHaveClass("occurrence-selected");
    expect(secondMoment.querySelectorAll(".occurrence-chord-active")).toHaveLength(1);

    fireEvent.pause(audio);
    expect(secondMoment).not.toHaveClass("occurrence-selected");
    expect(secondMoment.querySelectorAll(".occurrence-chord-active")).toHaveLength(0);
  });

  it("keeps the song monitor running during a native seek", async () => {
    let monitoredFrame: FrameRequestCallback | undefined;
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      monitoredFrame = callback;
      return 1;
    });
    const cancelFrameMock = vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => undefined);
    const audio = await expandWithAudio();
    Object.defineProperty(audio, "paused", { configurable: true, value: false });
    fireEvent.play(audio);

    audio.currentTime = snowOccurrence.chordBounds[0].startSeconds + 0.01;
    act(() => fireEvent.seeking(audio));
    expect(cancelFrameMock).not.toHaveBeenCalled();
    act(() => monitoredFrame?.(0));
    expect(occurrenceButton()).toHaveClass("occurrence-selected");
  });

  it("keeps moment mode when play resolves before onPlay and hands native seeking to song playback", async () => {
    let monitoredFrame: FrameRequestCallback | undefined;
    const requestFrameMock = vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      monitoredFrame = callback;
      return 1;
    });
    const cancelFrameMock = vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => undefined);
    const audio = await expandWithAudio();
    const moment = occurrenceButton();
    Object.defineProperty(audio, "paused", { configurable: true, value: false });
    audio.currentTime = snowOccurrence.playbackStartSeconds;
    fireEvent.click(moment);

    await act(async () => {
      await Promise.resolve();
    });
    expect(moment).toHaveClass("occurrence-selected");
    fireEvent.play(audio);
    expect(document.querySelector(".player-label")).toHaveTextContent("Playing moment");

    audio.currentTime = 100;
    act(() => fireEvent.seeking(audio));
    expect(cancelFrameMock).toHaveBeenCalledOnce();
    expect(requestFrameMock).toHaveBeenCalledTimes(2);
    expect(document.querySelector(".player-label")).toHaveTextContent("Playing song");
    expect(moment).not.toHaveClass("occurrence-selected");
    expect(monitoredFrame).toBeTypeOf("function");
  });

  it("stops moment playback when a native seek happens while paused", async () => {
    const audio = await expandWithAudio();
    fireEvent.click(occurrenceButton());
    fireEvent.play(audio);
    Object.defineProperty(audio, "paused", { configurable: true, value: true });
    audio.currentTime = 100;

    act(() => fireEvent.seeking(audio));

    expect(occurrenceButton()).not.toHaveClass("occurrence-selected");
    expect(document.querySelector(".pulse-dot")).not.toHaveClass("pulse-live");
    expect(document.querySelector(".player-label")).toHaveTextContent("Audio ready");
  });

  it("only highlights chords in the selected occurrence and clears the selection when playback ends", async () => {
    const precedingOccurrence = {
      ...snowOccurrence,
      id: "overlapping-fixture",
      exactStartSeconds: snowOccurrence.exactStartSeconds - 2,
      exactEndSeconds: snowOccurrence.exactEndSeconds + 2,
      playbackStartSeconds: snowOccurrence.exactStartSeconds - 2.5,
      playbackEndSeconds: snowOccurrence.exactEndSeconds + 2.5,
      chordBounds: [
        { startSeconds: snowOccurrence.exactStartSeconds - 2, endSeconds: snowOccurrence.chordBounds[0].startSeconds },
        { startSeconds: snowOccurrence.chordBounds[0].startSeconds, endSeconds: snowOccurrence.chordBounds[1].startSeconds },
        { startSeconds: snowOccurrence.chordBounds[1].startSeconds, endSeconds: snowOccurrence.chordBounds[2].startSeconds },
        { startSeconds: snowOccurrence.chordBounds[2].startSeconds, endSeconds: snowOccurrence.exactEndSeconds + 2 },
      ],
    };
    const overlappingSong = {
      ...snowSong,
      occurrenceCount: snowSong.occurrenceCount + 1,
      occurrences: [precedingOccurrence, ...snowSong.occurrences],
    };
    const catalog = {
      ...fixtureCatalog,
      metrics: { ...fixtureCatalog.metrics, totalOccurrenceCount: overlappingSong.occurrenceCount },
      songs: [overlappingSong, unavailableSong, failedSong],
    };
    const audio = await expandWithAudio(catalog);
    const overlappingButton = occurrenceButton();
    const selectedButton = occurrenceButton(1);
    fireEvent.click(selectedButton);
    audio.currentTime = snowOccurrence.chordBounds[1].startSeconds + 0.01;
    act(() => fireEvent.timeUpdate(audio));

    expect(selectedButton).toHaveClass("occurrence-selected");
    expect(selectedButton.querySelectorAll(".occurrence-chord-active")).toHaveLength(1);
    expect(overlappingButton.querySelectorAll(".occurrence-chord-active")).toHaveLength(0);

    act(() => fireEvent.ended(audio));
    expect(selectedButton).not.toHaveClass("occurrence-selected");
    expect(selectedButton.querySelectorAll(".occurrence-chord-active")).toHaveLength(0);
  });

  it("clears a selected moment when focus leaves its control", async () => {
    const audio = await expandWithAudio();
    const moment = occurrenceButton();
    fireEvent.click(moment);
    expect(moment).toHaveClass("occurrence-selected");

    fireEvent.blur(moment);

    expect(moment).not.toHaveClass("occurrence-selected");

    audio.currentTime = snowOccurrence.chordBounds[0].startSeconds + 0.01;
    fireEvent.timeUpdate(audio);
    expect(moment).toHaveClass("occurrence-selected");
    expect(moment.querySelectorAll(".occurrence-chord-active")).toHaveLength(1);
    expect(document.querySelector(".pulse-dot")).toHaveClass("pulse-live");
  });

  it("ignores a rejected play promise from a previous moment", async () => {
    let rejectFirst: (() => void) | undefined;
    const firstPlay = new Promise<void>((_resolve, reject) => {
      rejectFirst = reject;
    });
    const secondPlay = new Promise<void>(() => undefined);
    await expandWithAudio();
    vi.mocked(HTMLMediaElement.prototype.play)
      .mockImplementationOnce(() => firstPlay)
      .mockImplementationOnce(() => secondPlay);
    const moments = Array.from(document.querySelectorAll<HTMLButtonElement>(".occurrence-button"));
    expect(moments.length).toBeGreaterThan(1);
    fireEvent.click(moments[0]);
    fireEvent.click(moments[1]);

    await act(async () => {
      rejectFirst?.();
      await Promise.resolve();
    });

    expect(moments[1]).toHaveClass("occurrence-selected");
    expect(document.querySelector(".audio-message")).not.toBeInTheDocument();
  });

  it("renders every chord label and identifies each passing chord", () => {
    const passingOccurrence = {
      ...snowOccurrence,
      id: "passing-fixture",
      chordLabels: ["C:maj", "C#:dim", "D:7", "F#:dim", "B:min", "E:min"],
      chordBounds: Array.from({ length: 6 }, (_, index) => ({
        startSeconds: snowOccurrence.exactStartSeconds + index,
        endSeconds: snowOccurrence.exactStartSeconds + index + 1,
      })),
      patternIds: ["iv-v-iii-vi"],
      passingChordIndices: [1, 3],
    };
    const passingSong = {
      ...snowSong,
      occurrenceCount: snowSong.occurrenceCount + 1,
      occurrences: [...snowSong.occurrences, passingOccurrence],
    };
    stubPendingAudioFetch();
    render(<App catalog={{
      ...fixtureCatalog,
      songs: [passingSong, unavailableSong, failedSong],
    }} />);

    fireEvent.click(songButton());
    const passingButton = occurrenceButton(snowCount);
    expect(passingButton.querySelectorAll(".passing-tag")).toHaveLength(2);
    const chordLabels = Array.from(passingButton.querySelectorAll(".occurrence-chord")).map((chord) => chord.textContent);
    expect(chordLabels).toEqual(["C:maj", "C#:dim", "D:7", "F#:dim", "B:min", "E:min"]);
    const passingLabels = Array.from(passingButton.querySelectorAll(".passing-chord")).map((chord) => chord.textContent);
    expect(passingLabels).toEqual(["C#:dim", "F#:dim"]);
  });

  it("stops the moment listener when native controls take over", async () => {
    const pauseMock = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
    let monitoredFrame: FrameRequestCallback | undefined;
    const requestFrameMock = vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      monitoredFrame = callback;
      return 1;
    });
    const cancelFrameMock = vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => undefined);
    const audio = await expandWithAudio();
    fireEvent.click(occurrenceButton());
    await act(async () => {
      await Promise.resolve();
    });
    fireEvent.play(audio);

    expect(requestFrameMock).toHaveBeenCalledOnce();
    pauseMock.mockClear();
    fireEvent.pause(audio);
    expect(cancelFrameMock).toHaveBeenCalledOnce();

    fireEvent.play(audio);
    expect(requestFrameMock).toHaveBeenCalledTimes(2);
    audio.currentTime = snowOccurrence.playbackEndSeconds + 1;
    act(() => monitoredFrame?.(0));
    expect(pauseMock).not.toHaveBeenCalled();
  });

  it("plays on as the whole song after a moment ends, even when the browser rounds the seek", async () => {
    const pauseMock = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
    let monitoredFrame: FrameRequestCallback | undefined;
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      monitoredFrame = callback;
      return 1;
    });
    const audio = await expandWithAudio();
    fireEvent.click(occurrenceButton());

    audio.currentTime = snowOccurrence.playbackStartSeconds + 0.01;
    fireEvent.seeking(audio);
    fireEvent.play(audio);
    pauseMock.mockClear();

    expect(occurrenceButton()).toHaveClass("occurrence-selected");

    const endTime = snowOccurrence.exactEndSeconds + 0.01;
    audio.currentTime = endTime;
    act(() => monitoredFrame?.(0));

    expect(pauseMock).not.toHaveBeenCalled();
    expect(audio.currentTime).toBe(endTime);
    expect(occurrenceButton()).not.toHaveClass("occurrence-selected");
    expect(document.querySelector(".pulse-dot")).toHaveClass("pulse-live");

    audio.currentTime = snowSong.occurrences[1].chordBounds[0].startSeconds + 0.01;
    act(() => monitoredFrame?.(0));
    expect(occurrenceButton(1)).toHaveClass("occurrence-selected");
  });

  it("falls back to the direct wiki URL with a clear message when blob fetch fails", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error("CORS blocked"));
    vi.stubGlobal("fetch", fetchMock);
    render(<App catalog={fixtureCatalog} />);
    fireEvent.click(songButton());
    const audioStatus = await screen.findByRole("status");
    expect(audioStatus).toBeInTheDocument();
    expect(within(audioStatus).getByRole("link")).toHaveAttribute("href", expect.stringContaining("Snow_halation.ogg"));
  });

  it("keeps only one song expanded at a time and revokes a blob URL on collapse", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, blob: async () => new Blob(["audio"]) });
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:fixture");
    const revokeMock = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    render(<App catalog={fixtureCatalog} />);
    const snow = songButton();
    fireEvent.click(snow);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    fireEvent.click(snow);
    expect(document.querySelector("audio")).not.toBeInTheDocument();
    expect(revokeMock).toHaveBeenCalledWith("blob:fixture");
  });

  it("applies live catalog updates without resetting the current view", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, blob: async () => new Blob(["audio"]) });
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:fixture");
    const pauseMock = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    const { rerender } = render(<App catalog={fixtureCatalog} />);

    const search = screen.getByRole("searchbox");
    fireEvent.change(search, { target: { value: "Snow" } });
    fireEvent.click(controlButton(".sort-control", 1));
    fireEvent.click(progressionButton("All progressions"));
    const snow = songButton();
    fireEvent.click(snow);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const audio = document.querySelector("audio");
    fireEvent.loadedMetadata(audio!);
    fireEvent.click(occurrenceButton());
    const pauseCallsBeforeUpdate = pauseMock.mock.calls.length;

    const updatedSongs = fixtureCatalog.songs.map((song) => song.id === snowSong.id
      ? {
          ...song,
          occurrenceCount: 0,
          occurrences: [],
        }
      : song);
    rerender(<App catalog={{
      ...fixtureCatalog,
      metrics: { ...fixtureCatalog.metrics, matchingSongCount: 0, totalOccurrenceCount: 99 },
      songs: updatedSongs,
    }} />);

    expect(search).toHaveValue("Snow");
    expect(controlButton(".sort-control", 1)).toHaveAttribute("aria-pressed", "true");
    expect(progressionButton("All progressions")).toHaveAttribute("aria-pressed", "true");
    expect(songButton()).toHaveAttribute("aria-expanded", "true");
    expect(document.querySelectorAll(".metrics .metric strong")[1]).toHaveTextContent("99");
    expect(document.querySelector(".occurrence-list")).not.toBeInTheDocument();
    expect(pauseMock.mock.calls.length).toBeGreaterThan(pauseCallsBeforeUpdate);
  });
});

describe("progression switcher", () => {
  it("selects Royal Road by default and offers All last", () => {
    render(<App catalog={fixtureCatalog} />);

    const buttons = Array.from(document.querySelectorAll(".progression-toggle button"));
    expect(buttons.map((button) => button.textContent)).toEqual([
      "Royal Road", "Marusa", "Komuro", "4561 / Hopscotch", "Canon", "All progressions",
    ]);
    expect(buttons.map((button) => button.getAttribute("aria-pressed"))).toEqual(
      ["true", "false", "false", "false", "false", "false"],
    );
    expect(document.querySelector(".hero .progression-toggle")).not.toBeInTheDocument();
    expect(document.querySelector(".progression-toggle + .metrics")).toBeInTheDocument();
  });

  it("localizes progression names and the site name", () => {
    const extra = { id: "new-progression", label: "New progression" };
    render(<App catalog={{ ...fixtureCatalog, progressions: [...fixtureCatalog.progressions, extra] }} />);
    expect(document.title).toBe("Love Live! Chord Progression Explorer");
    expect(progressionButton("New progression")).toBeInTheDocument();

    fireEvent.click(controlButton(".language-toggle", 1));

    for (const name of ["王道進行", "丸サ進行", "4561進行", "小室進行", "カノン進行", "New progression", "すべて"]) {
      expect(progressionButton(name)).toBeInTheDocument();
    }
    expect(progressionButton("王道進行")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("ラブライブ！コード進行エクスプローラー");
  });

  it("scopes match totals, song counts and ordering while keeping every song", () => {
    render(<App catalog={fixtureCatalog} />);
    const catalogWide = ["2", "4"];
    expect(metricValues()).toEqual(["1", "2", ...catalogWide]);
    expect(songOrder()).toEqual(["snow-fixture", "failed-fixture", "medley-fixture", "unavailable-fixture"]);
    expect([songCount(snowSong), songCount(medleySong)]).toEqual(["2", "0"]);

    fireEvent.click(progressionButton("Canon"));
    expect(progressionButton("Canon")).toHaveAttribute("aria-pressed", "true");
    expect(metricValues()).toEqual(["1", "3", ...catalogWide]);
    expect(songOrder()).toEqual(["medley-fixture", "failed-fixture", "snow-fixture", "unavailable-fixture"]);
    expect([songCount(snowSong), songCount(medleySong)]).toEqual(["0", "3"]);

    fireEvent.click(progressionButton("Komuro"));
    expect(metricValues()).toEqual(["2", "2", ...catalogWide]);
    expect(songOrder().slice(0, 2)).toEqual(["medley-fixture", "snow-fixture"]);

    fireEvent.click(progressionButton("All progressions"));
    expect(metricValues()).toEqual(["2", "10", ...catalogWide]);
    expect([songCount(snowSong), songCount(medleySong)]).toEqual(["4", "6"]);
  });

  it("charts the selected progression independently of search and facet filters", () => {
    render(<App catalog={fixtureCatalog} />);

    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Snow" } });
    fireEvent.click(controlButton(".filter-control", 1));
    fireEvent.click(screen.getByRole("button", { name: "Muse English" }));
    fireEvent.click(progressionButton("Canon"));
    expect(chartRows("Songs")).toEqual(["1 Love Live! Sunshine!!: 1 / 1", "2 Love Live!: 0 / 1"]);
    expect(chartRows("Occurrences")).toEqual(["1 Love Live! Sunshine!!: 3", "2 Love Live!: 0"]);
    expect(songOrder()).toEqual(["snow-fixture"]);

    fireEvent.click(progressionButton("All progressions"));
    expect(chartRows("Occurrences")).toEqual(["1 Love Live! Sunshine!!: 6", "2 Love Live!: 4"]);
  });

  it("keeps the open song at its screen position when switching re-sorts the list", () => {
    let scrolled = 0;
    const scrollBy = vi.fn((_x: number, y: number) => { scrolled += y; });
    vi.stubGlobal("scrollBy", scrollBy);
    // Rows are 1000px apart, so a row's position follows its place in the list.
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      if (!this.classList.contains("song-card")) return new DOMRect();
      const row = Array.from(this.parentElement?.children ?? []).indexOf(this);
      return new DOMRect(0, 200 + row * 1000 - scrolled, 300, 400);
    });
    const top = () => songButton().closest(".song-card")?.getBoundingClientRect().top;
    stubPendingAudioFetch();
    render(<App catalog={fixtureCatalog} />);

    fireEvent.click(progressionButton("Royal Road"));
    expect(scrollBy).not.toHaveBeenCalled();
    fireEvent.click(songButton());
    expect(top()).toBe(200);
    fireEvent.click(progressionButton("Canon"));
    expect(songOrder().indexOf(snowSong.id)).toBe(2);
    expect(top()).toBe(200);

    // Scrolled away from the open song, the page stays put.
    scrolled = 0;
    scrollBy.mockClear();
    fireEvent.click(progressionButton("Royal Road"));
    expect(scrollBy).not.toHaveBeenCalled();
  });

  it("names each Marusa moment's variant when Marusa is selected", () => {
    const songs = fixtureCatalog.songs.map((song) => song.id !== medleySong.id ? song : {
      ...song,
      occurrences: [
        fixtureOccurrence("full", 10, "iv-iii-vi-v-i", ["C:maj7", "B:7", "E:min7", "D:min7", "G:7"]),
        fixtureOccurrence("no-tonic", 20, "iv-iii-vi-v", ["C:maj7", "B:7", "E:min7", "D:min7"]),
        fixtureOccurrence("major-fifth", 25, "iv-iii-vi-major-v", ["C:maj7", "B:7", "E:min7", "D:maj"]),
        fixtureOccurrence("no-fifth", 30, "iv-iii-vi-i", ["C:maj7", "B:7", "E:min7", "G:7"]),
        fixtureOccurrence("neither", 40, "iv-iii-vi", ["C:maj7", "B:7", "E:min7"]),
      ],
      occurrenceCount: 5,
    });
    stubPendingAudioFetch();
    render(<App catalog={{ ...fixtureCatalog, songs }} />);
    fireEvent.click(progressionButton("Marusa"));
    fireEvent.click(songButton(medleySong));
    const tags = () => Array.from(document.querySelectorAll(".progression-tag"), (tag) => tag.textContent);
    expect(tags()).toEqual(["Just the Two of Us (43651)", "4365 (minor v)", "4365 (major V)", "Marunouchi (4361)", "436"]);
    fireEvent.click(controlButton(".language-toggle", 1));
    expect(tags()).toEqual(["Just the Two of Us進行（43651）", "4365進行（Vマイナー）", "4365進行（Vメジャー）", "丸の内進行（4361）", "436進行"]);
  });

  it("shows only the selected progression's moments and tags them under All", () => {
    stubPendingAudioFetch();
    render(<App catalog={fixtureCatalog} />);
    fireEvent.click(progressionButton("Royal Road"));
    fireEvent.click(songButton(medleySong));

    expect(document.querySelector(".occurrence-button")).not.toBeInTheDocument();
    expect(document.querySelector(".empty-occurrences")).toHaveTextContent("for this progression");

    fireEvent.click(progressionButton("Canon"));
    const canon = Array.from(document.querySelectorAll(".occurrence-button"));
    expect(canon).toHaveLength(3);
    expect(canon.map((button) => button.querySelectorAll(".occurrence-chord").length)).toEqual([6, 8, 9]);
    expect(canon.every((button) => button.classList.contains("occurrence-long"))).toBe(true);
    expect(document.querySelector(".progression-tag")).not.toBeInTheDocument();

    fireEvent.click(progressionButton("All progressions"));
    const tags = () => Array.from(document.querySelectorAll(".progression-tag"), (tag) => tag.textContent);
    expect(tags()).toEqual(["4561 / Hopscotch", "Marusa · 4365 (minor v)", "Canon", "Canon", "Canon", "Komuro"]);
    expect(occurrenceButton(0)).not.toHaveClass("occurrence-long");

    fireEvent.click(controlButton(".language-toggle", 1));
    expect(tags()).toEqual(["4561進行", "丸サ進行 · 4365進行（Vマイナー）", "カノン進行", "カノン進行", "カノン進行", "小室進行"]);
  });

  it("stops a playing moment that the new progression does not include", async () => {
    const audio = await expandWithAudio();
    const pauseMock = vi.spyOn(HTMLMediaElement.prototype, "pause");
    const moment = occurrenceButton();
    moment.focus();
    fireEvent.click(moment);
    audio.currentTime = snowOccurrence.chordBounds[1].startSeconds + 0.01;
    fireEvent.timeUpdate(audio);
    expect(moment.querySelectorAll(".occurrence-chord-active")).toHaveLength(1);
    pauseMock.mockClear();

    // Pointer activation must not take focus, which would end the moment boundary first.
    expect(fireEvent.mouseDown(progressionButton("Marusa"))).toBe(false);
    expect(moment).toHaveFocus();
    fireEvent.click(progressionButton("Marusa"));

    expect(moment).not.toBeInTheDocument();
    expect(pauseMock).toHaveBeenCalledOnce();
    expect(audio.currentTime).toBe(0);
    expect(document.querySelector(".pulse-dot")).not.toHaveClass("pulse-live");
    expect(document.querySelector(".occurrence-selected")).not.toBeInTheDocument();
    // The same recording stays loaded.
    expect(document.querySelector("audio")).toBe(audio);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("keeps playing a moment that remains visible after switching", async () => {
    await expandWithAudio();
    const pauseMock = vi.spyOn(HTMLMediaElement.prototype, "pause");
    const moment = occurrenceButton();
    moment.focus();
    fireEvent.click(moment);
    pauseMock.mockClear();

    fireEvent.mouseDown(progressionButton("All progressions"));
    fireEvent.click(progressionButton("All progressions"));

    expect(occurrenceButton()).toBe(moment);
    expect(moment).toHaveClass("occurrence-selected");
    expect(pauseMock).not.toHaveBeenCalled();
  });

  it("leaves pointer focus alone when no moment has focus", () => {
    render(<App catalog={fixtureCatalog} />);
    expect(fireEvent.mouseDown(progressionButton("Marusa"))).toBe(true);
  });
});
