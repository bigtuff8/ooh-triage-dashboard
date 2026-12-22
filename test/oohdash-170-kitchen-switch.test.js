/**
 * OOHDASH-170: Unit tests for kitchen switch helpers — circuitPlacement, determinePriority,
 * needsIoTContact, isCircuitSendable, isWrongWay, Decision A escalation, the 01:00 cap,
 * per-circuit result counting, structural one-ticket assertion, and chip routing.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
    circuitPlacement,
    determinePriority,
    needsIoTContact,
    isCircuitSendable,
    isWrongWay
} from '../services/kitchen-switch.js';

// ── timestamp helpers ────────────────────────────────────────────────────────
// Use UTC — UK December is UTC+0, so UTC = local for the test machine.
function utcMs(year, month, day, h, mi = 0) {
    return Date.UTC(year, month - 1, day, h, mi, 0);
}

// ── minimal circuit builder ──────────────────────────────────────────────────
function mk(verdict, schedule = null) {
    return { tuya: { verdict, schedule } };
}
function mkNextOn(atMs, state = 'off') {
    return { state, nextOn: { atMs } };
}
function mkNextOff(atMs, state = 'on') {
    return { state, nextOff: { atMs } };
}

// ── reference timestamps (UK December 2026 = UTC) ───────────────────────────
const NOW_1620 = utcMs(2026, 12, 17, 16, 20); // 16:20
const NOW_1300 = utcMs(2026, 12, 17, 13, 0);  // 13:00
const NOW_2320 = utcMs(2026, 12, 17, 23, 20); // 23:20
const NOW_2240 = utcMs(2026, 12, 17, 22, 40); // 22:40
const NEXT_ON_1700 = utcMs(2026, 12, 17, 17, 0);  // 17:00 same day — before 01:00 cap
const NEXT_ON_0900 = utcMs(2026, 12, 18,  9, 0);  // 09:00 next day — after  01:00 cap

// ════════════════════════════════════════════════════════════════════════════
// SECTION 1: determinePriority
// ════════════════════════════════════════════════════════════════════════════

test('determinePriority: no faults, no risk → P2 (riskOnly false)', () => {
    const r = determinePriority([{ placement: 'due-on' }, { placement: 'finished' }], false);
    assert.equal(r.level, 'P2');
    assert.equal(r.riskOnly, false);
});

test('determinePriority: risk yes, no faults → P2 (riskOnly true)', () => {
    const r = determinePriority([{ placement: 'due-on' }], true);
    assert.equal(r.level, 'P2');
    assert.equal(r.riskOnly, true);
});

test('determinePriority: has should-be-on circuit → P1 (not riskOnly)', () => {
    const r = determinePriority([{ placement: 'should-be-on' }, { placement: 'due-on' }], false);
    assert.equal(r.level, 'P1');
    assert.equal(r.riskOnly, false);
});

test('determinePriority: has wrong-way circuit → P1 (not riskOnly)', () => {
    const r = determinePriority([{ placement: 'wrong-way' }], false);
    assert.equal(r.level, 'P1');
    assert.equal(r.riskOnly, false);
});

test('determinePriority: risk yes + should-be-on → P1 (fault takes precedence over risk)', () => {
    const r = determinePriority([{ placement: 'should-be-on' }], true);
    assert.equal(r.level, 'P1');
    assert.equal(r.riskOnly, false);
});

test('determinePriority: both should-be-on and wrong-way → P1 with both reasons', () => {
    const r = determinePriority([{ placement: 'should-be-on' }, { placement: 'wrong-way' }], false);
    assert.equal(r.level, 'P1');
    assert.match(r.reason, /should be on/);
    assert.match(r.reason, /wrong way/);
});

test('determinePriority: all not-connecting, no risk → P2 (connecting problem is not a fault)', () => {
    const r = determinePriority([{ placement: 'not-connecting' }, { placement: 'not-connecting' }], false);
    assert.equal(r.level, 'P2');
    assert.equal(r.riskOnly, false);
});

// ════════════════════════════════════════════════════════════════════════════
// SECTION 2: Decision A — P2 (riskOnly) → P1 escalation on failure
// ════════════════════════════════════════════════════════════════════════════

/** Mirrors the Decision A escalation logic in control.js dispatchKitchenSwitch. */
function decisionAEscalate(priorityResult, circuitResults) {
    if (!priorityResult.riskOnly) return { escalated: false, priority: priorityResult.level };
    const anyFailed = circuitResults.some(r => r.outcome !== 'confirmed');
    return anyFailed
        ? { escalated: true,  priority: 'P1' }
        : { escalated: false, priority: 'P2' };
}

