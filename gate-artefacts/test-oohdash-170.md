<!-- gate:contract
TICKET: OOHDASH-170
PHASE: test

SECTION: What was tested
The bulk kitchen PowerPause on/off feature (v1.8.0) as it stands on main at commit 7d48f45. That covers build PR #229, the build gate fixes in PR #230, and the screen-text fixes in PR #231. Testing was done in fixture mode only, against fixture site 8888 with five kitchen circuits. Nothing was sent to live ThingsBoard, Tuya or Zendesk.

SECTION: Unit test results
1077 tests pass, 0 fail, 1 skipped, across the whole suite. The OOHDASH-170 file has 15 sections. They cover: the P1/P2 rule; Decision A (risk-only P2 is raised to P1 when a circuit fails); placement across the 10 prototype scenarios; the 01:00 latest time; the 1-hour ask-why and IoT contact rule; which circuits can be ticked; per-circuit result counting; one ticket per call; and the "Several / all of it" chip routing. Since the build gate they also cover: the backend wiring of the 1-hour helper; every flow having a tile entry; wrong-way circuits reaching the backend as a P1 with nothing written; the step 8 check; circuits that show off being tickable in the turn-off flow; and no false-success headline or ticket subject. CI unit tests passed on PR #229, #230 and #231.

SECTION: Screen-text diff (four passes)
A tester walked every screen of the three new flows in the real app in fixture mode. It dumped the visible text and compared it with the design wording, Section 0 decisions and the OOH copy principles. Passes 1 to 3 failed and each fault was fixed before the next pass. Pass 4 found no mismatches, and no screen or ticket claims something was done when it wasn't. The full per-screen tables are in gate-artefacts/screen-text-oohdash-170.md.

SECTION: Faults found and fixed during testing
Seven faults, all fixed and re-verified. (1) The "kept on later" and "turned off" flows crashed on entry because their tile entries were missing. (2) Wrong-way circuits were left out of what was sent to the server, so a plan that promised a P1 produced a P2 ticket. (3) The design's step 8 check after the result (have they come on now, then fuse board; or switch it off at the appliance) had not been built. (4) In the turn-off flow, every circuit showing off was locked as a fault instead of tickable when the customer says it's on. (5) The result headline and ticket subject said "turned off" when nothing had been switched. (6) A sentence started with a lowercase "it". (7) "No need to call back" appeared twice in a row. Fault 5, and the step 8 note failing silently, would have shown false success to the agent.

SECTION: Acceptance criteria
All Section 0 decisions behave as designed. Decision A: a risk-only call starts as P2 and becomes P1 if any circuit doesn't confirm. Decision B: an unreadable timetable is treated as not due. Decision C: a visible fault is still P1 even if the customer doesn't want it on. Decision D: the agent asks why every time after close or when keeping on later. Decision E: "Several / all of it" opens the tick-box flow. Wrong way: nothing is sent, the agent says it already shows that way, the step 8 check follows, and it is a P1. Sam S1's wording "You don't need to call us back; they'll pick it up as soon as they can." is on every P1. 01:00 is the latest time offered. Each call creates one ticket. The ticket number is shown on every result.

SECTION: Open item — Spencer write timing
Spencer has not yet answered the back-to-back write timing question (OOHDASH-170 comments 44696 and 44697). The gap between writes (500ms) and the confirm window (2 minutes) are settings, so they can be changed without a rebuild. The feature switch OOH_KITCHEN_SWITCH_ENABLED defaults to on. If it is set to off, the new screens still appear, but sending is refused with "Kitchen switch is not currently enabled", so option B would leave agents with screens that can't act.
DECISION: How should the kitchen switch go live before Spencer answers? | A: Release with it on, timing as set (recommended) | B: Release with OOH_KITCHEN_SWITCH_ENABLED off until Spencer answers | C: Hold the release until Spencer answers

SECTION: Rollback
Live is v1.7.9, and the rollback image is 5697808. There is no data migration. Rolling back removes the three kitchen flows and the new tile, and "Several / all of it" goes back to the old override path. Timed holds the kitchen switch has already scheduled are handled by the existing override worker, which every version has. The switch can also be turned off without a rollback by setting OOH_KITCHEN_SWITCH_ENABLED to false.
-->

# OOHDASH-170 Test — Bulk kitchen PowerPause on/off

**Date:** 2026-12-20
**Main commit:** 7d48f45 (PR #231)
**Version:** 1.8.0
**Mode:** fixture only (site 8888, five kitchen circuits)

---

## Test results

| Check | Result |
|---|---|
| Full unit suite | 1077 pass, 0 fail, 1 skipped |
| CI unit tests | pass on PR #229, #230, #231 |
| Screen-text diff pass 1 | fail (flows crashed, wording) |
| Screen-text diff pass 2 | fail (wrong-way P1 lost, step 8 missing, off list locked) |
| Screen-text diff pass 3 | fail (headline false success) |
| Screen-text diff pass 4 | pass, no mismatches |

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

## Open item

Spencer's write-timing answer is still outstanding. The decision above asks how to go live meanwhile.

## Rollback

Rollback image 5697808 (v1.7.9). Or set OOH_KITCHEN_SWITCH_ENABLED=false to switch the feature off without a rollback.
