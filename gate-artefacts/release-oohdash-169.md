<!-- gate:contract
TICKET: OOHDASH-169
PHASE: release

SECTION: Release summary
v1.7.9 adds a permanent "📘 Override guide" entry to the bottom of the left-hand nav, under a thin divider, linking to the PowerPause contractor guide in a new tab. The change is static markup and CSS only. No server change, no data migration, no Zendesk change.

SECTION: What ships
One anchor and one divider div added to the sidebar render() in public/js/app.js. Six desktop CSS rules and five mobile CSS rules added to public/css/styles.css. Seven unit tests added in test/oohdash-169-nav-guide.test.js. Version bumped from 1.7.8 to 1.7.9 in package.json.

SECTION: Rollback image
Current live image (v1.7.8): 2c2326d. Record this before deploying. Rollback command: KUBECONFIG=C:/Users/james/.kube/ooh.yaml kubectl set image deployment/ooh-dashboard ooh-dashboard=apitechhub.azurecr.io/ooh-dashboard:2c2326d. No data to undo.

SECTION: Deploy steps
1. Run npm run release from clean main to build and push the v1.7.9 image. 2. Record the new image SHA. 3. Run KUBECONFIG=C:/Users/james/.kube/ooh.yaml kubectl set image to roll out the new image. 4. Confirm the pod restarts cleanly and /healthz returns 200. 5. Sign in and verify the Override guide entry appears in the nav. 6. Click it and confirm the PowerPause guide opens in a new tab.

SECTION: Risk
Low. Static markup and CSS with no new network requests, no polling and no data. Auth on /guides/:file is unchanged. Rollback is the standard image rollback to 2c2326d with no side effects.

SECTION: Live checks
L1: Override guide entry visible in nav for a handler session. L2: Clicking it opens /guides/powerpause-contractor-info.html in a new tab. L3: The screen behind it is unchanged. L4: /healthz returns 200 after deploy. L5: Version shown in the UI is 1.7.9.
-->

# OOHDASH-169 Release — v1.7.9 Override guide nav entry

**Date:** 2026-12-05
**Main commit:** fab0ceb (test gate merge, PR #225)
**Version:** 1.7.9

---

## What ships

| Item | Detail |
|---|---|
| Feature | "📘 Override guide" anchor at bottom of sidebar nav, under divider |
| Placement | Placement A — below Admin (IoT) or Tonight (handler), after a thin divider |
| Opens | /guides/powerpause-contractor-info.html in a new tab |
| Roles | All signed-in roles |
| Mobile | "📘 Guide" short label; divider, second line and arrow hidden |
| Server | No change |
| Version | 1.7.8 → 1.7.9 |

---

## Rollback

Rollback image: `apitechhub.azurecr.io/ooh-dashboard:2c2326d` (v1.7.8, currently live at ooh.airedale-group.io)

---

## Live checks

L1 — Override guide entry visible in nav (handler session)
L2 — Click opens /guides/powerpause-contractor-info.html in a new tab
L3 — Screen behind is unchanged
L4 — /healthz 200 after deploy
L5 — UI shows v1.7.9
