/**
 * OOHDASH-170 screen-text capture — pass 4 (fixture server WRITES_DISABLED=false).
 * Tests kitchen_keep result, kitchen_off result, kitchen_on result + mocked outcomes.
 * Server must be started with WRITES_DISABLED=false DATA_MODE=fixture AUTH_MODE=dev PORT=3156.
 */
import { test, expect } from '@playwright/test';
import { signIn, confirmSite } from './helpers.js';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const D = resolve('test-results/st170c');
mkdirSync(D, { recursive: true });

function write(name, text) {
    writeFileSync(resolve(D, name + '.txt'), text, 'utf8');
}

async function viewText(page) {
    return page.evaluate(() => {
        const v = document.getElementById('view');
        return v ? v.innerText : document.body.innerText;
    });
}

async function freshConfirm(page) {
    await confirmSite(page, '8888', 'OOHDASH-140');
}

// ── Helpers for picking time chips by circuit id via onclick attr ─────────────
async function pickTimeForCircuit(page, deviceId, slotLabel) {
    // Find button whose onclick contains the deviceId and click it
    const btn = page.locator(`[data-testid="k170-plan"] button.chip`).filter({ hasText: slotLabel });
    // Find within the row that has the deviceId checkbox or follows the circuit name
    // Simplest: pick among all chips with the label text, ordered by DOM position
    const all = btn;
    const count = await all.count();
    if (count > 0) {
        await all.first().click();
        return true;
    }
    return false;
}

