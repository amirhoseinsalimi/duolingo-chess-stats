# Security and privacy

Chess Statistics for Duolingo is an independent browser extension and will always be free. [Review the sync risks](README.md#disclaimer) before use. There is no project server, sign-in form, analytics SDK, advertising or remote error reporting. Anyone using the same browser profile can open the saved history. Use a separate profile on a shared device.

## What happens during sync

The browser grants host access to `https://www.duolingo.com/*`. This is broader than the two content script matches. Host access lets the worker find, reuse and monitor the history tab. The only other requested permission is `storage`, used for session progress and the local slow sync preference. Firefox also discloses website content for picture requests. The extension requests neither cookie access nor access to arbitrary sites.

Both scripts run at document start on `/chess-matches` and its subpaths. The page observer temporarily wraps fetch and XMLHttpRequest. It checks matching Duolingo GET responses for profiles and match history. The browser may process a full JSON response in memory before extracting the allowed fields. It does not read passwords, cookie values or authorization headers. The observer temporarily buffers up to 30 projected events during startup. The ordinary visit path clears this buffer and removes the hooks when the worker declines the handshake, with a 15-second fallback.

When you start sync, the isolated script reads match rows, watches for sign-in and challenge screens, and scrolls the history panel. The page loads additional data through Duolingo's own requests. Duolingo can see these visits. Sync may be limited or interrupted. Stop preserves completed batches. The extension does not submit moves or modify your account.

## Data inventory

| Local data | Purpose | Lifetime |
| --- | --- | --- |
| Account ID and username | Separate histories and label the active account | Saved in this browser profile |
| Match IDs, result, color, opponent ID, name, type and rating when available | Deduplication, opponent comparisons, search and streaks | Saved with each game |
| Match time, precision, source, capture time, sync checkpoints and observed Elo | Charts, date estimates and incremental sync | Saved in the local database |
| Theme, selected account, filters, grouping, return preference and reminder times | Restore dashboard settings | Saved locally, excluding typed search text |
| Current run, tab and document identifiers, seen IDs and progress | Resume worker state and reject mismatched messages | browser session storage, with seen IDs cleared at the end |
| Opponent searches | Filter displayed games | Dashboard memory |
| Exports | User-requested backup or analysis | Files remain until you delete them |

Sync saves validated opponent picture URLs locally. By default, visible games against human opponents load pictures from `d35aaqx5ub95lt.cloudfront.net` or `d3gq3s1iyyx31w.cloudfront.net`. Image requests omit the referring page. The image host can see the requested URL, IP address and normal browser request metadata. Turn off **Show profile pictures** in **Settings** to stop dashboard picture requests and display initials. This setting does not delete saved URLs or affect Duolingo’s website. Full JSON backups include picture URLs, not image files. Restore accepts only validated links to the two hosts above. Filtered exports omit picture URLs. Typed searches are excluded from exports and discarded from imports.

Imported records can include optional game metadata and review links. The extension does not encrypt local records, JSON or CSV. A full backup contains all saved accounts. Match IDs can themselves contain player IDs.

**Deletion.** Remove the extension from your browser to delete its local database and settings. Signing out or disabling the extension leaves history in place. Delete downloaded backups and other copies separately. Removal has no effect on Duolingo's own records.

## Verify the build

1. Review [the manifest](apps/extension/manifest.json), [response projection](apps/extension/src/content/network.ts), [worker checks](apps/extension/src/background/worker.ts) and [repository](packages/browser/src/repository.ts). The unpacked Chrome manifest key is public. Firefox and Edge builds omit it. A matching extension ID alone does not establish authorship.
2. Follow the [build and audit instructions](docs/TECHNICAL.md). Compare extracted release files with your local build. Use a clean browser profile for testing.
3. Open DevTools on the dashboard and reload with Network recording. With pictures off, expect only packaged assets. With pictures on, inspect the allowed image requests too. Check the separate Duolingo page independently. Expect site traffic there.
4. Inspect IndexedDB under Application. Avoid sharing screenshots showing identifiers. Verify a backup locally with synthetic records before relying on it.

The page and its scripts are outside the extension's trust boundary. Page messages and imported records can be inaccurate. Validation cannot authenticate a game. Security checks reduce risk and do not provide an independent audit or a guarantee. For background on the permission model, see [Chrome's extension security guidance](https://developer.chrome.com/docs/extensions/develop/security-privacy/stay-secure) and [storage reference](https://developer.chrome.com/docs/extensions/reference/api/storage).

## Reporting a concern

Use **Security → Report a vulnerability** on GitHub if available. If unavailable, request a private contact channel in a public issue without disclosing sensitive details. Include the extension version, browser name and version, expected behavior and minimal synthetic reproduction. Never attach real backups, HAR files, account identifiers, cookies or tokens.
