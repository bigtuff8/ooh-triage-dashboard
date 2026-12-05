<!-- gate:contract
SECTION: What this design does
A new tile, "My kitchen equipment is all off", lets the agent turn every kitchen circuit at a site back on in one click for 30 minutes, 1 hour or 2 hours. Each circuit then goes back to its normal timetable, and nothing in the timetable is changed. A new "They want it all turned off" answer in the Kitchen equipment flow does the same in reverse. Off lasts 1 hour, 2 hours or until each circuit is next due on, so the next service is never affected. The backend sends one command per circuit in turn, and each circuit's result appears on screen as it lands. Every switch raises an IoT helpdesk ticket automatically. When the time is up the dashboard puts each circuit back to what its timetable says and adds a note to the same ticket.

SECTION: Prototype on the real screen
The prototype is the real OOH page, captured in fixture mode with the app's own stylesheet. It uses a fictional site (The Coach and Horses, 6402) and fictional ticket numbers, and nothing is sent. There are five scenarios: (1) all off, turned on, all confirmed. (2) All off, turned on, two circuits don't confirm, the customer is in service, so the panel button and then a P1. (3) Lighthouse says everything is on but the customer says it's all off. (4) Two circuits not connecting. (5) Turn it all off from the Kitchen equipment tile. Every scenario was click-tested and its screen text read back.

SECTION: The conversation, step by step
Step 1 asks the existing OOHDASH-159 risk question first, word for word: "Is there an immediate risk to trade or to anyone's health and safety?" Step 2 shows what Lighthouse can see as the outcome of that check: each circuit, whether it is on, off or not connecting, and why in plain words. The design then branches. If circuits are off and reachable, the agent asks how long the customer needs them on, confirms, and turns them on. If Lighthouse says everything is already on, the agent asks two questions the customer can answer: has anything on the fuse board tripped, and how can they tell it's all off. If nothing can be switched, the agent talks the customer through the button on the PowerPause panel, as the live kitchen flow does today. A P1 is raised only when the customer said yes to the risk question and something is still off after both the remote switch and the panel button.

SECTION: Partial results are never shown as success
Each circuit gets one of four results: confirmed (a green tick and its end time), sent but not confirmed yet (an hourglass, still checked for 2 minutes), couldn't reach (a red cross, so it wasn't turned on) or not connecting (nothing sent). The summary line counts them, for example "3 of 5 confirmed on. 2 not confirmed. The IoT team has been told on the ticket." The script says "That's done" only for confirmed circuits and names the rest. This follows the OOHDASH-102 model and the OOHDASH-144 lesson, where a result card claimed success on real failures.

SECTION: Timing and clock-change rules
Turning on never runs past a circuit's next timetable "on" time, because the circuit's own timer switches it on then anyway. Turning off never runs past its next "on" time, so the next service starts as normal. A circuit with no timetable that is turned off "until it's next due on" comes back at 07:00 the next morning. All end times are stored as UTC instants and shown in UK time. Times from Tuya are used as epoch milliseconds, never as wall-clock text, which keeps the OOHDASH-150 and OOHDASH-152 lessons. Turning on uses the heating boost clamp service unchanged: no start between 01:00 and 07:00, and every boost ends by 01:00. Sam is asked to confirm that kitchen should follow this rule (question S3).

SECTION: What the build reuses
It reuses the per-device dispatch in services/control.js, which writes switchRequested on SERVER_SCOPE through the IoT Command Gate. It also reuses the confirm and late-watch loop (switchSyncStatus plus the switch_1 or switch telemetry echo), the overrides.js timed hold and its generic Tuya revert path, the boost-window.js clamp, the OOHDASH-141 rule of a ticket on dispatch plus a note on revert, and the existing screen helpers: the say box, the "For you" box, customer answer chips, the red warning above the button, the neutral after-action card, the autolog box and the P1 warning. The only new screen element is the short list of what Lighthouse can see. James's ticket asked for this view, and it appears after the risk question as the outcome of the check.

SECTION: Where this differs from the brief, and why
The brief said "service active means P1". This design tries the remote switch first, because that takes seconds and a P1 call-back takes far longer. It raises the P1 only if something is still off after the panel button, which matches the OOHDASH-159 rev 5 rule of trying the fix first. Decision 1 lets you choose otherwise. The brief also wanted a "last seen" time on each row. That is dropped: rows say "Not connecting" instead, because raw device detail goes against the conversational principle. And the risk question uses the live OOHDASH-159 wording, not "Is the kitchen needed for service right now?", so there is still one P1 question across the dashboard.

