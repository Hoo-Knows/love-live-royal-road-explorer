# Love Live Chord Progression Explorer

Search Love Live songs in English or Japanese, compare series and release years, and jump to the exact moments where the music follows a familiar chord progression. The static site uses a precomputed catalog. It fetches audio from the wiki only when you expand a song.

## Progressions

| Progression | Patterns |
| --- | --- |
| Royal Road (王道進行) | `IV–V–iii–vi`, `IV–V–III–vi` |
| Marusa (丸サ進行) | `IV–III–vi–v–I` (Just the Two of Us, 43651), `IV–III–vi–v` (4365), the same two with a major or dominant `V`, `IV–III–vi–I` (Marunouchi, 4361), `IV–III–vi` (436) |
| Komuro (小室進行) | `vi–IV–V–I` |
| 4561 / Hopscotch (4561進行) | `IV–V–vi–I` |
| Canon (カノン進行) | `I–V–vi–(iii, V or I)–IV–(I or iii)–(IV or ii)–V`, or its first six chords `I–V–vi–(iii, V or I)–IV–I` |

A pattern has three, four, five, six or eight anchor chords, and a match may include short passing chords between them. The switcher above the totals opens on Royal Road, ends with All progressions and stays pinned while you scroll. Choosing a progression updates the match totals, series and creator charts, song counts, sort order and listed moments. Under All, each moment is tagged with its progression. Marusa moments also name their variant. The producer lists each moment once under its longest matching variant and resolves moments claimed by multiple progressions to one progression. Canon phrases may contain other progressions.

## Charts

One chart ranks each series and another every composer and arranger, for the selected progression. Click a name to jump to its songs. A third chart follows every progression by release year. Each chart has its own toggle between occurrences, average occurrences per analyzed song, and matching songs. Creators with fewer than five analyzed songs are listed last in the per-song view, without a rank. Hover, drag or use the arrow keys to read a year, or open the table below it.

## Listening

Expanding a song downloads its recording from the wiki. Choosing a moment starts playback 0.3 seconds before it, highlights the current chord and keeps playing after it ends. The audio controls play the whole song and highlight every moment as it passes. Most recordings are Ogg Vorbis, which needs Safari 18.4 or newer on Apple devices.

## Local development

Use Node.js 24 with npm. The public `data/catalog.json` export is included in the repository, so anyone can clone, run, test and build Explorer with no credentials or private repository access.

```sh
npm ci
npm run dev
```

Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` to check your changes.

## Refreshing the catalog

An authorized maintainer can refresh `data/catalog.json` from a local checkout of the private data producer outside Explorer. From the Explorer root, set `DATA_ROOT` to that checkout’s absolute path and run Explorer’s catalog importer, which validates and copies `$DATA_ROOT/data/analysis/catalog.json` into `data/catalog.json`.

```sh
npm run import:catalog -- --source "$DATA_ROOT"
npm run build
npm run preview
```

Restart the dev server after updating `data/catalog.json`. Only `data/catalog.json` is tracked in Git; all other files under `data/` remain ignored. The importer and build validate schema version 6.1.0, progression and pattern references, chord counts, public fields, recording URLs, playback bounds and totals. Missing or invalid data stops the import or production build. Corrections and analysis belong upstream.

**All fields in `data/catalog.json` are public.** Keep the producer private and publish only information intended for listeners. Never put access tokens, repository identifiers or other private files in the project or in `VITE_*` variables.

## GitHub Pages

1. In Explorer, open **Settings → Pages** and select **GitHub Actions** as the source.
2. Under **Settings → Secrets and variables → Actions**, add the `LOVE_LIVE_DATA_TOKEN` repository secret: a [fine-grained personal access token](https://docs.github.com/en/rest/repos/contents#get-repository-content) with read-only **Contents** access on the private data repository. Rotate it before expiry.
3. In the private data repository, ensure `CONSUMER_DISPATCH_TOKEN` has **Contents: Read and write** access on Explorer so completed data updates dispatch `love-live-data-updated` directly.

- [Deploy to GitHub Pages](.github/workflows/deploy-pages.yml) runs on pushes to `main` and manual dispatch. It builds directly from the committed `data/catalog.json` without needing any producer secrets, then deploys `dist/` to the `github-pages` environment.
- [Sync catalog data](.github/workflows/sync-catalog.yml) runs when the private producer dispatches `love-live-data-updated` after a data update (or via manual dispatch on `main`). It downloads only `data/analysis/catalog.json` from the producer into `data/catalog.json` using `LOVE_LIVE_DATA_TOKEN`. If `data/catalog.json` changed, it runs lint, tests and the production build, commits and pushes the updated `data/catalog.json` to `main`, and deploys `dist/` to GitHub Pages. A failed download, check or build leaves `main` and the live site unchanged.

## Attribution

[ll-fans](https://ll-fans.jp/) supplies song, artist, series and staff metadata. Names and recording URLs come from [Love Live! Wiki](https://love-live.fandom.com/wiki/Love_Live!_Wiki), whose text is available under [CC BY-SA](https://www.fandom.com/licensing). Automated chord analysis uses the MIT-licensed [large-vocabulary chord recognizer](https://github.com/Hoo-Knows/large-vocabulary-chord-recognition). Results may contain errors. Recordings remain on the wiki.
