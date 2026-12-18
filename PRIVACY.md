# Privacy Policy

**Chess Statistics for Duolingo** is an independent browser extension. It is free, with no ads, analytics, project server, or remote error reporting.

## Information the extension handles

When you start a sync, the extension reads chess match history and the account identity shown by the signed-in chess history page. Depending on information available from the site, this can include account ID and username, match IDs, results, piece color, opponent names and IDs, opponent type, ratings, match times, and profile picture URLs.

The extension also stores sync progress, dashboard preferences, filters, and backup reminders. Typed searches remain in dashboard memory and are not saved. Sync progress stays in browser session storage. The list of scanned game IDs is cleared when sync ends.

## Where information is stored

Match history, account information, preferences, and validated opponent picture URLs are stored locally in the extension’s browser profile. Chrome, Firefox and Edge keep separate local databases. To move games, export a backup and import it into the other browser. The developer does not receive this information. The extension has no project backend and does not transmit match history to the developer or other analytics services.

Full JSON backups include links to opponent pictures, without the images themselves. Restoring a backup keeps valid links. If pictures are enabled, your browser may request those images when you view the games. Filtered JSON and CSV exports omit picture links. These files are unencrypted and can contain information about you and your opponents. Keep them private and delete them when no longer needed.

## Information shared with third parties

Sync uses the chess website while you are signed in. The website receives the page requests made by your browser and controls what data the page loads. The extension does not read password values, cookie values, or authorization headers, and does not submit chess moves or change account settings.

If profile pictures are enabled, the dashboard loads visible opponent images from `d35aaqx5ub95lt.cloudfront.net` or `d3gq3s1iyyx31w.cloudfront.net`. Those hosts receive normal image-request information, including your IP address and the requested image URL. Turn off **Show profile pictures** under **Settings** to stop these dashboard image requests.

## Retention and deletion

Locally stored records remain in your browser profile until you remove the extension or clear its data. Signing out of the chess website or disabling the extension does not delete saved history. Exported files remain until you delete them. Uninstalling the extension removes its local database and settings but does not affect records held by the chess website.

## Security and shared devices

The extension does not encrypt local records, exports, or backups. Anyone with access to your browser profile may be able to view saved history. Use a separate browser profile on shared devices.

## Changes and contact

This policy may be updated when the extension’s data handling changes. For questions or security concerns, use the project’s [GitHub Issues](https://github.com/amirhoseinsalimi/duolingo-chess-stats/issues). Do not post personal match data or backup files in an issue.

Last updated: December 18, 2026
