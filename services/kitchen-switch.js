/**
 * OOHDASH-170: kitchen-switch helpers — placement, priority, and 1-hour threshold.
 * Pure functions for testability; no side effects.
 *
 * Circuit shape expected: a device object from getSitesByNumber with a `.tuya` property
 * populated by attachTuya (services/tuya-read.js). The tuya object has:
 *   { status, online, switchOn, powerW, model, schedule, verdict, ... }
 * where `schedule` is null or { state, lastChange, nextOn, nextOff, entryCount }
 * and `nextOn`/`nextOff` are null or { time:'HH:MM', dayText, atMs:number }.
 *
 * Verdict codes from kitchenCircuitVerdict:
 *   'offline', 'fallback', 'B', 'B-outside', 'B-unscheduled', 'E', 'A', 'C', 'D', 'off-unknown'
 */

/**
 * Returns true when a circuit is sendable in the given direction (i.e. the write should proceed).
 * A circuit is NOT sendable if:
 *   - it has no tuya data (legacy/offline device)
 *   - it is not connecting (offline or fallback verdict)
 *   - it is already in the requested state (wrong-way)
 *
 * @param {object} circuit - device object with circuit.tuya
 * @param {'on'|'keep'|'off'} direction
 * @returns {boolean}
 */
export function isCircuitSendable(circuit, direction) {
    if (!circuit.tuya) return false;
    const v = circuit.tuya.verdict;
    if (v === 'offline' || v === 'fallback') return false;
    if (direction === 'on') {
        // wrong-way for turn-on = already on
        const alreadyOn = ['B', 'B-unscheduled', 'B-outside', 'E'].includes(v);
        return !alreadyOn;
    }
    if (direction === 'keep') {
        // 'keep on' targets circuits that are currently on — only on-circuits are sendable
        return ['B', 'B-unscheduled', 'B-outside', 'E'].includes(v);
    }
    if (direction === 'off') {
        // wrong-way for turn-off = already off
        const alreadyOff = ['A', 'C', 'D', 'off-unknown'].includes(v);
        return !alreadyOff;
    }
    return false;
}

/**
 * Returns true when the circuit is in the wrong-way state for the given direction.
 * Wrong-way = Lighthouse already shows the requested state → no write needed, but raise P1.
 *
 * @param {object} circuit - device object with circuit.tuya
 * @param {'on'|'keep'|'off'} direction
 * @returns {boolean}
 */
export function isWrongWay(circuit, direction) {
    if (!circuit.tuya) return false;
    const v = circuit.tuya.verdict;
    if (direction === 'on') {
        // wrong-way for turn-on = already on
        return ['B', 'B-unscheduled', 'B-outside', 'E'].includes(v);
    }
    if (direction === 'keep') {
        // 'keep on' targets circuits that are already on — being on is NOT wrong-way for 'keep'
        return false;
    }
    if (direction === 'off') {
        // wrong-way for turn-off = already off
        return ['A', 'C', 'D', 'off-unknown'].includes(v);
    }
    return false;
}

/**
 * Returns the placement code for a circuit at a given time.
 * Used for P1/P2 determination and time-slot generation.
 *
 * Returns one of:
 *   'not-connecting'  — offline/fallback → cannot switch
 *   'wrong-way'       — circuit is already in the requested state → no write, raise P1
 *   'should-be-on'    — verdict A or D (off when timetable says it should be on) → P1
 *   'due-on'          — verdict C, next on is before 01:00 tonight → "On now until it's due on"
 *   'finished'        — verdict C, no next on or next on is tomorrow → "Until a clock time, up to 01:00"
 *   'on-now'          — verdict B, B-outside, B-unscheduled, E → "Currently on" (for off or keep direction)
 *   'can-tell'        — off-unknown → no schedule info but can still write (decision B = treat as finished)
 *
 * @param {object} circuit - device object with circuit.tuya
 * @param {'on'|'keep'|'off'} direction
 * @param {number} nowMs - current timestamp in ms
 * @returns {string}
 */
