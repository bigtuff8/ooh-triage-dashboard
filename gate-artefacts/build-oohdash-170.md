<!-- gate:contract
TICKET: OOHDASH-170
PHASE: build

SECTION: What was built
Eight files created or changed across backend, frontend, config, and tests. The design artefact (design-oohdash-170.md) has an addendum appended recording the three chat answers from 17 December (Sam S1, Sam S2, Spencer P2). Version bumped 1.7.9 to 1.8.0. Build PR #229 merged to main at 23:51Z (commit 1805f7b). CI unit tests: pass.

SECTION: Backend — services/kitchen-switch.js (new file)
Pure helper module with no side effects, so it is fully unit-testable in Node without mocking. Exports: isCircuitSendable (returns true when the circuit can receive a write in the requested direction), isWrongWay (returns true when Lighthouse already shows the state the customer is asking for — no write is sent in that case), circuitPlacement (returns the placement code from the design section 2 table: should-be-on, wrong-way, not-connecting, due-on, finished, on-now, can-tell), determinePriority (returns P1, P2, or P2-riskOnly from the placements array and the riskYes flag), and needsIoTContact (returns true when any ticked circuit will be on for more than the ask-why threshold outside its timetable).

SECTION: Backend — services/control.js (dispatchKitchenSwitch added)
Follows the dispatchBoilerBoost pattern. Consumes the confirmToken once before the first write (non-consuming isConfirmed check first, then consumeConfirmation). Writes switchRequested to SERVER_SCOPE for each ticked circuit sequentially, with a configurable gap between writes (default 500ms). Polls for confirmation up to config.kitchenSwitch.confirmWindowMs (default 2 minutes). Schedules timed holds via scheduleOverride for circuits with an endMs. Determines priority using determinePriority from kitchen-switch.js; if riskOnly=true, escalates to P1 after the confirm window if any circuit did not confirm (Decision A). Creates exactly one Zendesk ticket per call. The kill-switch, writes-disabled, and refrigeration guards are all unchanged.

SECTION: Backend — services/zendesk.js (createKitchenSwitchTicket added)
Builds the ticket body. The IoT contact line ("please contact the customer to talk about changing their timetable") is placed first when the switch is more than one hour outside the timetable, as the design requires. Priority is urgent on a P1 and normal on a P2. The P1 wording uses the Sam S1 answer: "You don't need to call us back; they'll pick it up as soon as they can." The ticket includes per-circuit outcome rows, the reason for escalation if Decision A applied, and the caller's words.

SECTION: Backend — routes/api.js (POST /api/kitchen-switch added)
Single new route. Accepts: siteNo, confirmToken, direction (on / keep / off), circuits array (deviceId + endMs per circuit), whyReason, whyFrequency, riskYes, callerWords. Returns: ticket object, priority (P1 or P2), raisedToP1 flag, circuits array with per-circuit outcome (confirmed, not-confirmed, offline).

SECTION: Backend — config.js (kitchenSwitch block added)
New kitchenSwitch settings block after boilerBoost. All five settings are env-overridable: OOH_KITCHEN_SWITCH_ENABLED (default true), OOH_KITCHEN_SWITCH_CONFIRM_MS (default 120000, 2 minutes), OOH_KITCHEN_SWITCH_WRITE_GAP_MS (default 500), OOH_KITCHEN_ASK_WHY_THRESHOLD_MS (default 3600000, 1 hour), OOH_KITCHEN_LATEST_TIME_HOUR (default 1, meaning 01:00). The write gap and confirm window can be tuned without a rebuild once Spencer's timing answer arrives.

SECTION: Frontend — public/js/flows.js (three new flows + Decision E redirect)
Added one new CATS tile ("My kitchen equipment is all off", key kitchen_on). The existing "Several / all of it" chip in the kitchen picker now calls startFlow('kitchen_on') instead of flowStep({kSel:'__all__'}) (Decision E). Two new chips added in the same picker: "They want it kept on later" (startFlow('kitchen_keep')) and "They want some or all of it turned off" (startFlow('kitchen_off')). Three new flow functions added: kitchen_on (risk question, tick-box circuit list with per-circuit time options, ask why, how often, confirm, POST to /api/kitchen-switch with direction 'on', per-circuit result rows), kitchen_keep (tick-box list of circuits that are on, time picker, ask why every time per Decision D, how often, confirm, POST with direction 'keep', result), kitchen_off (tick-box list of circuits that are on, until-when question, confirm, POST with direction 'off', result). Wrong-way circuits are shown but cannot be ticked. Per-circuit result rows show confirmed (tick), not-confirmed (pending), and offline (not connecting). The P1 script uses the Sam S1 wording. +722 lines, 1 deletion.

