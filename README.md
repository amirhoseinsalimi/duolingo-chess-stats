# Duolingo Chess Stats

Explore your Duolingo chess history in Chrome. The extension stores games in the current browser profile and works without a separate server. This is an independent project with no affiliation with or endorsement by Duolingo.

## Install a built copy

1. Extract the extension ZIP from Releases or use a local build. Keep the unpacked `apps/extension/dist/` folder (or extracted ZIP contents) in a permanent location. It contains `manifest.json`. A source checkout omits this folder. Developers can [build it locally](docs/TECHNICAL.md#build-and-test).
2. In Chrome 120 or later, open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked** and select that folder. No Node.js or Docker is needed to use the built copy.
3. Pin **Duolingo Chess Stats** in the Extensions menu. Sign in at [Duolingo](https://www.duolingo.com/) in the same profile.

## Get your history

- Choose **Full Sync** in the popup for the first import. Chrome opens or reloads your [match history](https://www.duolingo.com/chess-matches). You can keep working in other tabs. Leave history open. If Chrome slows background loading, choose **Separate window** in the progress banner and leave that window visible alongside your work. A long history can take several minutes. **Stop** keeps batches already saved.
- Choose **Sync New** after playing. It stops after 15 consecutive known matches or the end of the list. Use Full Sync to fill older gaps.
- Click **Open Chess Stats** to open or focus the dashboard. You can also type `dchess` in the address bar, press Tab, type `open` and press Enter. If **Alt+Shift+C** is unassigned, set **Open Chess Stats** at `chrome://extensions/shortcuts`.

## Explore and back up

Overview shows White and Black counts, percentages and the difference for your selection. Filter by date, color, opponent or result. Calendar weeks begin on Monday. This week, month and year run through today. Numbered years come from your saved history. Compare Oscar and human opponents, review win rates, activity, streaks and Fun Facts, or search and sort Games. Select a row for details. **Sync & Backup** includes the account switcher, a setting to return from the history tab after sync, and filtered CSV and JSON exports. The theme menu follows your system by default.

Use the **Oscar** opponent filter for bot games only. A player named Oscar still counts as a human. When Oscar has no numeric rating, Games shows **Adaptive Elo**. These results count toward wins, losses and draws. No numeric rating is invented for them.

The Charts view shows consecutive color streaks and performance by local time of day. A game filtered out of the selection interrupts a streak. The date hint explains uncertain boundaries. Dates marked ≈ are estimates from match IDs. Games without a reliable date count toward all-time totals but drop out of timelines. Elo history starts with rating observations during sync. Earlier per-game rating changes cannot be reconstructed.

**Export JSON before removing the extension or changing profiles.** Keep the file private. It can contain identifiers and opponent names. The dashboard reminds you after 14 days. Import JSON to merge histories or replace the included accounts. CSV is for analysis only.

There is no telemetry or hosted stats service. Sync uses the signed-in Duolingo page. Opponent initials and fonts render locally. Open **Privacy FAQ** on any dashboard page. Read the [privacy and security guide](SECURITY.md) for permissions, storage, deletion and reporting. See the [security checklist and troubleshooting guide](docs/TECHNICAL.md).

## License and releases

The project uses the [MIT License](LICENSE). Nunito is distributed under the [SIL Open Font License](apps/app/public/Nunito-OFL.txt). The extension includes licenses for bundled libraries in `THIRD-PARTY-NOTICES.txt`. See the [release checklist](docs/RELEASE.md).
