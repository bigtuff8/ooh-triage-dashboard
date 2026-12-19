# OOHDASH-170 Screen-text diff — kitchen_on / kitchen_keep / kitchen_off

**Date:** 2026-12-19. **Branch:** test/oohdash-170-screen-text. **Fixture site:** 8888 (OOHDASH-140 Tuya Fixture Site, Greene King). **Method:** Playwright E2E against fixture server (port 3156, DATA_MODE=fixture, AUTH_MODE=dev). **Captured states:** 7 live (kitchen_on flow reachable); 2 crash-confirmed (kitchen_keep and kitchen_off unreachable).

Fixture site 8888 device verdicts at capture time (~23:00–23:30 on 2026-12-19):

| Device | Zone | State | Verdict | kitchen_on role |
|---|---|---|---|---|
| gk-8888-fryer-1 | Fryer | Off | A — should be on | gap (P1, ticked) |
| gk-8888-glasswasher-1 | Glass washer | On | B — on as expected | wrong-way (P1, untickable) |
| gk-8888-dishwasher-1 | Dishwasher | Off | D — no schedule always-on | gap (P1, ticked) |
| gk-8888-potwash-1 | Pot wash | On | E — on, no load | wrong-way (P1, untickable) |
| gk-8888-bainmarie-1 | Bain-marie | Off | C — off per schedule | due (P2, ticked, nextOn 23:59) |

---

## A. New tile

| State | Real text (observed) | Design text | Match? |
|---|---|---|---|
| Tile in category tiles | "🔌 My kitchen equipment is all off / Turn on several or all kitchen circuits now" | "My kitchen equipment is all off" (Decision 2=A) | Yes |

---

## B. Kitchen equipment picker — new chips

| State | Real text (observed) | Design text | Match? |
|---|---|---|---|
| "Several / all of it" chip | Several / all of it | Decision E: "send it into the new flow" | Yes — routes to kitchen_on |
| "They want it kept on later" chip | They want it kept on later | Design section 5: "NEW 'They want it kept on later'" | Yes — chip present |
| "They want some or all of it turned off" chip | They want some or all of it turned off | Design section 5: "NEW 'They want some or all of it turned off'" | Yes — chip present |
| kitchen_keep chip click result | blank screen (view area empty, JS error fired) | kitchen_keep plan step loads | NO — crash (see mismatch 1) |
| kitchen_off chip click result | blank screen (view area empty, no JS error captured) | kitchen_off plan step loads | NO — crash (see mismatch 1) |

---

## C. kitchen_on — risk question

| State | Real text (observed) | Design text | Match? |
|---|---|---|---|
| Info box (agent background) | "Yes is a P1 straight away; this also becomes a P1 if any circuit should already be on or shows the wrong way." | Design §4 step 1: "Yes is a P1, and so is anything that should be on or shows the wrong way" | Yes |
| Say box question | "Ask the customer: Is there an immediate risk to trade or to anyone's health and safety?" | RISK_ASK text | Yes |
| Chips | "Yes" / "No" | Design §4 step 1: "Yes · No" | Yes |

---

## D. kitchen_on — plan step (site 8888, mixed P1 scenario)