test('Decision A: riskOnly=true + unconfirmed circuit → escalate to P1', () => {
    const r = decisionAEscalate(
        { riskOnly: true, level: 'P2' },
        [{ outcome: 'not-confirmed' }]
    );
    assert.equal(r.escalated, true);
    assert.equal(r.priority, 'P1');
});

test('Decision A: riskOnly=false → no escalation regardless of circuit outcomes', () => {
    const r = decisionAEscalate(
        { riskOnly: false, level: 'P1' },
        [{ outcome: 'not-confirmed' }]
    );
    assert.equal(r.escalated, false);
    assert.equal(r.priority, 'P1');
});

test('Decision A: riskOnly=true + all circuits confirmed → stays P2', () => {
    const r = decisionAEscalate(
        { riskOnly: true, level: 'P2' },
        [{ outcome: 'confirmed' }, { outcome: 'confirmed' }]
    );
    assert.equal(r.escalated, false);
    assert.equal(r.priority, 'P2');
});

// ════════════════════════════════════════════════════════════════════════════
// SECTION 3: circuitPlacement — the 10 prototype scenarios
// ════════════════════════════════════════════════════════════════════════════

// Scenario 4 (16:20, all verdict A — should be on)
test('circuitPlacement: verdict A, direction on → should-be-on', () => {
    assert.equal(circuitPlacement(mk('A'), 'on', NOW_1620), 'should-be-on');
});

test('circuitPlacement: verdict D, direction on → should-be-on', () => {
    assert.equal(circuitPlacement(mk('D'), 'on', NOW_1620), 'should-be-on');
});

// Scenario 1 (16:20, nextOn ~17:00 — due on within the hour)
test('circuitPlacement: verdict C, nextOn 17:00, call 16:20 → due-on (Scenario 1)', () => {
    const c = mk('C', mkNextOn(NEXT_ON_1700));
    assert.equal(circuitPlacement(c, 'on', NOW_1620), 'due-on');
});

// Scenario 2 (13:00, nextOn ~17:00 — due on in more than an hour, still before 01:00)
test('circuitPlacement: verdict C, nextOn 17:00, call 13:00 → due-on (Scenario 2)', () => {
    const c = mk('C', mkNextOn(NEXT_ON_1700));
    assert.equal(circuitPlacement(c, 'on', NOW_1300), 'due-on');
});

// Scenario 3 (23:20, nextOn 09:00 next day — after the 01:00 cap → finished)
test('circuitPlacement: verdict C, nextOn 09:00 next day, call 23:20 → finished (Scenario 3)', () => {
    const c = mk('C', mkNextOn(NEXT_ON_0900));
    assert.equal(circuitPlacement(c, 'on', NOW_2320), 'finished');
});

// Verdict C with no nextOn → finished (no next scheduled on today)
test('circuitPlacement: verdict C, no nextOn → finished', () => {
    const c = mk('C', { state: 'off' }); // schedule present but no nextOn
    assert.equal(circuitPlacement(c, 'on', NOW_1620), 'finished');
});

// Scenario 9 (22:40, verdict B, direction keep — keep it on later)
test('circuitPlacement: verdict B, direction keep → on-now (Scenario 9 — keep it on later)', () => {
    const c = mk('B', mkNextOff(utcMs(2026, 12, 17, 23, 0)));
    assert.equal(circuitPlacement(c, 'keep', NOW_2240), 'on-now');
});

// Scenario 7 (not connecting)
test('circuitPlacement: verdict offline, direction on → not-connecting (Scenario 7)', () => {
    assert.equal(circuitPlacement(mk('offline'), 'on', NOW_1620), 'not-connecting');
});

// Scenario 6 (B-outside — Lighthouse shows it on but customer says off → wrong-way for direction 'on')
test('circuitPlacement: verdict B-outside, direction on → wrong-way (Scenario 6)', () => {
    assert.equal(circuitPlacement(mk('B-outside'), 'on', NOW_1620), 'wrong-way');
});

// Scenario 10 (B, direction off — turn off, can be turned off → on-now)
test('circuitPlacement: verdict B, direction off → on-now (can be turned off, Scenario 10)', () => {
    assert.equal(circuitPlacement(mk('B'), 'off', NOW_1620), 'on-now');
});

// Verdict A with direction off — already off → wrong-way
test('circuitPlacement: verdict A, direction off → wrong-way (already off)', () => {
    assert.equal(circuitPlacement(mk('A'), 'off', NOW_1620), 'wrong-way');
});

// No tuya data → not-connecting
test('circuitPlacement: no tuya → not-connecting', () => {
    assert.equal(circuitPlacement({ tuya: null }, 'on', NOW_1620), 'not-connecting');
});

