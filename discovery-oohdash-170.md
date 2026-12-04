<!-- gate:contract
SECTION: Spike summary
OOHDASH-170 spike — bulk PowerPause on/off with timed boost for "my kitchen equipment is all off" calls. The spike investigates whether a one-click bulk command exists, how the control path works, what happens when some devices fail, how to cap a boost at the next scheduled on time, which device types are in scope, what diagnostic questions to ask the customer, and whether to build. Six expected outputs addressed below; each is marked PROVEN, DEDUCED, or UNRESOLVED.

SECTION: Output 1 — Bulk command verdict (PROVEN: NO)
No group or bulk switch command exists in ThingsBoard, the Lighthouse API, or the IoT Command Gate. The control contract (`OOH_TB_DIRECT_CONTROL_CONTRACT.md`) exposes four individual *Desired keys — `switchDesired` on SHARED_SCOPE (old bridge) and `switchRequested` on SERVER_SCOPE (IoT Command Gate, what the current code actually uses). Both are single-device writes. `services/tb-client.js:419–439` confirms no batch write. The `fetchLatestBulk` function (line 281) is read-only. No bulk endpoint was found in the Lighthouse swagger either. James's hypothesis is PROVEN: the backend sends a series of per-device commands while the operator makes one click.

SECTION: Output 2 — Partial failure model (DEDUCED)
Confirmation per device: `switchSyncStatus` (SERVER_SCOPE, written by the IoT Command Gate — values `accepted` then `synced` or `rejected`) AND telemetry key `switch_1` or `switch` matching the requested value with a timestamp later than dispatch (`services/registry.js:98–103`). The three-outcome delivery model (OOHDASH-102) applies: CONFIRMED (synced + telemetry match), EXPLICIT NON-DELIVERY (rejected/failed), INDETERMINATE (stuck pending, no echo, timeout). Confirmation is async and non-blocking — a background pop-up when the echo lands, never a spinner. For a bulk operation: each device shows its own outcome in a per-row list. If device 2 of 5 fails, devices 1, 3, 4, 5 show their own result; device 2 shows EXPLICIT NON-DELIVERY or INDETERMINATE. The operator sees a partial-state summary ("3 on, 1 failed, 1 unconfirmed") before the IoT team follow-up ticket is filed.

SECTION: Option A — switchRequested SERVER_SCOPE (IoT Command Gate) — recommended
Current code path. `services/control.js:123` calls `tb.writeServerScopeAttribute(device, 'switchRequested', value)` for Tuya switches. `services/overrides.js:290` already supports a generic revert write for this path. Schedule reading is from the Tuya EU OpenAPI (`services/tuya-read.js`, nextOn/nextOff), already implemented. Build reuses the OOHDASH-141 boilerControl boost pattern directly. Prod status: UNRESOLVED — the old bridge `switchDesired` was DORMANT as of 2026-10-06, but that is a different path. Whether the IoT Command Gate (`switchRequested` SERVER_SCOPE) is live in prod for Tuya is NOT confirmed. Spencer must confirm before PoC or build.

SECTION: Option B — Lighthouse /api/lh/command/switch (Plane A)
CJ proved POST /api/lh/command/switch/{tbUuid}?value=true|false returns 200 on a Tongou device (2026-09-28). Whether this actuates the device independently of the IoT Command Gate bridge, or just sets `switchDesired` internally, is UNRESOLVED. If independent it bypasses the prod-dormancy risk. If not, it is the same broken path. CJ must confirm. This path is not currently used by the dashboard and would require new code.

SECTION: Output 3 — Boost duration rule and schedule cap (DEDUCED — partial)
Next-on and next-off times per device are ALREADY IMPLEMENTED. `services/oneoffs.js:133–138` reads `device.tuya.schedule.nextOn` and `device.tuya.schedule.nextOff` from the Tuya EU OpenAPI (paths `/v2.0/cloud/timer/device/{uid}` and `/v2.0/cloud/thing/{uid}/shadow/properties?codes=schedule`, via `services/tuya-client.js`). The boost cap rule follows the OOHDASH-141 boilerControl pattern: the duration the customer picks must not push the boost end time past `nextOn` (the next time the device is scheduled to come on). The minimum boost is the time between now and the schedule's next-on; if that window is too short (less than, say, 15 minutes), the operator should tell the customer the equipment is about to come on automatically and not apply a boost. DST lessons (OOHDASH-150/152): store revertAt in UTC, convert to Europe/London for display, never rely on wall-clock addition. UNRESOLVED: whether `nextOn` is reliably populated for all Tuya device types (Tongou SY1/SY2 vs OWON) needs live read test. No schedule = boost is uncapped at the schedule level; the operator must still take a duration from the customer.