test.describe('OOHDASH-170 pass 4 — result screens (WRITES_DISABLED=false)', () => {
    test.beforeEach(async ({ page }) => {
        await signIn(page, 'Test Handler');
    });

    // ── kitchen_keep — full flow to result ───────────────────────────────────

    test('K-KEEP-RES: kitchen_keep full flow to result', async ({ page }) => {
        await freshConfirm(page);
        await page.locator('[data-testid="tile-kitchen"]').click();
        await expect(page.locator('[data-testid="kitchen-picker"]')).toBeVisible({ timeout: 5000 });
        await page.locator('[data-testid="kitchen-keep-on-later"]').click();
        await expect(page.locator('[data-testid="k170-plan"]')).toBeVisible({ timeout: 8000 });
        write('kkeep-plan', await viewText(page));

        // Pick 01:00 for glasswasher (first chip with "01:00" text)
        const chips01 = page.locator('[data-testid="k170-plan"] button.chip').filter({ hasText: '01:00' });
        await chips01.first().click();
        // Pick 01:00 for potwash (second chip with "01:00" text — after first is now .sel)
        const chips01b = page.locator('[data-testid="k170-plan"] button.chip:not(.sel)').filter({ hasText: '01:00' });
        if (await chips01b.count() > 0) await chips01b.first().click();

        write('kkeep-plan-after-time', await viewText(page));

        // Confirm button should now be enabled
        const confirmBtn = page.locator('[data-testid="k170-confirm"]');
        await expect(confirmBtn).toBeEnabled({ timeout: 5000 });
        write('kkeep-confirm-btn', await confirmBtn.innerText());
        await confirmBtn.click();

        // Why step — always asked for keep (Decision D)
        await expect(page.locator('[data-testid="k170-why-later"]')).toBeVisible({ timeout: 8000 });
        write('kkeep-why-step', await viewText(page));
        await page.locator('[data-testid="k170-why-later"]').click();

        // How-often step
        await expect(page.locator('[data-testid="k170-howoften-today"]')).toBeVisible({ timeout: 5000 });
        write('kkeep-howoften-step', await viewText(page));
        await page.locator('[data-testid="k170-howoften-today"]').click();

        // Result
        await expect(page.locator('[data-testid="k170-result"]')).toBeVisible({ timeout: 20000 });
        write('kkeep-result', await viewText(page));

        const circuitRows = await page.locator('[data-testid="k170-circuit-results"]').innerText().catch(() => 'not found');
        write('kkeep-circuit-rows', circuitRows);

        // P1 dispatch note should NOT be present (this is P2 for keep — no faults)
        const p1Dispatch = await page.locator('[data-testid="k170-p1-dispatch"]').isVisible().catch(() => false);
        write('kkeep-p1-dispatch', JSON.stringify(p1Dispatch));

        // Check for wrong-way check step (should not exist — no wrong-way in kitchen_keep site 8888)
        const hasWwCheck = await page.locator('[data-testid="k170-ww-check"]').count().catch(() => 0);
        write('kkeep-ww-check-present', JSON.stringify({ hasWwCheck }));
    });

    // ── kitchen_off — full flow to result ────────────────────────────────────

    test('K-OFF-RES: kitchen_off full flow to result', async ({ page }) => {
        await freshConfirm(page);
        await page.locator('[data-testid="tile-kitchen"]').click();
        await expect(page.locator('[data-testid="kitchen-picker"]')).toBeVisible({ timeout: 5000 });
        await page.locator('[data-testid="kitchen-off-some"]').click();
        await expect(page.locator('[data-testid="k170-plan"]')).toBeVisible({ timeout: 8000 });
        write('koff-plan', await viewText(page));

        // For glasswasher and potwash (switch): pick "Until it's next due on" (the natural timetable option)
        const dueBtn = page.locator('[data-testid="k170-plan"] button.chip').filter({ hasText: "Until it's next due on" });
        const dueBtnCount = await dueBtn.count();
        if (dueBtnCount > 0) await dueBtn.first().click();
        const dueBtnCount2 = await page.locator('[data-testid="k170-plan"] button.chip:not(.sel)').filter({ hasText: "Until it's next due on" }).count();
        if (dueBtnCount2 > 0) await page.locator('[data-testid="k170-plan"] button.chip:not(.sel)').filter({ hasText: "Until it's next due on" }).first().click();

        // If no "Until it's next due on" exists, try first available chip
        const confirmBtn = page.locator('[data-testid="k170-confirm"]');
        const enabled1 = await confirmBtn.isEnabled().catch(() => false);
        if (!enabled1) {
            // Pick first available chip for each circuit
            const anyChip = page.locator('[data-testid="k170-plan"] button.chip:not(.sel)');
            if (await anyChip.count() > 0) await anyChip.first().click();
            const anyChip2 = page.locator('[data-testid="k170-plan"] button.chip:not(.sel)');
            if (await anyChip2.count() > 0) await anyChip2.first().click();
        }

        write('koff-plan-after-time', await viewText(page));

        await expect(confirmBtn).toBeEnabled({ timeout: 5000 });
        write('koff-confirm-btn', await confirmBtn.innerText());
        await confirmBtn.click();

        // kitchen_off: no why/how-often — goes straight to API
        await expect(page.locator('[data-testid="k170-result"]')).toBeVisible({ timeout: 20000 });
        write('koff-result', await viewText(page));

        const circuitRows = await page.locator('[data-testid="k170-circuit-results"]').innerText().catch(() => 'not found');
        write('koff-circuit-rows', circuitRows);

        // P1 dispatch note should be present (wrong-way circuits = P1)
        const p1Dispatch = await page.locator('[data-testid="k170-p1-dispatch"]').isVisible().catch(() => false);
        write('koff-p1-dispatch', JSON.stringify(p1Dispatch));

        // Post-result wrong-way check step (design step 8 — "Have they come on now?")
        const fullText = await viewText(page);
        const hasWwCheck = await page.locator('[data-testid="k170-ww-check"]').count().catch(() => 0);
        const hasFuseText = fullText.includes('fuse') || fullText.includes('fuse board');
        const hasHaveTheyText = fullText.toLowerCase().includes('have they come off') || fullText.toLowerCase().includes('have they gone off');
        write('koff-ww-step-evidence', JSON.stringify({ hasWwCheck, hasFuseText, hasHaveTheyText }));
    });

    // ── kitchen_on — live result (fixture mode auto-confirms) ─────────────────

    test('K-ON-RES-LIVE: kitchen_on live result — fixture confirms all', async ({ page }) => {
        await freshConfirm(page);
        await page.locator('[data-testid="tile-kitchen_on"]').click();
        await expect(page.locator('[data-testid="k170-risk-yes"]')).toBeVisible({ timeout: 8000 });
        await page.locator('[data-testid="k170-risk-no"]').click();
        await expect(page.locator('[data-testid="k170-plan"]')).toBeVisible({ timeout: 5000 });

        // Confirm button should be pre-enabled (gap + due circuits already have endMs set)
        const confirmBtn = page.locator('[data-testid="k170-confirm"]');
        // Click bainmarie time chip to ensure it's selected (pre-set but confirm requires a chip click)
        const bainChips = page.locator('[data-testid="k170-plan"] button.chip');
        const bainCount = await bainChips.count();
        if (bainCount > 0) await bainChips.first().click();

        await expect(confirmBtn).toBeEnabled({ timeout: 5000 });
        await confirmBtn.click();

        // Skip why if shown
        const hasWhy = await page.locator('[data-testid="k170-why-later"]').isVisible({ timeout: 3000 }).catch(() => false);
        if (hasWhy) {
            write('kon-why-step', await viewText(page));
            await page.locator('[data-testid="k170-why-later"]').click();
        }

        // How-often step (always appears after confirm in kitchen_on)
        const hasHowOften = await page.locator('[data-testid="k170-howoften-today"]').isVisible({ timeout: 5000 }).catch(() => false);
        if (hasHowOften) {
            write('kon-howoften-step', await viewText(page));
            await page.locator('[data-testid="k170-howoften-today"]').click();
        }

        // Result
        await expect(page.locator('[data-testid="k170-result"]')).toBeVisible({ timeout: 25000 });
        write('kon-result-live', await viewText(page));

        const circuitRows = await page.locator('[data-testid="k170-circuit-results"]').innerText().catch(() => 'not found');
        write('kon-circuit-rows-live', circuitRows);

        // P1 dispatch note visible (site 8888 always P1)
        const p1Dispatch = await page.locator('[data-testid="k170-p1-dispatch"]').isVisible().catch(() => false);
        write('kon-p1-dispatch-live', JSON.stringify(p1Dispatch));

        // Post-result wrong-way check step
        const fullText = await viewText(page);
        const hasWwCheck = await page.locator('[data-testid="k170-ww-check"]').count().catch(() => 0);
        const hasFuse = fullText.includes('fuse');
        const hasHaveTheyOn = fullText.toLowerCase().includes('have they come on');
        write('kon-ww-step-evidence', JSON.stringify({ hasWwCheck, hasFuse, hasHaveTheyOn }));
    });

    // ── kitchen_on — mocked not-confirmed + offline rows ─────────────────────

    test('K-ON-RES-MOCK: kitchen_on result — mocked not-confirmed and offline', async ({ page }) => {
        await page.route('**/api/kitchen-switch', async route => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    priority: 'P1',
                    raisedToP1: false,
                    ticket: { id: 'ZD-TEST-99' },
                    circuits: [
                        { deviceId: 'gk-8888-fryer-1', outcome: 'confirmed' },
                        { deviceId: 'gk-8888-dishwasher-1', outcome: 'not-confirmed' },
                        { deviceId: 'gk-8888-bainmarie-1', outcome: 'offline' }
                    ]
                })
            });
        });

        await freshConfirm(page);
        await page.locator('[data-testid="tile-kitchen_on"]').click();
        await expect(page.locator('[data-testid="k170-risk-yes"]')).toBeVisible({ timeout: 8000 });
        await page.locator('[data-testid="k170-risk-no"]').click();
        await expect(page.locator('[data-testid="k170-plan"]')).toBeVisible({ timeout: 5000 });

        const bainCount = await page.locator('[data-testid="k170-plan"] button.chip').count();
        if (bainCount > 0) await page.locator('[data-testid="k170-plan"] button.chip').first().click();

        await page.locator('[data-testid="k170-confirm"]').click();

        const hasWhy = await page.locator('[data-testid="k170-why-later"]').isVisible({ timeout: 3000 }).catch(() => false);
        if (hasWhy) await page.locator('[data-testid="k170-why-later"]').click();
        const hasHo = await page.locator('[data-testid="k170-howoften-today"]').isVisible({ timeout: 3000 }).catch(() => false);
        if (hasHo) await page.locator('[data-testid="k170-howoften-today"]').click();

        await expect(page.locator('[data-testid="k170-result"]')).toBeVisible({ timeout: 15000 });
        write('kon-result-mock-mixed', await viewText(page));
        write('kon-circuit-rows-mock', await page.locator('[data-testid="k170-circuit-results"]').innerText().catch(() => 'not found'));

        // Panel note should appear (for unconfirmed/offline)
        const panelNote = await page.locator('text=override button on the PowerPause panel').isVisible();
        write('kon-panel-note-visible', JSON.stringify(panelNote));
    });

    // ── kitchen_on — Decision A raisedToP1 result ─────────────────────────────

    test('K-ON-RES-RAISED-P1: Decision A — raisedToP1 result', async ({ page }) => {
        await page.route('**/api/kitchen-switch', async route => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    priority: 'P2',
                    raisedToP1: true,
                    ticket: { id: 'ZD-TEST-100' },
                    circuits: [
                        { deviceId: 'gk-8888-fryer-1', outcome: 'confirmed' },
                        { deviceId: 'gk-8888-bainmarie-1', outcome: 'not-confirmed' }
                    ]
                })
            });
        });

        await freshConfirm(page);
        await page.locator('[data-testid="tile-kitchen_on"]').click();
        await expect(page.locator('[data-testid="k170-risk-yes"]')).toBeVisible({ timeout: 8000 });
        await page.locator('[data-testid="k170-risk-no"]').click();
        await expect(page.locator('[data-testid="k170-plan"]')).toBeVisible({ timeout: 5000 });

        const bainCount = await page.locator('[data-testid="k170-plan"] button.chip').count();
        if (bainCount > 0) await page.locator('[data-testid="k170-plan"] button.chip').first().click();

        await page.locator('[data-testid="k170-confirm"]').click();

        const hasWhy2 = await page.locator('[data-testid="k170-why-later"]').isVisible({ timeout: 3000 }).catch(() => false);
        if (hasWhy2) await page.locator('[data-testid="k170-why-later"]').click();
        const hasHo2 = await page.locator('[data-testid="k170-howoften-today"]').isVisible({ timeout: 3000 }).catch(() => false);
        if (hasHo2) await page.locator('[data-testid="k170-howoften-today"]').click();

        await expect(page.locator('[data-testid="k170-result"]')).toBeVisible({ timeout: 15000 });
        write('kon-result-raised-p1', await viewText(page));

        // raisedToP1 → P1 script and dispatch note
        const p1Dispatch = await page.locator('[data-testid="k170-p1-dispatch"]').isVisible().catch(() => false);
        write('kon-raised-p1-dispatch', JSON.stringify(p1Dispatch));
        const circuitRows = await page.locator('[data-testid="k170-circuit-results"]').innerText().catch(() => 'not found');
        write('kon-circuit-rows-raised-p1', circuitRows);
    });
});