// ════════════════════════════════════════════════════════════════════════════
// SECTION 4: 01:00 cap
// ════════════════════════════════════════════════════════════════════════════

/**
 * Mirrors kitchenLatestMs from public/js/flows.js.
 * Browser function not importable in Node — inlined here for unit testing.
 * before 01:00 AM → 01:00 today; at or after 01:00 AM → 01:00 tomorrow.
 */
function kitchenLatestMs(nowMs) {
    const d = new Date(nowMs);
    if (d.getHours() < 1) { d.setHours(1, 0, 0, 0); }
    else { d.setDate(d.getDate() + 1); d.setHours(1, 0, 0, 0); }
    return d.getTime();
}

test('01:00 cap: call at 23:20 → latest is 01:00 next day', () => {
    const now = utcMs(2026, 12, 17, 23, 20);
    assert.equal(kitchenLatestMs(now), utcMs(2026, 12, 18, 1, 0));
});

test('01:00 cap: call at 00:30 (after midnight) → latest is 01:00 today (30 min away)', () => {
    const now = utcMs(2026, 12, 18, 0, 30);
    assert.equal(kitchenLatestMs(now), utcMs(2026, 12, 18, 1, 0));
});

test('01:00 cap: call at 16:20 → latest is 01:00 tomorrow morning', () => {
    const now = utcMs(2026, 12, 17, 16, 20);
    assert.equal(kitchenLatestMs(now), utcMs(2026, 12, 18, 1, 0));
});

// Also verify via circuitPlacement: nextOn just before 01:00 cap → due-on; after → finished
test('01:00 cap via placement: nextOn at 00:30 (before 01:00 cap) → due-on', () => {
    const now     = utcMs(2026, 12, 17, 23, 20);
    const nextOnMs = utcMs(2026, 12, 18,  0, 30); // before 01:00 cap
    assert.equal(circuitPlacement(mk('C', mkNextOn(nextOnMs)), 'on', now), 'due-on');
});

test('01:00 cap via placement: nextOn at 02:00 (after 01:00 cap) → finished', () => {
    const now     = utcMs(2026, 12, 17, 23, 20);
    const nextOnMs = utcMs(2026, 12, 18,  2,  0); // after 01:00 cap
    assert.equal(circuitPlacement(mk('C', mkNextOn(nextOnMs)), 'on', now), 'finished');
});

// ════════════════════════════════════════════════════════════════════════════
// SECTION 5: needsIoTContact — 1-hour ask-why threshold
// ════════════════════════════════════════════════════════════════════════════

const HOUR_MS = 60 * 60 * 1000;
const NOW_BASE = utcMs(2026, 12, 17, 16, 0);

function mkEnds(placement, endMs, circuit = {}) {
    return [{ placement, endMs, circuit }];
}

test('needsIoTContact: finished circuit, end 30 min away → no contact', () => {
    const endMs = NOW_BASE + 30 * 60 * 1000;
    assert.equal(needsIoTContact(mkEnds('finished', endMs), NOW_BASE), false);
});

test('needsIoTContact: finished circuit, end 90 min away → contact needed', () => {
    const endMs = NOW_BASE + 90 * 60 * 1000;
    assert.equal(needsIoTContact(mkEnds('finished', endMs), NOW_BASE), true);
});

test('needsIoTContact: due-on circuit, nextOn is 30 min away, end same → no contact', () => {
    const nextOn = NOW_BASE + 30 * 60 * 1000;
    const circuit = { tuya: { schedule: { nextOn: { atMs: nextOn } } } };
    // Effective end capped at nextOn (30 min < 1h) → no contact
    assert.equal(needsIoTContact([{ placement: 'due-on', endMs: nextOn, circuit }], NOW_BASE), false);
});

test('needsIoTContact: due-on circuit, nextOn 30 min, end 90 min → no contact (capped at nextOn)', () => {
    const nextOn = NOW_BASE + 30 * 60 * 1000;
    const endMs  = NOW_BASE + 90 * 60 * 1000;
    const circuit = { tuya: { schedule: { nextOn: { atMs: nextOn } } } };
    // effectiveEnd = nextOn (30 min), gap < 1h → no contact
    assert.equal(needsIoTContact([{ placement: 'due-on', endMs, circuit }], NOW_BASE), false);
});

test('needsIoTContact: on-now circuit, nextOff 15 min away, end 30 min away → no contact', () => {
    const nextOff = NOW_BASE + 15 * 60 * 1000;
    const endMs   = NOW_BASE + 30 * 60 * 1000;
    const circuit = { tuya: { schedule: { nextOff: { atMs: nextOff } } } };
    // Outside-timetable window = endMs - nextOff = 15 min < 1h → no contact
    assert.equal(needsIoTContact([{ placement: 'on-now', endMs, circuit }], NOW_BASE), false);
});

