<!-- gate:contract
TICKET: OOHDASH-170
PHASE: release

SECTION: Release summary
v1.8.0 delivers bulk kitchen PowerPause on/off for OOH call handlers. When a kitchen is reporting as too hot (or not cooling), the handler is guided through a plan-and-confirm step, then the dashboard commands ThingsBoard directly to switch circuits; each circuit returns confirmed, not-yet-confirmed, or offline. A Zendesk P1 or P2 ticket is always raised. The IoT team checks the feature live before call handlers use it this evening. The feature ships behind env flag OOH_KITCHEN_SWITCH_ENABLED, which this release sets to true. A due-on revert fix (PR #234, 22 Dec) is included. Version is 1.8.0.

SECTION: What ships
Three new flows triggered from the dashboard: (1) "My kitchen equipment is all off" — handler ticks circuits, confirms, dashboard commands ThingsBoard to turn them on; (2) "They want it kept on later" — no switch, ticket raised for IoT to extend timetable; (3) "They want some or all of it turned off" — ticked circuits turned off. All flows raise a Zendesk ticket (P1 if risk flagged or any circuit wrong-way; P2 otherwise). kitchen_keep raises P2 by default and executes no switch. Per-circuit result shown after each switch (confirmed / not-yet-confirmed with 2-minute recheck / offline with panel fallback). Handler sees a plan-and-confirm step before any circuit is switched. UI tiles and chips hidden when OOH_KITCHEN_SWITCH_ENABLED is false. PR #234 fixes spurious revert for circuits turned on before their due-on time. No data migration. No new Zendesk custom fields.

SECTION: Switching mechanism
The dashboard posts to /api/kitchen-switch, which sends switch commands directly to ThingsBoard (Lighthouse). ThingsBoard executes the circuit change. The result screen shows the outcome per circuit: confirmed (TB acknowledged), not-confirmed (sent, 2-minute recheck), or offline (device not reachable, nothing sent — PowerPause panel override offered to handler). This is live hardware control, not just a ticket. The Zendesk ticket is raised in addition to the switch command, for IoT follow-up and audit.

SECTION: Rollback image
Current live image (v1.7.9): apitechhub.azurecr.io/ooh-dashboard:5697808. Record this before deploying. Soft rollback (flag only): kubectl set env OOH_KITCHEN_SWITCH_ENABLED=false — kitchen UI vanishes instantly, no pod restart. Full image rollback: KUBECONFIG=C:/Users/james/.kube/ooh.yaml kubectl -n iot-services set image deployment/ooh-dashboard ooh-dashboard=apitechhub.azurecr.io/ooh-dashboard:5697808. Important: neither rollback path reverses any circuits already switched. If a kitchen was left in an unexpected state by a switch command, the IoT team must restore circuit state via the kitchen_off flow (or direct TB command) BEFORE the flag is disabled — disabling the flag hides kitchen_off, stranding that kitchen with no in-product restore path.

SECTION: Deploy steps
Run these in order after James approves and the gate PR merges. 1. Pull main into C:\repos\ooh-triage-dashboard (git pull origin main) and record the new short SHA (git rev-parse --short HEAD). 2. Build and push: az acr build --registry apitechhub --image ooh-dashboard:<sha> --image ooh-dashboard:v1.8.0 --image ooh-dashboard:latest . (run from repo root with az logged in as ACR task runner). 3. Deploy: KUBECONFIG=C:/Users/james/.kube/ooh.yaml kubectl -n iot-services set image deployment/ooh-dashboard ooh-dashboard=apitechhub.azurecr.io/ooh-dashboard:<sha>. 4. Enable switching: KUBECONFIG=C:/Users/james/.kube/ooh.yaml kubectl -n iot-services set env deployment/ooh-dashboard OOH_KITCHEN_SWITCH_ENABLED=true. 5. Wait: kubectl -n iot-services rollout status deployment/ooh-dashboard --timeout=180s. 6. Verify: curl -s https://ooh.airedale-group.io/healthz — confirm version is 1.8.0. 7. Tag: git tag v1.8.0 and git push origin v1.8.0.

SECTION: IoT live-test guide
James's gate decision: "Complete a full release, every capability — IoT team will manually check before release to end users this evening." Sam Day or CJ runs this sequence on a KNOWN TEST site before operators use the feature. (a) Sign in as a handler; navigate to a site with Lighthouse-managed kitchen circuits. (b) Confirm the "My kitchen equipment is all off" tile and "Several / all of it" chip are visible (flag on check). (c) Run the kitchen_on flow: tick circuits, confirm — verify per-circuit result shows confirmed or not-yet-confirmed with 2-minute recheck message. (d) Run the kitchen_off flow immediately after: tick the same circuits, confirm — verify they are turned back on (restore step). (e) Verify a Zendesk P1 or P2 ticket was raised for each flow with correct title and site. (f) Verify IoT follow-up prompt shown at end. If any step fails: set OOH_KITCHEN_SWITCH_ENABLED=false (soft disable) only after first verifying all circuit states are correct using the kitchen_off flow.

SECTION: Risk
Moderate — live hardware control, flag-gated. Switching sends commands directly to TB and changes circuit state. Partial failure (some circuits confirm, some offline) is handled per-circuit in the UI with panel fallback for offline devices. The plan-and-confirm step prevents accidental switches. The flag prevents handlers seeing the feature until IoT sign-off. If disabled after a switch, the IoT team must manually restore any affected circuits. The due-on revert fix is a pure logic correction with full unit-test coverage (56 cases).

DECISION: Kitchen switching enabled at deploy
A: Enable OOH_KITCHEN_SWITCH_ENABLED=true at deploy — IoT team checks live before operators use it this evening (James's gate decision: recommended and confirmed)
B: Deploy image with switching off (flag not set), turn flag on later when IoT team explicitly confirms
-->

# OOHDASH-170 Release — v1.8.0 Bulk Kitchen PowerPause on/off

**Date:** 2026-12-23
**Main commit:** d6cc39a (PR #234 — due-on revert fix, 22 Dec)
**Version:** 1.8.0

---

## What ships

| Item | Detail |
|---|---|
| Feature | Bulk kitchen PowerPause on/off — three flows |
| Flow 1 | "My kitchen equipment is all off" (kitchen_on) — circuits turned on via ThingsBoard, per-circuit result shown |
| Flow 2 | "They want it kept on later" (kitchen_keep) — no switch, P2 ticket raised for IoT |
| Flow 3 | "They want some or all of it turned off" (kitchen_off) — circuits turned off via ThingsBoard |
| Partial fail | Unconfirmed circuits get 2-minute recheck; offline circuits shown to handler with panel override |
| Flag | OOH_KITCHEN_SWITCH_ENABLED — false by default; this release sets it to true |
| Also ships | PR #234: skip due-on revert hold when circuit turned on before scheduled on-time |
| Server | Direct TB command on /api/kitchen-switch; Zendesk ticket always raised alongside |
| Version | 1.7.9 → 1.8.0 (bumped in build, no further bump at release) |
| Rollback image | apitechhub.azurecr.io/ooh-dashboard:5697808 (v1.7.9) |

---

## Build command

After gate merges and main is pulled to the new SHA:

`az acr build --registry apitechhub --image ooh-dashboard:<sha> --image ooh-dashboard:v1.8.0 --image ooh-dashboard:latest .`

---

## Deploy commands

`KUBECONFIG=C:/Users/james/.kube/ooh.yaml kubectl -n iot-services set image deployment/ooh-dashboard ooh-dashboard=apitechhub.azurecr.io/ooh-dashboard:<sha>`

Then enable switching (Option A — confirmed):

`KUBECONFIG=C:/Users/james/.kube/ooh.yaml kubectl -n iot-services set env deployment/ooh-dashboard OOH_KITCHEN_SWITCH_ENABLED=true`

---

## Rollback

Soft disable — flag only, no pod restart (use ONLY if all switched circuits are verified in correct state):

`KUBECONFIG=C:/Users/james/.kube/ooh.yaml kubectl -n iot-services set env deployment/ooh-dashboard OOH_KITCHEN_SWITCH_ENABLED=false`

Full image rollback (preserves circuit states, removes the feature entirely):

`KUBECONFIG=C:/Users/james/.kube/ooh.yaml kubectl -n iot-services set image deployment/ooh-dashboard ooh-dashboard=apitechhub.azurecr.io/ooh-dashboard:5697808`

Note: neither path reverses circuit state. If any kitchen was left with circuits switched unexpectedly, the IoT team must restore using the kitchen_off flow or a direct TB command before the flag is disabled.

---

## Live checks

L1 — /healthz returns version 1.8.0 after deploy
L2 — Kitchen PowerPause tiles and chips visible on control screen for a site with kitchen circuits (flag on)
L3 — kitchen_on flow completes on a test site; per-circuit confirmed result shown; Zendesk P1/P2 ticket created
L4 — kitchen_off run immediately after to restore circuits; circuits return to on; ticket created
L5 — IoT follow-up prompt shown at end of kitchen_on and kitchen_off flows
L6 — kitchen_keep flow completes; P2 ticket raised; no switch attempted
L7 — Kitchen UI tiles absent when flag is off (confirmed by soft disable then re-enable)
L8 — Existing non-kitchen flows unaffected
