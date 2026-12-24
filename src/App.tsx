import { type CSSProperties, memo, type MouseEvent, type RefObject, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { isPlaybackCue, useAudioMoment } from "./audio";
import { CatalogCharts } from "./charts";
import { formatDate, formatSeconds } from "./format";
import { ToggleControl } from "./ToggleControl";
import {
  facetOptions,
  filterSongs,
  filterSongsByFacet,
  creatorNames,
  localizedNames,
  localizedSeriesNames,
  songTitle,
  sortSongs,
} from "./search";
import type { CatalogFacetFilter, CatalogFacetOption } from "./search";
import { countLabel, locale, progressionName, translations, type Language } from "./i18n";
import {
  ALL_PROGRESSIONS,
  countMatches,
  songsForProgression,
} from "./progressions";
import type { Catalog, CatalogOccurrence, CatalogSong } from "./types";

/** Tag per pattern ID: the progression when all are shown, plus any named variant. */
interface MomentTags {
  scoped: boolean;
  names: ReadonlyMap<string, string>;
}

/**
 * Taking focus from a playing moment would hand it to whole-song playback
 * before the switch could stop it.
 */
function keepMomentFocus(event: MouseEvent) {
  if (document.activeElement?.classList.contains("occurrence-button")) event.preventDefault();
}

/** Height hidden by the pinned progression switcher, plus a small gap. */
function pinnedOffset(): number {
  const switcher = document.querySelector(".progression-toggle");
  if (!switcher) return 0;
  return (Number.parseFloat(getComputedStyle(switcher).top) || 0) + switcher.getBoundingClientRect().height + 8;
}

/**
 * Switching progression re-sorts the list and resizes the charts above it.
 * Returns a function to call before a switch: when the open song is on screen,
 * the page then scrolls with it so it stays where the listener was looking.
 */
function useKeepOpenSongInView(progression: string): () => void {
  const previousTop = useRef<number | null>(null);
  const openCard = () => document.querySelector(".song-card-expanded");

  // biome-ignore lint/correctness/useExhaustiveDependencies: Runs once the new progression's list is on the page.
  useLayoutEffect(() => {
    const top = previousTop.current;
    previousTop.current = null;
    const card = openCard();
    if (top === null || !card) return;
    const bounds = card.getBoundingClientRect();
    const offset = pinnedOffset();
    // With fewer moments the card can end above the old position; show its start.
    const target = top + bounds.height < offset + 80 ? offset : top;
    window.scrollBy(0, bounds.top - target);
  }, [progression]);

  return () => {
    const bounds = openCard()?.getBoundingClientRect();
    const visible = bounds && bounds.bottom > pinnedOffset() && bounds.top < window.innerHeight;
    previousTop.current = visible ? bounds.top : null;
  };
}

/** Scroll an element to just below the pinned progression switcher. */
function scrollToElement(element: Element) {
  window.scrollBy({
    top: element.getBoundingClientRect().top - pinnedOffset(),
    behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
  });
}

/** Phone button, shown once the top of the song list has scrolled out of view. */
function BackToListButton({ listTop, label }: { listTop: RefObject<HTMLElement | null>; label: string }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!listTop.current || typeof IntersectionObserver === "undefined") return;
    // Extending the area far below the screen leaves only "scrolled past" as not intersecting.
    const observer = new IntersectionObserver(
      (entries) => setVisible(!entries[entries.length - 1].isIntersecting),
      { rootMargin: "0px 0px 10000000px 0px" },
    );
    observer.observe(listTop.current);
    return () => observer.disconnect();
  }, [listTop]);
  if (!visible) return null;
  return (
    <button
      type="button"
      className="back-to-list"
      aria-label={label}
      // Taking focus from a playing moment would end its selection.
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => {
        if (!listTop.current) return;
        // The button disappears, so hand keyboard focus to the list.
        if (document.activeElement === event.currentTarget) listTop.current.focus({ preventScroll: true });
        scrollToElement(listTop.current);
      }}
    >
      <span aria-hidden="true">↑</span>
    </button>
  );
}

