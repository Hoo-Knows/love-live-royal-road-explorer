import { type CSSProperties, memo, useId, useMemo, useState } from "react";
import { countLabel, locale, progressionName, translations, type Language } from "./i18n";
import { ALL_PROGRESSIONS } from "./progressions";
import {
  buildCreatorStatistics,
  buildSeriesStatistics,
  buildYearStatistics,
  type CategoryStatistic,
  rankStatistics,
  type StatisticMetric,
  type YearStatistic,
  statisticValue,
  yearCounts,
} from "./statistics";
import { ToggleControl } from "./ToggleControl";
import type { CatalogFacetFilter } from "./search";
import type { Catalog, CatalogSong } from "./types";

/** Fixed line colors, checked for color-vision separation on the panel color. */
const lineColors: Record<string, string> = {
  "royal-road": "#338ced",
  marusa: "#e76624",
  komuro: "#d28e05",
  hopscotch: "#00a888",
  canon: "#e24d8b",
};
const otherLineColor = "#a9aabb";

/** Counts are whole numbers; averages always show two decimals so they line up. */
function formatValue(value: number, metric: StatisticMetric, language: Language): string {
  const digits = metric === "occurrencesPerSong" ? 2 : 0;
  return value.toLocaleString(locale(language), { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** A chart's title with the metric toggle. Each chart keeps its own metric. */
function ChartHeading({
  id,
  title,
  metric,
  onMetricChange,
  language,
}: {
  id: string;
  title: string;
  metric: StatisticMetric;
  onMetricChange: (metric: StatisticMetric) => void;
  language: Language;
}) {
  const text = translations[language];
  return (
    <div className="chart-heading">
      <h3 id={id}>{title}</h3>
      <ToggleControl
        className="metric-toggle"
        legend={`${title}: ${text.chartMetric}`}
        options={[
          { id: "occurrenceCount", label: text.occurrencesMetric },
          { id: "occurrencesPerSong", label: text.perSongMetric },
          { id: "matchingSongCount", label: text.songsMetric },
        ]}
        selected={metric}
        onSelect={onMetricChange}
      />
    </div>
  );
}

/** Japanese sentences run on without a space. */
const sentenceGap = (language: Language) => (language === "ja" ? "" : " ");

/** Creators need this many analyzed songs to be ranked by occurrences per song. */
const minimumCreatorSongs = 5;

/** Ranked bars per category. Choosing one shows its songs. */
function CategoryChart({
  title,
  statistics,
  scrollable = false,
  minimumSongs,
  selected,
  onSelect,
  language,
}: {
  title: string;
  statistics: CategoryStatistic[];
  scrollable?: boolean;
  /** Analyzed songs needed to be ranked by occurrences per song. */
  minimumSongs?: number;
  selected: string;
  onSelect: (id: string) => void;
  language: Language;
}) {
  const text = translations[language];
  const titleId = useId();
  const [metric, setMetric] = useState<StatisticMetric>("occurrenceCount");
  const entries = useMemo(() => rankStatistics(statistics, metric, minimumSongs), [statistics, metric, minimumSongs]);
  const isSongChart = metric === "matchingSongCount";
  const isAverageChart = metric === "occurrencesPerSong";
  // Unranked entries have no bar, so they do not stretch the scale.
  const maximum = Math.max(...entries.map((entry) =>
    entry.rank === null ? 0 : isSongChart ? entry.analyzedSongCount : entry.value)) || 1;
  const bars = (
    <ul className="bar-list">
      {entries.map((entry) => {
        const analyzed = entry.analyzedSongCount.toLocaleString(locale(language));
        return (
          <li key={entry.id} style={entry.color ? { "--series": entry.color } as CSSProperties : undefined}>
            <button type="button" className="bar-row" onClick={() => onSelect(entry.id)}>
              <span className="bar-name">
                <span className="bar-rank">{entry.rank ?? "–"}</span>{" "}
                {entry.name}
              </span>
              <span className="bar-value">
                <strong>{formatValue(entry.value, metric, language)}</strong>
                {isSongChart ? <span> / {analyzed}</span> : null}
                {isAverageChart ? (
                  <span> · {analyzed} {countLabel(entry.analyzedSongCount, "song", language)}</span>
                ) : null}
              </span>
              {entry.rank === null ? null : (
                <span className="bar-track" aria-hidden="true">
                  {isSongChart ? (
                    <span className="bar-total" style={{ width: `${(entry.analyzedSongCount / maximum) * 100}%` }} />
                  ) : null}
                  <span className="bar-fill" style={{ width: `${(entry.value / maximum) * 100}%` }} />
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
  return (
    <article className={`chart-card ${scrollable ? "scrollable-chart" : ""}`} aria-labelledby={titleId}>
      <ChartHeading id={titleId} title={title} metric={metric} onMetricChange={setMetric} language={language} />
      <p className="chart-note">
        {[
          text.chartSelectNote,
          isAverageChart && minimumSongs ? text.perSongMinimumNote(minimumSongs) : "",
        ].filter(Boolean).join(sentenceGap(language))}
      </p>
      {scrollable ? (
        // A new ranking starts from the top.
        // biome-ignore lint/a11y/noNoninteractiveTabindex: Lets keyboard users scroll the full ranking.
        <section className="bar-scroll" key={`${selected}-${metric}`} tabIndex={0} aria-label={title}>
          {bars}
        </section>
      ) : bars}
    </article>
  );
}

/** Round gridline values from zero to at least the highest value, in 1/2/5 steps. */
function axisTicks(highest: number, minimumStep: number): number[] {
  const rough = Math.max(highest / 4, minimumStep);
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = ([1, 2, 5].find((factor) => factor * power >= rough - 1e-9) ?? 10) * power;
  const count = Math.max(1, Math.ceil(highest / step - 1e-9));
  return Array.from({ length: count + 1 }, (_, index) => index * step);
}

/** Line path in a 100 × 100 box, broken at years without songs. */
function linePath(points: ({ x: number; y: number } | null)[]): string {
  return points
    .map((point, index) => (point ? `${points[index - 1] ? "L" : "M"}${point.x.toFixed(2)} ${point.y.toFixed(2)}` : ""))
    .join("");
}

function ProgressionTimeline({
  years,
  progressions,
  selected,
  language,
}: {
  years: YearStatistic[];
  progressions: { id: string; name: string }[];
  selected: string;
  language: Language;
}) {
  const text = translations[language];
  const titleId = useId();
  const [metric, setMetric] = useState<StatisticMetric>("occurrenceCount");
  const [chosenYear, setChosenYear] = useState<number | null>(null);
  const first = years[0].year;
  const last = years[years.length - 1].year;
  const activeYear = Math.min(last, Math.max(first, chosenYear ?? last));
  const active = years[activeYear - first];
  const span = last - first;
  const yearValue = (entry: YearStatistic, id: string) => {
    const counts = yearCounts(entry, id);
    return counts && statisticValue(counts, metric);
  };
  const highest = Math.max(...progressions.map(({ id }) => yearValue(active, id) ?? 0));
  const leads = (id: string) => highest > 0 && yearValue(active, id) === highest;
  const ticks = axisTicks(
    Math.max(...years.flatMap((entry) => progressions.map(({ id }) => yearValue(entry, id) ?? 0))),
    metric === "occurrencesPerSong" ? 0.05 : 1,
  );
  const top = ticks[ticks.length - 1];
  const x = (year: number) => span ? ((year - first) / span) * 100 : 50;
  const y = (value: number) => (1 - value / top) * 100;
  const lines = progressions.map((progression) => ({
    ...progression,
    color: lineColors[progression.id] ?? otherLineColor,
    faded: selected !== ALL_PROGRESSIONS && selected !== progression.id,
    points: years.map((entry) => {
      const value = yearValue(entry, progression.id);
      return value === null ? null : { x: x(entry.year), y: y(value) };
    }),
  }));
  // Draw the selected progression last so it stays on top.
  const drawn = [...lines].sort((left, right) => Number(right.faded) - Number(left.faded));
  const pickYear = (clientX: number, element: HTMLElement) => {
    const box = element.getBoundingClientRect();
    if (box.width) {
      setChosenYear(first + Math.round(Math.min(1, Math.max(0, (clientX - box.left) / box.width)) * (last - first)));
    }
  };
  const label = (entry: YearStatistic, id: string) => {
    const value = yearValue(entry, id);
    return value === null ? "–" : formatValue(value, metric, language);
  };
  /** Song counts depend on how much came out that year, so add their share of it. */
  const shareLabel = (entry: YearStatistic, id: string) => {
    const counts = metric === "matchingSongCount" ? yearCounts(entry, id) : null;
    return counts ? ` (${Math.round((counts.matchingSongCount / counts.analyzedSongCount) * 100)}%)` : "";
  };
  return (
    <article className="chart-card timeline" aria-labelledby={titleId}>
      <ChartHeading
        id={titleId}
        title={text.progressionsOverTime}
        metric={metric}
        onMetricChange={setMetric}
        language={language}
      />
      <p className="chart-note">
        {metric === "occurrencesPerSong" ? text.yearlyAverageNote : text.yearlyCountNote}
      </p>
      <div className="timeline-readout">
        <p><strong>{active.year}</strong> <span>{active.analyzedSongCount.toLocaleString(locale(language))} {countLabel(active.analyzedSongCount, "song", language)}</span></p>
        <ul>
          {lines.map((line) => (
            <li key={line.id} className={line.faded ? "timeline-faded" : ""} style={{ "--series": line.color } as CSSProperties}>
              <span className="line-key" aria-hidden="true" />
              <span>{line.name}</span>
              <span><strong className={leads(line.id) ? "timeline-highest" : ""}>{label(active, line.id)}</strong>{shareLabel(active, line.id)}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="timeline-frame">
        <div className="timeline-ticks" aria-hidden="true">
          {ticks.map((tick) => <span key={tick} style={{ top: `${y(tick)}%` }}>{tick.toLocaleString(locale(language), { maximumFractionDigits: 2 })}</span>)}
        </div>
        {/* Arrow keys, dragging and hovering all choose the year shown above. */}
        <div
          className="timeline-plot"
          role="slider"
          tabIndex={0}
          aria-label={text.releaseYear}
          aria-valuemin={first}
          aria-valuemax={last}
          aria-valuenow={activeYear}
          aria-valuetext={`${active.year}: ${lines.map((line) => `${line.name} ${label(active, line.id)}${shareLabel(active, line.id)}`).join(", ")}`}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture?.(event.pointerId);
            pickYear(event.clientX, event.currentTarget);
          }}
          onPointerMove={(event) => pickYear(event.clientX, event.currentTarget)}
          onKeyDown={(event) => {
            const target = {
              ArrowLeft: activeYear - 1,
              ArrowDown: activeYear - 1,
              ArrowRight: activeYear + 1,
              ArrowUp: activeYear + 1,
              Home: first,
              End: last,
            }[event.key];
            if (target === undefined) return;
            event.preventDefault();
            setChosenYear(Math.min(last, Math.max(first, target)));
          }}
        >
          {ticks.map((tick) => <span key={tick} className="timeline-grid" style={{ top: `${y(tick)}%` }} />)}
          <span className="timeline-cursor" style={{ left: `${x(activeYear)}%` }} />
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {drawn.map((line) => (
              <path key={line.id} d={linePath(line.points)} stroke={line.color} className={line.faded ? "timeline-faded" : ""} />
            ))}
          </svg>
          {drawn.map((line) => {
            const point = line.points[activeYear - first];
            return point ? (
              <span
                key={line.id}
                className={`timeline-dot ${line.faded ? "timeline-faded" : ""}`}
                style={{ left: `${point.x}%`, top: `${point.y}%`, background: line.color }}
              />
            ) : null;
          })}
        </div>
        <div className="timeline-years" aria-hidden="true">
          {years.map(({ year }) => (
            <span
              key={year}
              className={[(last - year) % 2 ? "year-odd" : "", (last - year) % 4 ? "year-minor" : ""].filter(Boolean).join(" ")}
              style={{ left: `${x(year)}%` }}
            >
              {year}
            </span>
          ))}
        </div>
      </div>
      <details className="chart-table">
        <summary>{text.showTable}</summary>
        {/* biome-ignore lint/a11y/noNoninteractiveTabindex: Lets keyboard users scroll the wide table. */}
        <section tabIndex={0} aria-label={text.progressionsOverTime}>
          <table>
            <thead>
              <tr>
                <th scope="col">{text.releaseYear}</th>
                <th scope="col">{text.analyzedSongsMetric}</th>
                {progressions.map(({ id, name }) => <th scope="col" key={id}>{name}</th>)}
              </tr>
            </thead>
            <tbody>
              {years.map((entry) => (
                <tr key={entry.year}>
                  <th scope="row">{entry.year}</th>
                  <td>{entry.analyzedSongCount.toLocaleString(locale(language))}</td>
                  {progressions.map(({ id }) => (
                    <td key={id}>{label(entry, id)}{shareLabel(entry, id)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </details>
    </article>
  );
}

/** Series and creators for the selected progression, and every progression over time. */
export const CatalogCharts = memo(function CatalogCharts({
  catalog,
  songs,
  selected,
  onSelect,
  language,
}: {
  catalog: Catalog;
  /** Songs scoped to the selected progression. */
  songs: CatalogSong[];
  selected: string;
  /** Show one series' or creator's songs in the list. */
  onSelect: (filter: CatalogFacetFilter) => void;
  language: Language;
}) {
  const text = translations[language];
  const series = useMemo(() => buildSeriesStatistics(catalog.series, songs, language), [catalog.series, songs, language]);
  const creators = useMemo(() => buildCreatorStatistics(songs), [songs]);
  const years = useMemo(() => buildYearStatistics(catalog.songs, catalog.patterns), [catalog.songs, catalog.patterns]);
  const progressions = catalog.progressions.map((entry) => ({ id: entry.id, name: progressionName(entry, language) }));
  return (
    <section className="charts-section" aria-labelledby="charts-heading">
      <h2 id="charts-heading" className="sr-only">{text.charts}</h2>
      <div className="chart-grid">
        <CategoryChart
          title={text.bySeries}
          statistics={series}
          selected={selected}
          onSelect={(id) => onSelect({ dimension: "series", value: id })}
          language={language}
        />
        <CategoryChart
          title={text.byCreator}
          statistics={creators}
          scrollable
          minimumSongs={minimumCreatorSongs}
          selected={selected}
          onSelect={(id) => onSelect({ dimension: "creators", value: id })}
          language={language}
        />
        {years.length ? (
          <ProgressionTimeline
            years={years}
            progressions={progressions}
            selected={selected}
            language={language}
          />
        ) : null}
      </div>
    </section>
  );
});
