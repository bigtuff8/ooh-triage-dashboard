<!-- gate:contract
SECTION: What this design delivers
Every signed-in user gets a permanent "Override guide" entry in the left-hand menu. One click opens the PowerPause override guide in a new tab, from any screen, at any point in a call. Today the guide can only be reached from a link inside certain flow steps. The guide itself, its address and its sign-in check do not change.

SECTION: How it behaves
The entry is a plain link, not a menu button. It opens the guide in a new browser tab and never changes the screen behind it. A call, a flow, a confirmed site and any half-filled draft stay exactly as they were. The entry never shows as the selected item, because it never changes the screen. Someone who is not signed in still gets the sign-in page instead of the guide, as today. The links inside the flows stay as they are.

SECTION: Wording
Line one: "📘 Override guide". Line two, smaller: "PowerPause · opens in a new tab". A small "↗" at the right edge shows that it leaves the page. Hover text: "Open the PowerPause override guide in a new tab". On a narrow screen (under 900 pixels wide), the menu becomes the bottom bar and the entry reads "📘 Guide" with no second line. The wording matches the existing flow link, "Show the override guide (opens in a new tab)", so users meet the same name in both places.

SECTION: Placement A, at the bottom of the menu (recommended)
The entry sits at the bottom of the menu list, under a thin divider, below New Call, Callback Lookup, Tonight and (for the IoT team) Admin. The divider separates screens you switch between from a reference document you open beside them. It also stays in the same place whether or not the Admin item is shown.

SECTION: Placement B, straight after Tonight
The entry sits in the main list straight after Tonight, with no divider, on one line: "📘 Override guide ↗". This is quicker to spot, but it looks like one of the screens, and IoT users see it in a different position because Admin comes after it.

SECTION: Code changes
public/js/app.js, the sidebar markup in render() (around line 261): add one anchor at the end of the nav block, linking to /guides/powerpause-contractor-info.html with target _blank, rel noopener and data-testid nav-override-guide. It is shown for every role. public/css/styles.css: add a nav-link style that matches the nav buttons, plus the divider, the smaller second line and the mobile rule that hides the second line. No server changes: the existing /guides/:file route already requires sign-in. flows.js guideLink() is not touched.

SECTION: Tests
A unit test renders the sidebar for a handler and for an IoT user. It checks that the entry exists once, with the right address, target _blank and rel noopener, and that it has no onclick and no go() call. An existing server test checks that a request for the guide without sign-in is refused. If that test does not exist, the build adds it. The existing flow-link and guide-picture tests must still pass. Before the test gate the orchestrator does a screen-text diff of the sidebar against the wording above.

SECTION: Cost, risk and rollback
Static markup and CSS only. No new requests, no polling, no data and no running cost. It is low risk, and rollback is the usual image rollback to v1.7.8 (2c2326d). It is released as v1.7.9.

SECTION: Questions for others
None. This needs nobody outside the team: the guide exists and is already protected by sign-in.

DECISION: Where should the Override guide entry sit in the left-hand menu? | A: At the bottom of the menu under a divider (recommended) | B: Straight after Tonight in the main list
-->

# OOHDASH-169: design, permanent Override guide entry in the left-hand menu

**Ticket:** OOHDASH-169 (Story) · **Size:** XS · **Release:** v1.7.9 · **Prototype:** built on the real fixture-mode app screens (link at the top of the PR)

## Why

OOH users asked at the regular meeting on 4 Dec 2026 for the PowerPause override guide to be "on the left panel permanently". At the moment the only way to reach it is the "Show the override guide" link inside certain flow steps (`guideLink()` in `public/js/flows.js`). An agent on a call that has not reached one of those steps, or on the Tonight or Callback screens, has no way to open it.

## Design

| Item | Decision |
|---|---|
| Element | A plain link (`<a>`), not a menu button, so it never runs `go()` and never re-renders the screen |
| Target | `/guides/powerpause-contractor-info.html`, the same address as the flow link |
| Opens | In a new tab (`target="_blank"`, `rel="noopener"`) |
| Who sees it | Every signed-in role (handler and IoT) |
| Label (desktop) | "📘 Override guide" with a smaller second line, "PowerPause · opens in a new tab", and "↗" |
| Label (narrow screen, under 900 pixels) | "📘 Guide", as the last item in the bottom bar |
| Hover text | "Open the PowerPause override guide in a new tab" |
| Selected state | Never shown as selected |
| Placement | A: bottom of the menu under a divider (recommended). B: straight after Tonight |
| Sign-in | Unchanged: the `/guides/:file` route keeps `requireAuth` |
| Flow links | Unchanged: `guideLink()` is not touched |

## Acceptance criteria mapping

| Acceptance criterion | How the design meets it |
|---|---|
| Entry visible on any screen | The sidebar is rendered by `render()` for every view. The entry is in that markup for every role |
| Mid-flow click opens a new tab and leaves the flow and draft alone | It is an anchor with `target="_blank"` and has no click handler. The app's state, the flow and the sessionStorage draft are never touched |
| Users who are not signed in are refused | No server change. `requireAuth` stays on `/guides/:file` |
| The flow links still work | `guideLink()` and its callers are unchanged |

## Build notes

- Markup goes after the last nav button inside `.nav` in `public/js/app.js`: `<a class="navlink" data-testid="nav-override-guide" href="/guides/powerpause-contractor-info.html" target="_blank" rel="noopener" title="Open the PowerPause override guide in a new tab">`, with the two-line label in spans.
- CSS: `.nav .navlink` copies the `.nav button` padding, radius, colour and hover. Add `.nav .navsep` for the divider (1px top border `#33415555`, 8px margin and padding). The second line is 11.5px. In the existing `@media(max-width:900px)` block, hide the second line and the divider and show the short label.
- Tests: a sidebar render test (handler and IoT, as above) and an auth check on the guide route. Run the full unit suite. CI check: `unit tests`.

## Out of scope

The guide's content, and OOHDASH-163 (per-device override scripts in the Contractor on site flow).

## Decision record (build, 4 Dec 2026)

James chose **Placement A: at the bottom of the menu, under a thin divider** (gate:selected, PR #221 review body).