/** Hard-edged bands of every credited series' official color, top to bottom. */
function seriesStripe(song: CatalogSong, colors: ReadonlyMap<string, string>): string | undefined {
  const bands = [...new Set(song.seriesNames.flatMap((name) => colors.get(name) ?? []))];
  if (!bands.length) return undefined;
  const size = 100 / bands.length;
  return `linear-gradient(${bands.map((color, index) => `${color} ${index * size}% ${(index + 1) * size}%`).join(", ")})`;
}

function Metric({
  value,
  label,
  accent = false,
  language,
}: {
  value: number;
  label: string;
  accent?: boolean;
  language: Language;
}) {
  return (
    <div className={`metric ${accent ? "metric-accent" : ""}`}>
      <strong>{value.toLocaleString(locale(language))}</strong>
      <span>{label}</span>
    </div>
  );
}

function OccurrenceButton({
  occurrence,
  disabled,
  selected,
  activeChordIndex,
  onSelect,
  onFocusLeave,
  momentTags,
  language,
}: {
  occurrence: CatalogOccurrence;
  disabled: boolean;
  selected: boolean;
  activeChordIndex: number;
  onSelect: () => void;
  onFocusLeave: () => void;
  momentTags: MomentTags;
  language: Language;
}) {
  const text = translations[language];
  const tags = [...new Set(occurrence.patternIds.map((id) => momentTags.names.get(id)).filter(Boolean))];
  const chordEntries = occurrence.chordLabels.map((label, position) => ({
    key: `${occurrence.id}-chord-${position}`,
    label,
    position,
  }));
  const occurrenceLabel = occurrence.romanNumeralAnalyses.join(" · ");
  return (
    <button
      type="button"
      className={[
        "occurrence-button",
        occurrence.chordLabels.length >= 6 ? "occurrence-long" : "",
        selected ? "occurrence-selected" : "",
      ].filter(Boolean).join(" ")}
      disabled={disabled}
      onClick={onSelect}
      onBlur={() => {
        if (selected) onFocusLeave();
      }}
      aria-pressed={selected}
    >
      <span className="occurrence-time">{formatSeconds(occurrence.exactStartSeconds)}</span>
      <span className="occurrence-copy">
        {tags.map((tag) => <span className="progression-tag" key={tag}>{tag}</span>)}
        <span className="occurrence-pattern">
          {occurrenceLabel}
          {occurrence.provenance === "manual" ? <span className="manual-tag">{text.reviewed}</span> : null}
        </span>
        <span className="occurrence-chords">
          {chordEntries.map((entry) => (
            <span
              className="occurrence-chord-entry"
              key={entry.key}
            >
              {entry.position ? <span className="chord-arrow" aria-hidden="true"> → </span> : null}
              <span
                className={[
                  "occurrence-chord",
                  occurrence.passingChordIndices.includes(entry.position) ? "passing-chord" : "",
                  entry.position === activeChordIndex ? "occurrence-chord-active" : "",
                ].filter(Boolean).join(" ")}
              >
                {entry.label}
              </span>
              {occurrence.passingChordIndices.includes(entry.position) ? <span className="passing-tag">{text.passingChord}</span> : null}
            </span>
          ))}
        </span>
      </span>
      <span className="occurrence-arrow" aria-hidden="true">↗</span>
    </button>
  );
}

function chordIndexAtTime(occurrence: CatalogOccurrence, seconds: number): number {
  return occurrence.chordBounds.findIndex(({ startSeconds, endSeconds }) => seconds >= startSeconds && seconds < endSeconds);
}