| State | Real text (observed) | Design text | Match? |
|---|---|---|---|
| Step heading | "What Lighthouse can see at OOHDASH-140 Tuya Fixture Site right now" | §4 step 2 | Yes |
| Column headers | Equipment / Now / Timetable / Why | §4 step 2 | Yes |
| Hint text | "☑ Untick anything the customer doesn't need on." | §4 step 2 | Yes |
| Fryer row (gap A) | Fryer · Off · Should be on · "should have come on at 00:00" | §2 "Should be on (red)" | Yes |
| Fryer timetable note | "Follows its timetable from now. No time to pick." | §2: gap follows timetable | Yes |
| Glass washer row (wrong-way on) | Glass washer · On · Already on · "Customer says it's off, Lighthouse shows on." | §0 "Wrong way → nothing sent" | Yes |
| Glass washer checkbox | Disabled (can't tick) | §4 step 2: wrong-way can't be ticked | Yes |
| Dishwasher row (gap D) | Dishwasher · Off · Should be on · "no timetable, meant to be on all the time" | §2 "Should be on" | Yes |
| Pot wash row (wrong-way on) | Pot wash · On · Already on · "Customer says it's off, Lighthouse shows on." | §0 wrong-way | Yes |
| Bain-marie row (due C) | Bain-marie · Off · Due on 23:59 · "timetable turns it on at 23:59" | §2 "Due on at HH:MM" | Yes |
| Bain-marie time picker | "Until when?" chips: "Until 23:59 (when it's due on)" and "Until 23:30 only" | §4 step 2: due-on + partial option | Yes |
| Say box — gap (fryer+dishwasher) | "Your fryer and dishwasher are not on when they should be. I'll turn them on and raise it as urgent with the team." | §4 step 2 say box — gap script | Yes |
| Say box — wrong-way (glass washer+potwash) | "From here glass washer and pot wash already show as on, so switching them again from here won't change anything. I'm raising it as urgent with the team now, so there's no need to call back." | §0 wrong-way say: "From here it already shows as on…" | Yes |
| Say box — P1 "no need to call back" line | "You don't need to call us back; they'll pick it up as soon as they can." | Addendum S1 wording | Yes |
| Say box — bain-marie due-on | "I'll turn bain-marie on now. it goes back to its normal timetable when it's next due on." | §4: due-on circuit "it goes back" | NO — sentence case (see mismatch 2) |
| Priority indicator | "🚨 This raises a P1 — circuits should already be on. Circuits showing the wrong way." | §4 step 2 "For you" P1 banner | Yes |
| Confirm button | "Turn on 3 circuits and raise P1" | §4 step 6: "Turn on N circuits (and raise P1)" | Yes — 3 ticked (fryer, dishwasher, bainmarie) |
| Risk=Yes plan step text | Identical to risk=No plan (site 8888 has gaps/wrong-way → always P1 immediate) | §0 Decision A: risk=Yes + no faults → P2 to start | N/A — cannot test without fault-free fixture |

---

## E. kitchen_on — result card (from code analysis; API not fired in fixture run)

| State | Real text (from k170ResultHtml source) | Design text | Match? |
|---|---|---|---|
| P1 say script | "I've raised this as urgent with our team. You don't need to call us back; they'll pick it up as soon as they can. Reference ZD-XXXXX." | Addendum S1 | Yes |
| P2 say script (all confirmed) | "That's N circuits turned on. It's logged, reference ZD-XXXXX." | §4 step 7 | Yes |
| Confirmed row | "✅ Fryer: on, following its timetable" | §6 Confirmed | Yes |
| Not-confirmed row | "⏳ Fryer: sent, but it hasn't confirmed yet. We keep checking for 2 minutes." | §6 "Not confirmed yet" | Yes |
| Offline row | "❌ Fryer: not connecting to us, so nothing was sent." | §6 "Not connecting" | Yes — but note: "Couldn't reach" icon vs "not connecting" label |
| P1 priority note | "The on-call agent has been sent a text message." | §4 step 7: P1 → on-call text | Yes |
| P2 priority note | "The IoT team picks this up the next working day." | §4 step 7: P2 → IoT next day | Yes |
| Panel button note (unconfirmed or offline) | "For circuits that didn't confirm: the override button on the PowerPause panel brings each one on until the next timetable change. [guide link]" | §4 step 9: panel button | Yes |
| Decision A — raisedToP1 say script | "I've raised this as urgent with our team. You don't need to call us back; they'll pick it up as soon as they can. Reference ZD-XXXXX." | §0 Decision A: P2 raised to P1 on failure | Yes |

---

## F. kitchen_on — Zendesk ticket (from zendesk.js source)

| Element | Real text (from createKitchenSwitchTicket) | Design text | Match? |
|---|---|---|---|
| Subject (P2) | "Kitchen equipment turned on — N of N confirmed" | §8 one ticket per call | Yes |
| Subject (P1 immediate) | "URGENT: Kitchen equipment turned on — N of N confirmed" | §8 priority urgent | Yes |
| Subject (raisedToP1) | "URGENT: Kitchen equipment turned on — N of N confirmed" | §0 Decision A | Yes |
| IoT contact line (when >1h outside timetable) | "Please contact the customer to talk about changing their timetable. Reason: X. Frequency: X." | §3 scenario 2 / §4 D | Yes — goes first |
| Preamble | "[TRG] Kitchen switch ON from the OOH dashboard." | §8 shape | Yes |
| Circuit outcome (confirmed) | "  Fryer: confirmed until 23:59" | §8 shape | Yes |
| Circuit outcome (not confirmed) | "  Fryer: NOT confirmed" | §8 shape | Yes |
| Urgent reason (immediate P1) | "Urgent: kitchen fault detected (timetable gap or wrong-way state)." | §1 P1 rules | Yes |
| Urgent reason (raisedToP1) | "Urgent: customer said there is a risk to trade and Fryer did not come on." | §0 Decision A | Yes |
| S1 no-call-back line in P1 ticket | "You don't need to call us back; they'll pick it up as soon as they can." | Addendum S1 | Yes |
| Risk yes, all confirmed note | "Customer noted a risk to trade; all circuits confirmed — normal P2." | §0 Decision A stays P2 | Yes |

---

## G. kitchen_keep — plan and subsequent steps

| State | Real text | Design text | Match? |
|---|---|---|---|
| Plan step renders | NOT REACHABLE — JS crash on chip click | §5 "They want it kept on later" → plan | NO — crash blocks entirely (mismatch 1) |
| Why question | NOT REACHABLE | §4 step 4 — why asked every time (Decision D) | NO |
| How often question | NOT REACHABLE | §4 step 5 | NO |
| Result card | NOT REACHABLE | §4 step 7 | NO |

---

## H. kitchen_off — plan and subsequent steps

| State | Real text | Design text | Match? |
|---|---|---|---|
| Plan step renders | NOT REACHABLE — JS crash on chip click | §5 "They want some or all of it turned off" → plan | NO — crash blocks entirely (mismatch 1) |
| Wrong-way (shows off, customer says on) script | NOT REACHABLE (but code exists: "From here the [name] already shows as off. The customer says it's still on.") | §0 wrong-way for off direction | Cannot verify |
| Result card | NOT REACHABLE | §4 step 7 | NO |

---

## Mismatches ranked by severity

### 1. WRONG / FALSE-ENTRY — kitchen_keep and kitchen_off flows crash on entry

| Field | Detail |
|---|---|
| Severity | Wrong — both new flows are completely non-functional |
| Evidence | JS error: `TypeError: Cannot read properties of undefined (reading 'ic')`. Both `hasK170Plan` and `hasFlowPanel` are `false` after clicking each chip. The `#view` DOM area is empty. |
| Root cause | `kitchen_keep` and `kitchen_off` are defined in `FLOWR` but are absent from `CATS` and `HIDDENCATS`. `catOf('kitchen_keep')` returns `undefined`; `renderFlow()` crashes at `${c.ic}`. |
| File | `public/js/flows.js` line 20 — `HIDDENCATS` array |
| Required fix | Add two entries to `HIDDENCATS`: `{ k: 'kitchen_keep', ic: '🔌', t: 'Kitchen equipment kept on later', d: '' }` and `{ k: 'kitchen_off', ic: '🔌', t: 'Kitchen equipment turned off', d: '' }` with the correct icon and title. |
| Routes blocked | "They want it kept on later" chip (all scenarios 6–8 from the design) and "They want some or all of it turned off" chip (design scenario 10, 12–14, 22) are completely unreachable. |

### 2. WRONG — Lowercase sentence start in bain-marie due-on say box

| Field | Detail |
|---|---|
| Severity | Wrong — grammatically incorrect, visible to operator |
| Evidence | Real text: "I'll turn bain-marie on now. it goes back to its normal timetable when it's next due on." — "it" is lowercase after a full stop. |
| Root cause | In `k170PlanStep` (kitchen_on mode), the `dueT` branch constructs `they = 'it goes'` (lowercase) for a single circuit. After the first sentence "I'll turn bain-marie on now.", the next word should be capital "It". |
| File | `public/js/flows.js` line ~2225 (`sayParts.push(\`<p>I'll turn ${GrN(dueT)} on now. ${they} back...\`)`) |
| Required fix | Change `const they = dueT.length === 1 ? 'it goes' : 'they go'` to `const they = dueT.length === 1 ? 'It goes' : 'They go'`. Also update `its` and the conditional at the end of the same template. |

### 3. WORDING NIT — Double "no need to call back" in combined gap+wrong-way scenario

| Field | Detail |
|---|---|
| Severity | Nit — redundant phrasing, not incorrect |
| Evidence | When gap and wrong-way circuits both exist, the say box shows two back-to-back paragraphs: "...I'm raising it as urgent with the team now, so there's no need to call back." (end of wrong-way message) followed immediately by "You don't need to call us back; they'll pick it up as soon as they can." (S1 script). |
| Root cause | The wrong-way message in `k170PlanStep` ends with "so there's no need to call back." (line ~2217). The `isP1Immediate` branch unconditionally adds the S1 line after any P1 trigger (line ~2219). The two messages carry the same meaning back to back. |
| File | `public/js/flows.js` lines ~2217–2219 |
| Required fix | Remove "so there's no need to call back." from the end of the wrong-way message string, leaving only the shared S1 script line `'You don't need to call us back; they'll pick it up as soon as they can.'`. |
