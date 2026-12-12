# Release plan

## 0.2.1 · First public beta

Use **duolingo-chess-stats** for the GitHub repository. The release is an unpacked Chrome extension. Distribute the extension ZIP, source and checksums from a single tagged GitHub release. A Chrome Web Store release is a separate decision.

### 1. Prepare the public repository

- Keep the repository private during testing. Check the author name in LICENSE and your Git commit email before making it public. A push includes the author and committer fields of every ancestor. Use a GitHub-provided private email for new commits if desired.
- For a clean first release, extract the reviewed source ZIP into a new directory. Initialize Git there, configure the intended author identity, review the files and commit with `feat: release local chess statistics for Duolingo`. This preserves the private development history separately. Alternatively, publish the existing history only after reviewing its contents and metadata.
- Include README, LICENSE, SECURITY.md, the lockfile and the technical guide. Confirm GitHub private vulnerability reporting is enabled before inviting private reports. Remove personal screenshots, profile paths, exports, credentials, HAR files and signing material. Review the public tree and commit history before pushing.
- Verify that the name, original icon, distribution method and sync behavior are appropriate under the current Duolingo terms and branding rules. The project makes no endorsement or account-safety claim.

### 2. Verify a clean checkout

Use a fresh checkout with the pinned package manager. Complete [the build and browser tests](TECHNICAL.md#build-and-test), then run `pnpm audit`. The latter contacts the package registry with dependency metadata. Investigate any findings before release. Review permissions, URL inventory, licenses, and the migration from database version 1. Inspect both themes and test the FAQ with the keyboard.

Test the actual candidate in a separate Chrome profile. Check first launch, a user-initiated sync, cancellation, reload, duplicate detection, backup merge and recovery. Confirm ordinary history visits do not persist games. Verify the dashboard loads offline with initials. Test images with the setting enabled, then disable it and verify that all remaining dashboard requests use packaged assets. Do not share real match data with testers.

### 3. Package and publish

Set the same version across all manifests. Commit the tested tree with a Conventional Commit, then run the following locally from a clean Git checkout after building. Packaging needs Python 3.10+ and Git.

```sh
python3 scripts/package-release.py
(cd dist && sha256sum -c duolingo-chess-stats-0.2.1-SHA256SUMS)
```

The extension ZIP has manifest.json at its root. The source ZIP contains the committed files without Git metadata. Extract the extension ZIP into a fresh folder and load it in Chrome. Compare the manifest and packaged file hashes with the reviewed build. Checksums detect changed files. Publish a signed tag or signed checksums if you have a verified signing identity.

Tag the tested public commit `v0.2.1`. Publish a GitHub prerelease with both ZIPs, the checksums, installation instructions and the limitations below. Open the public release page signed out and verify the downloads before announcing it. Share only synthetic screenshots and link to the release and security guide.

### 4. Monitor and recover

For the first 48 hours check reports for sync failures, privacy concerns, migration problems and unexpected traffic. Ask only for versions, sanitized error codes and synthetic steps. If a serious issue appears, withdraw affected downloads, warn users and recommend disabling the extension while investigating. Disabling preserves data. Avoid uninstalling or opening a version 2 database with a 0.1.x build. Ship a tested forward fix with a new patch number and new hashes.

## Draft release notes

Explore your chess results by opponent, color, time of day and consecutive color streaks. The date hint explains inferred times. Open FAQ at the bottom of the sidebar to learn exactly what stays in Chrome.

This beta uses the signed-in Duolingo history page. Background tabs can slow down. The numeric part of a recognized match ID provides an estimated time. Historical per-game rating changes are unavailable. Opponent pictures load from Duolingo image hosts unless disabled. The extension requires access to www.duolingo.com and storage for sync progress. It has no project backend or telemetry.

**Upgrading from 0.1.x** — Export a private JSON backup first. Reload the existing unpacked extension from the updated folder. The first open upgrades local storage and clears typed searches and preserves existing picture URLs. The prior build cannot open the newer database.

**Upgrading from 0.2.0** — Run Full Sync once to restore profile pictures for existing matches. Backups exclude picture URLs.