test('needsIoTContact: on-now circuit, nextOff 15 min away, end 90 min away → contact needed', () => {
    const nextOff = NOW_BASE + 15 * 60 * 1000;
    const endMs   = NOW_BASE + 90 * 60 * 1000;
    const circuit = { tuya: { schedule: { nextOff: { atMs: nextOff } } } };
    // Outside-timetable window = endMs - nextOff = 75 min > 1h → contact
    assert.equal(needsIoTContact([{ placement: 'on-now', endMs, circuit }], NOW_BASE), true);
});

test('needsIoTContact: null endMs → no contact', () => {
    assert.equal(needsIoTContact(mkEnds('finished', null), NOW_BASE), false);
});

test('needsIoTContact: should-be-on placement → no contact (IoT already raised)', () => {
    const endMs = NOW_BASE + 2 * HOUR_MS;
    assert.equal(needsIoTContact(mkEnds('should-be-on', endMs), NOW_BASE), false);
});

// ════════════════════════════════════════════════════════════════════════════
// SECTION 6: isCircuitSendable and isWrongWay
// ════════════════════════════════════════════════════════════════════════════

// isCircuitSendable
test('isCircuitSendable: verdict B, direction on → not sendable (already on = wrong way)', () => {
    assert.equal(isCircuitSendable(mk('B'), 'on'), false);
});

test('isCircuitSendable: verdict C, direction on → sendable', () => {
    assert.equal(isCircuitSendable(mk('C'), 'on'), true);
});

test('isCircuitSendable: verdict A, direction on → sendable (gap — can still write)', () => {
    assert.equal(isCircuitSendable(mk('A'), 'on'), true);
});

test('isCircuitSendable: verdict offline, direction on → not sendable (not connecting)', () => {
    assert.equal(isCircuitSendable({ tuya: { verdict: 'offline' } }, 'on'), false);
});

test('isCircuitSendable: verdict B, direction off → sendable (can be turned off)', () => {
    assert.equal(isCircuitSendable(mk('B'), 'off'), true);
});

test('isCircuitSendable: verdict A, direction off → not sendable (already off)', () => {
    assert.equal(isCircuitSendable(mk('A'), 'off'), false);
});

test('isCircuitSendable: verdict B-outside, direction on → not sendable (already on = wrong way)', () => {
    assert.equal(isCircuitSendable(mk('B-outside'), 'on'), false);
});

test('isCircuitSendable: no tuya → not sendable', () => {
    assert.equal(isCircuitSendable({ tuya: null }, 'on'), false);
});

// isWrongWay
test('isWrongWay: verdict B, direction on → wrong way', () => {
    assert.equal(isWrongWay(mk('B'), 'on'), true);
});

test('isWrongWay: verdict B-outside, direction on → wrong way', () => {
    assert.equal(isWrongWay(mk('B-outside'), 'on'), true);
});

test('isWrongWay: verdict A, direction off → wrong way (already off)', () => {
    assert.equal(isWrongWay(mk('A'), 'off'), true);
});

test('isWrongWay: verdict C, direction on → not wrong way', () => {
    assert.equal(isWrongWay(mk('C'), 'on'), false);
});

test('isWrongWay: verdict B, direction keep → NOT wrong way (keep targets on-circuits)', () => {
    assert.equal(isWrongWay(mk('B'), 'keep'), false);
});

// ════════════════════════════════════════════════════════════════════════════
// SECTION 7: per-circuit result — unconfirmed never counts as done
// ════════════════════════════════════════════════════════════════════════════

function countsDone(outcome) { return outcome === 'confirmed'; }

test('countsDone: confirmed → true', () => { assert.equal(countsDone('confirmed'), true); });
test('countsDone: not-confirmed → false', () => { assert.equal(countsDone('not-confirmed'), false); });
test('countsDone: offline → false', () => { assert.equal(countsDone('offline'), false); });
test('countsDone: wrong-way → false', () => { assert.equal(countsDone('wrong-way'), false); });
test('countsDone: not-found → false', () => { assert.equal(countsDone('not-found'), false); });

// ════════════════════════════════════════════════════════════════════════════
// SECTION 8: One ticket per call (structural source assertion)
// ════════════════════════════════════════════════════════════════════════════