export function circuitPlacement(circuit, direction, nowMs) {
    if (!circuit.tuya) return 'not-connecting';
    const v = circuit.tuya.verdict;

    if (v === 'offline' || v === 'fallback') return 'not-connecting';
    if (isWrongWay(circuit, direction)) return 'wrong-way';

    if (direction === 'on' || direction === 'keep') {
        if (v === 'A') return 'should-be-on';   // schedule says on, it's off → timetable gap
        if (v === 'D') return 'should-be-on';   // no schedule, should be on (always-on device off)
        if (v === 'C') {
            // schedule says off — check whether next on is before 01:00 tonight
            const nextOn = circuit.tuya.schedule?.nextOn;
            if (!nextOn) return 'finished';     // no next on = finished for today (decision B)
            // "Due on today" = next on is before midnight + 1 hour (01:00 next day)
            const midnight = startOfTomorrow(nowMs);
            if (nextOn.atMs < midnight + 60 * 60 * 1000) return 'due-on'; // before 01:00
            return 'finished';
        }
        if (v === 'off-unknown') return 'can-tell'; // no timetable info (decision B: treat as finished)
        // For 'keep' direction: B, B-unscheduled, B-outside, E → currently on, can be kept on later
        if (direction === 'keep' && ['B', 'B-unscheduled', 'B-outside', 'E'].includes(v)) return 'on-now';
        // For 'on' direction: B, B-unscheduled, B-outside, E → already on = wrong-way (caught above)
    }

    if (direction === 'off') {
        // B, B-outside, B-unscheduled, E → currently on, can be turned off
        if (['B', 'B-outside', 'B-unscheduled', 'E'].includes(v)) return 'on-now';
        // A, C, D, off-unknown → already off = wrong-way (caught above)
    }

    return 'can-tell';
}

/**
 * Returns midnight at the start of tomorrow (local UTC).
 * Used for the 01:00 boundary check in circuitPlacement.
 *
 * @param {number} nowMs
 * @returns {number}
 */
function startOfTomorrow(nowMs) {
    const d = new Date(nowMs);
    d.setHours(24, 0, 0, 0); // midnight tonight = start of tomorrow
    return d.getTime();
}

/**
 * Determines the ticket priority (P1 or P2) for a kitchen switch action.
 *
 * Rules from design section 0 and section 1:
 *  - P1 if any ticked circuit has placement 'should-be-on' (timetable gap)
 *  - P1 if any ticked circuit has placement 'wrong-way' (already in requested state = fault)
 *  - P2 (risk-only) if riskYes but no faults
 *  - P2 otherwise (normal outcome, all circuits sendable)
 *
 * @param {Array<{placement: string}>} placements - per-circuit placement objects
 * @param {boolean} riskYes - customer said yes to the risk question
 * @returns {{ level: 'P1'|'P2', reason: string, riskOnly: boolean }}
 */
export function determinePriority(placements, riskYes) {
    const hasGap = placements.some(p => p.placement === 'should-be-on');
    const hasWrongWay = placements.some(p => p.placement === 'wrong-way');

    if (hasGap || hasWrongWay) {
        const reasons = [];
        if (hasGap) reasons.push('circuit should be on by its timetable');
        if (hasWrongWay) reasons.push('circuit shows the wrong way');
        return { level: 'P1', reason: reasons.join('; '), riskOnly: false };
    }

    if (riskYes) {
        return { level: 'P2', reason: "customer said there's a risk to trade", riskOnly: true };
    }

    return { level: 'P2', reason: '', riskOnly: false };
}

/**
 * Returns true if any ticked circuit will be on for more than askWhyThresholdMs outside its timetable.
 * Used to decide whether to ask why and whether the IoT team should contact the customer.
 *
 * @param {Array<{placement: string, endMs: number|null, circuit: object}>} circuitEnds
 * @param {number} nowMs
 * @param {number} [askWhyThresholdMs] - defaults to 1 hour (3600000ms)
 * @returns {boolean}
 */
export function needsIoTContact(circuitEnds, nowMs, askWhyThresholdMs) {
    const threshold = (askWhyThresholdMs != null ? askWhyThresholdMs : 60 * 60 * 1000);
    return circuitEnds.some(({ placement, endMs, circuit }) => {
        if (!endMs) return false;
        // Faults (should-be-on, wrong-way, not-connecting) → IoT will be called anyway; no extra check
        if (placement === 'should-be-on' || placement === 'wrong-way' || placement === 'not-connecting') return false;
        if (placement === 'due-on') {
            // Duration is capped at next scheduled on time (if sooner than endMs)
            const nextOn = circuit?.tuya?.schedule?.nextOn?.atMs;
            const effectiveEnd = (nextOn && nextOn < endMs) ? nextOn : endMs;
            return (effectiveEnd - nowMs) > threshold;
        }
        if (placement === 'finished' || placement === 'can-tell') {
            return (endMs - nowMs) > threshold;
        }
        if (placement === 'on-now') {
            // 'keep on later': outside-timetable window is from nextOff to endMs
            const nextOff = circuit?.tuya?.schedule?.nextOff?.atMs;
            if (!nextOff) return (endMs - nowMs) > threshold;
            return (endMs - nextOff) > threshold;
        }
        return false;
    });
}