SECTION: Decision 1, option A: switch first, P1 only if still off (recommended)
Ask the risk question first. Whatever the answer, turn the equipment on remotely. If anything is still off, talk the customer through the panel button. If it's still off after that and the risk answer was yes, raise the P1 with the per-circuit results on it. If the risk answer was no, the IoT team picks it up the next working day.

SECTION: Decision 1, option B: risk yes means P1 straight away
If the risk answer is yes, raise the P1 at once, as the literal OOHDASH-159 all-kitchen-off rule says, and also turn the equipment on remotely while the agent is on the call. The on-call agent may then call back about a kitchen that is already working.

SECTION: Decision 2, option A: new tile plus a new answer in Kitchen equipment (recommended)
Add the tile "My kitchen equipment is all off" after Kitchen equipment. The tile grid goes from 8 to 9 tiles, so it gains a third row. Bulk off is reached from the Kitchen equipment tile through a new answer, "They want it all turned off", next to "Several / all of it". Typed words such as "all the kitchen is off" also suggest the new tile.

SECTION: Decision 2, option B: no new tile
Keep 8 tiles. The existing "Several / all of it" answer in Kitchen equipment opens the new flow for both on and off. This is less visible for the most common call, but it keeps the grid unchanged.

SECTION: Decision 3, option A: 30 minutes, 1 hour or 2 hours on (recommended)
These are the same choices as heating, and they match your earlier steer for kitchen boosts. If the customer needs longer, the agent can turn it on again, and the IoT team sees each change on the ticket.

SECTION: Decision 3, option B: 1, 2 or 4 hours on
These are longer choices that fit a full service. A 4-hour boost started late in the evening would be cut at 01:00 by the clamp, which the agent would see on the confirm screen.

SECTION: Question S1 for Sam Day (P1 wording)
"For the new 'My kitchen equipment is all off' flow, we plan to use the same P1 question and ticket subject as OOHDASH-159: 'Is there an immediate risk to trade or to anyone's health and safety?' and 'Kitchen equipment off — risk to trade or health and safety — P1'. Are you happy with that, or do you want different wording for this path?"

SECTION: Question S2 for Sam Day (partial results)
"When we turn kitchen equipment on from the dashboard and some circuits don't confirm, we plan to talk the customer through the button on the PowerPause panel for those circuits first, and raise a P1 only if they are still off and the customer said there is an immediate risk to trade or health and safety. Do you agree, or should an unconfirmed circuit during service raise a P1 straight away?"

SECTION: Question S3 for Sam Day (overnight hours)
"For heating we never turn anything on between 01:00 and 07:00, and every boost ends by 01:00. Should kitchen equipment follow the same rule, for example so that fryers are never turned on remotely overnight, or do breakfast sites need kitchen equipment turned on before 07:00?"

SECTION: Question P1 for Spencer Thompson (timing)
"When the dashboard writes switchRequested on SERVER_SCOPE for a Tuya PowerPause circuit in production, how long does it usually take to reach synced, and is it safe for us to send five to ten of these one after another for the same site? On the bench it was about 2.5 seconds each."

SECTION: Question P2 for Spencer Thompson (device timers)
"When a PowerPause circuit's own Tuya timer switches it on or off, does the IoT Command Gate leave it alone, or does it re-apply the last switchRequested value? We need the timer to win at the next timetable change, so that a timed on or off from the dashboard never fights the site's timetable."

SECTION: Closed since discovery
James's PR #222 review confirmed the IoT Command Gate is live in production, which answers Spencer Q1 and makes CJ Q4 (Lighthouse Plane A) unnecessary. Q2 (any group command) was proven no in the spike. Q5 (next-on from Lighthouse) is not needed, because next-on already comes from the Tuya OpenAPI. Q8 (test site) belongs to the build phase.

DECISION: When the customer says there is a risk to trade or safety | A: Switch first, P1 only if still off after the panel button (recommended) | B: Raise the P1 straight away and switch as well
DECISION: How the agent reaches it | A: New tile plus a "They want it all turned off" answer in Kitchen equipment (recommended) | B: No new tile; use "Several / all of it" in Kitchen equipment
DECISION: How long "turn it on" lasts | A: 30 minutes, 1 hour or 2 hours, as heating (recommended) | B: 1, 2 or 4 hours
-->

# OOHDASH-170 Design — Turn all kitchen equipment on or off

**Design: 5 December 2026 | Phase: design | Ticket: OOHDASH-170 | Discovery: PR #222 (merged)**

