# Duolingo Chess Stats

Do you play more games as Black? When do you win most often? This Chrome extension turns your Duolingo chess history into a dashboard where you can compare colors, track streaks, and see how you fare against Oscar and other players.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/dark.png">
  <img src="docs/images/overview.png" alt="Overview with a White and Black comparison, daily games and match results">
</picture>

*Screenshots use fictional players and sample games.*

<details>
<summary>See the Fun Facts dashboard</summary>

![Fun Facts showing streaks, the Oscar rivalry and rating records](docs/images/facts.png)

</details>

## Install

1. Download the **extension ZIP** from [Releases](https://github.com/amirhoseinsalimi/duolingo-chess-stats/releases). Extract it to a folder you can keep. If a release isn’t available yet, follow the [build guide](docs/TECHNICAL.md#build-and-test).
2. Open `chrome://extensions` in Chrome and turn on **Developer mode**.
3. Choose **Load unpacked** and select the extracted folder containing `manifest.json`.
4. Sign in to [Duolingo](https://www.duolingo.com/) in the same Chrome profile. Open the extension and choose **Full Sync**. Leave the history tab open while it loads.

Choose **Open Chess Stats** to explore your games. After playing, use **Sync New**. You can find **FAQ** at the bottom of the sidebar and in the extension popup.

## Privacy

Your history stays in your Chrome profile. There’s no project server or telemetry. Sync uses the signed-in Duolingo website. Opponent pictures load from Duolingo’s image hosts by default. Turn off **Show profile pictures** under **Sync & Backup** to use initials.

**Back up before uninstalling.** Removing the extension deletes its local history. Keep exports private because they can identify you and your opponents. See [Privacy and security](SECURITY.md) for details.

## Disclaimer

This independent project is unaffiliated with Duolingo. Site changes can interrupt sync. Match times are estimates, and your Elo chart starts with ratings observed during sync.

## Contribute

Found a bug or have an idea? [Open an issue](https://github.com/amirhoseinsalimi/duolingo-chess-stats/issues) with steps to reproduce it and anonymized examples. For code changes, see the [contributor guide](docs/TECHNICAL.md#build-and-test). Report [security concerns privately](SECURITY.md#reporting-a-concern).

[MIT License](LICENSE)
