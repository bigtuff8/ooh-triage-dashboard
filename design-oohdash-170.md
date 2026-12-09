<!-- gate:contract
SECTION: What changed in revision 2
You chose 1 = B, 2 = A and 3 = A on PR #227, and asked that the script be timetable-aware. Revision 2 does that. Every circuit is now checked against its timetable before anything is said. If any circuit should already be on, the agent is told so in plain words, tries to turn the equipment on, and raises a P1 at the same press of the button, because the gap points to a fault. If nothing is due on yet, it's the low-risk case: the agent turns it on early and a P2 ticket tells the IoT team, the same as turning on one piece of equipment. A risk "yes" still raises a P1 straight away (your option B). The customer is told they don't need to call back. The prototype now has seven scenarios, including the split case, and every path was click-tested again.

SECTION: Prototype on the real screen
The prototype is the real OOH page, captured in fixture mode with the app's own stylesheet. The site is fictional (The Coach and Horses, 6402), the ticket numbers are fictional, and nothing is sent. Pick a scenario from the bar at the top: (1) all off and none due on yet, so P2. (2) All off and all should be on, so P1 and switch-on together. (3) Split, with two circuits that should be on, one with no timetable and two not due, and two that don't confirm. (4) Lighthouse says on but the customer says off. (5) Two not connecting, one of which should be on. (6) We turned it off from here earlier. (7) Turn it all off. Answer "Yes" to the risk question on scenario 1 to see a risk-only P1.

SECTION: How each circuit is checked
Lighthouse already reads every kitchen circuit's state and timetable, including circuits that aren't connecting. Each circuit gets one of five labels in a new "Timetable" column. Should be on: the timetable has it on now, or it has no timetable and is meant to be on all the time. Not due on yet: the timetable has it off until a time shown. Off from here: we turned it off from the dashboard earlier. Can't tell: its timetable can't be read. Because the customer has rung to say it's all off, any circuit labelled "Should be on" is a gap, whether Lighthouse reads it as off, as on, or can't reach it.

SECTION: When it's a P1 and when it's a P2
It's a P1 if the customer says there is an immediate risk to trade or health and safety, or if any circuit should be on by its timetable. Otherwise it's a P2, and the IoT team is always told on the ticket. The P1 is raised when the agent presses "Turn on and raise P1", at the same time as the switch-on, so nobody waits for the result first. The urgent reason is filled in by the dashboard from what it can see, and the agent can add to it. If something still won't come on after the panel button, that is added to the same ticket. The priority doesn't change.

SECTION: What the agent says in each case
Nothing due on: "Your kitchen equipment is off because it isn't due on yet. The timetable turns the first of it on at 17:00. I can turn it on early from here, for a set time." Something should be on: "Your fryer and grill should already be on: the timetable turned them on at 16:00. As they aren't on, there may be a fault with that equipment. I'd like to try turning them on from here now. At the same time, I'm raising it as urgent with our team. You don't need to call us back; they'll pick it up as soon as they can." In a split, both are said, with the gap first. Circuits that should already be on need no time chosen: they're turned on and then follow their timetable.

SECTION: Lighthouse says on but the customer says off
Power is reaching the circuits, so the agent first asks whether anything on the fuse board has tripped, which the customer can fix in seconds. If resetting it fixes things, it's a P2. If not, the agent asks how the customer can tell it's off. Then it's a P1 if the timetable says the equipment should be on, or if there's a risk to trade or safety. Otherwise it's a P2. If the lights and sockets are off too, the customer is also told to call their electrician.

SECTION: Partial results are never shown as success
Each circuit gets one of four results: confirmed (a green tick and its end time), sent but not confirmed yet (an hourglass, still checked for 2 minutes), couldn't reach (a red cross) or not connecting (nothing sent). The summary counts them. The script says "That's done" only for confirmed circuits and names the rest, then goes to the panel button for those. On a P2, the script also tells the customer that a circuit not due on yet will still come on by itself at its timetable time.

SECTION: Timing rules
Circuits that aren't due on yet are turned on for 30 minutes, 1 hour or 2 hours (decision 3 = A), or until their timetable turns them on, whichever comes first. A circuit that should be on is turned on until its next timetable "off" time, when the dashboard puts it back to what the timetable says. So this doesn't rely on the device's own timer. A circuit with no timetable is simply turned on and stays on. Turning off never runs past a circuit's next "on" time. Nothing is turned on between 01:00 and 07:00 (Sam S3), and every time is stored as an exact instant and shown in UK time.