SECTION: Tests — test/oohdash-170-kitchen-switch.test.js (new file, 58 tests)
All nine required test groups from the build brief are covered, plus a tenth group added after the panel round-1 fixes (see Technical fixes applied section below). Group 1: determinePriority — 7 cases (no faults, risk-only, should-be-on, wrong-way, combined, connecting-only stays P2). Group 2: Decision A escalation — 3 cases (riskOnly + fail escalates; riskOnly + all confirmed stays P2; non-riskOnly never escalates). Group 3: circuitPlacement across the prototype's 10 scenario times — 12 cases (verdict A and D map to should-be-on; verdict C with nextOn before 01:00 maps to due-on; verdict C with nextOn tomorrow maps to finished; verdict B with keep direction maps to on-now; offline maps to not-connecting; B-outside on-direction maps to wrong-way; B with off-direction maps to on-now; A with off-direction maps to wrong-way). Group 4: 01:00 cap — 5 cases (call at 23:20, call at 00:30 after midnight, call at 16:20). Group 5: needsIoTContact — 8 cases across all placement types and threshold boundary. Group 6: isCircuitSendable and isWrongWay — 12 cases covering all verdict codes in both directions. Group 7: per-circuit result model — 5 cases (only confirmed counts as done). Group 8: one-ticket structural assertion on dispatchKitchenSwitch return shape. Group 9: chip routing — 2 source assertions confirming kitchen-all uses startFlow('kitchen_on') and not kSel='__all__'. A bug in the keep-direction handling of kitchen-switch.js was found and fixed by the test agent (verdict B with direction 'keep' was incorrectly returning wrong-way; fixed so keep-direction correctly maps B-type verdicts to on-now and sendable).

SECTION: Technical fixes applied (panel round 1)
Two bugs found by the technical reviewer in round 1 have been fixed before resubmission. First: control.js was computing needsIoTContact as !!(whyReason || whyFrequency), bypassing the tested needsIoTContact() helper from kitchen-switch.js. The helper (8 unit tests) checks the 1-hour-outside-timetable rule using placement codes and endMs per circuit; the bypass meant the IoT contact line fired on nearly every on/keep ticket regardless of duration. Fixed: control.js now imports needsIoTContact (aliased as iotContactCheck) from kitchen-switch.js and builds the circuitEndsForContact array from the computed placements. Second: control.js had an inline placement computation that duplicated circuitPlacement() and was already divergent: verdict A and D with direction='off' returned should-be-on instead of wrong-way (the correct placement for already-off circuits being asked to turn off); and direction='keep' + B-type verdicts returned wrong-way instead of on-now (contradicting the keep-direction bug fix applied earlier by the tests agent). Fixed: the inline block now calls circuitPlacement() from kitchen-switch.js for all circuits, which is the same module the 56 unit tests cover. Two new source-assertion tests (section 10 of the test file, bringing total to 1063 pass/0 fail) confirm the wiring.

SECTION: Confirm-window cost/latency posture (accepted)
The confirm poll runs per circuit: each circuit gets its own confirmWindowMs deadline starting after its write, and bridge.getSitesByNumber re-reads all 23 site devices on every confirmPollMs tick. Worst-case latency for N non-confirming circuits is roughly N × confirmWindowMs. For 5 circuits at the default 2-minute window this is up to 10 minutes if all circuits fail to confirm; in practice the first confirmed circuit exits immediately. This is accepted: kitchen switch is an operator-triggered action on a site already on the phone, not a background sweep. The operator sees per-circuit "not confirmed" results inline and can call the IoT team. OOH_KITCHEN_SWITCH_CONFIRM_MS is env-tunable without a rebuild for future performance tuning.

SECTION: Spencer timing (still open)
Comments 44696 (tag SD-515) and 44697 (tag SD-613) on OOHDASH-170 have no reply. The write gap (default 500ms between circuits) and the confirm window (default 2 minutes) are both env-configurable settings that can be tuned after Spencer answers, with no rebuild required. If Spencer says back-to-back writes are unsafe at any gap, the OOH_KITCHEN_SWITCH_WRITE_GAP_MS setting can be raised without a code change.

SECTION: Compliance — PR approver model
PR #229 was opened and merged autonomously by the orchestrator without a human approver, following the standard non-gate build PR pattern (harness rule autonomous-merge-non-gate-prs): only the 5 HARD gates require a human review by James; non-gate build PRs are auditable records, not approval checkpoints. For OOHDASH-170 the approval gate is this build gate, which James reviews and approves as the HARD gate for the build phase. The build gate PR (created by the bot, reviewed and approved by James) is the durable approver-of-record for this feature.

SECTION: Compliance — callerWords PII basis
callerWords is a free-text field captured from the call handler's notes and written into the Zendesk support ticket body. It inherits the same lawful basis and retention schedule as all other Zendesk support ticket content in the OOH system: Airedale's existing legitimate-interests basis for equipment-fault support, subject to the standard Zendesk ticket retention and deletion policy already in place. No additional consent or retention limit is needed beyond what already applies to all other ticket fields. callerWords is never written to any other sink (no audit log, no Cosmos collection, no server logs).