SECTION: Output 4 — Device coverage table (DEDUCED)
Classification is in `services/tuya-read.js:15–19`: two OWON product IDs are hard-coded; everything else is Tongou. Device discovery is runtime from the Tuya EU OpenAPI; there is no static kitchen-breaker file. All PowerPause devices (Tongou SY1, Tongou SY2, OWON) use the same `switchRequested` SERVER_SCOPE write path and the same `switch_1`/`switch` confirmation. V1 panels (boilerControl) are a different system entirely — they use the `override` RPC path and are NOT PowerPause; they are excluded from this feature.

| Device type | Control key | Confirmation | Prod control status |
|---|---|---|---|
| Tongou SY1 / SY2 (PowerPause) | switchRequested SERVER_SCOPE | switchSyncStatus + switch_1 | UNRESOLVED (IoT Command Gate) |
| OWON (PowerPause) | switchRequested SERVER_SCOPE | switchSyncStatus + switch | UNRESOLVED (IoT Command Gate) |
| V1 boilerControl panel | override RPC (separate system) | CHZn.override / outputNOverride | Out of scope — not PowerPause |
| Salus thermostats | setpointDesired / modeDesired | UNPROVEN in prod | Out of scope |

SECTION: Output 5 — Diagnostic questions and P1 hand-off (DEDUCED)
Following OOHDASH-159 fix pattern and OOH UX principles (only customer-answerable questions, plain words).

