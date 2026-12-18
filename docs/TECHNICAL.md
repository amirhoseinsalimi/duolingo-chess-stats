# Technical guide

## One-minute pre-load audit

1. Open `apps/extension/dist/manifest.json`. Check MV3, only `storage`, and only `https://www.duolingo.com/*` for host access. The two content scripts run on the exact chess history path and its subpaths. Reject extra access, external messaging, remote scripts or an unexpected key.
2. Check the URL inventory below. For a raw review, run `grep -rnE 'https?://' apps/extension/dist/`. Minified lines can be long. This shorter listing groups the domains.

   ```sh
   grep -rhE 'https?://' apps/extension/dist/ | grep -oE 'https?://[[:alnum:]_.:-]+' | sort | uniq -c
   ```

3. Confirm the build and test commands below passed on the same sources. For the unpacked Chrome build only, verify the ID is `kbkcjjackbeopmhlaiemgfdeejkebknk`. The pinned public key gives the unpacked extension a stable origin across rebuilds. The ID alone cannot authenticate a build.

### URL inventory

- Navigation and capture use `www.duolingo.com`. Profile pictures may load from `d35aaqx5ub95lt.cloudfront.net` and `d3gq3s1iyyx31w.cloudfront.net`. No additional host permissions are required.
- React includes `react.dev` diagnostic references and `www.w3.org` namespace identifiers. Zod includes `json-schema.org` identifiers and an IPv6 URL parsing template. The Nunito license mentions `github.com` and `scripts.sil.org`. These strings generate no requests by themselves.
- `tests/security/bundle.test.ts` checks literal URLs by file. Review new references before changing the list. A literal scan cannot reveal all constructed URLs. Check the extension page CSP and browser network tests too.

## Data flow and trust boundaries

- `apps/extension` builds the MV3 worker, popup, observer and relay. The popup, keyboard command and omnibox share one dashboard launcher. The worker serializes commands and saves transient state in browser session storage.
- A user starts sync. The browser opens or reloads the history tab. The main-world observer reads responses to Duolingo's own fetch and XHR calls for match history and profile data. The isolated relay checks page events, inspects visible rows and scrolls the history panel in paced steps. When Duolingo reports more pages but a hidden tab stops changing at the bottom, the worker moves that tab once into an unfocused window so background throttling does not stall the import. The worker requires pagination evidence before declaring completion. A user can also open the running history tab in a separate window manually, without starting another sync. The site controls pagination and authentication. The extension does not read cookies or issue its own authenticated requests.
- Treat page data as untrusted. A script on the page could imitate a page event. Validation limits accepted fields and checks account consistency. It cannot prove a game happened. DOM fallback needs a stable identity. Rows without enough information cannot safely be deduplicated.
- `packages/shared` contains Zod contracts, text and URL checks, normalization, filters, analytics, backup validation and ports. Plausible Unix seconds in recognized IDs give estimated dates. The exact event represented is unknown. The repository applies the same inference to older undated Oscar records on read and export without rewriting the original records.
- `packages/browser` implements messaging and IndexedDB access. In `duo-chess-local-db`, account and match IDs identify games. Account and observation time identify Elo samples. Each saved batch survives a stopped sync. JSON imports are limited to 50 MB and 50,000 games. Replace affects accounts included in the backup.
- `apps/app` renders the dashboard with React and SVG from local records. The extension page policy blocks network connections and plugins, restricts scripts, styles and fonts to packaged assets, and limits images to the extension and the two image hosts. Never commit live captures, exports, keys or profile data. Use synthetic fixtures only.

## Desktop browser builds

One build produces the Chrome development directory at `apps/extension/dist`, the Edge directory at `dist/edge` and the Firefox directory at `dist/firefox`. All three share the same executable files, database schema, JSON v1 codec and CSV writer. The packaged Chrome and Edge manifests omit the development key. Firefox uses a module background script and a stable Gecko ID. It uses the promise-based `browser` namespace. When Firefox omits the native document ID, the isolated relay generates a separate per-document ID. The worker still checks the extension, top frame, history URL, tab and sync run.

