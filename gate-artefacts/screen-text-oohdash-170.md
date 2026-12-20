# OOHDASH-170 Screen-text diff — kitchen_on / kitchen_keep / kitchen_off

**Date:** 2026-12-19/20. **Branch:** test/oohdash-170-screen-text. **Commits:** c864ca6 (pass 1), 48b5c37 (fixes), 0aef073 (pass 2 artefact), 5a19ebe (pass 3 fixes), 080e80c (pass 3 artefact), ab53a4a (pass 4 fixes). **Fixture site:** 8888 (OOHDASH-140 Tuya Fixture Site, Greene King). **Method:** Playwright E2E against fixture server (port 3156, DATA\_MODE=fixture, AUTH\_MODE=dev, WRITES\_DISABLED=false). **Test specs:** oohdash-170-st3–st6.spec.js. **Captured states:** 28 live across all three flows (passes 1–4).

Fixture site 8888 device verdicts (pass 2, ~23:00–23:30 on 2026-12-19):

| Device | Zone | State | Verdict | kitchen\_on role | kitchen\_keep role | kitchen\_off role (pass 2) | kitchen\_off role (pass 3) |
|---|---|---|---|---|---|---|---|
| gk-8888-fryer-1 | Fryer | Off | A — should be on | gap (P1, ticked) | off (non-tick) | wrong-way (P1, non-tick) | cust-on (tickable) |
| gk-8888-glasswasher-1 | Glass washer | On | B — on as expected | wrong-way (P1, non-tick) | ending (pre-ticked) | switch (pre-ticked) | switch (pre-ticked) |
| gk-8888-dishwasher-1 | Dishwasher | Off | D — no schedule always-on | gap (P1, ticked) | off (non-tick) | wrong-way (P1, non-tick) | cust-on (tickable) |
| gk-8888-potwash-1 | Pot wash | On | E — on, no load | wrong-way (P1, non-tick) | ending (pre-ticked) | switch (pre-ticked) | switch (pre-ticked) |
| gk-8888-bainmarie-1 | Bain-marie | Off | C — off per schedule, nextOn 23:59 | due→finished after midnight | off (non-tick) | wrong-way (P1, non-tick) | cust-on (tickable) |

---

## A. New tile

| State | Real text (observed) | Design text | Match? |
|---|---|---|---|
| Tile in category tiles | "🔌 My kitchen equipment is all off / Turn on several or all kitchen circuits now" | "My kitchen equipment is all off" (Decision 2=A) | Yes |

---

## B. Kitchen equipment picker — new chips

| State | Real text (observed) | Design text | Match? |
|---|---|---|---|
| "Several / all of it" chip | Several / all of it | Decision E: "send it into the new flow" | Yes — routes to kitchen\_on |
| "They want it kept on later" chip | They want it kept on later | Design section 5: "NEW 'They want it kept on later'" | Yes |
| "They want some or all of it turned off" chip | They want some or all of it turned off | Design section 5: "NEW 'They want some or all of it turned off'" | Yes |
| kitchen\_keep chip click | Plan step loads, glasswasher + potwash pre-ticked | Plan step expected | Yes — FIXED (was crash before 48b5c37) |
| kitchen\_off chip click | Plan step loads, glasswasher + potwash pre-ticked | Plan step expected | Yes — FIXED (was crash before 48b5c37) |

---

## C. kitchen\_on — risk question

| State | Real text (observed) | Design text | Match? |
|---|---|---|---|
| Info box (agent background) | "Yes is a P1 straight away; this also becomes a P1 if any circuit should already be on or shows the wrong way." | §4 step 1 | Yes |
| Say box question | "Ask the customer: Is there an immediate risk to trade or to anyone's health and safety?" | RISK\_ASK text | Yes |
| Chips | "Yes" / "No" | §4 step 1 | Yes |

---

## D. kitchen\_on — plan step (site 8888, mixed P1 scenario)

