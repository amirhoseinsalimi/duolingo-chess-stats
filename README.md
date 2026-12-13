# Chess Statistics for Duolingo

**Independent and free forever.** No subscriptions, ads or paid features.

Do you play more games as Black? When do you win most often? This Chrome extension turns your chess history into a dashboard where you can compare colors, track streaks, and see how you fare against the adaptive bot and other players.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/dark.png">
  <img src="docs/images/overview.png" alt="Overview with a White and Black comparison, daily games and match results">
</picture>

*These beta screenshots predate the rename and use fictional players and sample games.*

<details>
<summary>See the Fun Facts dashboard</summary>

![Fun Facts showing streaks, the adaptive bot rivalry and rating records](docs/images/facts.png)

</details>

## Disclaimer

**Use Chess Statistics for Duolingo at your own risk.** Sync automatically scrolls your signed-in match history and reads the results the site loads. This may violate the [site’s terms](https://www.duolingo.com/terms) and could lead to account restrictions. Review those terms before syncing.

Chess Statistics for Duolingo is independent of Duolingo and has no affiliation, sponsorship or endorsement from it. The site’s name, logos and trademarks belong to their respective owners. Chess Statistics for Duolingo uses its own name and rook icon.

Site changes can interrupt sync. Match times are estimates, and your Elo chart starts with ratings observed during sync.

## Install

The Chrome Web Store listing is planned for version 1.0.0. Until then, follow the developer-mode instructions below.

1. Download the **extension ZIP** from [Releases](https://github.com/amirhoseinsalimi/duolingo-chess-stats/releases). Extract it to a folder you can keep. If a release isn’t available yet, follow the [build guide](docs/TECHNICAL.md#build-and-test).
2. Open `chrome://extensions` in Chrome and turn on **Developer mode**.
3. Choose **Load unpacked** and select the extracted folder containing `manifest.json`.
4. Sign in to [Duolingo](https://www.duolingo.com/) in the same Chrome profile. Open the extension and choose **Full Sync**. Leave the history tab open while it loads.

Choose **Open Chess Statistics for Duolingo** to explore your games. After playing, use **Sync New**. You can find **FAQ** at the bottom of the sidebar and in the extension popup.

## Privacy

Your history stays in your Chrome profile. There’s no project server or telemetry. Sync uses the signed-in Duolingo website. Opponent pictures load from Duolingo’s image hosts by default. Turn off **Show profile pictures** under **Sync & Backup** to use initials.

**Back up before uninstalling.** Removing the extension deletes its local history. Keep exports private because they can identify you and your opponents. See [Privacy and security](SECURITY.md) for details.

## Contribute

Found a bug or have an idea? [Open an issue](https://github.com/amirhoseinsalimi/duolingo-chess-stats/issues) with steps to reproduce it and anonymized examples. For code changes, see the [contributor guide](docs/TECHNICAL.md#build-and-test). Report [security concerns privately](SECURITY.md#reporting-a-concern).

[MIT License](LICENSE)
