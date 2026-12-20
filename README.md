# Love Live Royal Road Explorer

Search Love Live songs in English or Japanese, compare artists, series and composers, and jump to the exact moments where the music follows `IV–V–iii–vi` or `IV–V–III–vi`. The static site uses a precomputed catalog. It fetches audio from the wiki only when you expand a song.

## Local development

Use Node.js 24 with npm. The public `data/catalog.json` export is included in the repository, so anyone can clone, run, test and build Explorer with no credentials or private repository access.

```sh
npm ci
npm run dev
```

Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` to check your changes.

## Refreshing the catalog

An authorized maintainer can refresh `data/catalog.json` from a local checkout of the private data producer outside Explorer. From the Explorer root, set `DATA_ROOT` to that checkout’s absolute path and run the producer’s build profile.

```sh
node "$DATA_ROOT/scripts/consume-explorer.mjs" --target "$PWD" --profile build
npm run build
npm run preview
```

Restart the dev server after updating `data/catalog.json`. Only `data/catalog.json` is tracked in Git; all other files under `data/` remain ignored. The build validates schema version 4.2.0, public fields, recording URLs, playback bounds and totals. Missing or invalid data stops the production build. Corrections and analysis belong upstream.

**All fields in `data/catalog.json` are public.** Keep the producer private and publish only information intended for listeners. Never put access tokens, repository identifiers or other private files in the project or in `VITE_*` variables.

## GitHub Pages

1. In Explorer, open **Settings → Pages** and select **GitHub Actions** as the source.
2. Under **Settings → Environments**, create an environment named `catalog`. Restrict deployment branches to the `main` branch. Protect changes to that branch and its workflows.
3. Add the two **environment secrets** below. Keep the token scoped to the private data repository, with only **Contents** read access and the automatic metadata permission. Rotate it before expiry.
4. In the private data repository, ensure `CONSUMER_DISPATCH_TOKEN` has **Contents: Read and write** access on Explorer so completed data updates dispatch `love-live-data-updated` directly.

| Secret | Value |
| --- | --- |
| `CATALOG_REPOSITORY` | Private repository in `owner/repository` form, without a URL or `.git` suffix |
| `CATALOG_READ_TOKEN` | [Fine-grained personal access token](https://docs.github.com/en/rest/repos/contents#get-repository-content) limited to that repository |

- [Deploy to GitHub Pages](.github/workflows/deploy-pages.yml) runs on pushes to `main` and manual dispatch. It builds directly from the committed `data/catalog.json` without needing any producer secrets, then deploys `dist/` to the `github-pages` environment.
- [Sync catalog data](.github/workflows/sync-catalog.yml) runs when the private producer dispatches `love-live-data-updated` after a data update (or via manual dispatch on `main`). It downloads only `data/catalog.json` from the producer using the `catalog` environment secrets. If `data/catalog.json` changed, it runs lint, tests and the production build, commits and pushes the updated `data/catalog.json` to `main`, and deploys `dist/` to GitHub Pages. A failed download, check or build leaves `main` and the live site unchanged.

## Attribution

[ll-fans](https://ll-fans.jp/) supplies song, artist, series and staff metadata. Names and recording URLs come from [Love Live! Wiki](https://love-live.fandom.com/wiki/Love_Live!_Wiki), whose text is available under [CC BY-SA](https://www.fandom.com/licensing). Automated chord analysis uses the MIT-licensed [large-vocabulary chord recognizer](https://github.com/Hoo-Knows/large-vocabulary-chord-recognition). Results may contain errors. Recordings remain on the wiki.
