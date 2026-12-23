<!-- gate:contract
TICKET: OOHDASH-170
PHASE: release

SECTION: Release summary
v1.8.0 delivers bulk kitchen PowerPause on/off for OOH call handlers. When a kitchen is reporting as too hot (or not cooling), the handler is guided through turning all kitchen circuits off — or back on — with a Zendesk P1 ticket raised for the IoT team. The feature ships behind env flag OOH_KITCHEN_SWITCH_ENABLED, which this release sets to true. A due-on revert fix (PR #234, 22 Dec) is included in the same build: circuits turned on before their scheduled due-on time no longer have an erroneous off-revert triggered. Version is 1.8.0, pre-bumped in the build phase.

SECTION: What ships
Three new call-handler flows: kitchen_on (turn all circuits off when kitchen is too hot), kitchen_keep (keep circuits off, skip switching, raise ticket), kitchen_off (turn circuits back on when kitchen reports too cold). Each flow raises a Zendesk P1 ticket and presents an IoT follow-up prompt. The UI tiles and chips are hidden when OOH_KITCHEN_SWITCH_ENABLED is false, so live handlers see nothing until the flag is on. PR #234 (due-on revert fix) prevents a spurious circuit-off revert for circuits turned on early. No data migration. No new Zendesk custom fields. No server config change except the new env flag.

SECTION: Rollback image
Current live image (v1.7.9): apitechhub.azurecr.io/ooh-dashboard:5697808. Record this before deploying. Soft rollback (flag only): kubectl set env OOH_KITCHEN_SWITCH_ENABLED=false — kitchen UI vanishes instantly with no pod restart. Full rollback (image swap): KUBECONFIG=C:/Users/james/.kube/ooh.yaml kubectl -n iot-services set image deployment/ooh-dashboard ooh-dashboard=apitechhub.azurecr.io/ooh-dashboard:5697808. No data to undo in either case.

SECTION: Deploy steps
Run these in order after James approves and the gate PR merges. 1. Pull main into C:\repos\ooh-triage-dashboard (git pull origin main) and record the new short SHA (git rev-parse --short HEAD). 2. Build and push the image: az acr build --registry apitechhub --image ooh-dashboard:<sha> --image ooh-dashboard:v1.8.0 --image ooh-dashboard:latest . (run from repo root with az logged in as ACR task runner). 3. Roll out the new image: KUBECONFIG=C:/Users/james/.kube/ooh.yaml kubectl -n iot-services set image deployment/ooh-dashboard ooh-dashboard=apitechhub.azurecr.io/ooh-dashboard:<sha>. 4. Enable switching (Option A): KUBECONFIG=C:/Users/james/.kube/ooh.yaml kubectl -n iot-services set env deployment/ooh-dashboard OOH_KITCHEN_SWITCH_ENABLED=true. 5. Wait: kubectl -n iot-services rollout status deployment/ooh-dashboard --timeout=180s. 6. Verify: curl -s https://ooh.airedale-group.io/healthz — confirm version is 1.8.0. 7. Tag: git tag v1.8.0 and git push origin v1.8.0.

SECTION: IoT live-test guide
After deploy, Sam Day or CJ signs in as a handler and runs the live-test sequence: (a) locate a site with known kitchen circuits; (b) confirm the Kitchen PowerPause option appears on the control screen; (c) run a kitchen_on flow through to result; (d) verify a Zendesk P1 ticket is created with the correct title and body; (e) confirm the IoT follow-up prompt is shown. If any check fails: set OOH_KITCHEN_SWITCH_ENABLED=false (soft disable, see Roll-back) — the feature disappears with no further rollback needed. Report outcome to James.

SECTION: Risk
Low-to-medium. The switching path is new but entirely flag-gated. All existing flows are unaffected when the flag is off or absent. The IoT team confirmed readiness before the test gate. If the live test reveals issues, the flag can be turned off in under a minute with no data consequence. The due-on revert fix is a pure logic correction with full unit-test coverage.

DECISION: Kitchen switching enabled at deploy
A: Enable OOH_KITCHEN_SWITCH_ENABLED=true at deploy — IoT team is ready, recommended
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
| Feature | Bulk kitchen PowerPause on/off — kitchen_on, kitchen_keep, kitchen_off flows |
| Flag | OOH_KITCHEN_SWITCH_ENABLED — false by default; this release sets it to true |
| Ticket | Zendesk P1 raised for each kitchen flow outcome |
| Also ships | PR #234: skip due-on revert hold when circuit turned on before scheduled on-time |
| Server | New env flag only; no schema or config change |
| Version | 1.7.9 → 1.8.0 (bumped in build, no further bump at release) |
| Rollback image | apitechhub.azurecr.io/ooh-dashboard:5697808 (v1.7.9) |

---

## Build command

After gate merges and main is pulled to the new SHA:

`az acr build --registry apitechhub --image ooh-dashboard:<sha> --image ooh-dashboard:v1.8.0 --image ooh-dashboard:latest .`

---

## Deploy command

`KUBECONFIG=C:/Users/james/.kube/ooh.yaml kubectl -n iot-services set image deployment/ooh-dashboard ooh-dashboard=apitechhub.azurecr.io/ooh-dashboard:<sha>`

Then (Option A — recommended, IoT team ready):

`KUBECONFIG=C:/Users/james/.kube/ooh.yaml kubectl -n iot-services set env deployment/ooh-dashboard OOH_KITCHEN_SWITCH_ENABLED=true`

---

## Rollback

Soft disable (flag only — no pod restart):

`KUBECONFIG=C:/Users/james/.kube/ooh.yaml kubectl -n iot-services set env deployment/ooh-dashboard OOH_KITCHEN_SWITCH_ENABLED=false`

Full image rollback:

`KUBECONFIG=C:/Users/james/.kube/ooh.yaml kubectl -n iot-services set image deployment/ooh-dashboard ooh-dashboard=apitechhub.azurecr.io/ooh-dashboard:5697808`

---

## Live checks

L1 — /healthz returns version 1.8.0 after deploy
L2 — Kitchen PowerPause option visible on control screen for a site with kitchen circuits (flag on)
L3 — kitchen_on flow completes; Zendesk P1 ticket created with correct title
L4 — kitchen_keep flow completes; ticket created; no switch attempted
L5 — IoT follow-up prompt shown at end of kitchen_on and kitchen_off flows
L6 — kitchen UI tiles absent when flag is off (confirmed before flag is set, or via soft disable)
L7 — Existing non-kitchen flows unaffected