function SongPlayer({
  song,
  momentTags,
  language,
  onAccentChange,
}: {
  song: CatalogSong;
  momentTags: MomentTags;
  language: Language;
  onAccentChange: (active: boolean) => void;
}) {
  const text = translations[language];
  const audioRef = useRef<HTMLAudioElement>(null);
  const audio = useAudioMoment(song, audioRef, onAccentChange);
  const { occurrences, occurrenceCount } = song;
  const date = formatDate(song.releaseDate, locale(language));
  const highlighted = occurrences.filter((occurrence) => audio.playbackMode === "moment"
    ? occurrence.id === audio.selectedOccurrenceId
    : audio.playbackMode === "song" && audio.isPlaying
      && audio.playbackTime >= occurrence.exactStartSeconds
      && audio.playbackTime < occurrence.exactEndSeconds);
  const activeChords = new Map(highlighted.map((occurrence) =>
    [occurrence.id, audio.isPlaying ? chordIndexAtTime(occurrence, audio.playbackTime) : -1]));
  const cueStarted = highlighted.some((occurrence) => activeChords.get(occurrence.id) === 0 && isPlaybackCue(song, occurrence));
  useEffect(() => {
    if (cueStarted) onAccentChange(true);
  }, [cueStarted, onAccentChange]);

  if (song.status !== "analyzed" || !song.audioUrl) {
    return (
      <div className={`detail-status detail-status-${song.status}`}>
        <span className="detail-status-icon" aria-hidden="true">{song.status === "unavailable" ? "—" : "!"}</span>
        <div>
          <strong>{song.status === "unavailable" ? text.playbackUnavailable : text.analysisNeedsAttention}</strong>
          <p>{song.error ?? (song.status === "unavailable" ? text.missingAudioUrl : text.songCouldNotBeAnalyzed)}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="song-detail">
      <div className="detail-topline">
        <h3>{text.audioPreview}</h3>
        <div className="detail-meta">
          {date ? <span>{text.released} {date}</span> : null}
          {song.durationSeconds ? <span>{Math.round(song.durationSeconds / 60)} {text.minuteSource}</span> : null}
        </div>
      </div>

      <div className="player-shell">
        <div className="player-label">
          <span className={`pulse-dot ${audio.isPlaying ? "pulse-live" : ""}`} aria-hidden="true" />
          <span>{audio.loadState === "loading"
            ? text.fetchingFromWiki
            : audio.isPlaying
              ? audio.playbackMode === "moment" ? text.playingSelectedMoment : text.playingSong
              : text.audioReady}</span>
        </div>
        <audio
          ref={audioRef}
          className="audio-control"
          controls
          preload="metadata"
          {...audio.audioProps}
          aria-label={`${text.audioPreviewFor} ${songTitle(song, language)}`}
        />
      </div>

      {audio.error ? (
        <div className={`audio-message ${audio.loadState === "error" ? "audio-message-error" : ""}`} role="status">
          <span>{text[audio.error]}</span>{" "}
          <a href={song.audioUrl} target="_blank" rel="noreferrer">{text.openOriginalWikiAudio}</a>
        </div>
      ) : null}

      <div className="occurrence-heading">
        <div>
          <h4>{occurrenceCount} {countLabel(occurrenceCount, "occurrence", language)}</h4>
        </div>
        <span className="padding-note">{text.paddingNote}</span>
      </div>
      {occurrences.length ? (
        <div className="occurrence-list">
          {occurrences.map((occurrence) => (
            <OccurrenceButton
              key={occurrence.id}
              occurrence={occurrence}
              disabled={!audio.metadataReady || audio.loadState === "error"}
              selected={activeChords.has(occurrence.id)}
              activeChordIndex={activeChords.get(occurrence.id) ?? -1}
              onFocusLeave={audio.clearMomentSelection}
              onSelect={() => audio.selectOccurrence(occurrence)}
              momentTags={momentTags}
              language={language}
            />
          ))}
        </div>
      ) : (
        <p className="empty-occurrences">{momentTags.scoped ? text.noMatchForProgression : text.noMatch}</p>
      )}
    </div>
  );
}

const SongRow = memo(function SongRow({
  song,
  expanded,
  onToggle,
  onAccentChange,
  momentTags,
  stripe,
  language,
}: {
  song: CatalogSong;
  expanded: boolean;
  onToggle: (songId: string) => void;
  onAccentChange: (active: boolean) => void;
  momentTags: MomentTags;
  stripe: string | undefined;
  language: Language;
}) {
  const primaryTitle = songTitle(song, language);
  const subtitle = language === "en" && song.titles.ja !== primaryTitle ? song.titles.ja : null;
  const occurrenceCount = song.occurrenceCount;
  const metadata = [
    { key: "artists", value: localizedNames(song.artistNames, song.artistAliases, language).join(", ") },
    { key: "series", value: localizedSeriesNames(song.seriesNames, song.seriesAliases, language).join(", ") },
    { key: "creators", value: creatorNames(song.creators).join(", ") },
  ].filter(({ value }) => Boolean(value));

  return (
    <li
      className={`song-card ${expanded ? "song-card-expanded" : ""}`}
      style={stripe ? { "--stripe": stripe } as CSSProperties : undefined}
    >
      <button
        type="button"
        className="song-summary"
        onClick={() => onToggle(song.id)}
        aria-expanded={expanded}
        aria-controls={`song-detail-${song.id}`}
      >
        <span className="song-number" aria-hidden="true" />
        <span className="song-heading">
          <span className="song-title">{primaryTitle}</span>
          {subtitle ? <span className="song-subtitle">{subtitle}</span> : null}
          <span className="song-meta">{metadata.map((item) => <span key={item.key}>{item.value}</span>)}</span>
        </span>
        {song.status === "analyzed" ? (
          <span className="song-count">
            <strong>{occurrenceCount}</strong>
            <span>{countLabel(occurrenceCount, "occurrence", language)}</span>
          </span>
        ) : (
          <span className={`status status-${song.status}`}>
            {song.status === "unavailable" ? translations[language].noAudio : translations[language].needsReview}
          </span>
        )}
        <span className={`expand-icon ${expanded ? "expand-icon-open" : ""}`} aria-hidden="true">↓</span>
      </button>
      {expanded ? (
        <div id={`song-detail-${song.id}`} className="song-detail-region">
          <SongPlayer
            key={song.audioUrl}
            song={song}
            momentTags={momentTags}
            language={language}
            onAccentChange={onAccentChange}
          />
        </div>
      ) : null}
    </li>
  );
});

const CatalogFacetControls = memo(function CatalogFacetControls({
  filter,
  options,
  onChange,
  language,
  sortMode,
  onSortModeChange,
}: {
  filter: CatalogFacetFilter;
  options: CatalogFacetOption[];
  onChange: (nextFilter: CatalogFacetFilter) => void;
  language: Language;
  sortMode: "occurrences" | "title";
  onSortModeChange: (nextSortMode: "occurrences" | "title") => void;
}) {
  const text = translations[language];
  const facetLabel = filter.dimension === "artists"
    ? text.artists
    : filter.dimension === "series"
      ? text.series
      : text.creators;

  return (
    <div className="catalog-filters">
      <div className="catalog-toggle-row">
        <ToggleControl
          className="filter-control"
          legend={text.filterBy}
          label={text.filterBy}
          options={[
            { id: "all", label: text.allSongs },
            { id: "artists", label: text.artistsButton, ariaLabel: text.filterCatalogByArtists },
            { id: "series", label: text.seriesButton, ariaLabel: text.filterCatalogBySeries },
            { id: "creators", label: text.creatorsButton, ariaLabel: text.filterCatalogByCreators },
          ]}
          selected={filter.dimension}
          onSelect={(dimension) => onChange({ dimension, value: null })}
        />
        <ToggleControl
          className="sort-control"
          legend={text.sortSongs}
          label={text.sort}
          options={[{ id: "occurrences", label: text.moments }, { id: "title", label: text.titleAZ }]}
          selected={sortMode}
          onSelect={onSortModeChange}
        />
      </div>

      {filter.dimension !== "all" ? (
        <fieldset className="filter-options">
          <legend className="sr-only">{text.filterSongsBy} {facetLabel}</legend>
          <button
            type="button"
            className={`filter-option ${filter.value === null ? "filter-option-active" : ""}`}
            aria-pressed={filter.value === null}
            onClick={() => onChange({ ...filter, value: null })}
          >
            {filter.dimension === "artists"
              ? text.allArtists
              : filter.dimension === "series"
                ? text.allSeries
                : text.allCreators}
          </button>
          {options.map((option) => (
            <button
              type="button"
              className={`filter-option ${filter.value === option.value ? "filter-option-active" : ""}`}
              aria-pressed={filter.value === option.value}
              key={option.value}
              onClick={() => onChange({ ...filter, value: option.value })}
            >
              {option.label}
            </button>
          ))}
        </fieldset>
      ) : null}
    </div>
  );
});

export default function App({ catalog }: { catalog: Catalog }) {
  const [language, setLanguage] = useState<Language>("en");
  const [query, setQuery] = useState("");
  const [sortMode, setSortMode] = useState<"occurrences" | "title">("occurrences");
  const [catalogFilter, setCatalogFilter] = useState<CatalogFacetFilter>({ dimension: "all", value: null });
  const [expandedSongId, setExpandedSongId] = useState<string | null>(null);
  const [orangeHighlights, setOrangeHighlights] = useState(false);
  // The catalog lists Royal Road first.
  const [progression, setProgression] = useState(catalog.progressions[0].id);
  const text = translations[language];
  const deferredQuery = useDeferredValue(query);
  const deferredSortMode = useDeferredValue(sortMode);
  const deferredCatalogFilter = useDeferredValue(catalogFilter);
  const deferredProgression = useDeferredValue(progression);
  const rememberOpenSong = useKeepOpenSongInView(deferredProgression);
  const progressionSongs = useMemo(
    () => songsForProgression(catalog.songs, catalog.patterns, deferredProgression),
    [catalog.songs, catalog.patterns, deferredProgression],
  );
  const matchTotals = useMemo(
    () => deferredProgression === ALL_PROGRESSIONS ? catalog.metrics : countMatches(progressionSongs),
    [catalog.metrics, deferredProgression, progressionSongs],
  );
  const momentTags = useMemo((): MomentTags => {
    const scoped = deferredProgression !== ALL_PROGRESSIONS;
    const progressionNames = new Map(catalog.progressions.map((entry) => [entry.id, progressionName(entry, language)]));
    const names = new Map(catalog.patterns.map(({ id, progressionId }) => [id, [
      scoped ? "" : progressionNames.get(progressionId),
      translations[language].variantNames[id],
    ].filter(Boolean).join(" · ")]));
    return { scoped, names };
  }, [catalog.patterns, catalog.progressions, deferredProgression, language]);

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = text.siteName.replaceAll("\n", "");
  }, [language, text.siteName]);

  const visibleSongs = useMemo(
    () => sortSongs(
      filterSongsByFacet(filterSongs(progressionSongs, deferredQuery), deferredCatalogFilter),
      deferredSortMode,
      language,
    ),
    [progressionSongs, deferredCatalogFilter, deferredQuery, deferredSortMode, language],
  );

  const seriesColors = useMemo(
    () => new Map(catalog.series.flatMap(({ name, color }) => color ? [[name, color] as const] : [])),
    [catalog.series],
  );

  const resultsRef = useRef<HTMLDivElement>(null);
  /** Filter the list from a chart and bring it into view. */
  const showSongs = useCallback((filter: CatalogFacetFilter) => {
    // The filter options open above the results, so place them before measuring.
    flushSync(() => {
      setQuery("");
      setCatalogFilter(filter);
    });
    const results = resultsRef.current;
    if (!results) return;
    results.focus({ preventScroll: true });
    scrollToElement(results);
  }, []);

  const toggleSong = useCallback((songId: string) => {
    setExpandedSongId((current) => current === songId ? null : songId);
  }, []);

  const isCatalogRefreshing = query !== deferredQuery
    || sortMode !== deferredSortMode
    || catalogFilter !== deferredCatalogFilter
    || progression !== deferredProgression;
  const filterLabel = {
    all: "",
    artists: text.artist,
    series: text.seriesButton,
    creators: text.creatorsButton,
  }[catalogFilter.dimension];
  const filterOptions = useMemo(
    () => catalogFilter.dimension === "all" ? [] : facetOptions(catalog.songs, catalogFilter.dimension, language, catalog.series),
    [catalog.songs, catalog.series, catalogFilter.dimension, language],
  );
  const selectedOption = filterOptions.find(({ value }) => value === catalogFilter.value);
  const clearCatalogView = useCallback(() => {
    setQuery("");
    setCatalogFilter({ dimension: "all", value: null });
  }, []);

  return (
    <div className={`app-shell ${orangeHighlights ? "app-shell-orange-highlights" : ""}`} lang={language}>
      <main>
        <section className="hero" aria-labelledby="page-title">
          <ToggleControl
            className="language-toggle"
            legend={text.language}
            options={[{ id: "en", label: text.english }, { id: "ja", label: text.japanese }]}
            selected={language}
            onSelect={setLanguage}
          />
          <div className="hero-copy">
            <h1 id="page-title">
              {text.siteName.split("\n").map((part) => <span key={part}>{part}</span>)}
            </h1>
            <p className="hero-blurb">{text.appBlurb}</p>
          </div>
        </section>

        <ToggleControl
          className="progression-toggle"
          legend={text.chordProgression}
          label={text.chordProgression}
          options={[
            ...catalog.progressions.map((entry) => ({ id: entry.id, label: progressionName(entry, language) })),
            { id: ALL_PROGRESSIONS, label: text.allProgressions },
          ]}
          selected={progression}
          onMouseDown={keepMomentFocus}
          onSelect={(progressionId) => {
            rememberOpenSong();
            setProgression(progressionId);
          }}
        />

        <section className="metrics" aria-label={text.catalogTotals}>
          <Metric value={matchTotals.matchingSongCount} label={text.matchingSongsMetric} accent language={language} />
          <Metric value={matchTotals.totalOccurrenceCount} label={text.uniqueMomentsMetric} accent language={language} />
          <Metric value={catalog.metrics.analyzedSongCount} label={text.analyzedSongsMetric} language={language} />
          <Metric value={catalog.metrics.catalogSongCount} label={text.catalogTotalMetric} language={language} />
        </section>

        <CatalogCharts
          catalog={catalog}
          songs={progressionSongs}
          selected={deferredProgression}
          onSelect={showSongs}
          language={language}
        />

        <section className="catalog-section" aria-labelledby="catalog-heading">
          <h2 id="catalog-heading">{text.songCatalog}</h2>
          <p className="section-blurb">{text.catalogInstruction}</p>

          <div className="toolbar">
            <label className="search-box">
              <span className="search-icon" aria-hidden="true">⌕</span>
              <span className="sr-only">{text.searchLabel}</span>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={text.searchPlaceholder}
                type="search"
                autoComplete="off"
              />
              {query ? <button type="button" className="clear-search" onClick={() => setQuery("")} aria-label={text.clearSearch}>×</button> : null}
            </label>
          </div>

          <CatalogFacetControls
            filter={catalogFilter}
            options={filterOptions}
            onChange={setCatalogFilter}
            language={language}
            sortMode={sortMode}
            onSortModeChange={setSortMode}
          />

          <div className="results-line" ref={resultsRef} tabIndex={-1} aria-live="polite" aria-busy={isCatalogRefreshing}>
            <span><strong>{visibleSongs.length}</strong> {countLabel(visibleSongs.length, "song", language)}</span>
            {selectedOption ? <span>{`${filterLabel}${language === "ja" ? "：" : ": "}${selectedOption.label}`}</span> : null}
          </div>

          {catalog.isFixture ? (
            <div className="fixture-notice" role="note">
              <span aria-hidden="true">✦</span>
              <span>{text.fixtureNotice}</span>
            </div>
          ) : null}

          {visibleSongs.length ? (
            <ol className="song-list">
              {visibleSongs.map((song) => (
                <SongRow
                  key={song.id}
                  song={song}
                  expanded={expandedSongId === song.id}
                  onToggle={toggleSong}
                  onAccentChange={setOrangeHighlights}
                  momentTags={momentTags}
                  stripe={seriesStripe(song, seriesColors)}
                  language={language}
                />
              ))}
            </ol>
          ) : (
            <div className="no-results">
              <span className="no-results-mark" aria-hidden="true">∅</span>
              <h3>{text.noSongsFound}</h3>
              <p>{text.tryDifferentSearch}</p>
              <button type="button" onClick={clearCatalogView}>{text.showFullCatalog}</button>
            </div>
          )}
        </section>
      </main>

      <BackToListButton listTop={resultsRef} label={text.backToList} />

      <footer className="site-footer">
        <div className="footer-main">
          <div>
            <p className="footer-disclaimer">{text.footerDisclaimer}</p>
          </div>
          <div className="footer-links">
            <a href="https://ll-fans.jp/" target="_blank" rel="noreferrer" aria-label={text.sourceMetadata}>ll-fans ↗</a>
            <a href="https://love-live.fandom.com/wiki/Love_Live!_Wiki" target="_blank" rel="noreferrer">Love Live! Wiki</a>
            <a href="https://github.com/Hoo-Knows/large-vocabulary-chord-recognition" target="_blank" rel="noreferrer">{text.detectorMit}</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
