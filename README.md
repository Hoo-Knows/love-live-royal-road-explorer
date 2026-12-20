# Love Live Royal Road Explorer

Search Love Live songs in English or Japanese, compare artists, series and composers, and jump to the exact moments where the music follows `IV–V–iii–vi` or `IV–V–III–vi`. The static site uses a precomputed catalog. It fetches audio from the wiki only when you expand a song.

## Local development

Use Node.js 24 with npm. A fresh checkout runs with a small labeled sample catalog. No credentials are needed for development or tests.

```sh
npm ci
npm run dev
```

Run `npm run lint`, `npm run typecheck` and `npm test` to check your changes.

## Production catalog

An authorized maintainer can import the single public export from an existing private checkout outside Explorer. From the Explorer root, set `DATA_ROOT` to that checkout’s absolute path and run the producer’s build profile.

```sh
node "$DATA_ROOT/scripts/consume-explorer.mjs" --target "$PWD" --profile build
npm run build
npm run preview
```

The imported `data/catalog.json` is ignored by Git. Restart the dev server after importing it. The build validates schema version 4.2.0, public fields, recording URLs, playback bounds and totals. Missing or invalid data stops the production build. Corrections and analysis belong upstream.

**All catalog fields bundled into the site are public.** Keep the producer private and publish only information intended for listeners. Never put access tokens, repository identifiers or other private files in the project or in `VITE_*` variables.

## GitHub Pages

1. In Explorer, open **Settings → Pages** and select **GitHub Actions** as the source.
2. Under **Settings → Environments**, create an environment named `catalog`. Restrict deployment branches to the `main` branch. Protect changes to that branch and its workflows.
3. Add the two **environment secrets** below. Keep the token scoped to the private data repository, with only **Contents** read access and the automatic metadata permission. Rotate it before expiry.
4. Run **Actions → Deploy to GitHub Pages → Run workflow** on `main` for the initial deployment.

| Secret | Value |
| --- | --- |
| `CATALOG_REPOSITORY` | Private repository in `owner/repository` form, without a URL or `.git` suffix |
| `CATALOG_READ_TOKEN` | [Fine-grained personal access token](https://docs.github.com/en/rest/repos/contents#get-repository-content) limited to that repository |

The [workflow](.github/workflows/deploy-pages.yml) runs on pushes to `main`, manual dispatch on `main` and Mondays at 08:17 and 18:17 UTC. It downloads only `data/catalog.json` from the producer’s `main` branch. Only that step receives the two secrets. After checks pass, a separate job deploys the contents of `dist/` to the `github-pages` environment using GitHub’s built-in permissions.

The two schedules are independent of the producer. The evening run picks up updates published after the morning build. If the producer publishes after both runs, manually deploy again. A failed download or build leaves the previous site in place. For a 404, verify the repository name, token access and catalog path without printing the secrets.

## Attribution

[ll-fans](https://ll-fans.jp/) supplies song, artist, series and staff metadata. Names and recording URLs come from [Love Live! Wiki](https://love-live.fandom.com/wiki/Love_Live!_Wiki), whose text is available under [CC BY-SA](https://www.fandom.com/licensing). Automated chord analysis uses the MIT-licensed [large-vocabulary chord recognizer](https://github.com/Hoo-Knows/large-vocabulary-chord-recognition). Results may contain errors. Recordings remain on the wiki.