Flow — "system says on, customer says everything is off":
1. Ask: "Have you checked the main fuse board — is any breaker in a tripped position?" (Answers: Yes, one is tripped / Everything looks fine)
2. Ask: "How do you know all the equipment is off — are the lights on the PowerPause units red?" (Establishes customer's evidence)
3. Ask: "Is the pub still taking orders or serving food right now?" (Service-active check for P1 gate)

If service active AND customer confirms all kitchen equipment off AND the system cannot confirm on-state: → P1 immediately. P1 wording consistent with OOHDASH-159 (service active = P1, regardless of cause).

P1 hand-off conditions: (a) service active + all PowerPause circuits reported off or unconfirmed, (b) service active + customer says off but system says on and no remote action possible, (c) boost attempted + no synced confirmation on any device.

Bulk OFF hold: how long off holds and when the schedule resumes — the hold persists until the operator releases it or the scheduled `nextOn` time fires (auto-revert). The operator should not apply a bulk-off hold past the pub's opening time for the next service.

SECTION: Questions for Spencer Thompson (platform, ThingsBoard, IoT Command Gate)
Q1: Is the IoT Command Gate (`switchRequested` → SERVER_SCOPE) live and processing commands in production for Tuya PowerPause devices today? If not, what is the timeline and blocker for deploying it?
Q2: Is there any multi-device or group command in the IoT Command Gate or Lighthouse that sends a single payload to switch all devices on a site at once?
Q3: What is the expected round-trip time for a Tuya `switchRequested` command to reach `switchSyncStatus=synced` in prod (is the bench ~2.5s still the right estimate)?

SECTION: Questions for CJ (Csaba Jakab — Lighthouse, IoT engineering)
Q4: Does POST /api/lh/command/switch/{tbUuid}?value=true|false actuate the device independently of the IoT Command Gate bridge, or does it internally set `switchDesired`/`switchRequested`? If independent, what does the response body look like on success vs failure?
Q5: Is there a next-scheduled-on-time field in the Lighthouse switch command response or a separate endpoint we can use as a cross-check against the Tuya OpenAPI schedule?

SECTION: Questions for Sam Day (IoT Support lead, P1 sign-off)
Q6: Does the P1 wording for the new "all kitchen equipment off" flow need to differ from the existing OOHDASH-159 P1 path, or can we use the same P1 escalation text and ticket routing?
Q7: When the operator applies a bulk on-boost and some devices confirm but others do not, should the unconfirmed devices trigger P1 immediately, or should the operator wait for the automatic retry?

SECTION: Output 6 — Recommendation
PARTIAL BUILD. The UI flow, per-device command dispatch, partial-failure model, and schedule-cap logic can all be built using existing infrastructure (overrides.js, tb-client.js, tuya-read.js). The OOHDASH-141 boilerControl boost is the template — the patterns are directly reusable. Effort: M (3–5 days). The critical BLOCKER is confirming that the IoT Command Gate is live in prod for Tuya devices (Spencer Q1). Without that, the feature dispatches commands that go nowhere. If Spencer confirms the gate is live, the build can start immediately. If not, the build waits on Spencer's deployment, but can be coded speculatively against the bench. The Lighthouse Plane A path (CJ Q4) is a potential alternative that bypasses the bridge-dormancy risk, but requires investigation before committing. No-go conditions: Spencer confirms the IoT Command Gate has no Tuya production path and no near-term deployment plan, AND CJ confirms Plane A is not independent.

DECISION: Control path for build | A: switchRequested SERVER_SCOPE via IoT Command Gate (current code path, Spencer Q1 to confirm prod live) (recommended) | B: Lighthouse /api/lh/command/switch Plane A (CJ Q4 to confirm independent actuation)
DECISION: Build gate | A: Proceed to design after Spencer confirms prod control path (gate on Q1) (recommended) | B: Proceed to design now, code speculatively against bench, prod test blocked on Spencer
-->

# OOHDASH-170 Discovery — Bulk PowerPause On/Off with Timed Boost

**Spike: 4 Dec 2026 | Phase: discovery | Ticket: OOHDASH-170**

---

## Context

OOH operators asked for a one-click bulk PowerPause on/off button in the dashboard at the regular meeting on 4 Dec 2026. The request covers: a new entry tile "My kitchen equipment is all off"; a page showing every PowerPause device on the site; a one-click timed boost to bring them back on; and a diagnostic path when the system says devices are on but the customer says everything is off. Bulk off is also in scope.

This spike proves or disproves whether a single bulk command exists, and sets out the design parameters for the feature if the answer is no.

---

## Finding 1 — Bulk command: PROVEN NO

There is no single bulk or group switch command in ThingsBoard, the Lighthouse API (`/api/lh/*`), or the IoT Command Gate. The control surface is four individual per-device keys (`switchRequested`, `setpointDesired`, `modeDesired`, `hwBoostHoursDesired`). No batch write capability exists in `services/tb-client.js`. James's hypothesis is confirmed: the backend sends a series of per-device commands while the operator makes one click.

---

## Finding 2 — Control path (and a critical correction)

The current dashboard does NOT use the old Spencer bridge (`switchDesired` → SHARED_SCOPE, described in the September 2026 CIR control contract). The live code uses a newer path:

`switchRequested` → SERVER_SCOPE → Spencer's IoT Command Gate → Tuya cloud

Write: `services/control.js:123` calls `tb.writeServerScopeAttribute(device, 'switchRequested', value)`. Confirmation: `switchSyncStatus` (SERVER_SCOPE; `accepted` → `synced` or `rejected`) plus `switch_1`/`switch` telemetry matching the requested value (`services/registry.js:98–103`).

The old bridge (`integration-bridge:prod-v3`, predating the Tuya fix commit `5b1ca84`) is DORMANT in prod for Tuya. The IoT Command Gate is a different system. Whether the IoT Command Gate is live for Tuya in prod is UNRESOLVED — this is the spike's primary blocker for a build recommendation. Spencer (Q1) must confirm.

An alternative path exists: Lighthouse `POST /api/lh/command/switch/{tbUuid}?value=true|false` (Plane A). CJ proved it returns HTTP 200 on a Tongou device. Whether it actuates the device independently or just sets an internal attribute is UNRESOLVED (CJ Q4).

---

## Finding 3 — Partial failure model

Each device's outcome is independent and follows the OOHDASH-102 three-outcome model:

- **Confirmed** — `switchSyncStatus=synced` AND `switch_1`/`switch` telemetry matches the requested value with a timestamp after dispatch.
- **Explicit non-delivery** — `switchSyncStatus=rejected` or `switchSyncStatus=failed`.
- **Indeterminate** — stuck pending, no echo, or timeout. Shown as "sent, not confirmed" — MUST NOT render as success.

Confirmation is async and non-blocking. For a 5-device bulk on: the operator sees a per-device result list as echoes land. If 2 confirm and 3 are indeterminate after the timeout window, the page shows the per-device state clearly and the IoT team ticket captures the partial outcome.

---

## Finding 4 — Boost duration rule and schedule cap

Next scheduled on/off times per device are ALREADY IMPLEMENTED in the codebase. `services/oneoffs.js:133–138` reads `device.tuya.schedule.nextOn` and `device.tuya.schedule.nextOff` populated from the Tuya EU OpenAPI (paths `/v2.0/cloud/timer/device/{uid}` and `/v2.0/cloud/thing/{uid}/shadow/properties?codes=schedule` in `services/tuya-client.js`). This is not from the Lighthouse schedule endpoint.

Boost cap rule: the boost end time must not exceed `nextOn` (the next time the device is scheduled to come on automatically). If `nextOn` is less than 15 minutes away, the operator should tell the customer the equipment is about to come on automatically and not apply a boost. If `nextOn` is not available, the boost is not auto-capped at the schedule level; the operator takes a duration from the customer and the hold fires until the customer-given time. Store revert times in UTC, display in Europe/London (OOHDASH-150/152 DST lessons).

Bulk off hold: persists until the operator releases or until `nextOn` fires (auto-revert). The operator must not hold past the site's next opening time.

---

## Finding 5 — Device coverage table

| Device type | PowerPause? | Control key | Confirmation keys | Prod control status |
|---|---|---|---|---|
| Tongou SY1 / SY2 (breaker) | Yes | switchRequested SERVER_SCOPE | switchSyncStatus + switch_1 | UNRESOLVED (IoT Command Gate) |
| OWON (breaker) | Yes | switchRequested SERVER_SCOPE | switchSyncStatus + switch | UNRESOLVED (IoT Command Gate) |
| boilerControl V1/V2 panel | No | override RPC (separate) | CHZn.override / outputNOverride | Live — OOHDASH-141 proven |
| Salus thermostat | No | setpointDesired (SHARED_SCOPE) | setpointSyncStatus | UNPROVEN in prod |

Device classification at runtime: `services/tuya-read.js:15–19` classifies OWON by product ID (two hard-coded IDs), Tongou is everything else. Discovery is from the Tuya EU OpenAPI, not a static file.

---

## Finding 6 — Diagnostic questions and P1 hand-off

Scenario: system says devices are on, customer says all equipment is off.

Diagnostic questions (customer-answerable, plain words):

1. "Is the kitchen still needed for service right now — are you serving food or have tables seated?"
   — Yes → P1 immediately (do not wait for technical diagnosis; note: the on-site PowerPause override button is safe to use in the meantime)
   — No → continue diagnosis

2. "Have you checked the main fuse board — is any breaker or switch in a tripped position?"
   — Yes, one is tripped → guide customer to reset the fuse; check device states again; ticket IoT team for follow-up

3. "How do you know all the equipment is off — are the red lights on the PowerPause units lit?"
   — Lights are red → confirms device-side power cut; proceed to P1 if service active, else ticket
   — Customer not sure → advise customer to check the PowerPause units on the wall

P1 hand-off conditions (consistent with OOHDASH-159):

- Service active + all PowerPause circuits reported off or INDETERMINATE after one boost attempt
- Service active + customer confirms equipment off and no remote action is possible
- Boost attempted + zero devices confirmed in time window

P1 wording: consistent with OOHDASH-159 path. Sam Day (Q6) to confirm whether the same escalation text applies or a separate variant is needed.

---

## Recommendation

**Partial build — gate on Spencer Q1.**

All technical building blocks are in place: `services/overrides.js` supports the Tuya switch revert path generically, `services/tuya-read.js` already reads next-on/off times, and the OOHDASH-141 boilerControl boost is the direct template for the boost-dispatch and revert pattern. Effort: M (3–5 days excluding Spencer's gateway confirmation).

The critical blocker is confirming the IoT Command Gate is live for Tuya in prod (Spencer Q1). Without that, dispatched commands go nowhere. If confirmed live, the build can start immediately from the design gate. If not live, coding can begin speculatively against the bench but no production test is possible until Spencer deploys.

If Spencer confirms the gate is not live and has no near-term plan, AND CJ confirms the Lighthouse Plane A path is not independently actuating, the recommendation becomes no-go until the control plane is production-ready.

---

## Open questions with owners

| # | Question | Owner | Blocking |
|---|---|---|---|
| Q1 | Is the IoT Command Gate live for Tuya in prod? Timeline if not? | Spencer | Build gate |
| Q2 | Any multi-device / group command in the IoT Command Gate or Lighthouse? | Spencer | Arch decision |
| Q3 | Expected round-trip for `switchRequested` → `synced` in prod (bench = ~2.5s)? | Spencer | UX timeout design |
| Q4 | Does `/api/lh/command/switch` actuate independently of the bridge? | CJ | Alt control path |
| Q5 | Is there a next-on field in the Lighthouse switch response? | CJ | Schedule-cap cross-check |
| Q6 | Does P1 wording for this flow differ from OOHDASH-159? | Sam Day | P1 copy |
| Q7 | Partial boost (some devices unconfirmed): P1 immediately or wait for retry? | Sam Day | Partial-failure UX |
| Q8 | Which test device/site may the PoC switch when Spencer confirms the gate? | James | PoC scope |

---

## Addendum — Gate decisions (2026-12-04, bigtuff8)

**Decision: Control path** → A — `switchRequested` SERVER_SCOPE via IoT Command Gate (current code path). Build will target this path; Spencer to confirm it is live in prod before design starts.

**Decision: Proceed to design** → A — Gate on Spencer's confirmation that the IoT Command Gate is live in production for Tuya devices. Design does not start until Spencer confirms.

James note: "It's live — no further checks required" (referring to the gate review process). The prod-status question for Tuya remains open to Spencer.
