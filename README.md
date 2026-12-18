# Chess Statistics for Duolingo

**Independent and free forever.** No subscriptions, ads or paid features.

Do you play more games as Black? When do you win most often? This Chrome extension turns your chess history into a dashboard where you can compare colors, track streaks, and see how you fare against the adaptive bot and other players.

![Overview showing match totals, rating, piece color, monthly games and match results in dark mode](docs/images/overview.png)

![Fun Facts showing streaks, better color, adaptive bot rivalry and frequent rivals in dark mode](docs/images/facts.png)

*Screenshots show your local statistics. Names and match details may identify players, so use synthetic data when sharing screenshots.*

> [!WARNING]
> **Use Chess Statistics for Duolingo at your own risk.** Sync automatically scrolls your signed-in match history and reads the results the site loads. This may violate the [site’s terms](https://www.duolingo.com/terms) and could lead to account restrictions. Review those terms before syncing.
>
> Chess Statistics for Duolingo is independent of Duolingo and has no affiliation, sponsorship or endorsement from it. The site’s name, logos and trademarks belong to their respective owners. Chess Statistics for Duolingo uses its own name and rook icon.
>
> Site changes can interrupt sync. Match times are estimates, and your Elo chart starts with ratings observed during sync.

## Install

### Chrome Web Store (recommended)

Install once and Chrome **updates the extension automatically**. You’ll get new features and fixes without having to download or install each release yourself.

1. Open [Chess Statistics for Duolingo in the Chrome Web Store](https://chromewebstore.google.com/detail/chess-statistics-for-duol/cbngfoijldpimjigffioadeojhiodoac).
2. Select **Add to Chrome**, review the permissions, and select **Add extension**.

### GitHub Releases

1. Open [GitHub Releases](https://github.com/amirhoseinsalimi/duolingo-chess-stats/releases) and download the extension ZIP under **Assets** (for example, `duolingo-chess-stats-1.5.1.zip`). Skip the source code archives. Extract the ZIP to a folder you can keep.
2. In Chrome, open `chrome://extensions` and enable **Developer mode**.
3. Choose **Load unpacked** and select the extracted folder containing `manifest.json`.

### Build it yourself

1. Clone or download this repository and install [Node.js 22+](https://nodejs.org/) and [pnpm 12.8.1](https://pnpm.io/installation).
2. From the repository root, run `pnpm install --frozen-lockfile`, then `pnpm build`.
3. In Chrome, open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select `apps/extension/dist`.

## First sync

Sign in to [Duolingo](https://www.duolingo.com/) in the same Chrome profile. Open the extension and choose **Full Sync**. Leave the history tab open while it loads.

Choose **Open Chess Statistics for Duolingo** to explore your games. After playing, use **Sync New**. You can find **FAQ** at the bottom of the sidebar and in the extension popup.

**Slow sync** is on by default. It pauses scrolling for five seconds every five pages when more history remains. Turn it off under **Settings → Sync speed** to use the usual scrolling pace. Changing the pace does not remove the risks described above.

## Privacy

Your history stays in your Chrome profile. There’s no project server or telemetry. Sync uses the signed-in Duolingo website. Opponent pictures load from Duolingo’s image hosts by default. Turn off **Show profile pictures** under **Settings** to use initials.

**Back up before uninstalling.** Removing the extension deletes its local history. Keep exports private because they can identify you and your opponents. See [Privacy and security](SECURITY.md) for details.

## Contribute

Found a bug or have an idea? [Open an issue](https://github.com/amirhoseinsalimi/duolingo-chess-stats/issues) with steps to reproduce it and anonymized examples. For code changes, see the [contributor guide](docs/TECHNICAL.md#build-and-test). Report [security concerns privately](SECURITY.md#reporting-a-concern).

[MIT License](LICENSE)
