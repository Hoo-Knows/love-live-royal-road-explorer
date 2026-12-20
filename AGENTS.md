# Love Live Royal Road Explorer

This file is the repository’s product contract and working guide. Read it before making changes. Update it when product scope, data contracts, dependencies, playback or deployment change.

## Repository boundaries

- Keep Explorer a static Vite/React/TypeScript listening atlas with relative assets. Put frontend code in `src/`, build tooling in `scripts/` and tests in `tests/`.
- The private data producer owns collection, metadata corrections, recording selection, detector revisions, provenance, matching, analysis and validation against raw timelines. Make changes to those processes upstream. Never add scraping, recognition, a runtime backend or an audio mirror here.
- Preserve UTF-8 text, including Japanese names and interface copy, attribution, playback behavior and unrelated user changes. Avoid destructive resets and broad deletes.
- Credit [ll-fans](https://ll-fans.jp/) for metadata, [Love Live! Wiki](https://love-live.fandom.com/wiki/Love_Live!_Wiki) for names and recording links, and the MIT-licensed [large-vocabulary chord recognizer](https://github.com/Hoo-Knows/large-vocabulary-chord-recognition) for detection. Keep the automated-analysis disclaimer. Recordings remain hosted by the wiki.

## Development and catalog imports

Use Node 24 and install locked packages with `npm ci`. Start local development with `npm run dev` and build with `npm run build`. The committed public `data/catalog.json` export lets anyone clone, run, test and build Explorer without access to the private producer. If `data/catalog.json` is absent in an isolated checkout or test, `npm run dev` falls back to the labeled sample shared with the tests while `npm run build` refuses to publish it.

To refresh `data/catalog.json` locally from an authorized checkout of the producer outside Explorer, set `DATA_ROOT` to its absolute path and run the build profile from the Explorer root.

```sh
node "$DATA_ROOT/scripts/consume-explorer.mjs" --target "$PWD" --profile build
npm run build
```

Restart the dev server after importing. Consume only the producer’s committed UTF-8 `data/catalog.json` export. Keep all other `data/*` files ignored. Fix generated data at its source and reimport it. Never hand-edit the export, bypass validation or publish the sample.

**Every field in `data/catalog.json` is public.** Keep the producer identifier, credentials, cookies, private files, raw timelines, reports, recordings and caches out of Git. Never expose secrets or private repository details to Vite, the browser, workflow logs, commit messages or artifacts.

## Catalog contract

- Use schema `4.2.0` and the public types in `src/types.ts`. Preserve creator IDs and aliases, ordered artist and series credits, searchable titles, recording statuses, metrics and occurrence IDs. Keep every song represented as analyzed, unavailable or failed.
- Show the structural progressions `IV–V–iii–vi` (`iv-v-iii-vi`) and `IV–V–III–vi` (`iv-v-iii-substitution-vi`). Never recompute matches or infer song keys in the browser.
- Exact occurrences have four chords. Passing occurrences retain all five chord labels and bounds and identify one internal passing chord. Omit it from the four-anchor Roman-numeral analysis. Display one decorated analysis per matched pattern in source order.
- Validate before bundling. Reject missing, malformed, empty, fixture or incompatible production data, unexpected fields, duplicate identities, invalid wiki audio links, inconsistent chord or playback bounds and incorrect counts.

## Catalog UI and search

- Show matching-song, analyzed, catalog, occurrence, unavailable and failed totals directly from the catalog. Keep unavailable and failed songs searchable and non-playable.
- Keep public progression labels in results. Omit mode suffixes, key-confidence controls, hidden definitions and pattern filters. Keep the hero free of progression graphics and pattern labels. Never show source or detector revision hashes.
- Initially show all songs sorted by occurrence count and normalized title. Offer title sorting and artist, series and composer/arranger facets. Pair Japanese and English artist names under one stable identity. Rank artist and creator options by credited-song count, breaking ties by normalized display name and then staff ID for creators. Filter creators by canonical ll-fans staff ID. Keep series options in catalog order.
- Provide an app-wide English/Japanese toggle for interface copy and song, artist and series names. Use producer-supplied names and translations. Never synthesize artist or title translations. Preserve one alias slot per credit. Use `王道進行` for the Royal Road progression.
- Support Unicode-aware, case-insensitive substring search across Japanese, English and phonetic titles, artists, series, composers, arrangers and every staff-name alias. Use canonical ll-fans staff names in both languages when translations are unavailable.
- Show side-by-side leaderboard charts for matching songs and occurrences with a shared Artists, Series or Composer/Arranger toggle. Rank the full catalog independently of song-list filters. Credit every listed name with one matching song and its full occurrence count. Count each creator once per song even when credited for both roles.
- Keep the full rankings keyboard-scrollable. Preserve keyboard access, visible focus, responsive styling and reduced-motion support.

## Playback

- Explain how to play occurrences from a song row. Expand one row at a time with one player. Show timestamped controls with a single plain line of decorated Roman numerals and the raw chord labels.
- Fetch wiki audio only on expansion with a no-referrer blob request. Revoke the blob URL on collapse. Provide direct-URL and failure fallbacks. Localize all hook-generated errors in the active language.
- During ordinary playback, highlight each active occurrence and its current chord using the supplied exact segment bounds. During moment playback, highlight only the selected occurrence and its chords. Clear highlights when playback ends or the listener switches modes or moments.
- Seek to the padded start and pause at the padded end. Monitor boundaries with animation frames and media/timer fallbacks for background tabs. Ignore stale play promises. Stop current playback on selection changes. Clear selection when the moment control loses focus. Stop automatic end monitoring when native controls take over.
- When the first chord of the `3:16.4` occurrence in `Genyou Yakou` starts, transition highlights to orange until playback stops, native controls take over or the song detail closes.

## GitHub Pages

- `.github/workflows/deploy-pages.yml` builds and deploys the committed `data/catalog.json` from trusted `main` on pushes and manual dispatch, requiring no producer secrets.
- `.github/workflows/sync-catalog.yml` runs on `repository_dispatch` (`love-live-data-updated`) from the private producer or manual dispatch on `main`. It fetches only `data/catalog.json` through GitHub’s Contents API, validates, lints, tests and builds when changed, commits and pushes `data/catalog.json` to `main`, and deploys `dist/` to GitHub Pages.
- Restrict the `catalog` environment to `main`. Pass `CATALOG_REPOSITORY` and `CATALOG_READ_TOKEN` only to the download step in `sync-catalog.yml`. Limit the token to read-only Contents access on the producer repository.
- Require lint, tests, type-checking, catalog validation and a successful production build. Block commits and deployment on any failure. Only the deploy job receives Pages and OIDC write permissions. Publish only `dist/`. Never write back to the producer repository.

## Verification and handoff

- Run `npm run lint`, `npm run typecheck` and `npm test` before handoff. For build, data or behavior changes, also run `npm run build` with an authorized export and check that only the public site is packaged. If no export is available, report the missing verification.
- Cover development without a catalog, production sample rejection, malformed or incompatible exports, unexpected private fields, playback bounds and aggregate consistency.
- Test multilingual search and sorting, creator aliases and IDs, option ordering, co-credit deduplication, identical creator names with distinct IDs, totals, rankings independent of filters, status rendering and the absence of key controls and mode suffixes.
- Test audio loading and cleanup, highlighting, seeking, stopping and failure fallbacks.
- Check that no ignored or private artifacts are staged. When reporting catalog changes, include unavailable and failed counts. If totals change, report the upstream snapshot, detector revision and matching configuration when available to the maintainer. Keep private provenance out of public outputs.