Prototype (the real OOH page, fixture capture, five scenarios): `docs/design/OOHDASH-170-design-prototype.html` in this branch. The PR body links to it directly.

## 1. The problem and the shape

OOH users asked for one button to turn all the PowerPause kitchen circuits on or off. James's shape (ticket, 4 December 2026) is:
- a new tile, "My kitchen equipment is all off"
- a view of every circuit's on/off state
- a one-click timed "turn on" that never runs past the next timetable "on" time
- diagnostic questions when the system says on but the customer says off
- a P1 when nothing can be fixed from here
- bulk off.

The spike proved that no group command exists, so the backend sends one command per circuit while the agent makes one click. The control path is `switchRequested` on SERVER_SCOPE through the IoT Command Gate, which James has confirmed is live in production.

## 2. Flow: "My kitchen equipment is all off"

| # | Step | What the agent sees | Customer's answers (chips) |
|---|---|---|---|
| 1 | Risk question (asked before any equipment detail) | "For you" box: what trade and health and safety mean, and why we ask first. Say box: "Is there an immediate risk to trade or to anyone's health and safety?" | Yes · No |
| 2 | What Lighthouse can see | A list of each circuit's name, On / Off / Not connecting, and the reason in plain words (e.g. "it should have come on at 16:00", "its timetable has it off until 17:00"), plus "Checked at 16:20 from this site's equipment list." Known-so-far gets 🔎 lines. | (none: the next step follows) |
| 3a | Some or all off and reachable | Say: "I can see your fryer, grill … are switched off at the moment. I can turn them on from here." Ask: "how long do you need them on for?" The "For you" box gives the timetable rule and any circuit whose timetable turns it on sooner. | 30 minutes · 1 hour · 2 hours · They don't want it on |
| 3a-confirm | Confirm | Card "Turn on 5 kitchen circuits for 1 hour", one line per circuit with its own end time, then the red warning "this turns the equipment on at the site straight away…" | Buttons: **Turn on 5 circuits** · Back |
| 3a-send | Sending, one at a time | Rows fill in as each circuit answers: ◌ sending… → ✅ / ⏳ / ❌. Note: "You can keep talking to the customer while this runs." | (none) |
| 3a-result | Result | Say box first, then the "What happened" card with the ticket badge, per-circuit rows, summary line and autolog box | **Finish this issue**, or **Talk them through the panel button** if anything isn't on |
| 3b | Lighthouse says everything is on | Say: "I can see power is reaching all your kitchen equipment from our end… Could you check your main fuse board for me?" Ask: "has anything on the fuse board tripped?" | Something had tripped; resetting it fixed it · Nothing has tripped · They can't check |
| 3b-2 | How they can tell | Ask: "how can you tell it's all off?" | The appliances won't switch on · The lights on the PowerPause panel are off · Nothing in the kitchen has power, lights and sockets too |
| 3c | Panel button (nothing reachable, or after a partial result) | The live OOHDASH-159 J1 script in plain words: where the panel is, press each button **once**, don't hold it down. Ask: "have they come on?" | Yes, they've come on · No, they haven't come on · They can't find the panel |
| 4 | Outcome | The IoT ticket card, or the P1 warning plus **Raise P1**, then the P1 card | **Finish this issue** |

**Outcomes**

| Path | Outcome | Ticket subject |
|---|---|---|
| All confirmed on | Ticket raised on dispatch, IoT next working day | Kitchen equipment turned on from the dashboard |
| Some not on, panel button worked | Same ticket, IoT next working day | Kitchen equipment on — some from the dashboard, the rest from the PowerPause panel |
| Some not on, still off, risk = yes | P1 | Kitchen equipment off — risk to trade or health and safety — P1 |
| Some not on, still off, risk = no | Ticket, IoT next working day | Kitchen equipment off — no immediate risk |
| Customer doesn't want it on | Ticket | Kitchen equipment off — customer didn't want it turned on |
| Fuse board had tripped, fixed | Ticket | Kitchen equipment off — fuse board tripped, fixed on site |
| Lighthouse says on, risk = yes | P1 (plus "please also call your electrician" if lights and sockets are off too) | Kitchen equipment off — risk to trade or health and safety — P1 |
| Lighthouse says on, risk = no | Ticket | Kitchen equipment off — Lighthouse shows power on, no immediate risk |

## 3. Flow: turn it all off (from Kitchen equipment)