| State | Real text (observed) | Design text | Match? |
|---|---|---|---|
| Step heading | "What Lighthouse can see at OOHDASH-140 Tuya Fixture Site right now" | §4 step 2 | Yes |
| Column headers | Equipment / Now / Timetable / Why | §4 step 2 | Yes |
| Hint text | "☑ Untick anything the customer doesn't need on." | §4 step 2 | Yes |
| Fryer row (gap A) | Fryer · Off · Should be on · "should have come on at 00:00" | §2 "Should be on (red)" | Yes |
| Glass washer row (wrong-way on) | Glass washer · On · Already on · "Customer says it's off, Lighthouse shows on." | §0 wrong-way | Yes |
| Glass washer checkbox | Disabled (can't tick) | §4 step 2: wrong-way non-tickable | Yes |
| Dishwasher row (gap D) | Dishwasher · Off · Should be on · "no timetable, meant to be on all the time" | §2 "Should be on" | Yes |
| Pot wash row (wrong-way on) | Pot wash · On · Already on · "Customer says it's off, Lighthouse shows on." | §0 wrong-way | Yes |
| Bain-marie row (due C) | Bain-marie · Off · Due on 23:59 · "timetable turns it on at 23:59" | §2 "Due on at HH:MM" | Yes |
| Bain-marie time picker | Chips: "Until 23:59 (when it's due on)" and "Until 23:30 only" | §4 step 2 due-on chips | Yes |
| Say box — gap (fryer+dishwasher) | "Your fryer and dishwasher are not on when they should be. I'll turn them on and raise it as urgent with the team." | §4 say box — gap script | Yes |
| Say box — wrong-way (glass washer+potwash) | "From here glass washer and pot wash already show as on, so switching them again from here won't change anything. I'm raising it as urgent with the team now." | §0 wrong-way say | Yes |
| S1 no-call-back line | "You don't need to call us back; they'll pick it up as soon as they can." | Addendum S1 | Yes — FIXED (was double before 48b5c37) |
| Say box — bain-marie due-on | "I'll turn bain-marie on now. It goes back to its normal timetable when it's next due on." | §4 due-on circuit | Yes — FIXED (was lowercase "it" before 48b5c37) |
| Priority indicator | "🚨 This raises a P1 — circuits should already be on. Circuits showing the wrong way." | §4 P1 banner | Yes |
| Confirm button | "Turn on 3 circuits and raise P1" | §4 step 6 | Yes |

---

## E. kitchen\_on — result card (LIVE, confirmed from fixture with WRITES\_DISABLED=false)

| State | Real text (observed) | Design text | Match? |
|---|---|---|---|
| P1 say script | "I've raised this as urgent with our team. You don't need to call us back; they'll pick it up as soon as they can. Reference 45125." | Addendum S1 | Yes |
| Confirmed row (timetable) | "✅ Fryer: on, following its timetable" | §6 Confirmed | Yes |
| Confirmed row (timed) | "✅ Bain-marie: on until 23:59" | §6 Confirmed + time | Yes |
| Not-confirmed row (mocked) | "⏳ Dishwasher: sent, but it hasn't confirmed yet. We keep checking for 2 minutes." | §6 Not confirmed | Yes |
| Offline / not-connecting row (mocked) | "❌ Bain-marie: not connecting to us, so nothing was sent." | §6 Not connecting | Yes |
| P1 priority note | "The on-call agent has been sent a text message." | §4 step 7 P1 | Yes |
| P2 priority note | "The IoT team picks this up the next working day." | §4 step 7 P2 | Yes |
| Panel button note (unconfirmed or offline) | "For circuits that didn't confirm: the override button on the PowerPause panel brings each one on until the next timetable change." | §4 step 9 panel | Yes |
| Decision A — raisedToP1 say script | "I've raised this as urgent with our team. You don't need to call us back; they'll pick it up as soon as they can. Reference ZD-TEST-100." | §0 Decision A P2→P1 | Yes |
| Decision A — raisedToP1 priority note | "The on-call agent has been sent a text message." | §0 Decision A | Yes |
| Post-result wrong-way check ("Have they come on now?") | ABSENT — result ends with outButtons() only | Design step 8: check fuse board / appliance | NO — see mismatch 2 |

---

## F. kitchen\_on — Zendesk ticket (from zendesk.js source; ticket IDs observed live)

| Element | Real text (from createKitchenSwitchTicket) | Design text | Match? |
|---|---|---|---|
| Subject (P2) | "Kitchen equipment turned on — N of N confirmed" | §8 one ticket per call | Yes |
| Subject (P1 immediate) | "URGENT: Kitchen equipment turned on — N of N confirmed" | §8 priority urgent | Yes |
| Subject (raisedToP1) | "URGENT: Kitchen equipment turned on — N of N confirmed" | §0 Decision A | Yes |
| IoT contact line (>1h outside timetable) | "Please contact the customer to talk about changing their timetable. Reason: X. Frequency: X." | §3 / §4 D | Yes |
| Preamble | "[TRG] Kitchen switch ON from the OOH dashboard." | §8 shape | Yes |
| Circuit outcome (confirmed) | "  Fryer: confirmed until 23:59" | §8 shape | Yes |
| Circuit outcome (not confirmed) | "  Fryer: NOT confirmed" | §8 shape | Yes |
| Urgent reason (immediate P1) | "Urgent: kitchen fault detected (timetable gap or wrong-way state)." | §1 P1 rules | Yes |
| Urgent reason (raisedToP1) | "Urgent: customer said there is a risk to trade and [name] did not come on." | §0 Decision A | Yes |

---

## G. kitchen\_keep — plan and subsequent steps (LIVE)

| State | Real text (observed) | Design text | Match? |
|---|---|---|---|
| Plan step heading | "What Lighthouse can see at OOHDASH-140 Tuya Fixture Site right now" | §5 step header | Yes |
| Hint text | "☑ Tick what the customer wants kept on." | §5 step hint | Yes |
| Glasswasher row (ending) | Glass washer · On · On · "on with an end time" · "Keep on until when? (required)" | §5 ending circuit | Yes |
| Potwash row (ending) | Pot wash · On · On · "on with an end time" · "Keep on until when? (required)" | §5 ending circuit | Yes |
| Fryer row (off) | Fryer · Off · (non-tickable, no time picker) | §5 non-tickable off | Yes |
| Dishwasher row (off) | Dishwasher · Off · (non-tickable) | §5 non-tickable off | Yes |
| Bainmarie row (off) | Bain-marie · Off · (non-tickable) | §5 non-tickable off | Yes |
| Time chips (glasswasher) | "Until 23:30", "Until 00:00", "Until 00:30", "Until 01:00" | §5 time slots up to 01:00 | Yes — 01:00 cap confirmed |
| Time chips (potwash) | "Until 23:30", "Until 00:00", "Until 00:30", "Until 01:00" | §5 time slots up to 01:00 | Yes |
| Say box before time | "I'll keep glass washer and pot wash on until the time we agree." | §5 before-time say | Yes |
| Say box after time | "I'll keep glass washer and pot wash on until the time you've picked." | §5 after-time say | Yes |
| Priority indicator | "P2 — the IoT team is told on the ticket." | §5 P2 for keep | Yes |
| Confirm button | "Keep on 2 circuits" | §5 confirm | Yes |
| Why step — say box | "Ask the customer: Why do they need this?" | §4 step 4 — why asked for keep (Decision D) | Yes |
| Why step — chips | "Opening earlier than usual / Staying open later than usual / A private event / Prep or a delivery / Cleaning down / Something else" | §4 step 4 chip list | Yes |
| How-often step — say box | "Ask the customer: Is this just for today, or is it something they need regularly?" | §4 step 5 | Yes |
| How-often step — chips | "Just today / Regularly / Not sure yet" | §4 step 5 chips | Yes |
| Result — say script | "That's 2 circuits kept on. It's logged, reference 45123." | §4 step 7 P2 | Yes |
| Result — circuit rows | "✅ Glass washer: kept on until 01:00" / "✅ Pot wash: kept on until 01:00" | §6 confirmed rows | Yes |
| Result — priority note | "The IoT team picks this up the next working day." | §4 step 7 P2 | Yes |
| Post-result wrong-way check | ABSENT (no wrong-way circuits in kitchen\_keep site 8888; step would only appear for wrong-way) | §? | N/A for this fixture |

---

## H. kitchen\_off — plan and subsequent steps (LIVE)

| State | Real text (observed) | Design text | Match? |
|---|---|---|---|
| Plan step heading | "What Lighthouse can see at OOHDASH-140 Tuya Fixture Site right now" | §5 step header | Yes |
| Hint text | "☑ Tick what the customer wants off. If a circuit shows off but the customer says it's on, tick it too — that's a wrong-way fault." | §5 off hint | NO — see mismatch 3 |
| Glasswasher row (switch) | Glass washer · On · On · "Off until when? (required)" | §5 switch circuit | Yes |
| Potwash row (switch) | Pot wash · On · On · "Off until when? (required)" | §5 switch circuit | Yes |
| Fryer row (wrong-way) | Fryer · Off · Already off · "Customer says it's on, Lighthouse shows off." | §0 wrong-way for off | Yes |
| Dishwasher row (wrong-way) | Dishwasher · Off · Already off · "Customer says it's on, Lighthouse shows off." | §0 wrong-way for off | Yes |
| Bainmarie row (wrong-way) | Bain-marie · Off · Already off · "Customer says it's on, Lighthouse shows off." | §0 wrong-way for off | Yes |
| Wrong-way circuits — checkbox | Disabled (non-tickable, no data-testid) | §5 wrong-way non-tickable | Yes |
| Glasswasher time chips | "Until it's next due on (00:00)", "Until 23:30" (time slots) | §5 off time slots | Yes |
| Say box before time | "I'll turn glass washer and pot wash off until the time we agree." | §5 before-time say | Yes |
| Say box after time | "I'll turn glass washer and pot wash off until the time you've chosen." | §5 after-time say | Yes |
| Wrong-way say box | "From here fryer, dishwasher and bain-marie already show as off. The customer says they're still on. I'm raising it as urgent with the team now." | §0 wrong-way say for off | Yes |
| S1 wording below wrong-way | "You don't need to call us back; they'll pick it up as soon as they can." | Addendum S1 | Yes |
| Priority indicator | "🚨 This raises a P1 — Circuits showing the wrong way." | §5 P1 wrong-way | Yes |
| Confirm button | "Turn off 2 circuits and raise P1" | §5 confirm with P1 | Yes (plan correct) |
| Result — say script | "That's 2 circuits turned off. It's logged, reference 45121." | §4 step 7 P2 | NO — plan says P1; result says P2 (see mismatch 1) |
| Result — circuit rows | "✅ Glass washer: off until 00:00" / "✅ Pot wash: off until 00:00" | §6 confirmed rows | Yes |
| Result — priority note | "The IoT team picks this up the next working day." | §4 step 7 P2 | NO — contradicts plan's P1 (see mismatch 1) |
| Post-result wrong-way check ("Have they come off now?") | ABSENT | Design step 8: post-result wrong-way check | NO — see mismatch 2 |

---

## Mismatches ranked by severity

### 1 (CODE BUG, HIGH) — kitchen\_off wrong-way circuits not raising P1 at result

| Field | Detail |
|---|---|
| Severity | HIGH — plan explicitly promises P1 ("Turn off 2 circuits and raise P1"); result card and ticket deliver P2 |
| Evidence | Plan shows: "🚨 This raises a P1 — Circuits showing the wrong way." Confirm button: "Turn off 2 circuits and raise P1". Result text (observed live): "That's 2 circuits turned off. It's logged, reference 45121." Priority note: "The IoT team picks this up the next working day." (P2 message). `[data-testid="k170-p1-dispatch"]` absent from result page. |
| Root cause | `k170FireSwitch()` builds the `circuits` array by filtering `ks.filter(d => k170CanTick(k170Role(d, mode, nowMs)) && ticked[d.deviceId])`. Wrong-way circuits have `k170CanTick() = false` → excluded from `circuits`. `control.dispatchKitchenSwitch()` calls `determinePriority(placements)` only for the submitted circuits; without wrong-way entries, `hasWrongWay = false` → P2. |
| File | `public/js/flows.js:2354-2361` (k170FireSwitch circuit filter). `services/control.js:993-997` (placements only from submitted circuits). |
| Required fix | Wrong-way circuits must be passed to the backend (even without a write) so `determinePriority` can detect `'wrong-way'` and return P1. Either include them with a `wrongWay: true` flag in the request, or add a separate `wrongWayDeviceIds` field that the backend uses for priority only. |
| Routes to | Author (code bug) |

### 2 (DESIGN REGRESSION, HIGH) — Post-result wrong-way check step (design step 8) absent

| Field | Detail |
|---|---|
| Severity | HIGH — design step 8 says wrong-way circuits need a post-result check ("Have they come on now?" / "check the fuse board or appliance"); none of the three flows implement it |
| Evidence | Observed live for kitchen\_on result: `{"hasWwCheck":0,"hasFuse":false,"hasHaveTheyOn":false}`. Observed live for kitchen\_off result: `{"hasWwCheck":0,"hasFuseText":false}`. `k170ResultHtml()` ends with `afterCard(...) + '%%NOTESPOST%%' + outButtons()` — no step 8 HTML generated. The only "fuse board" text in flows.js (line 3018) is in the original pre-170 kitchen\_on override flow, not in the new k170 flows. |
| Root cause | Design step 8 not implemented in `k170ResultHtml()`. |
| File | `public/js/flows.js:2410-2469` (k170ResultHtml) |
| Required fix | Design stage must specify this step precisely before build can implement it; it was not in the build artefact spec. |
| Routes to | Design stage (design regression — spec gap) |

### 3 (CODE BUG, MEDIUM) — kitchen\_off hint text says "tick it too" but wrong-way checkboxes are disabled

| Field | Detail |
|---|---|
| Severity | MEDIUM — hint text tells operator to tick a wrong-way circuit; UI prevents it (all off circuits are auto-classified wrong-way with disabled checkboxes) |
| Evidence | Observed live plan hint: "☑ Tick what the customer wants off. If a circuit shows off but the customer says it's on, tick it too — that's a wrong-way fault." All 3 off circuits (fryer, dishwasher, bainmarie) rendered as non-tickable (disabled checkbox, no data-testid). |
| Root cause | Hint text implies opt-in wrong-way detection but code implements auto-detect: `k170Role(d, 'off', nowMs)` returns `'wrong-way'` for all off circuits, `k170CanTick('wrong-way') = false`. Operator cannot follow the hint instruction. |
| File | `public/js/flows.js:2238` (kitchen\_off plan hint text). `k170Role()` and `k170CanTick()` auto-classification. |
| Required fix | Either (a) change hint text to explain that off-showing circuits are automatically raised as wrong-way, removing the false opt-in instruction; or (b) change the wrong-way detection to opt-in (but see mismatch 1 — wrong-way circuits still need to reach the backend). |
| Routes to | Author (code bug) |

---

## I. kitchen\_off — cust-on opt-in plan step (pass 3, commit 5a19ebe)

| State | Real text (observed) | Design text | Match? |
|---|---|---|---|
| Hint text | "☑ Tick what the customer wants off. If the customer says a circuit is on but Lighthouse shows it off, tick it too — it goes in as a wrong-way fault (P1, nothing sent)." | Opt-in wrong-way detection | Yes — FIXED (was misleading "tick it too — that's a wrong-way fault" in pass 2) |
| Fryer checkbox (cust-on role) | Enabled checkbox with `data-testid="k170-tick-gk-8888-fryer-1"` | Tickable opt-in | Yes |
| Fryer timetable tag (unticked) | "Customer says it's on" (amber) | Cust-on unticked | Yes |
| Fryer why text (unticked) | "Lighthouse shows off, customer says it's on. Tick to flag as a wrong-way fault." | Unticked instruction | Yes |
| Fryer why text (ticked) | "Lighthouse shows off, customer says it's on. Ticked — this is a wrong-way fault." | Ticked confirmation | Yes |
| Priority indicator (after tick) | "🚨 This raises a P1 — Circuit showing the wrong way." | P1 on cust-on ticked | Yes |
| Confirm button (mixed) | "Turn off 2 circuits and raise P1" | Mixed switch + cust-on | Yes |
| Confirm button (cust-on only) | "Raise P1 (wrong-way fault)" | Wrong-way only | Yes |

---

## J. kitchen\_off — cust-on results (pass 3)

| State | Real text (observed) | Design text | Match? |
|---|---|---|---|
| Cust-on only result — say script | "I've raised this as urgent with our team. You don't need to call us back; they'll pick it up as soon as they can. Reference 45128." | P1 say script | Yes |
| Cust-on only result — P1 dispatch note | "The on-call agent has been sent a text message." | §4 step 7 P1 | Yes |
| Cust-on only result — WHAT HAPPENED headline | "✔ Raised as urgent — nothing was switched" | Should reflect that 0 circuits were switched | Yes (FIXED ab53a4a) |
| Cust-on only result — circuit rows | (none — no circuits were switched) | Expected: no rows for circuits not switched | Yes — no false rows |
| Mixed result — say script | "I've raised this as urgent with our team. You don't need to call us back; they'll pick it up as soon as they can. Reference 45129." | P1 say script | Yes |
| Mixed result — circuit rows | "✅ Glass washer: off until 00:00 / ✅ Pot wash: off until 00:00" | Confirmed switch circuits | Yes |
| Pure switch result — say script | "That's 2 circuits turned off. It's logged, reference 45134." | P2 say script | Yes |
| Pure switch result — P2 priority note | "The IoT team picks this up the next working day." | P2 note | Yes |

---

## K. Step 8 wrong-way check (pass 3)

| State | Real text (observed) | Design text | Match? |
|---|---|---|---|
| kitchen\_on step 8 — heading | "Glass washer: Have they come on now?" | §4 step 8: "Have they come on now?" | Yes |
| kitchen\_on step 8 — buttons | "Yes / No" | §4 step 8: "Yes · No" | Yes |
| kitchen\_on step 8 — warning note | "Don't use the panel button for these — pressing it could turn them off." | §4 step 8: panel warning | Yes |
| kitchen\_on step 8 count | 2 (glass washer + pot wash, both wrong-way) | One per wrong-way circuit | Yes |
| kitchen\_on step 8 — Yes result | "Customer confirmed it's come on. Noted." | §4 step 8 yes outcome | Yes |
| kitchen\_on step 8 — No result | "Still off — ask the customer to check the fuse board. If there's no power at all, they'll need an electrician. Don't use the panel button for these circuits." | §4 step 8 no → fuse board | Yes |
| kitchen\_on step 8 — note API succeeds | No `k170-step8-note-failed` shown (`false`) | Note added silently | Yes |
| kitchen\_off step 8 — heading | "Fryer: Ask the customer to switch it off at the appliance if it's safe to do so." | §5 step 8 off direction | Yes |
| kitchen\_off step 8 — panel warning | "Don't use the panel button for these — pressing it could turn them off." | Panel warning | Yes |
| kitchen\_off step 8 — button | "Done — noted" | §5 step 8 ack button | Yes |
| kitchen\_off step 8 — ack result | "Noted — customer asked to switch off at the appliance." | §5 step 8 ack outcome | Yes |
| Step 8 note failure — warning text | "This couldn't be added to the ticket. Type it in the notes box below." | Mocked API 500 failure path | Yes |
| Regression — kitchen\_keep step 8 | Absent (P2, no wrong-way circuits) | Only appears for wrong-way | Yes |
| Regression — kitchen\_off pure switch step 8 | Absent (0 count) | Only appears for cust-on ticked | Yes |

---

## Mismatches ranked by severity

### 1 (RESOLVED in 5a19ebe) — kitchen\_off wrong-way circuits not raising P1

| Field | Detail |
|---|---|
| Status | RESOLVED — wrongWay[] array added; backend correctly raises P1 |
| Evidence | k3-ww-only-p1-dispatch = `true`. k3-mixed-p1-dispatch = `true`. k3-ww-only-confirm-btn = "Raise P1 (wrong-way fault)". |

### 2 (RESOLVED in 5a19ebe) — Post-result wrong-way check step (design step 8) absent

| Field | Detail |
|---|---|
| Status | RESOLVED — step 8 implemented for all three flows |
| Evidence | k3-kon-step8-on-visible = `true` (2 panels). k3-kon-step8-yes-result = "Customer confirmed it's come on. Noted." k3-kon-step8-no-result = "Still off — ask the customer to check the fuse board." k3-mixed-step8-off-visible = `true`. |

### 3 (RESOLVED in 5a19ebe) — kitchen\_off hint text contradicted disabled checkboxes

| Field | Detail |
|---|---|
| Status | RESOLVED — hint text updated, cust-on circuits now tickable |
| Evidence | k3-cust-on-before-tick = `{"hasBeforeTick":true}`. k3-fryer-cb-enabled = `true`. Hint now says "it goes in as a wrong-way fault (P1, nothing sent)". |

### 4 (RESOLVED in ab53a4a) — Result card said "Kitchen circuits turned off" when 0 circuits were switched

| Field | Detail |
|---|---|
| Status | RESOLVED — headline now conditional on what was actually written |
| Evidence | p4-ww-only: `{"hasWrongHeadline":false,"hasCorrectHeadline":true}`. Observed: "✔ Raised as urgent — nothing was switched". Ticket sidebar: "URGENT: Kitchen equipment shows the wrong way — nothing switched". |
| Fix | `k170ResultHtml()` `flows.js:2494–2498` — headline now branches on `circuitResults.length` and `confirmedN`. Nothing written → "Raised as urgent — nothing was switched"; all confirmed → "Kitchen circuits turned on/kept on/turned off"; partial → "N of M kitchen circuits …"; none confirmed → "Kitchen circuits not confirmed yet". |

---

## Resolved from pass 1

| Mismatch | Fix commit | Verified |
|---|---|---|
| kitchen\_keep and kitchen\_off crash on entry (HIDDENCATS missing) | 48b5c37 | Yes — both flows load correctly |
| Lowercase "it goes" in bain-marie due-on say box | 48b5c37 | Yes — "It goes" capitalised |
| Double "no need to call back" in combined P1 say box | 48b5c37 | Yes — `{"countNeedToCallBack":1,"hasDoublePhrase":false}` |

## L. Pass 4 — headline variants (ab53a4a)

| State | Real text (observed) | Design spec | Match? |
|---|---|---|---|
| ww-only result — WHAT HAPPENED headline | "✔ Raised as urgent — nothing was switched" | "Raised as urgent — nothing was switched" | Yes |
| ww-only result — ticket sidebar subject | "URGENT: Kitchen equipment shows the wrong way — nothing switched" | "Kitchen equipment shows the wrong way — nothing switched" | Yes |
| ww-only result — P1 dispatch note | "The on-call agent has been sent a text message." | §4 step 7 P1 | Yes |
| mixed kitchen\_off result — WHAT HAPPENED headline | "✔ Kitchen circuits turned off" | "Kitchen circuits turned off" (all confirmed) | Yes |
| mixed kitchen\_off result — P1 dispatch | Present (`k170-p1-dispatch` visible) | P1 when any wrong-way | Yes |
| kitchen\_on all-confirmed headline | "✔ Kitchen circuits turned on" | "Kitchen circuits turned on" | Yes |
| kitchen\_keep regression headline | "✔ Kitchen circuits kept on" | "Kitchen circuits kept on" | Yes |
| kitchen\_keep regression — P1 dispatch | Absent (P2) | P2, no on-call text | Yes |
| Step 8 regression — No result | "Still off — ask the customer to check the fuse board. If there's no power at all, they'll need an electrician. Don't use the panel button for these circuits." | §4 step 8 no → fuse board | Yes |
| Step 8 panel count | 2 (glass washer + pot wash, both wrong-way) | One per wrong-way circuit | Yes |

---

## Resolved from pass 2

| Mismatch | Fix commit | Verified |
|---|---|---|
| kitchen\_off wrong-way → plan P1 but result P2 | 5a19ebe | Yes — wrongWay[] array; both ww-only and mixed return P1 at result |
| Post-result wrong-way check (design step 8) absent | 5a19ebe | Yes — Yes/No for kitchen\_on; ack for kitchen\_off; note failure path |
| kitchen\_off hint text contradicts disabled checkboxes | 5a19ebe | Yes — cust-on circuits now tickable with correct before/after-tick text |

## Resolved from pass 3

| Mismatch | Fix commit | Verified |
|---|---|---|
| Result headline false claim: "Kitchen circuits turned off" when 0 switched | ab53a4a | Yes — headline now "Raised as urgent — nothing was switched"; ticket subject updated; pass |
