# Chrome Web Store release preparation

## Candidate

- Product name: **Chess Statistics for Duolingo**
- Publisher declaration: choose trader or non-trader based on the publisher’s actual purpose. A free personal project may be non-trader. Google requires an accurate self-declaration.
- Proposed listing version: 1.4.0, after final review and artwork refresh.
- Price: free forever. No ads or paid features.
- One-time Chrome Web Store developer registration fee: US$5.

## Store listing draft

**Short description**

Track your chess results, ratings, streaks and opponents with a private dashboard stored in your browser.

**Detailed description**

Chess Statistics for Duolingo turns your chess match history into a personal dashboard. Compare results as White and Black, explore ratings and streaks, filter games, and back up your data.

Sync is started by you and uses the signed-in chess history page. Match history is saved in your Chrome profile. The extension has no project server, analytics, ads or paid features. Profile pictures are loaded from the chess service’s image hosts and can be disabled in settings.

This is an independent project with no affiliation, sponsorship or endorsement from Duolingo. Duolingo names and marks belong to their respective owners. Use at your own risk. Automated syncing may violate the service terms and could lead to account restrictions. Review those terms before syncing.

**Support URL**

Use the GitHub issues page for support. Do not include real match exports or personal data in reports.

**Privacy policy URL**

Publish `PRIVACY.md` in the public GitHub repository and link to that page in the store listing. The policy must match the extension’s actual data handling.

## Before submission

- Finish and review the v1.4.0 candidate, including the refreshed screenshots and 440×280 promotional tile.
- Add `PRIVACY.md` and make the repository public before using its URL.
- Confirm the publisher account has two-step verification and completed the US$5 registration.
- Complete developer contact information and the trader/non-trader declaration accurately.
- Upload the ZIP produced by `scripts/package-release.py`. Ensure `manifest.json` sits at the ZIP root.
- Complete the store’s privacy disclosures. Explain that match and account information is read from the chess history page, stored locally, and not transmitted to project servers. Disclose remote player picture requests.
- Justify the `storage` permission and `https://www.duolingo.com/*` host access. Storage saves sync progress and the local slow sync preference. Explain that host access is used to locate, open and monitor the user’s history tab. The content scripts match only `/chess-matches`.
- Provide reviewer steps using a test account if Google needs to exercise sync. Never share a personal account or real match data.
- Test the final uploaded ZIP in a clean Chrome profile and verify the icon, popup, sync controls, offline dashboard and backup workflow.
- Submit for review only after the Duolingo terms and branding risk has been consciously accepted. The warning in the listing does not grant permission or remove contractual risk.