SECTION: Have we covered every scenario?
Section 3 of the document lists 18 cases. Four of them needed a call from me where your comment didn't settle it, and each has a recommended answer below for you to confirm. (1) Risk yes when nothing is due on: P1, as decision 1 = B says. (2) A circuit whose timetable can't be read: treated as not due, with the script saying so. (3) The customer doesn't want it turned on but something should be on: still a P1, because the fault is visible. (4) A circuit we turned off from the dashboard earlier is not a gap, so it doesn't raise a P1. The agent offers to put it back to normal.

SECTION: Decisions already taken (PR #227)
Decision 1 = B: risk yes raises a P1 straight away, and the equipment is still turned on. Decision 2 = A: a new tile, "My kitchen equipment is all off", plus a "They want it all turned off" answer in Kitchen equipment. Decision 3 = A: 30 minutes, 1 hour or 2 hours. Revision 2 adds your timetable rule: a P1 for any circuit that should be on and isn't, and a P2 when nothing is due on.

SECTION: Question S1 for Sam Day (P1 script)
"For kitchen equipment that should already be on by its timetable but is off, we plan to tell the customer: 'I'm raising it as urgent with our team, so they can check the equipment. You don't need to call us back; they'll pick it up as soon as they can.' The OOHDASH-159 P1 script says 'Someone from our on-call team will call you back shortly.' Which should the kitchen P1 use, and does the on-call team call the site back on these?"

SECTION: Question S2 for Sam Day (P2 when nothing is due on)
"When all the kitchen equipment is off only because it isn't due on yet, and the customer has no immediate risk, we turn it on early from the dashboard and raise a P2 for the IoT team, the same as for one piece of equipment. If some of it then doesn't come on, even with the panel button, we keep it a P2, because it will come on by itself at its timetable time. Do you agree?"

SECTION: Question S3 for Sam Day (overnight hours)
"For heating we never turn anything on between 01:00 and 07:00, and every boost ends by 01:00. Should kitchen equipment follow the same rule, or do breakfast sites need kitchen equipment turned on before 07:00?"

SECTION: Question P1 for Spencer Thompson (timing)
"When the dashboard writes switchRequested on SERVER_SCOPE for a Tuya PowerPause circuit in production, how long does it usually take to reach synced, and is it safe for us to send five to ten of these one after another for the same site? On the bench it was about 2.5 seconds each."

SECTION: Question P2 for Spencer Thompson (device timers)
"When a PowerPause circuit's own Tuya timer switches it on or off, does the IoT Command Gate leave it alone, or does it re-apply the last switchRequested value? Our dashboard puts each circuit back to its timetable state when a timed switch ends, but we need to know whether the gate could fight the device's timer in between."

DECISION: Risk yes when nothing is due on yet | A: P1, as decision 1 = B (recommended) | B: P2, as nothing should be on
DECISION: A circuit whose timetable can't be read | A: Treat as not due; P2 unless risk yes; script says we can't read it (recommended) | B: Treat as should be on; P1
DECISION: The customer doesn't want it on, but something should be on | A: Still a P1, because the fault is visible (recommended) | B: P2, as the customer doesn't need it tonight
-->

# OOHDASH-170 Design, revision 2: Turn all kitchen equipment on or off

**Design: 5 December 2026, revision 2 on 9 December 2026 | Phase: design | Ticket: OOHDASH-170 | Discovery: PR #222 (merged) | Gate: PR #227**

Prototype: the real OOH page in fixture capture, with seven scenarios, at `docs/design/OOHDASH-170-design-prototype.html` in this branch. The PR body links to it directly.

## 1. Decisions and the rule they make

| Decision (PR #227) | Chosen |
|---|---|
| 1. Risk to trade or safety | **B**: P1 straight away, and switch on as well |
| 2. How the agent reaches it | **A**: new tile plus "They want it all turned off" in Kitchen equipment |
| 3. Turn-on durations | **A**: 30 minutes, 1 hour, 2 hours |
| James's comment | The script must be timetable-aware. Any circuit that should be on but isn't gives a P1 in parallel with the switch-on. With all off and none due, it's a P2 (as for one circuit), and the team is always told. |

**The rule.** It's a **P1** if the risk answer is yes, **or** any circuit's timetable says it should be on now. Otherwise it's a **P2**. One ticket per call. The priority is fixed when the agent presses the button, and later results (late confirmations, panel button) are added to the same ticket.

## 2. How each circuit is checked

This uses the live `kitchenCircuitVerdict` and the schedule state in `services/tuya-read.js`. The schedule state is evaluated even for circuits that aren't connecting.

| Timetable label (new column) | From | Meaning for an "all off" call |
|---|---|---|
| Should be on (red when not on) | schedule `on` (verdicts A, B, E) or `none` (verdict D, B-unscheduled) | **Gap**: P1 |
| Not due on yet | schedule `off` (verdict C, B-outside) | Low risk: P2 |
| Off from here | an active overrides.js off-hold from the dashboard | Explained by us, not a gap: P2. Offer "back to normal" |
| Can't tell | schedule `off-only` / `unavailable`, or an older site with no reading | Treated as not due (decision pending): P2 unless risk yes |

## 3. Scenario matrix: have we covered them all?

| # | Situation | What the agent does | Priority |
|---|---|---|---|
| 1 | All off, none due on yet | Explain it isn't due, offer to turn it on early, choose a time | P2 |
| 2 | All off, all should be on | Explain they should be on (possible fault), "Turn on and raise P1", no time to choose | P1 |
| 3 | Split: some should be on, some not due | Gap first, then not-due; one button turns all on and raises the P1; time chosen for the not-due ones | P1 |
| 4 | A circuit with no timetable is off | It "should be on all the time", so it's a gap | P1 |
| 5 | Lighthouse says on, customer says off, timetable says on | Fuse board, then how they can tell, then P1 | P1 (P2 if the fuse board fixed it) |
| 6 | Lighthouse says on, customer says off, not due (on from the panel outside hours) | Same questions | P2 |
| 7 | Not connecting, and should be on | Can't switch; panel button; gap | P1 |
| 8 | Not connecting, and not due | Can't switch; panel button | P2 |
| 9 | Nothing reachable at all | "Raise P1, then the panel button", or the panel button straight away on a P2 | P1 or P2 |
| 10 | Some don't confirm (⏳ or ❌) | Panel button for those; result added to the ticket | Unchanged |
| 11 | Panel button works / fails / can't find panel | Added to the same ticket. On a P2, the not-due circuits will still come on at their time | Unchanged |
| 12 | Risk yes, nothing due | Turn on and raise P1 (decision pending) | P1 |
| 13 | Customer doesn't want it on, nothing due | Log it | P2 |
| 14 | Customer doesn't want it on, something should be on | Raise P1 only (decision pending) | P1 |
| 15 | We turned it off from here earlier | "Back to normal now", which ends the hold | P2 |
| 16 | Timetable can't be read | Treated as not due, said plainly (decision pending) | P2 unless risk yes |
| 17 | Call between 01:00 and 07:00 | No remote turn-on (Sam S3); panel button | By the rule |
| 18 | Turn it all off on request | Kitchen equipment, then "They want it all turned off"; no risk question | P2 |

## 4. Flow: "My kitchen equipment is all off"

| # | Step | What the agent sees | Customer's answers |
|---|---|---|---|
| 1 | Risk question first | "For you": what trade and H&S mean; yes is a P1, and so is any circuit that should already be on | Yes · No |
| 2 | The check | Known-so-far lines (🔎 "Fryer and Grill should be on by their timetable but aren't"), then the list: Equipment · Now · Timetable · Why | — |
| 3 | The plan | One Say box: the gap (if any), then the parallel P1 and "you don't need to call us back", then held, not-due and not-connecting circuits. "For you" says "This will be a P1 / This is a P2" and why | Not-due present: 30 minutes · 1 hour · 2 hours · They don't want it on. Gap only: Yes, turn them on · They don't want it on |
| 4 | Confirm | One line per circuit with its own end. The red warning. On a P1, the P1 warning plus "Why is this urgent?", pre-filled from the check | **Turn on N circuits and raise P1** (red) or **Turn on N circuits** · Back |
| 5 | Sending | Rows fill in one circuit at a time; "P1 raised" in the heading on a P1 | — |
| 6 | Result | Say first, then the What happened card, the summary, and the P1 or P2 autolog | **Finish this issue** or **Talk them through the panel button** |
| 7 | Panel button | Live OOHDASH-159 J1 wording; press once, don't hold | Yes · No · Can't find the panel, then added to the ticket |

Ticket subjects start with the priority: "P1: Kitchen equipment off — should be on by its timetable, or risk to trade or health and safety" and "P2: Kitchen equipment turned on early from the dashboard". The exact subjects follow the OOHDASH-141 ticket-on-dispatch pattern.

## 5. Flow: turn it all off (from Kitchen equipment)

Unchanged from revision 1, except that the ticket is now named a P2. The steps are: the new chip "They want it all turned off", then "until when" (1 hour · 2 hours · Until it's next due on), then a confirm card with each circuit's own end time, then the result card. Only circuits that are on are sent a command, and there's no risk question.

## 6. Per-circuit result model

| Result | Icon | Row text | Counts as done? |
|---|---|---|---|
| CONFIRMED (switchSyncStatus synced plus the telemetry echo) | ✅ | "Fryer: on until 17:20" or "on, then follows its timetable (off at 23:00)" | Yes |
| INDETERMINATE (no echo within the confirm limit; late-watch continues for 2 minutes) | ⏳ | "sent, but it hasn't confirmed yet. We keep checking for 2 minutes." | No |
| EXPLICIT NON-DELIVERY | ❌ | "we couldn't reach it, so it wasn't turned on." | No |
| Not connecting before sending | — | "not connecting to us, so nothing was sent." | No |
| Already in the requested state | ✅ | "already on" (no write) | Yes |

## 7. Timing rules

| Circuit | Turn-on end | What happens at the end |
|---|---|---|
| Not due on yet | The earliest of: the chosen duration, its next timetable "on" time, and 01:00 | The overrides.js revert writes the timetable state |
| Should be on (timetable on) | Its next timetable "off" time | The revert writes off. It doesn't rely on the device timer (Spencer P2 still asked) |
| Should be on (no timetable) | No end: on is its normal state | No hold |
| Off from here | The off-hold ends now | Back to the timetable |
| Turn-off | The earlier of the chosen duration and its next "on" time; 07:00 tomorrow with no timetable | The revert writes the timetable state |

No remote turn-on starts between 01:00 and 07:00 (heating rule, pending Sam S3). Tuya times are used as epoch ms. revertAt is stored as UTC and shown in UK time. The boost-window.js DST probe is unchanged. Holds longer than the heating 11-hour cap (e.g. off until 11:00 tomorrow) need the overrides.js retry window checked in the build. If needed, end them at 07:00, which is safe because the revert writes the timetable state.

## 8. Backend shape (for the build plan, not decided here)

One new route takes a site, a direction, a duration key and the circuits. It reads the verdicts server-side, decides P1 or P2 by the rule in section 1, and creates the one Zendesk ticket, `urgent` with the P1 text on a P1 and `normal` otherwise. It then calls the existing per-device dispatch for each circuit in turn and returns each result as it settles, and the UI polls `/control/actions/:id`. The overrides.js holds are linked to the ticket. The kill-switch, writes-disabled and refrigeration guards are unchanged.

## 9. Wording checks done

- Screen text for every path was dumped and read back after the click-test. Fixes: "it're" became "it's"; "I'll try" before the question became "I'd like to try"; the five-circuit takeover sentence was shortened.
- No revert, fallback, setpoint, forced, caller or operator on screen. "Customer" throughout. One Say box per step. The ticket number is always shown. "That's done" is used only for confirmed circuits.
- The pub name is in the list heading. Every chip is customer-answerable.

## 10. Open questions

| # | To | Question (verbatim in the header) | Blocks |
|---|---|---|---|
| S1 | Sam Day | P1 script: "you don't need to call back" or "on-call will call you back"? | Build copy |
| S2 | Sam Day | A P2 stays a P2 if some of it still won't come on | Build logic |
| S3 | Sam Day | Kitchen turn-on between 01:00 and 07:00? | Clamp rule |
| P1 | Spencer Thompson | Prod round-trip and back-to-back writes | Confirm-limit sizing |
| P2 | Spencer Thompson | Does the gate re-apply switchRequested over the device timer? | Timing rule |
| D-A/B/C | James | The three decisions in the header (risk yes with nothing due; unreadable timetable; doesn't want it on with a gap) | Build logic |