| # | Step | What the agent sees | Answers / buttons |
|---|---|---|---|
| 1 | Picker (existing) | Existing chips plus the new **They want it all turned off** | — |
| 2 | Until when | The state list. Say: "I can turn your kitchen equipment off from here. Each piece comes back on by itself when it's next due on its timetable, so it's ready for your next service." Ask: "until when do you need it off?" | 1 hour · 2 hours · Until it's next due on |
| 3 | Confirm | One line per circuit with its own end time (e.g. "Bain-marie: off until 17:00", "Dishwasher: off until 07:00 tomorrow"), then the red warning "…including anything that's cooking or washing…" | **Turn off 5 circuits** · Back |
| 4 | Sending + result | The same live rows and the same "What happened" card as turning on | **Finish this issue** |

There is no risk question on the off path, because no P1 can follow from turning equipment off on request. Only circuits that are on are sent a command. Circuits that are already off are listed but not touched.

## 4. Per-circuit result model

| Result | Icon | Row text | Counts as done? |
|---|---|---|---|
| CONFIRMED (switchSyncStatus synced plus the telemetry echo after dispatch) | ✅ | "Fryer: on until 17:20" | Yes |
| INDETERMINATE (sent, no echo within the confirm limit; late-watch continues for 2 minutes) | ⏳ | "sent, but it hasn't confirmed yet. We keep checking for 2 minutes." | No |
| EXPLICIT NON-DELIVERY (rejected, or the gate couldn't be reached) | ❌ | "we couldn't reach it, so it wasn't turned on." | No |
| Not connecting before sending (offline) | — | "not connecting to us, so nothing was sent." | No |
| Already in the requested state | ✅ | "already on" (no write, honest no-op as in control.js) | Yes |

If a ⏳ circuit confirms late, the late-watch updates the ticket. The screen does not change after the issue is finished. Older-site circuits with no on/off reading are "Not connecting / can't tell" and take the panel-button path.

## 5. Timing rules

| Rule | Detail |
|---|---|
| Turn-on end per circuit | The earliest of: the chosen duration, the circuit's next timetable "on" time (nextOn), and the next 01:00 (clamp service) |
| Turn-on start window | Refused between 01:00 and 07:00 (heating rule, pending Sam S3); the agent gets the panel-button path instead |
| Turn-off end per circuit | The earlier of the chosen duration and the circuit's nextOn; "Until it's next due on" means nextOn, or 07:00 the next morning when there is no timetable |
| What happens at the end | The overrides.js revert writes the state **the timetable expects at that moment** (on inside an on-period, off outside it), not blindly the value from before. It then adds a note to the same Zendesk ticket. |
| Clock source | Tuya schedule times as epoch ms (atMs). All revertAt values are stored as UTC ISO, shown with Europe/London formatting and "tomorrow" when the day differs. The two-candidate DST probe in boost-window.js is unchanged. |
| Long off periods | "Until it's next due on" can be more than 11 hours away. The build must check the overrides.js retry window for holds longer than the heating 11-hour cap. If needed, end at 07:00, which is safe because the revert writes the timetable state. |

## 6. Backend shape (for the build plan, not decided here)

The build adds one new route that takes a site, a direction, a duration key and the list of circuits. It calls the existing per-device dispatch in turn and returns each circuit's result as it settles. The UI polls the existing `/control/actions/:id` for each circuit, so the screen stays responsive. There is one Zendesk ticket per bulk action (OOHDASH-141 pattern) and one overrides.js hold per circuit, all linked to that ticket. Kill-switch, writes-disabled and refrigeration deny guards apply unchanged, because only kind `kitchen` circuits are ever targeted.

## 7. Wording checks done

- The words revert, fallback, setpoint, forced, caller and operator appear nowhere on screen. "Holding it down" is the live, physical button wording.
- "Customer" is used throughout. There is one green script box per step, and the blue "For you" box is visibly different.
- "That's done" is used only for confirmed circuits. The ticket number is always shown. There's no "no action" after an action.
- Pub name in the state-list heading. Times are dynamic (next timetable "on" time), not fixed, except 07:00 for circuits with no timetable.
- Every answer chip is something the customer can answer.

## 8. Open questions

| # | To | Question (verbatim in the header) | Blocks |
|---|---|---|---|
| S1 | Sam Day | P1 wording same as OOHDASH-159? | Build copy |
| S2 | Sam Day | Partial result: panel button first, then P1? | Build logic |
| S3 | Sam Day | Kitchen on between 01:00 and 07:00? | Clamp rule |
| P1 | Spencer Thompson | Prod round-trip and back-to-back writes | Confirm-limit sizing |
| P2 | Spencer Thompson | Does the gate re-apply switchRequested over the device timer? | Timing rule, build |