test('dispatchKitchenSwitch: exactly one createKitchenSwitchTicket call in source', () => {
    const src = readFileSync(new URL('../services/control.js', import.meta.url), 'utf8');
    // Count actual function calls (with open paren), not import destructurings
    const calls = (src.match(/createKitchenSwitchTicket\(/g) || []).length;
    assert.equal(calls, 1, 'exactly one call to createKitchenSwitchTicket per dispatch');
});

test('dispatchKitchenSwitch: returns { ticket, circuits } shape', () => {
    const src = readFileSync(new URL('../services/control.js', import.meta.url), 'utf8');
    // The function returns { ticket, priority, raisedToP1, circuits: circuitResults }
    assert.match(src, /return \{\s*ticket,/);
    assert.match(src, /circuits: circuitResults/);
});

// ════════════════════════════════════════════════════════════════════════════
// SECTION 9: Chip routing — "Several / all of it" button is conditional on kitchenSwitchAvailable
// ════════════════════════════════════════════════════════════════════════════

test('kitchen-all chip: available-path uses startFlow(kitchen_on)', () => {
    const src = readFileSync(new URL('../public/js/flows.js', import.meta.url), 'utf8');
    const lines = src.split('\n').filter(l => l.includes('kitchen-all'));

    assert.ok(lines.length > 0, 'kitchen-all button must exist in flows.js');

    // The available path must invoke startFlow with kitchen_on
    const hasStartFlow = lines.some(l => l.includes('startFlow') && l.includes('kitchen_on'));
    assert.ok(hasStartFlow, 'kitchen-all available-path onclick must call startFlow with kitchen_on');
});

test('kitchen-all chip: unavailable-path uses flowStep with kSel __all__ (flag-off fallback)', () => {
    const src = readFileSync(new URL('../public/js/flows.js', import.meta.url), 'utf8');
    const lines = src.split('\n').filter(l => l.includes('kitchen-all'));

    // The unavailable-path (flag off) must use the pre-170 kSel:__all__ pattern
    const hasFallback = lines.some(l => l.includes('kSel') && l.includes('__all__'));
    assert.ok(hasFallback, 'kitchen-all unavailable-path must use flowStep({kSel:\'__all__\'}) when flag is off');
});

test('kitchen-all chip: routing is conditional on ws.kitchenSwitchAvailable', () => {
    const src = readFileSync(new URL('../public/js/flows.js', import.meta.url), 'utf8');
    const lines = src.split('\n').filter(l => l.includes('kitchen-all') || l.includes('kitchenSwitchAvailable'));
    const hasConditional = lines.some(l => l.includes('kitchenSwitchAvailable'));
    assert.ok(hasConditional, 'kitchen picker must condition the kitchen-all routing on ws.kitchenSwitchAvailable');
});

test('keep/off chips (kitchen-keep-on-later, kitchen-off-some) are conditional on kitchenSwitchAvailable', () => {
    const src = readFileSync(new URL('../public/js/flows.js', import.meta.url), 'utf8');
    // Extract the kitchen picker section — between the kitchen-all and not-listed buttons
    const keepIdx = src.indexOf('kitchen-keep-on-later');
    const offIdx  = src.indexOf('kitchen-off-some');
    assert.ok(keepIdx !== -1, 'kitchen-keep-on-later chip must exist');
    assert.ok(offIdx  !== -1, 'kitchen-off-some chip must exist');
    // Both chips must appear in a block that is guarded by kitchenSwitchAvailable
    const pickStart = src.lastIndexOf('kitchenSwitchAvailable', keepIdx);
    assert.ok(pickStart !== -1 && pickStart < keepIdx,
        'keep/off chips must be inside the kitchenSwitchAvailable conditional block');
});

// ════════════════════════════════════════════════════════════════════════════
// SECTION 10: needsIoTContact wired into dispatchKitchenSwitch (not bypassed)
// ════════════════════════════════════════════════════════════════════════════

test('control.js imports needsIoTContact from kitchen-switch.js', () => {
    const src = readFileSync(new URL('../services/control.js', import.meta.url), 'utf8');
    // The import destructuring must name iotContactCheck (aliased from needsIoTContact)
    assert.match(src, /needsIoTContact: iotContactCheck/, 'control.js must import needsIoTContact as iotContactCheck from kitchen-switch.js');
});

test('control.js calls iotContactCheck (not the whyReason bypass)', () => {
    const src = readFileSync(new URL('../services/control.js', import.meta.url), 'utf8');
    // Must call the helper, not use the old !!(whyReason || whyFrequency) shortcut
    assert.match(src, /iotContactCheck\(/, 'control.js must call iotContactCheck() to gate the IoT contact line');
    assert.doesNotMatch(src, /needsContact = !!\(whyReason/, 'control.js must not use the whyReason bypass for IoT contact');
});

// ════════════════════════════════════════════════════════════════════════════
// SECTION 11: every startFlow target has a CATS/HIDDENCATS entry (renderFlow reads c.ic)
// ════════════════════════════════════════════════════════════════════════════

test('every startFlow(...) key in flows.js resolves via catOf', () => {
    const src = readFileSync(new URL('../public/js/flows.js', import.meta.url), 'utf8');
    const catBlock = src.slice(src.indexOf('const CATS = ['), src.indexOf('const KEYWORDS = ['));
    const catKeys = new Set([...catBlock.matchAll(/\{\s*k:\s*'([a-z_]+)'/g)].map(m => m[1]));
    const started = new Set([...src.matchAll(/startFlow\(\\?'([a-z_]+)\\?'/g)].map(m => m[1]));
    for (const k of ['kitchen_on', 'kitchen_keep', 'kitchen_off']) assert.ok(started.has(k), `${k} is started somewhere`);
    for (const k of started) assert.ok(catKeys.has(k), `startFlow target '${k}' must be in CATS or HIDDENCATS`);
});

// ════════════════════════════════════════════════════════════════════════════
// SECTION 12: Wrong-way circuits reach backend as P1 (Fix 1)
// ════════════════════════════════════════════════════════════════════════════

test('wrongWay-only placement array → P1 via determinePriority (no writable circuits)', () => {
    // A call with zero writable circuits but one wrong-way circuit must still become P1
    const r = determinePriority([{ placement: 'wrong-way' }], false);
    assert.equal(r.level, 'P1');
    assert.equal(r.riskOnly, false);
    assert.match(r.reason, /wrong way/);
});

test('dispatchKitchenSwitch: wrongWay array spread into placements before determinePriority', () => {
    const src = readFileSync(new URL('../services/control.js', import.meta.url), 'utf8');
    assert.match(src, /wrongWayPlacements/, 'control.js must collect wrongWay placements');
    assert.match(src, /\.\.\.wrongWayPlacements/, 'wrongWayPlacements must be spread into placements array');
});

test('dispatchKitchenSwitch: does not write to wrongWay device IDs (no writeServerScopeAttribute in wrongWay loop)', () => {
    const src = readFileSync(new URL('../services/control.js', import.meta.url), 'utf8');
    // Extract the wrongWay processing section (between wrongWayPlacements declaration and determinePriority call)
    const startIdx = src.indexOf('wrongWayPlacements = []');
    const endIdx = src.indexOf('determinePriority(placements');
    assert.ok(startIdx !== -1 && endIdx !== -1, 'wrongWay section must exist');
    const wrongWaySection = src.slice(startIdx, endIdx);
    assert.doesNotMatch(wrongWaySection, /writeServerScopeAttribute/, 'wrongWay loop must not call writeServerScopeAttribute');
});

test('k170FireSwitch: sends wrongWay array in POST body', () => {
    const src = readFileSync(new URL('../public/js/flows.js', import.meta.url), 'utf8');
    assert.match(src, /wrongWay:\s*wrongWayIds/, 'k170FireSwitch must include wrongWay in the POST body');
});

// ════════════════════════════════════════════════════════════════════════════
// SECTION 13: Step 8 wrong-way check (Fix 2)
// ════════════════════════════════════════════════════════════════════════════

test('step 8: "Have they come on now?" question text exists in flows.js', () => {
    const src = readFileSync(new URL('../public/js/flows.js', import.meta.url), 'utf8');
    assert.match(src, /Have they come on now/, 'step 8 must ask "Have they come on now?"');
});

test('step 8: fuse-board prompt text exists in flows.js', () => {
    const src = readFileSync(new URL('../public/js/flows.js', import.meta.url), 'utf8');
    assert.match(src, /fuse board/, 'step 8 must reference fuse board check');
    assert.match(src, /electrician/, 'step 8 must mention electrician when no power');
});

test('step 8: "switch it off at the appliance" instruction exists in flows.js (off-direction check)', () => {
    const src = readFileSync(new URL('../public/js/flows.js', import.meta.url), 'utf8');
    assert.match(src, /switch it off at the appliance/, 'step 8 off-direction must ask customer to switch off at appliance');
});

test('step 8: "Don\'t use the panel button for these" note exists in flows.js', () => {
    const src = readFileSync(new URL('../public/js/flows.js', import.meta.url), 'utf8');
    assert.match(src, /Don't use the panel button for these/, 'step 8 must warn not to use panel button');
});

// ════════════════════════════════════════════════════════════════════════════
// SECTION 14: kitchen_off off-circuits are tickable (Fix 3)
// ════════════════════════════════════════════════════════════════════════════

test('kitchen_off: k170Role returns cust-on for off-state circuits (design row 150 — tickable if customer says on)', () => {
    const src = readFileSync(new URL('../public/js/flows.js', import.meta.url), 'utf8');
    assert.match(src, /return 'cust-on'/, 'k170Role must return cust-on for off-state circuits in off mode');
});

test('kitchen_off: k170CanTick does not exclude cust-on (cust-on circuits are tickable)', () => {
    const src = readFileSync(new URL('../public/js/flows.js', import.meta.url), 'utf8');
    const start = src.indexOf('function k170CanTick');
    const end = src.indexOf('\n}', start) + 2;
    const canTickFn = src.slice(start, end);
    assert.doesNotMatch(canTickFn, /cust-on/, 'k170CanTick must not explicitly exclude cust-on — it should be tickable');
});

test('kitchen_off: cust-on ticked circuits go into wrongWay array, not into circuits-to-write', () => {
    const src = readFileSync(new URL('../public/js/flows.js', import.meta.url), 'utf8');
    // The filter for writable circuits must exclude cust-on
    assert.match(src, /r !== 'cust-on'/, 'k170FireSwitch writable-circuit filter must exclude cust-on');
});

// ════════════════════════════════════════════════════════════════════════════
// SECTION 15: no false success when nothing was switched
// ════════════════════════════════════════════════════════════════════════════

test('result headline does not claim a switch when no circuits were written', () => {
    const src = readFileSync(new URL('../public/js/flows.js', import.meta.url), 'utf8');
    assert.match(src, /!circuitResults\.length\s*\n?\s*\? 'Raised as urgent — nothing was switched'/);
    assert.doesNotMatch(src, /const headline = mode === 'on' \? 'Kitchen circuits turned on'/);
});

test('ticket subject does not claim a switch when no circuits were written', () => {
    const src = readFileSync(new URL('../services/zendesk.js', import.meta.url), 'utf8');
    assert.match(src, /shows the wrong way — nothing switched/);
});

// ════════════════════════════════════════════════════════════════════════════
// SECTION 16: OOHDASH-170 flag-hide — kitchenSwitchAvailable gates tile and chips
// ════════════════════════════════════════════════════════════════════════════

test('routes/api.js: workspacePayload includes kitchenSwitchAvailable derived from config.kitchenSwitch.enabled', () => {
    const src = readFileSync(new URL('../routes/api.js', import.meta.url), 'utf8');
    assert.match(src, /kitchenSwitchAvailable:\s*!!config\.kitchenSwitch\?\.enabled/,
        'workspacePayload must expose kitchenSwitchAvailable as !!config.kitchenSwitch?.enabled');
});

test('views.js: kitchen_on tile is filtered out when kitchenSwitchAvailable is falsy', () => {
    const src = readFileSync(new URL('../public/js/views.js', import.meta.url), 'utf8');
    // The CATS.map must be preceded by a filter that excludes kitchen_on when flag is false
    assert.match(src, /CATS\.filter\(c => c\.k !== 'kitchen_on' \|\| ws\.kitchenSwitchAvailable\)/,
        'views.js must filter kitchen_on tile on kitchenSwitchAvailable');
});

test('flows.js: kitchen_on flow guards against flag-off entry', () => {
    const src = readFileSync(new URL('../public/js/flows.js', import.meta.url), 'utf8');
    // Extract the kitchen_on function body to verify the guard is at the top
    const fnStart = src.indexOf('kitchen_on(ws, f) {');
    assert.ok(fnStart !== -1, 'kitchen_on flow must exist');
    // The guard must appear before the first real ks = ws.devices line
    const guardIdx = src.indexOf('!ws.kitchenSwitchAvailable', fnStart);
    const ksIdx    = src.indexOf('ws.devices.filter(d => d.kind', fnStart);
    assert.ok(guardIdx !== -1 && guardIdx < ksIdx,
        'kitchen_on must guard against flag-off before accessing ws.devices');
});

test('flows.js: kitchen_keep flow guards against flag-off entry', () => {
    const src = readFileSync(new URL('../public/js/flows.js', import.meta.url), 'utf8');
    const fnStart = src.indexOf('kitchen_keep(ws, f) {');
    assert.ok(fnStart !== -1, 'kitchen_keep flow must exist');
    const guardIdx = src.indexOf('!ws.kitchenSwitchAvailable', fnStart);
    const ksIdx    = src.indexOf('ws.devices.filter(d => d.kind', fnStart);
    assert.ok(guardIdx !== -1 && guardIdx < ksIdx,
        'kitchen_keep must guard against flag-off before accessing ws.devices');
});

test('flows.js: kitchen_off flow guards against flag-off entry', () => {
    const src = readFileSync(new URL('../public/js/flows.js', import.meta.url), 'utf8');
    const fnStart = src.indexOf('kitchen_off(ws, f) {');
    assert.ok(fnStart !== -1, 'kitchen_off flow must exist');
    const guardIdx = src.indexOf('!ws.kitchenSwitchAvailable', fnStart);
    const ksIdx    = src.indexOf('ws.devices.filter(d => d.kind', fnStart);
    assert.ok(guardIdx !== -1 && guardIdx < ksIdx,
        'kitchen_off must guard against flag-off before accessing ws.devices');
});

test('config.js: kitchen switch is off unless OOH_KITCHEN_SWITCH_ENABLED is exactly "true"', () => {
    const src = readFileSync(new URL('../config.js', import.meta.url), 'utf8');
    assert.match(src, /OOH_KITCHEN_SWITCH_ENABLED \?\? ''\)\.trim\(\)\.toLowerCase\(\) === 'true'/);
});

// ════════════════════════════════════════════════════════════════════════════
// SECTION 17: due-on hold skip guard (Fix 4 — OOHDASH-170 revert bug)
//
// Design §revert table: "Due on later today, 'until it's due on' → Its next on time;
// the timetable then keeps it on → Nothing to revert: the timetable state is already on."
// The "only until HH:MM" option (endMs < nextOn.atMs) must still revert.
// ════════════════════════════════════════════════════════════════════════════

/**
 * Mirrors the skip-revert guard added to dispatchKitchenSwitch in control.js.
 * Returns true when the override hold must NOT be scheduled.
 */
function shouldSkipRevert(direction, placement, nextOnAtMs, endMs) {
    return direction === 'on'
        && placement === 'due-on'
        && nextOnAtMs != null
        && endMs >= nextOnAtMs - 60000;  // 60 s tolerance
}

test('skip-revert: on + due-on + endMs == nextOn → no hold scheduled', () => {
    // Client sent endMs = nextOn.atMs (the "Until HH:MM (when it's due on)" option).
    // The timetable turns the circuit on at that moment; a revert-to-off would fight it.
    const nextOnAtMs = utcMs(2026, 12, 17, 17, 0);
    assert.equal(shouldSkipRevert('on', 'due-on', nextOnAtMs, nextOnAtMs), true,
        'hold must be skipped when endMs equals nextOn');
});

test('skip-revert: on + due-on + endMs well before nextOn → hold IS scheduled', () => {
    // Client sent a clock time before nextOn (the "only until HH:MM" option — reverts to off).
    const nextOnAtMs = utcMs(2026, 12, 17, 17, 0);
    const endMs      = utcMs(2026, 12, 17, 16, 0);  // 1 hour before nextOn, > 60 s before
    assert.equal(shouldSkipRevert('on', 'due-on', nextOnAtMs, endMs), false,
        'hold must NOT be skipped when endMs is well before nextOn');
});

test('skip-revert: off + any endMs → hold IS scheduled (off reverting to on is correct)', () => {
    // direction 'off' means revertValue = true (turn back on); that is always correct.
    const nextOnAtMs = utcMs(2026, 12, 17, 17, 0);
    const endMs      = nextOnAtMs; // same value as nextOn — still must revert
    assert.equal(shouldSkipRevert('off', 'due-on', nextOnAtMs, endMs), false,
        'hold must never be skipped for direction off');
});

test('skip-revert: on + finished placement → hold IS scheduled', () => {
    // 'finished' circuits have no upcoming nextOn before 01:00 — they should still revert.
    const nextOnAtMs = utcMs(2026, 12, 18, 9, 0); // next day, beyond the 01:00 cap
    assert.equal(shouldSkipRevert('on', 'finished', nextOnAtMs, nextOnAtMs), false,
        'hold must not be skipped for finished placement');
});

test('skip-revert: on + on-now placement → hold IS scheduled', () => {
    // 'on-now' circuits are targeted by keep/off, not on; placement guard must not fire.
    const nextOnAtMs = utcMs(2026, 12, 17, 17, 0);
    assert.equal(shouldSkipRevert('on', 'on-now', nextOnAtMs, nextOnAtMs), false,
        'hold must not be skipped for on-now placement');
});

test('control.js: skip-revert guard references due-on placement and 60 s tolerance', () => {
    const src = readFileSync(new URL('../services/control.js', import.meta.url), 'utf8');
    assert.match(src, /skipRevert/, 'dispatchKitchenSwitch must declare a skipRevert variable');
    assert.match(src, /due-on/, 'skipRevert guard must reference the due-on placement string');
    assert.match(src, /60000/, 'skipRevert guard must apply the 60 s nextOn tolerance');
    assert.match(src, /if \(!skipRevert\)/, 'hold scheduling must be gated on !skipRevert');
});
