# Love Live Chord Progression Explorer

This file is the repository’s product contract and working guide. Read it before making changes. Update it when product scope, data contracts, dependencies, playback or deployment change.

## Repository boundaries

- Keep Explorer a static Vite/React/TypeScript listening atlas with relative assets. Put frontend code in `src/`, build tooling in `scripts/` and tests in `tests/`.
- The private data producer owns collection, metadata corrections, recording selection, detector revisions, provenance, matching, analysis and validation against raw timelines. Make changes to those processes upstream. Never add scraping, recognition, a runtime backend or an audio mirror here.
- Preserve UTF-8 text, including Japanese names and interface copy, attribution, playback behavior and unrelated user changes. Avoid destructive resets and broad deletes.
- Credit [ll-fans](https://ll-fans.jp/) for metadata, [Love Live! Wiki](https://love-live.fandom.com/wiki/Love_Live!_Wiki) for names and recording links, and the MIT-licensed [large-vocabulary chord recognizer](https://github.com/Hoo-Knows/large-vocabulary-chord-recognition) for detection. Keep the automated-analysis disclaimer. Recordings remain hosted by the wiki.

## Development and catalog imports

Use Node 24 and install locked packages with `npm ci`. Start local development with `npm run dev` and build with `npm run build`. The committed public `data/catalog.json` export lets anyone clone, run, test and build Explorer without access to the private producer. If `data/catalog.json` is absent in an isolated checkout or test, `npm run dev` falls back to the labeled sample shared with the tests while `npm run build` refuses to publish it.

To refresh `data/catalog.json` locally from an authorized checkout of the producer outside Explorer, set `DATA_ROOT` to its absolute path and run Explorer’s importer from the Explorer root.

```sh
npm run import:catalog -- --source "$DATA_ROOT"
npm run build
```

Restart the dev server after importing. Consume only the producer’s committed UTF-8 `data/analysis/catalog.json` export into `data/catalog.json`. Keep all other `data/*` files ignored. Fix generated data at its source and reimport it. Never hand-edit the export, bypass validation or publish the sample.

**Every field in `data/catalog.json` is public.** Keep the producer identifier, credentials, cookies, private files, raw timelines, reports, recordings and caches out of Git. Never expose secrets or private repository details to Vite, the browser, workflow logs, commit messages or artifacts.

## Catalog contract

- Use schema `6.1.0` and the public types in `src/types.ts`. Preserve creator IDs and aliases, ordered artist and series credits, searchable titles, recording statuses, metrics and occurrence IDs. Keep every song represented as analyzed, unavailable or failed.
- The catalog lists `progressions` and `patterns`. Each pattern names its `progressionId` and `anchorCount`. Show the five public progressions:

  | Progression ID | English / Japanese | Pattern IDs (anchors) |
  | --- | --- | --- |
  | `royal-road` | Royal Road / 王道進行 | `iv-v-iii-vi` `IV–V–iii–vi` (4), `iv-v-iii-substitution-vi` `IV–V–III–vi` (4) |
  | `marusa` | Marusa / 丸サ進行 | `iv-iii-vi-v-i` `IV–III–vi–v–I` (5), `iv-iii-vi-major-v-i` `IV–III–vi–V–I` (5), `iv-iii-vi-v` `IV–III–vi–v` (4), `iv-iii-vi-major-v` `IV–III–vi–V` (4), `iv-iii-vi-i` `IV–III–vi–I` (4), `iv-iii-vi` `IV–III–vi` (3) |
  | `komuro` | Komuro / 小室進行 | `vi-iv-v-i` `vi–IV–V–I` (4) |
  | `hopscotch` | 4561 / Hopscotch / 4561進行 | `iv-v-vi-i` `IV–V–vi–I` (4) |
  | `canon` | Canon / カノン進行 | `I–V–vi–(iii, V or I)–IV–(I or iii)–(IV or ii)–V` (8, twelve patterns), `I–V–vi–(iii, V or I)–IV–I` (6, three patterns); IDs are the lowercase degrees joined by hyphens, such as `i-v-vi-iii-iv-i` |

- Never recompute matches or infer song keys in the browser. Take progression membership from each occurrence’s `patternIds`.
- All patterns on one occurrence share an anchor count `N`. Exact occurrences have `N` chords. Passing occurrences retain every chord label and bound (`N` plus the passing count) and list their internal passing chords in sorted `passingChordIndices`, strictly between the first and last chords. Omit them from the `N`-anchor Roman-numeral analysis. Display one decorated analysis per matched pattern in source order.
- Validate before bundling. Reject missing, malformed, empty, fixture or incompatible production data, unexpected fields, duplicate identities, unknown progression, pattern or series references, progressions without patterns, the reserved progression ID `all`, invalid wiki audio links, inconsistent chord or playback bounds and incorrect counts.

## Catalog UI and search

- Keep the site name `Love Live! Chord Progression Explorer` / `ラブライブ！コード進行エクスプローラー`. In `src/i18n.ts`, newlines in the name mark where the Japanese heading may wrap.
- Put the progression switcher above the totals: one button per catalog progression, then All last. Select Royal Road by default. Keep it pinned to the top of the screen once scrolled past, at most two rows on phones, without covering keyboard focus. When the open song is on screen, switching keeps it at the same screen position after the list re-sorts. Localize names in `src/i18n.ts`, falling back to the catalog label.
- The selected progression scopes matching-song and occurrence totals, series and creator charts, song counts, moment sorting and expanded occurrences. Analyzed and catalog totals stay catalog-wide, and All uses the catalog’s own totals. Keep every song listed and searchable, including zero-match songs.
- Under All, tag each occurrence with its progression. Omit the progression when one is selected. Marusa occurrences always name their variant from `variantNames` in `src/i18n.ts`: Just the Two of Us (43651), 43651 (major V), 4365 (minor v), 4365 (major V), Marunouchi (4361) or 436. The producer lists each moment once, under its longest variant, and resolves moments claimed by several progressions to one. Only Canon phrases may contain other progressions.
- Show matching-song, occurrence, analyzed and catalog totals only. Mark unavailable and failed songs in their rows, and keep them searchable and non-playable.
- Keep public progression labels in results. Omit mode suffixes, key-confidence controls, hidden definitions and per-pattern filters. Keep the hero free of progression graphics and pattern labels. Never show source or detector revision hashes.
- Initially show all songs sorted by occurrence count and normalized title. Offer title sorting and artist, series and composer/arranger facets. Pair Japanese and English artist names under one stable identity. Rank artist and creator options by credited-song count, breaking ties by normalized display name and then staff ID for creators. Filter creators by canonical ll-fans staff ID. Keep series options in catalog order.
- Provide an app-wide English/Japanese toggle for interface copy and song, artist and series names. Use producer-supplied names and translations. Never synthesize artist or title translations. Preserve one alias slot per credit. Use the Japanese progression names listed above.
- Support Unicode-aware, case-insensitive substring search across Japanese, English and phonetic titles, artists, series, composers, arrangers and every staff-name alias. Use canonical ll-fans staff names in both languages when translations are unavailable.
- Give each of the three charts an Occurrences/Per song/Songs toggle that changes only that chart and opens on Occurrences. Per song averages occurrences over all analyzed songs, including those without a match. Songs counts matching songs.
- Chart series and composers/arrangers side by side for the selected progression. Show song counts out of analyzed songs. Use the official series colors from the catalog’s `series` list. Count a song once for each series it credits. Choosing a row clears the search, filters the song list to that series or creator and scrolls to the results.
- Rank each chart by its chosen metric, then name and ID, with tied values sharing a rank. Per song, list creators with fewer than five analyzed songs last, without a rank or bar. Identify creators by staff ID, count each once per song even when credited for both roles, and leave out creators without a match. List everyone in a keyboard-scrollable box.
- Chart every progression by release year. Always draw every progression with a fixed color and fade the ones not selected. In the readout, highlight the highest value of the shown year. Leave gaps for years without analyzed songs, and give song counts with their share of the year’s songs. Let pointer, touch and arrow keys choose the year shown in the readout, and keep the table view.
- Use the highlight as a text color only in the title and totals area. Elsewhere keep it to fills, borders and bars, except that the `Genyou Yakou` highlight also colors counts and timestamps. Write interface labels in sentence case, with units after a number in lowercase.
- Stripe and outline each song row with the official color of every series it credits, and always name the series in text too. Strengthen the outline on hover and while open. Keep the interface highlight (`--accent`) lime, including inside the row.
- On phones, show a floating button that returns to the top of the song list once it has scrolled out of view. It must not take focus from a playing moment.
- Keep all charts independent of search and song-list filters. Leave songs without a release date out of the yearly chart.
- Never let the page scroll sideways from 320px up. Wrap controls, titles and credits, and let only the data table scroll inside its own box. Keep the search field at 16px or larger so iOS does not zoom, and put `:hover` fills behind `@media (hover: hover)`. Preserve keyboard access, visible focus, responsive styling and reduced-motion support.

## Playback

- Explain how to play occurrences from a song row. Expand one row at a time with one player. Show timestamped controls with a single plain line of decorated Roman numerals and the raw chord labels. Let long analyses and chord lists wrap, and give occurrences of six or more chords a full row.
- Fetch wiki audio only on expansion with a no-referrer blob request and play it in a native `<audio controls>` element. Revoke the blob URL on collapse. Provide direct-URL and failure fallbacks. Localize all hook-generated errors in the active language.
- Nearly every recording is Ogg Vorbis, which Safari plays from version 18.4. Call `play()` directly in the click handler, because Safari refuses it after an `await`.
- During ordinary playback, highlight each active occurrence and its current chord using the supplied exact segment bounds. During moment playback, highlight only the selected occurrence and its chords. Clear highlights when playback ends or the listener switches modes or moments.
- Seek to the padded start and never pause at the end of a moment. Once it passes its exact end, playback continues as ordinary song playback. Monitor boundaries with animation frames, and with media time updates in background tabs. Ignore stale play promises. Stop current playback on selection changes. Clear selection when the moment control loses focus. Stop moment monitoring when native controls take over.
- Switching progression stops a selected moment that is no longer listed and keeps one that is. Pointer activation of the switcher must not take focus from a moment, which would otherwise hand it to whole-song playback.
- When the first chord of the Royal Road `3:16.4` occurrence in `Genyou Yakou` starts, transition highlights and the open row’s stripe and outline to orange until playback stops, native controls take over or the song detail closes.

## GitHub Pages

- `.github/workflows/deploy-pages.yml` builds and deploys the committed `data/catalog.json` from trusted `main` on pushes and manual dispatch, requiring no producer secrets.
- `.github/workflows/sync-catalog.yml` runs on `repository_dispatch` (`love-live-data-updated`) from the private producer or manual dispatch on `main`. It fetches only `data/analysis/catalog.json` through GitHub’s Contents API into `data/catalog.json`, validates, lints, tests and builds when changed, commits and pushes `data/catalog.json` to `main`, and deploys `dist/` to GitHub Pages.
- Pass the `LOVE_LIVE_DATA_TOKEN` repository secret only to the download step in `sync-catalog.yml`. Limit the token to read-only Contents access on the producer repository.
- Require lint, tests, type-checking, catalog validation and a successful production build. Block commits and deployment on any failure. Only the deploy job receives Pages and OIDC write permissions. Publish only `dist/`. Never write back to the producer repository.

## Verification and handoff

- Run `npm run lint`, `npm run typecheck` and `npm test` before handoff. For build, data or behavior changes, also run `npm run build` with an authorized export and check that only the public site is packaged. If no export is available, report the missing verification.
- Cover development without a catalog, production sample rejection, malformed or incompatible exports, unexpected private fields, playback bounds and aggregate consistency.
- Test multilingual search and sorting, creator aliases and IDs, option ordering, co-credit deduplication, identical creator names with distinct IDs, totals, charts independent of filters, status rendering and the absence of key controls and mode suffixes.
- Test audio loading and cleanup, highlighting, seeking, stopping and failure fallbacks.
- Test progression switching (scoped totals, charts, counts, order, occurrences, tags and localized names), playback reset, and 4- and 8-anchor exact and passing validation with one or several passing chords.
- Check that no ignored or private artifacts are staged. When reporting catalog changes, include unavailable and failed counts. If totals change, report the upstream snapshot, detector revision and matching configuration when available to the maintainer. Keep private provenance out of public outputs.
