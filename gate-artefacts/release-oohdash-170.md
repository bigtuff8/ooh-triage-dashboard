<!-- gate:contract
TICKET: OOHDASH-170
PHASE: release

SECTION: Release summary
v1.8.0 delivers bulk kitchen PowerPause on/off for OOH call handlers. The handler is guided through a plan-and-confirm step, then the dashboard commands ThingsBoard directly to switch circuits; each circuit returns confirmed, not-yet-confirmed (2-minute recheck), or offline (nothing sent). A Zendesk ticket is always raised. The IoT team verifies the feature on a test site before call handlers use it this evening (James's gate decision). The feature ships behind env flag OOH_KITCHEN_SWITCH_ENABLED, set to true in this release. A due-on revert fix (PR #234, 22 Dec) is included. Version is 1.8.0.

SECTION: What ships
Three new flows: (1) kitchen_on — customer's kitchen is off, handler turns circuits ON; (2) kitchen_keep — keep circuits on past their off time, no switch, P2 ticket raised; (3) kitchen_off — customer wants equipment off, handler turns circuits OFF. All flows raise a Zendesk ticket (P1 if risk flag set or any wrong-way circuit; P2 otherwise; kitchen_keep is always P2). Per-circuit result after each switch: confirmed (TB acknowledged), not-yet-confirmed (sent, dashboard rechecks for 2 minutes; if still unconfirmed after 2 minutes the ticket covers IoT follow-up), or offline (nothing sent; handler directed to PowerPause panel override; Zendesk ticket forces IoT closure). Two handlers acting on the same kitchen at the same time is last-write-wins on TB; this is a known limitation the IoT team accepts. Plan-and-confirm step shown before any switch. UI tiles and chips hidden when flag is false. PR #234 fixes spurious circuit-off revert for circuits turned on early. No data migration. No new Zendesk custom fields.

SECTION: Switching mechanism
The dashboard posts to /api/kitchen-switch, which sends switch commands directly to ThingsBoard. ThingsBoard executes the physical circuit change. The result screen shows the outcome per circuit: confirmed, not-yet-confirmed (2-minute window), or offline. This is live hardware control. The Zendesk ticket is raised alongside the switch — it is not a substitute for the switch, and it covers IoT follow-up for all three circuit outcomes (confirmed, unconfirmed, offline).

SECTION: Rollback image
Current live image (v1.7.9): apitechhub.azurecr.io/ooh-dashboard:5697808. Record this before deploying. Neither rollback path reverses any circuits already switched. Soft rollback (flag only — no pod restart): KUBECONFIG=C:/Users/james/.kube/ooh.yaml kubectl -n iot-services set env deployment/ooh-dashboard OOH_KITCHEN_SWITCH_ENABLED=false. Use this only after the IoT team has verified all circuit states are as expected; disabling the flag hides kitchen_on and kitchen_off, so any circuit left in the wrong state must be restored via a direct TB command by the IoT team. Full image rollback: KUBECONFIG=C:/Users/james/.kube/ooh.yaml kubectl -n iot-services set image deployment/ooh-dashboard ooh-dashboard=apitechhub.azurecr.io/ooh-dashboard:5697808. Same constraint on circuit state applies.

SECTION: Deploy steps — image (always first)
Run these in order after James approves and the gate PR merges. 1. Pull main into C:\repos\ooh-triage-dashboard (git pull origin main) and record the new short SHA (git rev-parse --short HEAD). 2. Build and push: az acr build --registry apitechhub --image ooh-dashboard:<sha> --image ooh-dashboard:v1.8.0 --image ooh-dashboard:latest . (run from repo root with az logged in as ACR task runner). 3. Deploy image: KUBECONFIG=C:/Users/james/.kube/ooh.yaml kubectl -n iot-services set image deployment/ooh-dashboard ooh-dashboard=apitechhub.azurecr.io/ooh-dashboard:<sha>. 4. Wait: kubectl -n iot-services rollout status deployment/ooh-dashboard --timeout=180s. 5. Verify: curl -s https://ooh.airedale-group.io/healthz — confirm version is 1.8.0. 6. Tag: git tag v1.8.0 and git push origin v1.8.0. Flag is NOT set yet — kitchen UI is hidden from all handlers until step in next section.

SECTION: Flag enable — after IoT live test passes
James's gate decision: "Complete a full release, every capability — IoT team will manually check before release to end users this evening." The flag enable IS the release to end users. Sam Day or CJ runs the live test first (see IoT live-test guide below), then confirms to James. James then enables the flag: KUBECONFIG=C:/Users/james/.kube/ooh.yaml kubectl -n iot-services set env deployment/ooh-dashboard OOH_KITCHEN_SWITCH_ENABLED=true. Until the flag is set, no handler sees any kitchen switching UI; the image deploy alone changes nothing visible.

SECTION: IoT live-test guide
Run on a COORDINATED TEST SITE with circuits currently ON (normal daytime state). Expected start state: circuits ON. Expected end state after the round-trip: circuits ON. (a) Sign in as a handler; navigate to the test site. (b) Confirm the "My kitchen equipment is all off" tile and "Several / all of it" chip are visible. (c) Run the kitchen_off flow ("They want some or all of it turned off"): tick circuits, confirm — verify per-circuit result shows confirmed; circuits should now be OFF. (d) Run the kitchen_on flow ("My kitchen equipment is all off") to restore: tick the same circuits, confirm — verify per-circuit result shows confirmed; circuits should now be ON (same as start). (e) Verify a Zendesk P1 or P2 ticket was raised for each flow with correct title and site. (f) Verify IoT follow-up prompt shown at end of each flow. (g) Run kitchen_keep ("They want it kept on later") and confirm P2 ticket raised with no switch attempted. (h) If any circuit is not-confirmed after the 2-minute window, or offline, the IoT team must verify and restore via direct TB command before confirming to James. If the test fails, do not enable the flag; report to James.

SECTION: Risk
Moderate — live hardware control. The image deploy is safe (kitchen UI hidden, flag off). The flag enable is the controlled release step. Switching sends commands directly to TB and changes physical circuit state. Per-circuit result shown (confirmed/unconfirmed/offline); 2-minute not-confirmed recheck; Zendesk ticket raised for all outcomes including offline, forcing IoT closure. Two simultaneous handlers on the same kitchen is last-write-wins (known limitation accepted by IoT team). Plan-and-confirm step in the UI before any switch. The due-on revert fix is a pure logic correction with 56 unit-test cases.

DECISION: Kitchen switching flag enable
A: Enable OOH_KITCHEN_SWITCH_ENABLED=true only after IoT team confirms live test passed — flag enable = release to end users (aligns with James's gate decision: recommended)
B: Enable OOH_KITCHEN_SWITCH_ENABLED=true at deploy alongside the image, before IoT test — feature live to all handlers immediately; IoT tests in pre-OOH-hours window; no technical control prevents handler use before sign-off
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
| Flow 1 | kitchen_on: "My kitchen equipment is all off" — ticked circuits turned ON via ThingsBoard |
| Flow 2 | kitchen_keep: "They want it kept on later" — no switch, P2 ticket raised for IoT |
| Flow 3 | kitchen_off: "They want some or all of it turned off" — ticked circuits turned OFF via ThingsBoard |
| Partial fail | Per-circuit result: confirmed / not-yet-confirmed (2-min recheck) / offline (nothing sent, panel fallback) |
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

Step 1 — always at release:

`KUBECONFIG=C:/Users/james/.kube/ooh.yaml kubectl -n iot-services set image deployment/ooh-dashboard ooh-dashboard=apitechhub.azurecr.io/ooh-dashboard:<sha>`

Step 2 — only after IoT live test confirms (Option A — aligns with James's gate decision):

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
L3 — kitchen_off flow completes on coordinated test site; per-circuit confirmed result shown; circuits now OFF; Zendesk ticket created
L4 — kitchen_on flow run to restore; circuits return to ON (original state); per-circuit confirmed; ticket created
L5 — IoT follow-up prompt shown at end of kitchen_on and kitchen_off flows
L6 — kitchen_keep flow completes; P2 ticket raised; no switch attempted
L7 — Kitchen UI tiles absent when flag is off (confirmed by soft disable then re-enable)
L8 — Existing non-kitchen flows unaffected