Each installation has its own IndexedDB database. A full export transfers all accounts, games, rating snapshots and saved account preferences. Browser-local options such as slow sync and whether to display pictures stay with the installation. The app never copies sign-in sessions. Filtered JSON is a single-account subset. Merge it to avoid replacing a larger history with a subset.

## Storage upgrades

Opening 0.2.x upgrades IndexedDB from version 1 to 2. Version 0.2.0 removed saved picture URLs. Version 0.2.1 preserves validated URLs on direct upgrades and clears saved search strings. Full backups preserve validated picture URLs. Run Full Sync to refill missing pictures after restoring an older backup without links. The JSON backup format stays at version 1. Older builds cannot open a newer database. Export before updating and use a separate test profile for older versions.

## Build and test

Use Node.js 22 or later with pnpm 12.8.1. From the repository root run

```sh
pnpm install --frozen-lockfile
pnpm typecheck && pnpm lint && pnpm build && pnpm test
pnpm test:dashboard && pnpm test:chromium
```

Build before testing because the security suite inspects the generated files. The build recreates `apps/extension/dist/` and uses relative asset paths and stable filenames. Keep the workspace package and manifest versions in sync. The offline tests use synthetic histories, fake IndexedDB, MSW and browser request interception. The browser suites require a Playwright-compatible Chromium with unpacked extension support. Set `CHROMIUM_PATH` to its executable if the Playwright cache is empty. The dashboard suite includes axe checks and reports five navigation-to-render timings plus five filter changes with 5,000 synthetic games. On Linux, run `DCS_HEADED=1 xvfb-run -a pnpm test:chromium` to exercise background sync with a window and normal browser throttling.

Run `pnpm test:firefox` to test Firefox sync with synthetic history. Run `EDGE_PATH=/path/to/msedge CHROME_PATH=/path/to/google-chrome pnpm test:transfers` to move files through all three browsers. Omit `CHROME_PATH` to use Playwright Chromium. Set `FIREFOX_PATH` if Firefox is outside PATH. These tests use disposable profiles. For extension page automation the Firefox test process enables WebDriver system access and the Chrome test process enables extension debugging. Keep those options out of personal profiles. The Firefox test feeds the exported bytes to the file input as a File because WebDriver's file picker API does not support extension pages.

For a live smoke test, open the popup twice and check that one dashboard remains. Test both launchers from a second tab. Run Full Sync with history visible, compare totals and outcomes against the site, then reload the dashboard. Verify the totals persist without a history request. Run Sync New and check that known games are skipped. Inspect both themes, chart summaries, streaks and a page of games.

## Troubleshooting

- **Updates** — Export JSON first. Rebuild, use Reload for this extension in `chrome://extensions`, then reopen the dashboard. Removing the extension can erase local history.
- **No keyboard binding** — Chrome can leave the suggested binding blank. Assign Open Chess Statistics for Duolingo at `chrome://extensions/shortcuts` or use the popup. For the address bar, type `dchess`, press Tab, type `open` and press Enter.
- **Sync paused or stopped** — The extension opens a stalled background history tab in an unfocused window once. If it still stops, use the separate window action in the progress banner or bring the history tab into view. Check the signed-in account and chess enrollment. For 401 or 403, restore normal site access. For 429, wait before trying again. There is no automatic retry. A changed page or unrecognized response may require updating the capture code.
- **Unexpected totals** — Check the selected account and clear filters. Run Full Sync for missing older history. Estimated dates can move across day boundaries in different time zones. Elo charts need observations from more than one sync to show change.

## Contributing

Use synthetic data for every test and screenshot. Run the checks above and explain any permission or data changes in your pull request. Use Conventional Commits. The [release guide](RELEASE.md) covers packaging. The build includes the Nunito font license and third-party notices.

To refresh the README images, run `DCS_SHOTS=/tmp/dcs-shots pnpm test:dashboard` after creating the temporary directory. Review `overview.png`, `facts.png` and `dark.png` before copying them into `docs/images`.
