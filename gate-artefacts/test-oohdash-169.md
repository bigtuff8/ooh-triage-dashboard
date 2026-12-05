<!-- gate:contract
TICKET: OOHDASH-169
PHASE: test

SECTION: What was tested
The Override guide nav entry built in OOHDASH-169 (v1.7.9, main commit c14bf05). The test evidence is the full unit test suite result, a screen-text diff of the sidebar wording, and a walkthrough of the acceptance criteria from the design gate.

SECTION: Unit test results
Seven new tests in test/oohdash-169-nav-guide.test.js: G169-1 (anchor appears exactly once), G169-1b (href correct), G169-1c (target _blank and rel noopener present), G169-1d (no onclick), G169-1e (not inside isIot conditional), G169-3 (requireAuth redirects sessionless /guides request to /auth/login), G169-4 (guide HTML file exists on disk). All 7 pass. guide-pictures.test.js (3 tests) and oohdash-159-screen-text.test.js (21 tests) all pass. Full suite exit code 0 on branch gate/build-oohdash-169 (commit 9fb9e28). CI unit tests check: green on PR #223 and PR #224.

SECTION: Screen-text diff
Every string from the design wording table was checked against the as-built app.js source. Line one "📘 Override guide" matches. Line two "PowerPause · opens in a new tab" matches. Arrow span "↗" matches. Hover title "Open the PowerPause override guide in a new tab" matches. Mobile short label "📘 Guide" is set via CSS ::after content — matches. href "/guides/powerpause-contractor-info.html" matches. No wording deviation found.

SECTION: Acceptance criteria
Every criterion from the design gate is satisfied. The entry is visible on any screen because it is in the render() sidebar block for every view. A mid-flow click opens a new tab and leaves the flow and draft alone because it is an anchor with target _blank and no click handler or go() call. Users who are not signed in are refused because requireAuth stays on /guides/:file (G169-3 confirms the redirect). The flow links still work because guideLink() and its callers are unchanged.

SECTION: Placement and structure
The anchor is placed after the Admin button (itself inside an isIot conditional) and before the closing div of the .nav block. It is outside any conditional, so every signed-in role sees it. The navsep divider div immediately precedes the anchor, satisfying Placement A. G169-1e confirms the structural position.

SECTION: Mobile
The @media(max-width:900px) block hides the divider (navsep display:none), hides the second line (navlink-sub display:none), hides the arrow (navlink-arr display:none), and renders the short label "📘 Guide" via navlink-main::after with an explicit font-size:14px. The mobile rendering defects caught by the build gate panel (invisible ::after label, dangling arrow) are fixed in commit 9fb9e28.

SECTION: Rollback
Rollback image for v1.7.8 is 2c2326d. No data migration, no Zendesk change, no server change. Rolling back removes the entry from the nav; the guide route and all flow links continue to work as before.
-->

# OOHDASH-169 Test — Override guide nav entry

**Date:** 2026-12-05
**Main commit:** c14bf05 (build gate merge, PR #224)
**Version:** 1.7.9

---

## Test results

| Suite | Tests | Result |
|---|---|---|
| oohdash-169-nav-guide | 7 | pass |
| guide-pictures | 3 | pass |
| oohdash-159-screen-text | 21 | pass |
| Full suite (gate branch) | all | exit 0 |

---

## Screen-text diff

| Design spec | As built |
|---|---|
| `📘 Override guide` | `📘 Override guide` ✓ |
| `PowerPause · opens in a new tab` | `PowerPause · opens in a new tab` ✓ |
| `↗` | `↗` ✓ |
| `Open the PowerPause override guide in a new tab` | `Open the PowerPause override guide in a new tab` ✓ |
| Mobile: `📘 Guide` | CSS `::after{content:'📘 Guide'}` ✓ |
| href: `/guides/powerpause-contractor-info.html` | `/guides/powerpause-contractor-info.html` ✓ |

---

## Acceptance criteria

| Criterion | Status |
|---|---|
| Entry visible on any screen | Rendered in sidebar for every view |
| Mid-flow click opens new tab, leaves flow alone | anchor + target _blank, no onclick, no go() |
| Unauthenticated users refused | requireAuth unchanged; G169-3 confirms redirect |
| Flow links unchanged | guideLink() not touched |
| Placement A (bottom, under divider) | navsep before anchor; G169-1e confirms outside isIot |
| Version 1.7.9 | package.json confirmed |
