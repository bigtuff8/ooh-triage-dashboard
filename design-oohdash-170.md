<!-- gate:contract
SECTION: What changed in revision 3
Your 10 December comments are all built into the prototype. (1) There's no fixed 30 minutes, 1 hour or 2 hours any more. The options depend on the time of the call against each circuit's own timetable. Before it's due on, the agent offers "on now until it's due on", so the timetable takes over with no gap. After it has gone off for the day, or to keep it on later, the agent picks a clock time, up to 01:00. (2) If that means more than an hour outside the timetable, the agent asks why and whether it's a one-off or regular, and the ticket tells the IoT team to contact the customer about changing their timetable. (3) A tick box on every circuit lets the agent switch only the ones the customer wants, without leaving the flow. This works for turning on, keeping on and turning off. (4) If Lighthouse already shows the state the customer is asking for, the agent can still send the instruction again. The script says it already looks right from here, that the agent will try anyway, and that it's being raised as a P1 in parallel, with no need to call back.

SECTION: Prototype on the real screen
The prototype is the real OOH page, captured in fixture mode, with a fictional site and fictional tickets, and nothing is sent. Each of the ten scenarios has its own call time. (1) 16:20, everything due on within the hour. (2) 13:00, hours before it's due, so the agent asks why. (3) 23:20, after it went off for the day. (4) 16:20, everything should be on, so it's a P1. (5) The split case. (6) Lighthouse shows it on but the customer says off. (7) Not connecting. (8) We turned it off from here earlier. (9) 22:40, keep it on later. (10) Turn some or all of it off: tick the bain-marie (Lighthouse shows it off, the customer says it's on) to see the P1. Untick boxes in any scenario to see the script change.

SECTION: The time of day decides the options
Each circuit is placed by the time of the call against its own timetable. "Due on later today" means its next on time is before 01:00, so the offer is "on now until it's due on" and the timetable takes over with no gap. "Finished for the day" means its next on time is tomorrow, so the agent picks a clock time on the half hour, up to 01:00. "Goes off soon" is a circuit that's on now, reached through "They want it kept on later". The agent picks a time after its off time, up to 01:00. "Should be on" means it's broken or showing the wrong way, which makes it a P1 with no time to choose. When the gap before a circuit is due on is more than an hour, the agent can also offer "only for part of that time".

SECTION: Asking why, and asking the IoT team to call
The agent asks why when a circuit will be on for more than an hour outside its timetable. On your note, they also ask every time a customer wants equipment back on after its normal off time, or kept on later (decision D). The reasons are answers the customer can give: opening earlier, staying open later, a private event, prep or a delivery, cleaning down, or something else, with a box for their own words. Then the agent asks whether it's just for today or needed regularly. If it's more than an hour, the ticket starts with "please contact the customer to talk about changing their timetable". It also gives the times, the reason and how often. The customer is told the team will get in touch. It stays a P2.

SECTION: Choosing only some of the circuits
Every circuit in the list has a tick box. In "all off" everything that can be switched starts ticked. In "kept on later" the circuits going off soon start ticked. In "turned off" the circuits that are on start ticked. The script, the question and the confirm card follow whatever is ticked. Circuits that aren't connecting, or that stay on anyway, can't be ticked. Unticking a circuit that should be on doesn't remove the P1, because the fault is still there (decision C).

SECTION: Lighthouse shows one thing, the customer says another
The agent can send the instruction again even when Lighthouse already shows the circuit in the state the customer wants. The script says it already looks on (or off) from here, that the agent will try anyway, and that it's being raised as urgent in parallel, with no need to call back. That's always a P1, in both directions. After sending, the agent asks the customer whether it has come on (or gone off). If it's still off, the agent asks about the fuse board, and the answer is added to the P1. If it's still on, the customer is asked to switch it off at the appliance, if it's safe. The agent is told not to use the panel button for these circuits, because pressing it could turn them off. A resent circuit is never counted as "confirmed". The result says only the customer can tell us.

SECTION: When it's a P1 and when it's a P2
It's a P1 if any of three things is true. The risk answer is yes (decision 1 = B). A circuit should be on by its timetable but isn't. Or Lighthouse shows the state the customer is asking for. The P1 is raised at the same press as the switch, and the urgent reason is filled in from what the dashboard can see. Everything else is a P2, and the IoT team is always told. This changes one revision 2 case: "Lighthouse shows on, nothing due" was a P2, and is now a P1, as your comment says.

SECTION: Have we covered every scenario?
Section 3 lists 24 cases. All ten prototype scenarios were click-tested on 19 paths, and the screen text was read back. Ten wording faults were found and fixed. One of them counted a resent circuit as "confirmed", which would have been a false success. Five calls need you: the three from revision 2, still open, and two new ones below. One small addition is mine and easy to strike: the "just today or regularly?" question. I added it because it tells the IoT team whether the timetable is actually wrong.

SECTION: Decisions already taken (PR #227)
Decision 1 = B: risk yes raises a P1 straight away, and the equipment is still switched. Decision 2 = A: a new tile, "My kitchen equipment is all off", plus new answers in Kitchen equipment. The answer has been renamed "They want some or all of it turned off", and "They want it kept on later" has been added. Decision 3 = A (30 minutes, 1 hour, 2 hours) is replaced by the time-of-day options in revision 3. The "more than an hour" limit is a setting, so it can change without a rebuild.

SECTION: Question S1 for Sam Day (P1 script)
"For kitchen equipment that should already be on but is off, or that shows the wrong way on our dashboard, we plan to tell the customer: 'I'm raising it as urgent with our team, so they can check the equipment. You don't need to call us back; they'll pick it up as soon as they can.' The OOHDASH-159 P1 script says 'Someone from our on-call team will call you back shortly.' Which should the kitchen P1 use, and does the on-call team call the site back on these?"

SECTION: Question S2 for Sam Day (P2 and timetable contact)
"When kitchen equipment is off only because it isn't due on yet, we turn it on from the dashboard and raise a P2. If it'll be more than an hour outside its timetable, the ticket asks the IoT team to contact the customer about changing their timetable. Is that the right team to make that call? And if some of the equipment then doesn't come on, even with the panel button, is it right that it stays a P2?"

SECTION: Question S3 for Sam Day (overnight hours)
"For heating we never turn anything on between 01:00 and 07:00, and every boost ends by 01:00. Kitchen equipment follows the same rule in this design, so 01:00 is the latest 'keep on' time. Is that right, or do some sites need kitchen equipment later, or before 07:00 for breakfast?"

SECTION: Question P1 for Spencer Thompson (timing)
"When the dashboard writes switchRequested on SERVER_SCOPE for a Tuya PowerPause circuit in production, how long does it usually take to reach synced? Is it safe for us to send five to ten of these one after another for the same site? And when the value already matches (Lighthouse shows it on and we send on again), does the gate still send it to the device, or does it skip it?"

SECTION: Question P2 for Spencer Thompson (device timers)
"When a PowerPause circuit's own Tuya timer switches it on or off, does the IoT Command Gate leave it alone, or does it re-apply the last switchRequested value? Our dashboard puts each circuit back to its timetable state when a timed switch ends. We need to know whether the gate could fight the device's timer in between."

DECISION: Risk yes when nothing is due on yet | A: P1, as decision 1 = B (recommended) | B: P2, as nothing should be on
DECISION: A circuit whose timetable can't be read | A: Treat as not due; the agent picks a time; P2 unless risk yes (recommended) | B: Treat as should be on; P1
DECISION: The customer doesn't want it on, but something should be on or shows the wrong way | A: Still a P1, because the fault is visible (recommended) | B: P2, as the customer doesn't need it tonight
DECISION: Asking why after it has gone off, or when keeping it on later | A: Ask every time, and ask the IoT team to call only when it's more than an hour (my reading of your note) (recommended) | B: Ask only when it's more than an hour, the same as before it's due on
DECISION: Kitchen equipment "Several / all of it", which today goes to the panel-button script | A: Send it into the new flow with the tick boxes, so there's one way to switch several circuits (recommended) | B: Leave it as it is for now
-->

# OOHDASH-170 Design, revision 3: Turn kitchen equipment on or off, several at once

**Design: 5 December 2026. Revision 2: 9 December 2026. Revision 3: 10 December 2026. Phase: design. Ticket: OOHDASH-170. Discovery: PR #222 (merged). Gate: PR #227.**

Prototype: the real OOH page in fixture capture, with ten scenarios, each at its own call time. It's at `docs/design/OOHDASH-170-design-prototype.html` in this branch, and the PR body links to it directly.

## 0. Final decisions (17 December 2026), which override anything below

James answered in chat after PR #227 merged. Where the text below says otherwise, this section wins.

| # | Decision | What the build does |
|---|---|---|
| A | Risk yes when nothing is due on yet | **P2, then P1 if it fails.** If every ticked circuit confirms, it stays a P2 and the IoT team is told. If any ticked circuit doesn't come on (not confirmed after the 2-minute check, couldn't reach, or not connecting), the same ticket is raised to a P1 with the reason "customer said there's a risk to trade; circuit X didn't come on". The P1 is raised after the result, not at the moment of switching. Risk yes alongside a real fault (a gap, or shows the wrong way) is still a P1 straight away |
| B | A timetable we can't read | Treat it as not due; the agent picks a clock time; P2 unless one of the P1 rules applies |
| C | The customer doesn't want it on, but there's a gap or it shows the wrong way | Still a P1, because the fault is visible |
| D | Asking why after it has gone off, or when keeping it on later | Ask every time; the ticket asks the IoT team to contact the customer only when it's more than an hour |
| E | Kitchen equipment "Several / all of it" | Goes into the new tick-box flow, replacing the old panel-button script |
| Wrong way | Lighthouse already shows the state the customer wants | **Send nothing.** A same-value write doesn't reach the device, so there's no "send it again". The Say box says: "From here it already shows as on, so switching it again from here won't change anything. I'm raising it as urgent with the team now, so there's no need to call back." Then the fuse-board check (or, for off, switch it off at the appliance if it's safe) and a P1. These circuits can't be ticked to switch, and no "sent again" result exists |
| Spencer P1 | Is the switch path working in production? | Yes (James, 17 Dec). Not a build blocker |
| Sam S3 | 01:00 as the latest time | Confirmed |

Still open for the build: Sam S1 (P1 call-back wording), Sam S2 (right team for the timetable call), Spencer timing and back-to-back writes, Spencer P2 (device timers).

## 1. The rules

| Rule | Source |
|---|---|
| **P1** if the risk answer is yes, or a circuit should be on and isn't, or Lighthouse shows the state the customer is asking for. Otherwise **P2**, and the IoT team is always told. One ticket per call. | D1 = B, 9 Dec and 10 Dec comments |
| The turn-on options depend on the time of the call against each circuit's timetable. There are no fixed durations. | 10 Dec comment (replaces D3 = A) |
| More than an hour outside the timetable: the agent asks why and how often, and the ticket asks the IoT team to contact the customer about a timetable change | 10 Dec comment |
| Tick boxes let the agent switch only some circuits, in all three directions | 10 Dec comment |
| When Lighthouse shows the state the customer is asking for, nothing is sent (a same-value write doesn't reach the device); the agent says so, checks the fuse board or appliance, and raises a P1; the customer needn't call back | 10 Dec comment, 17 Dec decision |
| Nothing is turned on later than 01:00 | Confirmed 17 Dec |

## 2. How each circuit is placed

This uses the live `kitchenCircuitVerdict` and the schedule state in `services/tuya-read.js`, plus each circuit's next "on" and "off" times from its timetable.

| Place (Timetable column) | From the data | What the agent can offer | Priority on its own |
|---|---|---|---|
| Should be on (red) | schedule `on` or `none`, and off or not connecting | Turn on; it then follows its timetable | P1 |
| Shows the wrong way | On when the customer says off, or off when they say on | Nothing sent; say it already shows that way, check with the customer | P1 |
| Due on at HH:MM | schedule `off`, next on before 01:00 | "On now until it's due on". If that's more than an hour, also "only for part of that time" | P2 |
| Finished for the day | schedule `off`, next on tomorrow | Until a clock time on the half hour, up to 01:00 | P2 |
| On until HH:MM (in "kept on later") | schedule `on`, on now | Kept on until a clock time after its off time, up to 01:00 | P2 |
| No timetable (in "kept on later") | schedule `none`, on now | Nothing; it stays on anyway, so it can't be ticked | none |
| Off from here | An active overrides.js off-hold | Back to normal now | P2 |
| Can't tell | schedule `off-only` or `unavailable` | Until a clock time (decision B) | P2 unless risk yes |

**Time outside the timetable**, used for the one-hour test: for "due on", it's from now until the chosen end or the due-on time. For "finished for the day", it's from now until the chosen end. For "kept on later", it's from the timetable's off time until the chosen end. The highest value across the ticked circuits is the one used.

## 3. Scenario matrix: have we covered them all?

| # | Situation | What the agent does | Priority |
|---|---|---|---|
| 1 | All off, all due on within the hour | "On now until it's due on"; no why | P2 |
| 2 | All off, due on in more than an hour | "Until it's due on" or "only for part of that time"; then why and how often; the ticket asks the IoT team to call the customer | P2 |
| 3 | Only part of the time, ending within the hour | No why | P2 |
| 4 | After it went off, back on for up to an hour | Clock time; why asked (decision D); no call | P2 |
| 5 | After it went off, back on for more than an hour | Clock time; why; the IoT team calls the customer | P2 |
| 6 | Keep on later, up to an hour past the off time | Clock time; why asked (decision D); no call | P2 |
| 7 | Keep on later, more than an hour | Clock time; why; the IoT team calls the customer | P2 |
| 8 | Keep on later, plus a circuit that already went off | Tick it; same clock time; its time is measured from now | P2 |
| 9 | Should be on, all off | Turn on and raise P1; no time | P1 |
| 10 | Split: some should be on, some due later | Gap first; one press turns all on and raises the P1 | P1 |
| 11 | No timetable and off | Should be on all the time, so it's a gap | P1 |
| 12 | Lighthouse shows on, customer says off | Nothing sent, P1, check with the customer, fuse board, electrician if no power at all | P1 |
| 13 | Lighthouse shows off, customer says on, wants it off | Can't be ticked; nothing sent; P1; check; switch off at the appliance if safe | P1 |
| 14 | Lighthouse shows on, not due, customer says off | Nothing sent; P1 (was P2 in revision 2) | P1 |
| 15 | Not connecting, should be on | Can't switch; panel button; gap | P1 |
| 16 | Not connecting, not due | Can't switch; panel button | P2 |
| 17 | Nothing reachable | "Raise P1 only", or the panel button on a P2 | P1 or P2 |
| 18 | Some don't confirm (⏳ or ❌) | Panel button for those; added to the ticket | Unchanged |
| 19 | Customer only needs some of it | Untick the rest; the script names only those ticked | By the rule |
| 20 | Risk yes, nothing due | Turn on; P2 if all confirm, raised to P1 if any doesn't come on (decision A) | P2, then P1 on failure |
| 21 | Doesn't want it on, nothing due | Log it | P2 |
| 22 | Doesn't want it on, something should be on or shows the wrong way | Raise P1 only (decision C) | P1 |
| 23 | We turned it off from here earlier | Back to normal now | P2 |
| 24 | A call after 01:00, or after-close slots run out | No remote turn-on; panel button | By the rule |

## 4. Flow: "My kitchen equipment is all off"

| # | Step | What the agent sees | Customer's answers |
|---|---|---|---|
| 1 | Risk question | Trade and health and safety explained; yes is a P1, and so is anything that should be on or shows the wrong way | Yes · No |
| 2 | Plan | Known-so-far lines; the list with tick boxes (Equipment · Now · Timetable · Why); one Say box in order: gap, wrong way, P1 "no need to call back", off from here, due later, finished for the day, not connecting; "For you" says P1 or P2 and the timing rule | Depends on what's ticked: "Yes, turn them on now" · "From now until it's due on" · "Only for part of that time" · "Until 00:00 / 00:30 / 01:00" · "Yes, send it again" · "They don't want it on" |
| 3 | Part of the time (only when more than an hour) | Clock times before the earliest due-on time | Until HH:MM · Back |
| 4 | Why (more than an hour, or any time after close) | The reason goes on the ticket; it says whether the IoT team will call | Opening earlier / Staying open later · A private event · Prep or a delivery / Cleaning down · Something else, plus the customer's words |
| 5 | How often | — | Just today · Regularly · Not sure yet |
| 6 | Confirm | One line per circuit with its own end; the IoT contact note; the warning; the P1 warning and reason when it's a P1 | **Turn on N circuits (and raise P1)** · Back |
| 7 | Result | Rows fill in one at a time; the Say box; the summary; the P1 or P2 log | Check with the customer · Panel button · Finish |
| 8 | Check (wrong way only) | "Have they come on now?" Don't use the panel button for these | Yes · No, then the fuse board |
| 9 | Panel button | Live OOHDASH-159 J1 wording | Yes · No · Can't find the panel |

## 5. Flows from Kitchen equipment

| Answer | Ticked to start | Question | Then |
|---|---|---|---|
| NEW "They want it kept on later" | Circuits on with an off time today | "Until what time do you need them kept on?" (half hours from the off time, up to 01:00) | Why, how often, confirm "Keep N circuits on", result. P2 |
| NEW "They want some or all of it turned off" | Circuits that are on; an off one can be ticked if the customer says it's on | "Until when do you need it all off?" Until it's next due on · two clock times | Confirm, result, then a check for any that showed the wrong way. P2, or P1 if one did |
| "Several / all of it" (live) | — | Today it goes to the panel-button script | Decision E: send it into the new flow |

## 6. Per-circuit result model

| Result | Icon | Row text | Counts as done? |
|---|---|---|---|
| Confirmed | ✅ | "Fryer: on now, then its timetable keeps it on from 17:00", "on until 00:30", "kept on until 00:30" | Yes |
| Not confirmed yet | ⏳ | "sent, but it hasn't confirmed yet. We keep checking for 2 minutes." | No |
| Couldn't reach | ❌ | "we couldn't reach it, so it wasn't turned on." | No |
| Not connecting | — | "not connecting to us, so nothing was sent." | No |

## 7. Timing rules

| Circuit | End of the switch | At the end |
|---|---|---|
| Due on later today, "until it's due on" | Its next on time; the timetable then keeps it on | Nothing to revert: the timetable state is already on |
| Due on later today, part of the time | The chosen clock time | The revert writes off, then the timetable turns it on |
| Finished for the day | The chosen clock time, 01:00 at the latest | The revert writes off |
| Kept on later | The chosen clock time, 01:00 at the latest | The revert writes off |
| Should be on | Its next timetable off time | The revert writes off; it doesn't rely on the device timer |
| No timetable | No end | No hold |
| Off from here | The off-hold ends now | Back to the timetable |
| Turn-off | The chosen time or the next on time, whichever comes first; 07:00 tomorrow with no timetable | The revert writes the timetable state |

Times are stored as exact instants and shown in UK time. The "more than an hour" limit and the 01:00 cut-off are settings. Holds longer than the heating 11-hour cap need the overrides.js retry window checked in the build.

## 8. Backend shape (for the build plan, not decided here)

One route takes a site, a direction (on, keep or off), the ticked circuits, the chosen end (until due on, a clock time, or until next on), and the answers to why and how often. It works out the P1 or P2 server-side by the rule in section 1 and creates one Zendesk ticket: `urgent` on a P1, otherwise `normal`. The contact line goes first on the ticket when the switch is more than an hour outside the timetable. It then calls the existing per-device dispatch for each circuit, skips circuits that already show the wanted state, and returns each result. The kill-switch, writes-disabled and refrigeration guards are unchanged.

## 9. Wording checks done

All ten scenarios were click-tested on 19 paths, and every screen's text was read back. Fixes made:
- "it ... them" pronoun clashes when the whole kitchen is meant
- names repeated in the result
- "bain-marie'll"
- "has the fryer, grill … come on"
- "Each one comes back on when they're next due"
- "That's 1½ hours before your timetable" when only part of the time was chosen
- a lowercase start after "The customer says it's off."
- a resent circuit counted as "confirmed", which would have been a false success

The Say box has one voice and comes first, "customer" is used throughout, the pub name is shown, the ticket number is always shown, and every answer is one the customer can give.

## 10. Open questions

| # | To | Question (verbatim in the header) | Blocks |
|---|---|---|---|
| S1 | Sam Day | P1 script: "you don't need to call back" or "on-call will call you back"? | Build copy |
| S2 | Sam Day | Is the IoT team the right one to call about timetable changes? And does a P2 stay a P2 if it won't come on? | Build logic |
| S3 | Sam Day | 01:00 as the latest kitchen time? Confirmed 17 Dec | — |
| P1 | Spencer Thompson | Prod round trip and back-to-back writes (switch path working and same-value resend not reaching the device: answered 17 Dec) | Confirm limits |
| P2 | Spencer Thompson | Does the gate re-apply switchRequested over the device timer? | Timing rule |
| A–E | James | Answered 17 Dec, see section 0 | — |

## Addendum: answers confirmed after PR #228 (17 December 2026 chat)

Three open questions from section 10 were answered by James and Sam in chat on 17 December 2026, after the decisions PR merged. These answers are recorded here (rule 9: append only) and must be reflected in the build.

| # | Question | Answer | Build effect |
|---|---|---|---|
| S1 | P1 script: "you don't need to call back" or "on-call will call you back"? | The kitchen P1 script says "You don't need to call us back; they'll pick it up as soon as they can." (Sam Day, 17 Dec) | Use the "no need to call back" wording on all kitchen P1 results |
| S2 | Is the IoT team the right team for the timetable-change call? And does a no-risk P2 stay P2 if it won't come on? | IoT team is correct for the timetable contact. A no-risk P2 stays P2 even if a circuit won't come on. (Sam Day, 17 Dec) | Ticket asks IoT team to contact the customer about timetable. Confirm-failure on a no-risk P2 does not raise to P1 |
| Spencer P2 | Does the gate re-apply switchRequested over the device's own Tuya timer? | "That's fine" — no conflict; the design is unchanged. (Spencer Thompson, 17 Dec) | No change to the revert timing model |

Spencer timing (back-to-back writes, round-trip duration, comment 44696 tag SD-515) is still unanswered. The build uses a configurable gap between writes and a 2-minute confirm window, both as settings.
