<!-- gate:contract
TICKET: OOHDASH-170
PHASE: test

SECTION: What was tested
The bulk kitchen PowerPause on/off feature (v1.8.0) as it stands on main at commit 1b4fe98. That covers build PR #229, the build gate fixes in PR #230, the screen-text fixes in PR #231, and the off-by-default switch in PR #232. Testing was done in fixture mode only, against fixture site 8888 with five kitchen circuits. Nothing was sent to live ThingsBoard, Tuya or Zendesk.

SECTION: Unit test results
1086 tests pass, 0 fail, 1 skipped, across the whole suite. The OOHDASH-170 file has 16 sections. They cover: the P1/P2 rule; Decision A (risk-only P2 is raised to P1 when a circuit fails); placement across the 10 prototype scenarios; the 01:00 latest time; the 1-hour ask-why and IoT contact rule; which circuits can be ticked; per-circuit result counting; one ticket per call; and the "Several / all of it" chip routing. Since the build gate they also cover: the backend wiring of the 1-hour helper; every flow having a tile entry; wrong-way circuits reaching the backend as a P1 with nothing written; the step 8 check; circuits that show off being tickable in the turn-off flow; and no false-success headline or ticket subject. The tests also check that the switch is off unless set to true, and that the screens hide when it is off. CI unit tests passed on PR #229, #230, #231 and #232.

SECTION: Screen-text diff (four passes)
A tester walked every screen of the three new flows in the real app in fixture mode. It dumped the visible text and compared it with the design wording, Section 0 decisions and the OOH copy principles. Passes 1 to 3 failed and each fault was fixed before the next pass. Pass 4 found no mismatches, and no screen or ticket claims something was done when it wasn't. The full per-screen tables are in gate-artefacts/screen-text-oohdash-170.md.

SECTION: Faults found and fixed during testing
Seven faults, all fixed and re-verified. (1) The "kept on later" and "turned off" flows crashed on entry because their tile entries were missing. (2) Wrong-way circuits were left out of what was sent to the server, so a plan that promised a P1 produced a P2 ticket. (3) The design's step 8 check after the result (have they come on now, then fuse board; or switch it off at the appliance) had not been built. (4) In the turn-off flow, every circuit showing off was locked as a fault instead of tickable when the customer says it's on. (5) The result headline and ticket subject said "turned off" when nothing had been switched. (6) A sentence started with a lowercase "it". (7) "No need to call back" appeared twice in a row. Fault 5, and the step 8 note failing silently, would have shown false success to the agent.

SECTION: Acceptance criteria
All Section 0 decisions behave as designed. Decision A: a risk-only call starts as P2 and becomes P1 if any circuit doesn't confirm. Decision B: an unreadable timetable is treated as not due. Decision C: a visible fault is still P1 even if the customer doesn't want it on. Decision D: the agent asks why every time after close or when keeping on later. Decision E: "Several / all of it" opens the tick-box flow. Wrong way: nothing is sent, the agent says it already shows that way, the step 8 check follows, and it is a P1. Sam S1's wording "You don't need to call us back; they'll pick it up as soon as they can." is on every P1. 01:00 is the latest time offered. Each call creates one ticket. The ticket number is shown on every result.