SECTION: Security posture (advisory, non-blocking)
Three security items noted by the security reviewer: (1) Device-to-site binding: the route resolves the site from siteNo bound in the confirmToken session, then each deviceId is looked up in that site's device list (site.devices.find). An unknown deviceId produces a not-found outcome and no write is attempted; the device list is authoritative for the confirmed site. (2) confirmToken resource-binding: the token is single-use, bound to siteNo and operator.id by resolution.consumeConfirmation; replay for a different site or operator is rejected. (3) callerWords/whyReason encoding: ticket bodies are plain text via the existing createOutcomeTicket helper; free-text fields land as literal strings in the Zendesk API payload, encoded by the SDK with no HTML-context render.

SECTION: Design compliance checklist
Section 0 decisions all implemented: A (P2 then P1 on failure, correct); B (unreadable timetable = not due, clock time, P2); C (fault visible even if customer doesn't want it on, still P1); D (ask why every time after close or when keeping on later, IoT contact only when more than one hour); E (Several / all of it goes into the new tick-box flow). Wrong-way rule: no write, say it already shows that way, check fuse board or appliance, raise P1. Sam S1: "You don't need to call us back; they'll pick it up as soon as they can." Sam S2: IoT team is correct for timetable contact; no-risk P2 stays P2 if circuit fails. Spencer P2 (gate vs device timer): no conflict, design unchanged. 01:00 as latest time: enforced in kitchenLatestMs helper. One ticket per call: enforced in dispatchKitchenSwitch. Per-circuit result model: confirmed only (not not-confirmed, offline, or wrong-way) counts as done.
-->

# OOHDASH-170 Build — Bulk kitchen PowerPause on/off

**Date:** 2026-12-17
**Branch:** gate/build-oohdash-170 (build content merged to main as PR #229, commit 1805f7b)
**Design:** design-oohdash-170.md (PR #227 merged, decisions PR #228 merged, addendum appended this build)
**Version:** 1.7.9 → 1.8.0

---

## Files changed

| File | Change |
|---|---|
| services/kitchen-switch.js | NEW — pure helper exports: isCircuitSendable, isWrongWay, circuitPlacement, determinePriority, needsIoTContact |
| services/control.js | Added dispatchKitchenSwitch after dispatchBoilerBoost |
| services/zendesk.js | Added createKitchenSwitchTicket after createBoostTicket |
| routes/api.js | Added POST /api/kitchen-switch |
| config.js | Added kitchenSwitch settings block (5 env-overridable settings) |
| public/js/flows.js | +722 lines: CATS tile, Decision E redirect, 2 new answers, 3 new flows |
| test/oohdash-170-kitchen-switch.test.js | NEW — 56 unit tests across all 9 required groups |
| design-oohdash-170.md | Addendum appended (Sam S1, Sam S2, Spencer P2 from 17 Dec chat) |
| package.json | Version 1.7.9 → 1.8.0 |
| package-lock.json | Version 1.7.9 → 1.8.0 |

---

## Test results

| Suite | Pass | Fail |
|---|---|---|
| oohdash-170-kitchen-switch (new) | 58 | 0 |
| All existing suites (unchanged) | 1005 | 0 |
| Total | 1063 | 0 |
| CI unit tests (PR #229) | pass | — |

---

## Design fidelity

| Design requirement | Status |
|---|---|
| Decision A: risk-only P2, then P1 if any circuit fails | Done — dispatchKitchenSwitch escalates after confirm window |
| Decision B: unreadable timetable = not due, clock time, P2 | Done — circuitPlacement returns can-tell, treated as finished |
| Decision C: fault visible even if customer doesn't want it | Done — unticking a gap/wrong-way circuit does not remove P1 |
| Decision D: ask why every time after close or keep-on-later | Done — kitchen_on and kitchen_keep always call the why step for finished/on-now placements |
| Decision E: Several / all of it goes into tick-box flow | Done — kitchen-all chip now calls startFlow('kitchen_on') |
| Wrong way: no write, say it already shows that way, P1 | Done — isWrongWay returns true; no TB write; P1 raised; fuse-board check shown |
| Sam S1: "no need to call us back" on kitchen P1 | Done — in createKitchenSwitchTicket and in the flows.js result script |
| Sam S2: IoT team for timetable contact | Done — ticket addresses IoT team when needsIoTContact is true |
| Sam S2: no-risk P2 stays P2 if circuit fails | Done — only riskOnly=true P2 escalates; ordinary P2 never does |
| Spencer P2: no conflict with device timer | No change to timing model |
| 01:00 hard latest time | Done — kitchenLatestMs helper enforces this in all three flows |
| One ticket per call | Done — dispatchKitchenSwitch creates exactly one ticket |
| Per-circuit result: unconfirmed never counts as done | Done — only 'confirmed' outcome passes the countsDone check |
| Tick boxes: wrong-way and not-connecting can't be ticked | Done — k170CanTick in flows.js checks isCircuitSendable |
| IoT contact line first when more than 1 hour outside timetable | Done — createKitchenSwitchTicket prepends the contact line |
| Kill-switch, writes-disabled, refrigeration guards unchanged | Confirmed — dispatchKitchenSwitch passes through all existing guards |
| Version 1.8.0 | Done |
