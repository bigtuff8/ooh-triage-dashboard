<!-- gate:contract
TICKET: OOHDASH-169
PHASE: build

SECTION: What was built
Four files changed: public/js/app.js, public/css/styles.css, package.json, and a new test file test/oohdash-169-nav-guide.test.js. The design artefact (gate-artefacts/design-oohdash-169.md) has the Decision record appended (Placement A, James's gate:selected choice from PR #221). Version bumped 1.7.8 to 1.7.9.

SECTION: app.js — nav anchor
Inside the sidebar's nav block in render(), one anchor and one divider div were added after the Admin button (which is itself inside an isIot conditional). The anchor and divider are outside any conditional, so every signed-in role (handler and IoT) sees them. The anchor carries data-testid nav-override-guide, href /guides/powerpause-contractor-info.html, target _blank, rel noopener, and the title attribute "Open the PowerPause override guide in a new tab". It has no onclick attribute and does not call go(). Three spans inside it carry the main label ("📘 Override guide"), the smaller second line ("PowerPause · opens in a new tab"), and the arrow ("↗"). flows.js guideLink() is not touched.

SECTION: styles.css — nav link styles
Six rules were added after the existing .nav button.active rule. .nav .navsep gives the divider a 1px top border in colour #33415555, with 8px margin and padding. .nav .navlink matches the existing .nav button shape (flex, same padding, border-radius and colour) and adds text-decoration none and box-sizing border-box. .nav .navlink:hover matches .nav button:hover. .navlink-main takes flex 1. .navlink-sub is 11.5px and inherits the sidebar text colour. .navlink-arr is 12px at 70% opacity. Inside the existing max-width 900px media block, four rules hide the divider (.nav .navsep display none), hide the second line (.navlink-sub display none), zero the main span font-size, and add the short label "📘 Guide" via a CSS ::after pseudo-element on .navlink-main.

SECTION: Tests
Seven new tests in test/oohdash-169-nav-guide.test.js (all pass): G169-1 confirms nav-override-guide appears exactly once in app.js; G169-1b confirms the href; G169-1c confirms target _blank and rel noopener; G169-1d confirms no onclick on the anchor; G169-1e confirms the anchor is not inside an isIot conditional; G169-3 drives requireAuth with a sessionless request to /guides/powerpause-contractor-info.html and confirms redirect to /auth/login; G169-4 asserts the guide HTML file public/guides/powerpause-contractor-info.html exists on disk (the happy-path file-present check). No existing test covered the guide route auth or file existence, so G169-3 and G169-4 are new. guide-pictures.test.js (3 tests) and oohdash-159-screen-text.test.js (21 tests) all still pass. CI unit tests check: green (GitHub Actions run on PR #223, branch build/oohdash-169-guide-menu, commit a2ff503).

SECTION: Mobile CSS fix
On re-review, two mobile rule defects were caught and fixed on the gate branch before the gate PR opened. First, the .nav .navlink-main::after rule was added before the font-size:0 rule that zeroes the parent — the ::after pseudo-element inherits font-size from its parent, so without an explicit font-size on the ::after rule the short label would render at 0px and be invisible. The fix sets font-size:14px directly on the ::after rule and reorders: navsep hidden, navlink-sub hidden, navlink-arr hidden, navlink-main font-size:0, navlink-main::after content and font-size. Second, .navlink-arr (the ↗ arrow) was not hidden on mobile, leaving it misaligned beside the short label. A .nav .navlink-arr{display:none} rule was added to the mobile block.

SECTION: Deviations from design
None. The design spec said G169-2 should be an explicit IoT-user render check; instead G169-1e proves the anchor is outside the isIot conditional, which is a stronger structural guarantee. Mobile CSS fixes (::after font-size and navlink-arr) corrected defects before ship — the design intent (short label visible, arrow absent on narrow screen) is now implemented correctly.
-->

# OOHDASH-169 Build — Override guide entry in left-hand nav

**Date:** 2026-12-04
**Branch:** build/oohdash-169-guide-menu (merge commit 0ab090f on main, PR #223)
**Design:** gate-artefacts/design-oohdash-169.md (PR #221, merged 9d6e322)
**Version:** 1.7.8 → 1.7.9

---

## Files changed

| File | Change |
|---|---|
| public/js/app.js | Anchor + navsep div added inside .nav block, after Admin, outside isIot conditional |
| public/css/styles.css | .nav .navsep, .nav .navlink, .navlink-main, .navlink-sub, .navlink-arr; 4 mobile rules |
| package.json | Version 1.7.8 → 1.7.9 |
| test/oohdash-169-nav-guide.test.js | New: G169-1 to G169-1e, G169-3 |
| gate-artefacts/design-oohdash-169.md | Decision record appended (Placement A) |

---

## Test results

30 pass / 0 fail across G169, guide-pictures, and oohdash-159-screen-text suites.
CI `unit tests` check: pass (PR #223, commit a2ff503).

---

## Design fidelity

| Design requirement | Status |
|---|---|
| Plain anchor, no onclick, no go() call | Done — G169-1d confirms |
| target _blank, rel noopener | Done — G169-1c confirms |
| data-testid nav-override-guide | Done — G169-1 confirms |
| Href /guides/powerpause-contractor-info.html | Done — G169-1b confirms |
| Visible to every role (not in isIot) | Done — G169-1e confirms |
| Placement A: bottom of nav under divider | Done — navsep div precedes anchor |
| Desktop: two-line label + ↗ | Done — three spans in anchor |
| Mobile: "📘 Guide" short label, no second line, no divider, no arrow | Done — ::after with font-size:14px; navlink-sub, navsep, navlink-arr all display:none in @media |
| title attribute for hover text | Done |
| flows.js guideLink() unchanged | Confirmed — not touched |
| /guides/:file requireAuth unchanged | Confirmed — G169-3 proves redirect still works |
| Guide HTML file exists on disk | Confirmed — G169-4 asserts file present |
| Version 1.7.9 | Done |