SECTION: Kitchen switching ships turned off
After the first test gate panel, kitchen switching is now off unless OOH_KITCHEN_SWITCH_ENABLED is set to true (PR #232). When it is off, agents see the dashboard exactly as in v1.7.9. There is no new tile and no "kept on later" or "turned off" options, "Several / all of it" uses the old override path, and the server refuses any kitchen switch request. This was checked in the real app in fixture mode with the switch off and on, and all 7 checks passed. So releasing v1.8.0 changes nothing for agents or customer sites until someone deliberately turns it on.

SECTION: What has not been tested — live switching
Everything was tested in fixture mode. Nothing has been switched on real ThingsBoard or Tuya equipment, and no real Zendesk ticket has been raised by this feature. Spencer has not answered the back-to-back write timing question (OOHDASH-170 comments 44696 and 44697). Turning kitchen switching on is therefore a separate, later step. It needs Spencer's answer, then one live test on a single circuit at a site James chooses, with James's go, before it is enabled for agents. The confirm check is a short poll inside the agent's own request, about 2 minutes per circuit at most. Nothing runs in the background and nothing costs anything when no one is using it.
DECISION: How should v1.8.0 go live? | A: Release with kitchen switching off; turn it on later after Spencer answers and a one-circuit live test, each with James's go (recommended) | B: Release with kitchen switching on now, timing as set | C: Hold the whole release until Spencer answers

SECTION: Who approves
James approves this test gate and the release gate. He is the approver of record, separate from the author (the build session). The build and fix PRs #229, #231 and #232 are records of what was merged. The approval checkpoints are the build gate (PR #230, approved by James) and this gate. Turning kitchen switching on later is a separate production change that needs James's explicit go.

SECTION: Rollback
Live is v1.7.9, and the rollback image is 5697808. There is no data migration. Rolling back removes the three kitchen flows and the new tile, and "Several / all of it" goes back to the old override path. Timed holds the kitchen switch has already scheduled are handled by the existing override worker, which every version has. Kitchen switching ships off, so a rollback is only needed for a fault in the rest of the release. If it is turned on later and causes trouble, removing OOH_KITCHEN_SWITCH_ENABLED turns it off again without a rollback.
-->

# OOHDASH-170 Test — Bulk kitchen PowerPause on/off

**Date:** 2026-12-20
**Main commit:** 1b4fe98 (PR #232)
**Version:** 1.8.0
**Mode:** fixture only (site 8888, five kitchen circuits)

---

## Test results

| Check | Result |
|---|---|
| Full unit suite | 1086 pass, 0 fail, 1 skipped |
| CI unit tests | pass on PR #229, #230, #231 |
| Screen-text diff pass 1 | fail (flows crashed, wording) |
| Screen-text diff pass 2 | fail (wrong-way P1 lost, step 8 missing, off list locked) |
| Screen-text diff pass 3 | fail (headline false success) |
| Screen-text diff pass 4 | pass, no mismatches |
| Switch off / on screen check | pass, 7 of 7 |

---

## Faults found and fixed

| # | Fault | Severity | Fixed in |
|---|---|---|---|
| 1 | Keep-on-later and turn-off flows blank screen on entry | Critical | 48b5c37 |
| 2 | Wrong-way plan says P1, ticket goes out P2 | High | 8f0f119 |
| 3 | Step 8 check (fuse board / appliance) not built | High | 8f0f119 |
| 4 | Turn-off list locked circuits showing off | Medium | 8f0f119 |
| 5 | "Turned off" headline and subject when nothing switched | High | ab53a4a |
| 6 | Step 8 note failure showed "Noted" | Medium | 5a19ebe |
| 7 | Lowercase "it", duplicate "no need to call back" | Low | 48b5c37 |

---

## Acceptance criteria

| Requirement | Result |
|---|---|
| Decision A: risk-only P2, then P1 if a circuit fails | Pass |
| Decision B: unreadable timetable = not due | Pass |
| Decision C: visible fault is still P1 | Pass |
| Decision D: ask why after close or keep on later | Pass |
| Decision E: "Several / all of it" opens the tick-box flow | Pass |
| Wrong way: nothing sent, step 8 check, P1 | Pass |
| Sam S1 P1 wording | Pass |
| 01:00 latest time | Pass |
| One ticket per call | Pass |
| Ticket number on every result | Pass |
| No screen claims an action that didn't happen | Pass |

---

## Release plan

| Step | When | Needs |
|---|---|---|
| Release v1.8.0 with kitchen switching off | After this gate and the release gate | James approves the release gate |
| One-circuit live test at a chosen site | After Spencer answers | James's go |
| Turn on with OOH_KITCHEN_SWITCH_ENABLED=true | After the live test passes | James's go |

## Rollback

Rollback image 5697808 (v1.7.9). Kitchen switching ships off, so nothing is switched live until it is deliberately turned on.
