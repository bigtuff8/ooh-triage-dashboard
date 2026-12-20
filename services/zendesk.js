/**
 * Zendesk integration (F011 outcome tickets · F013 callback lookup · F015 feedback
 * notes · F017 capture-and-escalate).
 *
 * Every OOH outcome writes a ticket tagged `ooh` with a `[TRG]` internal comment
 * carrying the real operator identity (OohOperatorIdentity) — the ticket requester
 * is the API service account, so identity ALWAYS also lives in the comment body.
 *
 * fixture mode → tickets are simulated in-memory (seeded from the design dataset)
 * so no live Zendesk writes happen in dev/tests. live mode → real API.
 */

import axios from 'axios';
import { config } from '../config.js';
import { buildOohTitle, normaliseSiteNo } from './ticket-title.js';

const live = () => config.dataMode === 'live';
const baseUrl = () => `https://${config.zendesk.subdomain}.zendesk.com/api/v2`;

/**
 * Builds the Zendesk request headers using the standard Zendesk API-token Basic scheme:
 * `Authorization: Basic base64(email/token:ZENDESK_API_TOKEN)` — the username is the account email
 * with a literal `/token` suffix and the credential is the API token. This is the same auth the
 * rest of the Airedale Zendesk estate (iot-remediation and its sync services) uses in production.
 * (An earlier build briefly used plain `email:password`; that was reverted — the account uses an API
 * token, not a password, and Bearer is rejected.) Pure function of cfg so the header shape stays
 * unit-testable without live mode.
 */
export const buildAuthHeader = (cfg = config) => ({
    Authorization: `Basic ${Buffer.from(`${cfg.zendesk.email}/token:${cfg.zendesk.apiToken}`).toString('base64')}`,
    'Content-Type': 'application/json'
});
const authHeader = () => buildAuthHeader(config);

let zendeskHealthy = true;

async function zd(method, path, data, params) {
    try {
        const res = await axios({ method, url: `${baseUrl()}${path}`, data, params, headers: authHeader(), timeout: 15000 });
        zendeskHealthy = true;
        return res.data;
    } catch (err) {
        zendeskHealthy = false;
        if (err.response) {
            console.error(`[ZD] ${method} ${path} → ${err.response.status}: ${JSON.stringify(err.response.data)}`);
        }
        throw err;
    }
}

/* ------------------------------------------------------------------ */
/* Site tag resolution (Zendesk Site field 11405878329244 ↔ TB siteNo) */
/* ------------------------------------------------------------------ */

let siteOptionsCache = { at: 0, options: [] };

/** OOHDASH-166 test hook: pre-seed the options cache (bypasses live() check in siteOptionsFor). */
export function _setOptionsCache(options) {
    siteOptionsCache = { at: Date.now(), options: Array.isArray(options) ? options : [] };
}

/**
 * Ensures the site custom-field options are loaded (paged, 1h cache). Returns the cached
 * options array. Throws only on a live fetch failure so callers can decide how to degrade.
 */
async function loadSiteOptions() {
    if (Date.now() - siteOptionsCache.at > 60 * 60 * 1000) {
        const all = [];
        let url = `/ticket_fields/${config.zendesk.siteFieldId}/options.json?per_page=100`;
        while (url) {
            const data = await zd('GET', url);
            all.push(...(data.custom_field_options || []));
            url = data.next_page ? data.next_page.replace(baseUrl(), '') : null;
        }
        siteOptionsCache = { at: Date.now(), options: all };
    }
    return siteOptionsCache.options;
}

/**
 * The exactly-one option whose embedded house ID matches `siteNo`, else null. Uses
 * siteNoFromOption for exact match only — the old o.value.includes(siteNo) arm is removed
 * because it caused house 220 to also match gk_6220 (OOHDASH-166 fix).
 */
function matchSiteOption(options, siteNo) {
    const matches = options.filter(o => siteNoFromOption(o) === String(siteNo));
    return matches.length === 1 ? matches[0] : null;
}

/**
 * Extracts a human display name from a Zendesk site-field option name. The option name is
 * `Brand::SubBrand::<houseNo> Pub Name (Location)` (verified live 2026-09-16, field 11405878329244,
 * e.g. "Greene King::Chef & Brewer::6261 Wheatstone Inn (Gloucester)"). We return the last `::`
 * segment (the "<houseNo> Pub Name (Location)" part) with the leading house number stripped so the
 * confirm target reads as the recognisable pub, e.g. "Wheatstone Inn (Gloucester)". Falls back to
 * the whole option name if the shape is unexpected — never returns an empty/opaque value.
 */
function humanNameFromOption(option, siteNo) {
    const raw = String(option?.name || '').trim();
    if (!raw) return null;
    const seg = raw.includes('::') ? raw.split('::').pop().trim() : raw;
    // Strip a leading house number (the same siteNo) so it isn't duplicated next to the siteNo chip.
    const stripped = seg.replace(new RegExp(`^${siteNo}\\s+`), '').trim();
    return stripped || seg || raw;
}

async function resolveSiteTag(siteNo) {
    if (!live()) return `fixture::site::${siteNo}`;
    try {
        const m = await siteOptionsFor(siteNo);
        return m.status === 'one' ? m.preferredTag : null;
    } catch (err) {
        console.error(`[ZD] Site tag resolution failed for ${siteNo}: ${err.message}`);
        return null;
    }
}

/**
 * B0/R0 — resolves the HUMAN site name for a house number from the same cached site-field options
 * used for tagging (no new external call; 1h cache). Returns the recognisable pub name (distinct
 * from the machine tag `value`), or null on miss / ambiguous match / error. A null return is the
 * signal for callers to fall back to the accountId and show the "unverified site name" warning —
 * this NEVER throws, so eager enrichment in fetchLiveSites() stays non-fatal.
 */
export async function resolveSiteName(siteNo) {
    if (!live()) return null;
    try {
        const m = await siteOptionsFor(siteNo);
        return m.status === 'one' ? m.siteName : null;
    } catch (err) {
        console.error(`[ZD] Site name resolution failed for ${siteNo}: ${err.message}`);
        return null;
    }
}

/**
 * Extracts the house number embedded in a site-field option (name or value). The number is
 * the run of digits after the last `::`-segment brand prefix; falls back to the value's digits.
 * Returns null when no bare number is present (alphanumeric farm keys carry no numeric siteNo).
 */
function siteNoFromOption(option) {
    const raw = String(option?.name || '');
    const seg = raw.includes('::') ? raw.split('::').pop().trim() : raw;
    const m = seg.match(/(^|[^0-9])(\d{3,})([^0-9]|$)/);
    return m ? m[2] : null;
}

/**
 * Extracts the brand (the FIRST `::` segment of the option name), e.g.
 * "Greene King::Chef & Brewer::6261 Wheatstone Inn (Gloucester)" → "Greene King". Null if absent.
 */
function brandFromOption(option) {
    const raw = String(option?.name || '');
    return raw.includes('::') ? raw.split('::')[0].trim() || null : null;
}

/**
 * OOHDASH-166 — single shared rule for "which options belong to this house ID".
 *
 * Returns:
 *   { status:'one',      preferredTag, allTags, siteName, brand } — all options for this house ID
 *                                                                    have the same normalised pub name.
 *                                                                    preferredTag is the gk_ option
 *                                                                    value; if none, the first option.
 *   { status:'conflict', names, allTags }                         — two or more different pub names.
 *   { status:'none' }                                             — no option for this house ID.
 *
 * "For this house ID" means siteNoFromOption(option) === String(siteNo) — exact match only.
 * This is what fixes house 220 and the other eight three-digit house IDs.
 * In fixture mode (not live()) returns { status:'none' }.
 */
export async function siteOptionsFor(siteNo) {
    // In fixture mode, only run if the cache has been explicitly seeded by _setOptionsCache.
    if (!live() && !siteOptionsCache.options.length) return { status: 'none' };
    try {
        const options = await loadSiteOptions();
        const forThis = options.filter(o => siteNoFromOption(o) === String(siteNo));
        if (forThis.length === 0) return { status: 'none' };

        const normName = n => String(n || '').replace(/\s+/g, ' ').trim().toLowerCase();
        const distinctNorm = [...new Set(forThis.map(o => normName(humanNameFromOption(o, String(siteNo)))))];
        const allTags = forThis.map(o => o.value);

        if (distinctNorm.length > 1) {
            const names = [...new Set(forThis.map(o => humanNameFromOption(o, String(siteNo))))];
            return { status: 'conflict', names, allTags };
        }

        const gkOption = forThis.find(o => o.value.startsWith('gk_'));
        const preferred = gkOption || forThis[0];
        return {
            status: 'one',
            preferredTag: preferred.value,
            allTags,
            siteName: humanNameFromOption(preferred, String(siteNo)),
            brand: brandFromOption(preferred)
        };
    } catch (err) {
        console.error(`[ZD] siteOptionsFor failed for ${siteNo}: ${err.message}`);
        return { status: 'none' };
    }
}

/**
 * D8 — the pub-name search index source. Returns the cached Zendesk site directory as
 * `[{ siteNo, siteName, brand }]` — the REVERSE of resolveSiteName (name-by-number), used by the
 * TB-direct read service's searchSites() so pub-name search does NOT depend on a TB call (TB
 * textSearch cannot satisfy pub-name search). Served from the same 1h-cached site-field options
 * as tagging/name-resolution (no new external call). In fixture mode there is no live directory,
 * so this returns [] and searchSites() falls back to live-inventory sites. NEVER throws — a
 * Zendesk fault yields the last cache (or [])so search degrades rather than erroring.
 */
export async function siteDirectory() {
    if (!live() && !siteOptionsCache.options.length) return [];
    let options;
    try {
        options = await loadSiteOptions();
    } catch (err) {
        console.error(`[ZD] Site directory load failed: ${err.message}`);
        options = siteOptionsCache.options.length ? siteOptionsCache.options : [];
        if (!options.length) return [];
    }
    return _buildDirectoryFromOptions(options);
}

/**
 * Builds a de-duplicated directory from raw options. Groups by house ID using the same
 * matching rule as siteOptionsFor: for 'one' (all options same pub name), one entry per house
 * ID using the gk_ option's name and brand. For 'conflict' (different names), one entry per
 * distinct name so search still surfaces the amber "duplicate ID" row (OOHDASH-164 Q5).
 */
function _buildDirectoryFromOptions(options) {
    const normName = n => String(n || '').replace(/\s+/g, ' ').trim().toLowerCase();
    const houseIds = [...new Set(options.map(o => siteNoFromOption(o)).filter(Boolean))];
    const result = [];
    for (const houseId of houseIds) {
        const forThis = options.filter(o => siteNoFromOption(o) === houseId);
        const distinctNorm = [...new Set(forThis.map(o => normName(humanNameFromOption(o, houseId))))];
        if (distinctNorm.length <= 1) {
            const gkOption = forThis.find(o => o.value.startsWith('gk_'));
            const preferred = gkOption || forThis[0];
            result.push({
                siteNo: houseId,
                siteName: humanNameFromOption(preferred, houseId),
                brand: brandFromOption(preferred)
            });
        } else {
            const seen = new Set();
            for (const o of forThis) {
                const name = humanNameFromOption(o, houseId);
                const norm = normName(name);
                if (norm && !seen.has(norm)) {
                    seen.add(norm);
                    result.push({ siteNo: houseId, siteName: name, brand: brandFromOption(o) });
                }
            }
        }
    }
    return result;
}

/* ------------------------------------------------------------------ */
/* Fixture ticket store (dev/tests only)                               */
/* ------------------------------------------------------------------ */

// In-memory by design: ids restart at 45121 on every boot, so after a dev-server
// restart the durable audit log can reference ids that now belong to different
// fixture tickets. Impossible in live mode (Zendesk assigns real ids); accepted
// for dev (tester finding 7, 2026-07-11).
let fixtureSeq = 45121;
const fixtureTickets = [
    { id: 45097, siteNo: '6234', subject: 'No hot water — intermittent', status: 'hold', custom_status_id: 25999056633884, priority: 'normal', created_at: daysAgo(3), updated_at: daysAgo(1), tags: ['ooh'], assignee_id: 21142139507484, visit: true, comments: [
        { public: false, body: '[TRG] Call taken by OOH — no hot water, boost applied (2h), issue recurred · Operator: Test Handler', created_at: daysAgo(3) },
        { public: false, body: 'IoT team review — DHW sensor suspected, Bellrock visit requested', created_at: daysAgo(2) }] },
    { id: 45102, siteNo: '6360', subject: 'Accommodation heating — thermostat capped at 21', status: 'open', custom_status_id: 25999053444508, priority: 'normal', created_at: daysAgo(2), updated_at: daysAgo(1), tags: ['ooh'], visit: false, comments: [
        { public: false, body: '[TRG] Call taken by OOH — accommodation cold, setpoint raised to 21 (max allowed) · Operator: Test Handler', created_at: daysAgo(2) }] },
    { id: 45110, siteNo: '6851', subject: 'Restaurant zone cold — write failed, escalated', status: 'open', custom_status_id: 25999053444508, priority: 'high', created_at: daysAgo(1), updated_at: daysAgo(1), tags: ['ooh'], visit: false, comments: [
        { public: false, body: '[TRG] Setpoint write failed (vendor rejected) — captured for IoT team · Operator: Test Handler', created_at: daysAgo(1) }] },
    { id: 45115, siteNo: '6749', subject: 'External lighting not on', status: 'pending', custom_status_id: 25999081452188, priority: 'normal', created_at: daysAgo(1), updated_at: daysAgo(1), tags: ['ooh'], visit: false, comments: [
        { public: false, body: '[TRG] Lighting not controllable remotely, captured; manual override guidance given · Operator: Test Handler', created_at: daysAgo(1) }] }
];

function daysAgo(n) { return new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString(); }

/* ------------------------------------------------------------------ */
/* F011/F001/F002 — outcome tickets ([TRG] contract with the frozen    */
/* IoT Support dashboard consumer — design-spec.md §1/§2)              */
/* ------------------------------------------------------------------ */

/** Collapses any string to a single trimmed line (anchors + summary must be one line each). */
function oneLine(str) {
    return String(str ?? '').replace(/\s+/g, ' ').trim();
}

/** Escapes embedded triple-backtick sequences so they cannot form unintended code fences. */
function escFence(s) {
    return String(s == null ? '' : s).replace(/```/g, '\\`\\`\\`');
}

/** Local Europe/London HH:MM for a transcript timestamp (matches the consumer step regex). */
export function hhmm(iso) {
    try {
        return new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit' });
    } catch {
        return '';
    }
}

/**
 * OOHDASH-119 — normalises the agent's additional notes before they land on a ticket.
 *
 * Rules (in order, plan §5 WU1 D7):
 *  1. Non-string / null / undefined → return null (never a 400; the field is optional).
 *  2. Replace runs of line breaks with " / " so the note stays one line in the IoT step view.
 *  3. oneLine (trim + collapse whitespace).
 *  4. Delimiter-injection defences (prevents forging IoT-parser anchor fields or step timestamps):
 *     a. \bOperator:\s* (gi) -> "Operator - "
 *     b. \bOutcome:\s* (gi)  -> "Outcome - "
 *     c. Caller'?s words\s*: (gi) -> "customer's words -"
 *     d. (\b\d{1,2}:\d{2}\s*)[|en-dash|em-dash] (g) -> "$1-" (neutralise HH:MM| step-lookalikes)
 *  5. Empty after defences → return null.
 *  6. Over maxChars (UTF-16 code units): slice, drop lone high surrogate, append "…".
 */
export function normaliseAdditionalNotes(raw, cfg = config) {
    if (typeof raw !== 'string' || !raw) return null;
    // Join non-empty trimmed lines with " / " (filter-first avoids a lone "/" from whitespace-only input)
    const parts = raw.split(/[\r\n]+/).map(l => l.trim()).filter(l => l.length > 0);
    let s = oneLine(parts.join(' / '));
    // Delimiter-injection defences
    s = s.replace(/\bOperator:\s*/gi, 'Operator - ');
    s = s.replace(/\bOutcome:\s*/gi, 'Outcome - ');
    s = s.replace(/Caller'?s words\s*:/gi, "customer's words -");
    s = s.replace(/(\b\d{1,2}:\d{2}\s*)[|–—]/g, '$1-');
    // CT fix #2: replace every remaining literal '|' with '¦' (U+00A6, BROKEN BAR).
    // The TRG-STEP line uses '|' as a field separator; a free-text '|' inside the note
    // (e.g. "bar area | customer says very cold") must not reach the IoT-parser as a field boundary.
    s = s.replace(/\|/g, '¦');
    if (!s) return null;
    const max = cfg?.notes?.maxChars ?? 1000;
    if (s.length > max) {
        s = s.slice(0, max);
        // Drop lone high surrogate at the cut boundary (surrogate-safe truncation)
        if (/[\uD800-\uDBFF]$/.test(s)) s = s.slice(0, -1);
        s = s + '…'; // …
        console.warn(`[ZD] Additional notes truncated to ${max} chars`);
    }
    return s;
}

/**
 * The consumer's server parser captures Outcome with /Outcome:\s*([\w-]+)/ — a bare hyphenated
 * code only. A space silently truncates the capture, so coerce anything non-conforming to a safe
 * code (design-spec §4 note 2). App outcome types are already raw codes; this is defence-in-depth.
 */
function sanitizeOutcomeCode(outcomeType) {
    const raw = oneLine(outcomeType);
    if (/^[\w-]+$/.test(raw)) return raw;
    return raw.toLowerCase().replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '') || 'no-action';
}

/**
 * OOHDASH-146 B31: neutralises a typed value (the agent's P1 reason, the customer contact fields) before it
 * is written into the [TRG] first comment. Carriage returns and line feeds collapse to single spaces, and
 * any text that looks like a ticket anchor ("Operator:", "Outcome:", "Caller's words:", "Customer contact:",
 * "Why urgent (agent):", case-insensitive) is stripped, repeatedly, so a typed value can never forge a line
 * the IoT Support Dashboard parses. Embedded code fences are escaped. Cut to maxLen characters (default 500).
 */
const TRG_ANCHOR_RE = /\b(?:operator|outcome|(?:caller|customer)'?s words|customer contact|why urgent(?:\s*\((?:agent|automatic)\))?)\s*:/gi;
export function sanitiseTrgValue(raw, maxLen = 500) {
    let s = String(raw == null ? '' : raw).replace(/[\r\n\u2028\u2029\t\v\f]+/g, ' ').replace(/\s+/g, ' ').trim();
    let prev;
    let guard = 0;
    do {
        prev = s;
        s = s.replace(TRG_ANCHOR_RE, ' ').replace(/\s+/g, ' ').trim();
    } while (s !== prev && ++guard < 20);
    s = escFence(s);
    if (s.length > maxLen) s = s.slice(0, maxLen).trim();
    return s;
}

/**
 * OOHDASH-146 B10: the one labelled "Customer contact:" line (after the Operator line). Input is the
 * browser's customerContact object { OohCustomerName, OohCustomerRole, OohCustomerPhone, OohCustomerDeclined }.
 * Returns null when nothing was taken and the customer did not decline. Personal data: this line lives
 * ONLY in the Zendesk internal first comment (never the subject, the P1 text, OohSmsLog, audit or Tonight).
 */
export function customerContactLine(c) {
    if (!c || typeof c !== 'object') return null;
    const name = sanitiseTrgValue(c.OohCustomerName, 80);
    const role = sanitiseTrgValue(c.OohCustomerRole, 40);
    const phone = sanitiseTrgValue(String(c.OohCustomerPhone == null ? '' : c.OohCustomerPhone).replace(/[^0-9 +()\-]/g, ''), 20);
    const phoneOk = phone.replace(/[^0-9]/g, '').length >= 7 ? phone : '';
    if (!name && !role && !phoneOk) {
        return c.OohCustomerDeclined === true || c.OohCustomerDeclined === 'true'
            ? 'Customer contact: declined to give details' : null;
    }
    const who = name ? name + (role ? ' (' + role + ')' : '') : (role ? role + ' (no name taken)' : 'no name taken');
    return 'Customer contact: ' + who + ' · ' + (phoneOk || 'no number taken');
}

/**
 * OOHDASH-146 B21: validates and normalises the agent's P1 reason. Whitespace is collapsed first; the result
 * must be 10 to 500 characters (after the B31 anchor stripping for the lower bound). Returns the safe single
 * line, or null when it is missing, too short or too long.
 */
export const P1_REASON_MIN = 10;
export const P1_REASON_MAX = 500;
export function normaliseP1Reason(raw) {
    if (typeof raw !== 'string') return null;
    const collapsed = raw.replace(/\s+/g, ' ').trim();
    if (collapsed.length > P1_REASON_MAX) return null;
    const s = sanitiseTrgValue(collapsed, P1_REASON_MAX);
    return s.length >= P1_REASON_MIN ? s : null;
}

/**
 * Builds the canonical [TRG] first-comment body (design-spec §2.1). ORDER IS FREEZE-CRITICAL:
 * summary → Operator → Caller's words → Outcome → Transcript. The three anchor lines MUST precede
 * the (unbounded) transcript so they survive Zendesk's ~1500-char description truncation (CT-I1),
 * which is what the consumer's oversight parser reads.
 */
function buildTrgBody({ operator, summary, callerWords, outcomeType, transcript, defaultTime, dataQualityNote, additionalNotes, customerContact, p1Reason, p1Automatic, nameCheck }) {
    const lines = [`[TRG] ${oneLine(summary).slice(0, 180)}`];
    lines.push(`Operator: ${oneLine(operator?.name) || 'OOH'} (OOH)`);
    // OOHDASH-146 B10 / B21: the customer contact line and the P1 reason sit right after the Operator line
    // (still before Caller's words / Outcome, so the anchors the consumer parses are not renamed or moved).
    const contactLine = customerContactLine(customerContact);
    if (contactLine) lines.push(contactLine);
    const reason = p1Reason ? sanitiseTrgValue(p1Reason, P1_REASON_MAX) : '';
    if (reason) lines.push(`Why urgent (${p1Automatic ? 'automatic' : 'agent'}): ${reason}`);
    if (callerWords) lines.push(`Caller's words: "${escFence(oneLine(callerWords))}"`);
    lines.push(`Outcome: ${sanitizeOutcomeCode(outcomeType)}`);

    const steps = (Array.isArray(transcript) ? transcript : []).filter(s => s && s.text);
    if (steps.length) {
        lines.push('Transcript:');
        for (const s of steps) {
            const time = /^\d{1,2}:\d{2}$/.test(s.time) ? s.time : defaultTime;
            lines.push(`${time} | ${oneLine(s.text)}`);
        }
    }
    // OOHDASH-119 E1: notes appear as the final timed transcript step (after the loop) so the IoT
    // step regex (`^\s*(\d{1,2}:\d{2})\s*[|–—-]\s*(.+?)`) picks them up in the detail view.
    if (additionalNotes) {
        lines.push(`${defaultTime} | Additional notes from OOH agent: "${escFence(additionalNotes)}"`);
    }
    if (dataQualityNote) lines.push('', dataQualityNote);
    if (nameCheck && nameCheck.siteNo) {
        // Section F: name-check line for the IoT team to tidy the site list.
        const held = Array.isArray(nameCheck.held) ? nameCheck.held : [];
        const heldPart = held.length > 0
            ? `our records list ${held.map(h => sanitiseTrgValue(String(h?.name ?? h), 120)).join(' / ')}; `
            : held.length === 0 ? 'we hold no pub name for this house ID; ' : '';
        // Strip HTML tags from the answer before writing to plain-text ticket body (XSS guard).
        const ans = sanitiseTrgValue(String(nameCheck.answer ?? '').replace(/<[^>]*>/g, ''), 120);
        const customerPart = (!nameCheck.answer || nameCheck.how === 'none')
            ? "customer's answer not recorded"
            : `customer says ${ans} — please tidy the site list`;
        lines.push(`Name check (house ID ${sanitiseTrgValue(String(nameCheck.siteNo), 20)}): ${heldPart}${customerPart}`);
    }
    return lines.join('\n');
}

/**
 * Creates the Zendesk ticket for a completed OOH issue. Returns { id, url }.
 * The [TRG] internal first comment carries the operator identity, caller words, raw outcome code
 * and the full timestamped action transcript (the ticket requester is the API service account,
 * so identity always lives in the comment body).
 */
export async function createOutcomeTicket({ operator, siteNo, siteName, subject, summary, transcript = [], detail, callerWords, outcomeType, priority = 'normal', extraTags = [], additionalNotes: rawNotes, status: createStatus, customerContact = null, p1Reason = null, p1Automatic = false, nameCheck = null }) {
    const summaryLine = summary || subject || detail || 'OOH outcome';
    const defaultTime = hhmm(new Date().toISOString());
    // If no structured transcript was supplied but a detail string exists, keep at least one step
    // so degraded/non-control outcomes still render a transcript line.
    let steps = Array.isArray(transcript) ? transcript.filter(s => s && s.text) : [];
    if (!steps.length && detail) steps = [{ time: defaultTime, text: detail }];

    // OOHDASH-119: normalise once; pass to buildTrgBody. Normalisation is idempotent so calling
    // it here (server) means tests can exercise the full path with a raw string.
    const additionalNotes = normaliseAdditionalNotes(rawNotes);

    const buildBody = (dataQualityNote, nc) =>
        buildTrgBody({ operator, summary: summaryLine, callerWords, outcomeType, transcript: steps, defaultTime, dataQualityNote, additionalNotes, customerContact, p1Reason, p1Automatic, nameCheck: nc || null });

    // F002 — Ticket Category is set on every OOH outcome ticket (Explore reporting only).
    const categoryField = { id: config.zendesk.categoryFieldId, value: config.zendesk.categoryValue };

    // OOHDASH-137: build the titled subject from site number, pub name and outcome wording.
    // Test-mode tickets keep the raw subject unchanged (existing tests read it);
    // live-mode tickets send the built title to Zendesk.
    const title = buildOohTitle({ siteNo, siteName, outcome: subject });

    // Section F: add ooh_site_name_check tag when a name check is present on this ticket.
    const allTags = nameCheck ? [...extraTags, 'ooh_site_name_check'] : [...extraTags];

    if (!live()) {
        const t = {
            id: fixtureSeq++, siteNo, subject, title, status: createStatus || 'new', custom_status_id: createStatus === 'solved' ? 25999068372252 : 11404223315612,
            priority, created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
            tags: [config.zendesk.oohTag, ...allTags], visit: false,
            custom_fields: [categoryField],
            comments: [{ public: false, body: buildBody(null, nameCheck), created_at: new Date().toISOString() }]
        };
        fixtureTickets.unshift(t);
        return { id: t.id, url: `#fixture-ticket-${t.id}`, title, tags: t.tags };
    }

    const zdMatch = await siteOptionsFor(siteNo);
    const siteTag = zdMatch.status === 'one' ? zdMatch.preferredTag : null;
    const customFields = [categoryField];
    if (siteTag) customFields.push({ id: config.zendesk.siteFieldId, value: siteTag });
    const dataQualityNote = siteTag ? null
        : `(Site field could not be resolved for house ID ${siteNo} — flagged for data-quality review)`;
    const payload = {
        ticket: {
            subject: title,
            comment: { body: buildBody(dataQualityNote, nameCheck), public: false },
            priority,
            tags: [config.zendesk.oohTag, ...allTags],
            custom_fields: customFields
        }
    };
    const data = await zd('POST', '/tickets.json', payload);
    const id = data.ticket.id;
    // OOHDASH-159 rev 5: contact-history records (call records, "not controlled here") are created already solved.
    // Split into create then solve: Zendesk rejects status:'solved' on creation when form has required-on-solve fields.
    if (createStatus) {
        try {
            await zd('PUT', `/tickets/${id}.json`, { ticket: { status: createStatus } });
        } catch (solveErr) {
            console.error(`[ZD] Could not mark ticket #${id} as ${createStatus}: ${solveErr.message}`);
        }
    }
    return { id, url: `https://${config.zendesk.subdomain}.zendesk.com/agent/tickets/${id}`, title };
}

/**
 * C6 — posts the actionable cross-shift late-sync update after an IT700-style timeout finally
 * echoes (F008). This is the DURABLE channel: the ticket note is the only artefact that survives
 * a pod restart, so it is written as an operator ACTION ITEM for the next handler, not a passive
 * log line. It states the change was previously reported NOT applied to the customer, has now applied
 * LATE, names the site/device/value/time, and instructs the next handler to verify with the customer
 * that the site is now correct (and to check nothing was actioned twice — C2 double-dispatch care).
 * Carries the `[TRG]` prefix + `#ooh-late-sync` marker so the OOH view can filter these.
 */
export async function addLateSyncNote(ticketId, action) {
    const at = hhmm(action.settledAt) || action.settledAt;
    const site = action.siteName ? `${action.siteName} (site ${action.siteNo})` : `site ${action.siteNo}`;
    const body = [
        `[TRG] ⚠️→✅ APPLIED LATE — ACTION NEEDED. #ooh-late-sync`,
        `The change ${action.attribute} = ${action.value} on ${action.deviceId} (${site}) was reported to the customer as NOT applied (device timed out), but the device has now confirmed it — it synced late at ${at}.`,
        `Next handler: VERIFY WITH THE CUSTOMER that the site is now correct, and check nothing was actioned twice (a second change may have been made after we said this one had not applied).`
    ].join('\n');
    return addInternalComment(ticketId, body);
}

/**
 * C6 — lazily creates a minimal internal Zendesk ticket to CARRY a late-sync note when a
 * timed-out action echoes late and no outcome/escalation ticket was ever created for it (the
 * handler simply closed the tracker). Deliberately NOT called for every timeout — only at the
 * moment a late echo actually needs a durable target — so a benign timeout that never echoes
 * costs no Zendesk write. Returns { id, url }; tagged `ooh`/`ooh_late_sync` for the OOH view.
 */
export async function createLateSyncTicket(action) {
    return createOutcomeTicket({
        operator: action.operator || { name: 'OOH' },
        siteNo: action.siteNo,
        siteName: action.siteName,
        subject: `Late device confirmation — ${action.deviceId}`,
        summary: `Late device confirmation — ${action.attribute} on ${action.deviceId}`,
        detail: `A control change on ${action.deviceId} timed out at dispatch and was reported to the customer as not applied, then confirmed late — see the [TRG] late-sync note.`,
        outcomeType: 'late-sync',
        extraTags: ['ooh_late_sync']
    });
}

/**
 * F015 — adds an operator note/feedback internal comment to a ticket.
 */
export async function addFeedbackNote(ticketId, operator, body) {
    const text = `[OOH NOTE] ${body}\n\nOperator: ${operator.name} (${operator.email || operator.id})`;
    return addInternalComment(ticketId, text);
}

async function addInternalComment(ticketId, body) {
    if (!live()) {
        const t = fixtureTickets.find(x => x.id === Number(ticketId));
        if (!t) throw Object.assign(new Error('Ticket not found'), { status: 404 });
        t.comments.push({ public: false, body, created_at: new Date().toISOString() });
        t.updated_at = new Date().toISOString();
        return { ok: true };
    }
    await zd('PUT', `/tickets/${ticketId}.json`, { ticket: { comment: { body, public: false } } });
    return { ok: true };
}

/**
 * OOHDASH-144: export addInternalComment for the outcomes append path (§9.2).
 * Plain-text internal comment; no HTML. Caller must escape any user-supplied content.
 */
export async function addIssueSummaryComment(ticketId, body) {
    return addInternalComment(ticketId, escFence(body));
}

/**
 * F015 — the feedback thread: OOH/TRG internal comments on a ticket, oldest first.
 */
export async function getFeedbackThread(ticketId) {
    if (!live()) {
        const t = fixtureTickets.find(x => x.id === Number(ticketId));
        if (!t) throw Object.assign(new Error('Ticket not found'), { status: 404 });
        return t.comments.map(c => ({ body: c.body, at: c.created_at, public: c.public }));
    }
    const data = await zd('GET', `/tickets/${ticketId}/comments.json`);
    return (data.comments || []).map(c => ({ body: c.body, at: c.created_at, public: c.public }));
}

/**
 * Sets the caller-expects-an-update-by date (Follow-up Date field).
 */
export async function setFollowUpDate(ticketId, date) {
    if (!live()) {
        const t = fixtureTickets.find(x => x.id === Number(ticketId));
        if (!t) throw Object.assign(new Error('Ticket not found'), { status: 404 });
        t.followUp = date;
        return { ok: true };
    }
    await zd('PUT', `/tickets/${ticketId}.json`, { ticket: { custom_fields: [{ id: config.zendesk.followUpFieldId, value: date }] } });
    return { ok: true };
}

/* ------------------------------------------------------------------ */
/* OOHDASH-141 — pub heating boost tickets                             */
/* ------------------------------------------------------------------ */

/**
 * Creates a Zendesk ticket for a pub heating boost dispatch. Returns { id, url }.
 * Subject: "[OOH Boost] {siteNo} {siteName} — Pub zone {n} heating {ON|OFF} until {HH:MM}"
 */
export async function createBoostTicket({ operator, callerWords, customerContact = null, siteNo, siteName, panelVersion, zones, direction, durationKey, requestedMin, effectiveMin, clamped, revertAtMs, previousStates, acknowledgedWarnings, outcomes }) {
    const dirUpper = direction === 'on' ? 'ON' : 'OFF';
    const revertTime = revertAtMs ? new Date(revertAtMs).toLocaleTimeString('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit' }) : '?';

    // Zone label: "Pub zone 1" or "Pub zones 1+2"
    const zoneNums = zones.map(z => z === 'CHZ1' ? '1' : '2');
    const zoneLabel = zoneNums.length > 1 ? `Pub zones ${zoneNums.join('+')}` : `Pub zone ${zoneNums[0]}`;

    const subject = `[OOH Boost] ${siteNo} ${siteName || ''} — ${zoneLabel} heating ${dirUpper} until ${revertTime}`.trim();
    const extraTags = ['ooh_boost', direction === 'on' ? 'ooh_boost_on' : 'ooh_boost_off'];

    const durationText = durationKey === 'until-0700'
        ? 'until 07:00 (until-0700)'
        : `${effectiveMin} min${clamped ? ` (cut from ${requestedMin} min — 01:00 ceiling)` : ''}`;

    const lines = [
        `[TRG] OOH Boost: ${zoneLabel} heating ${dirUpper} until ${revertTime}`,
        `Operator: ${oneLine(operator?.name) || 'OOH'} (OOH)`
    ];
    if (callerWords) lines.push(`Caller's words: "${escFence(oneLine(callerWords))}"`);
    lines.push(`Outcome: boiler-boost`);
    lines.push('');
    lines.push(`Panel version: ${panelVersion?.toUpperCase() || 'unknown'}`);
    lines.push(`Zones: ${zones.join(', ')}`);
    lines.push(`Direction: ${dirUpper}`);
    lines.push(`Duration: ${durationText}`);
    lines.push(`Revert at: ${revertTime} (Europe/London)`);

    if (previousStates?.length) {
        const stateLines = previousStates.map(z => {
            const d = z.dir > 0 ? 'forced ON' : z.dir < 0 ? 'forced OFF' : 'auto';
            return `  ${z.zone}: ${d}`;
        });
        lines.push(`Previous zone state:`, ...stateLines);
    }
    if (acknowledgedWarnings) {
        lines.push('Note: operator acknowledged existing engineer override and proceeded.');
    }

    lines.push('');
    lines.push('Per-zone outcomes:');
    for (const { zone, outcome, dispatchError } of (outcomes || [])) {
        lines.push(`  ${zone}: ${outcome}${dispatchError ? ` (${oneLine(dispatchError).slice(0, 200)})` : ''}`);
    }

    lines.push('');
    lines.push('The IoT team should find out why this site needed a boost.');

    const body = lines.join('\n');

    return createOutcomeTicket({
        operator,
        siteNo: String(siteNo),
        siteName,
        subject,
        summary: subject,
        transcript: [{ time: hhmm(new Date().toISOString()), text: body }],
        callerWords,
        customerContact,
        outcomeType: 'boiler-boost',
        extraTags
    });
}

/**
 * OOHDASH-170: Creates a Zendesk ticket for a kitchen switch action.
 * One ticket per call; priority = 'urgent' (P1) or 'normal' (P2).
 *
 * @param {object} opts
 * @param {object} opts.operator
 * @param {string|number} opts.siteNo
 * @param {string} opts.siteName
 * @param {'on'|'keep'|'off'} opts.direction
 * @param {Array<{deviceId, deviceName, outcome, endMs?}>} opts.circuits
 * @param {string|null} opts.whyReason
 * @param {string|null} opts.whyFrequency
 * @param {'P1'|'P2'} opts.priority
 * @param {boolean} opts.raisedToP1 - true when risk-only P2 was escalated due to confirm failure
 * @param {boolean} opts.riskYes
 * @param {string|null} opts.callerWords
 * @param {boolean} opts.needsIoTContact
 */
export async function createKitchenSwitchTicket({ operator, siteNo, siteName, direction, circuits, wrongWayCircuits, whyReason, whyFrequency, priority, raisedToP1, riskYes, callerWords, needsIoTContact }) {
    const dirLabel = direction === 'on' ? 'turned on' : direction === 'keep' ? 'kept on' : 'turned off';
    const nCircuits = circuits.length;
    const confirmedCircuits = circuits.filter(c => c.outcome === 'confirmed');
    const faultCircuits = circuits.filter(c => c.outcome === 'not-confirmed' || c.outcome === 'offline');

    const subjectBase = nCircuits
        ? `Kitchen equipment ${dirLabel} — ${confirmedCircuits.length} of ${nCircuits} confirmed`
        : `Kitchen equipment shows the wrong way — nothing switched`;
    const subject = priority === 'P1' ? `URGENT: ${subjectBase}` : subjectBase;

    const lines = [];

    // S1: IoT contact note goes first if needed
    if (needsIoTContact) {
        lines.push(
            `Please contact the customer to talk about changing their timetable.` +
            (whyReason ? ` Reason: ${oneLine(whyReason)}.` : '') +
            (whyFrequency ? ` Frequency: ${oneLine(whyFrequency)}.` : '')
        );
        lines.push('');
    }

    lines.push(`[TRG] Kitchen switch ${direction.toUpperCase()} from the OOH dashboard.`);
    lines.push(`Operator: ${oneLine(operator?.name) || 'OOH'} (OOH)`);
    if (callerWords) lines.push(`Caller's words: "${escFence(oneLine(callerWords))}"`);
    lines.push(`Outcome: kitchen-switch`);
    lines.push('');
    lines.push(`Direction: ${direction}`);
    lines.push(`Circuits (${nCircuits}):`);
    for (const c of circuits) {
        const outcome = c.outcome === 'confirmed' ? 'confirmed'
            : c.outcome === 'not-confirmed' ? 'NOT confirmed'
            : c.outcome === 'offline' ? 'not connecting'
            : c.outcome === 'guarded' ? 'guarded (not sent)'
            : (c.outcome || 'unknown');
        const endNote = c.endMs ? ` until ${new Date(c.endMs).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : '';
        lines.push(`  ${c.deviceName || c.deviceId}: ${outcome}${endNote}`);
    }

    // Wrong-way circuits: Lighthouse already shows the requested state; nothing was sent
    if (wrongWayCircuits && wrongWayCircuits.length > 0) {
        lines.push('');
        lines.push(`Wrong-way circuits (${wrongWayCircuits.length}): Lighthouse already shows the requested state. Nothing was sent.`);
        for (const c of wrongWayCircuits) {
            const stateLabel = direction === 'off' ? 'off' : 'on';
            lines.push(`  ${c.deviceName || c.deviceId}: Lighthouse shows ${stateLabel} — no write sent. Only the customer can confirm the actual state.`);
        }
    }

    lines.push('');
    if (priority === 'P1') {
        if (raisedToP1) {
            lines.push(
                `Urgent: customer said there is a risk to trade and ${faultCircuits.map(c => c.deviceName || c.deviceId).join(', ')} did not come on.`
            );
        } else {
            lines.push('Urgent: kitchen fault detected (timetable gap or wrong-way state).');
        }
        // S1 script: "You don't need to call us back; they'll pick it up as soon as they can."
        lines.push("You don't need to call us back; they'll pick it up as soon as they can.");
    } else if (riskYes) {
        lines.push('Customer noted a risk to trade; all circuits confirmed — normal P2.');
    }

    const p1Reason = priority === 'P1'
        ? (raisedToP1
            ? `Customer said there is a risk to trade; ${faultCircuits.map(c => c.deviceName || c.deviceId).join(', ')} did not come on`
            : 'Kitchen fault: timetable gap or wrong-way state')
        : null;

    const body = lines.join('\n');

    return createOutcomeTicket({
        operator,
        siteNo: String(siteNo),
        siteName,
        subject,
        summary: subject,
        transcript: [{ time: hhmm(new Date().toISOString()), text: body }],
        callerWords: callerWords || null,
        outcomeType: 'kitchen-switch',
        priority: priority === 'P1' ? 'urgent' : 'normal',
        p1Reason,
        p1Automatic: false
    });
}

/**
 * Adds a revert-outcome internal note to a boost ticket.
 * result: 'reverted' | 'already-auto' | 'superseded' | 'same-direction-skip' | 'revert-failed' | 'd2-late-revert'
 */
export async function addBoostRevertNote(ticketId, doc, result) {
    const zone = doc.boilerZone || '';
    const dir = doc.direction === 'on' ? 'ON' : 'OFF';
    let body;
    if (result === 'reverted') {
        body = `[OOH Boost] Pub zone ${zone} is back on automatic. The panel's own thermostat now decides whether it heats${doc.panelVersion === 'v2' ? ' (V2: may stay on or off briefly while the room is close to temperature)' : ''}.`;
    } else if (result === 'already-auto') {
        body = `[OOH Boost] Pub zone ${zone} was already back on automatic (timetable change or panel cleared it) — no write needed.`;
    } else if (result === 'superseded') {
        body = `[OOH Boost] Pub zone ${zone} has been forced the OPPOSITE direction since OOH's boost — not reverting (leaving the engineer's override in place). Manual check needed.`;
    } else if (result === 'same-direction-skip') {
        body = `[OOH Boost] Pub zone ${zone} is still forced ${dir} but appears to have been re-applied by someone else. OFF boost: leaving it in place (possible engineer hold). Manual check recommended.`;
    } else if (result === 'revert-failed') {
        body = `[OOH Boost] REVERT FAILED for pub zone ${zone} — zone may still be forced ${dir}. Manual check at the panel is needed. Revert will be retried up to 12 hours from boost time.`;
    } else if (result === 'd2-late-revert') {
        body = `[OOH Boost] Pub zone ${zone} heating ran past 01:00 (late revert confirmed). Manual check needed.`;
    } else {
        body = `[OOH Boost] Pub zone ${zone} revert outcome: ${result}.`;
    }
    return addInternalComment(ticketId, body);
}

/* ------------------------------------------------------------------ */
/* F013 — callback lookup (translation layer)                          */
/* ------------------------------------------------------------------ */

const STATUS_TRANSLATIONS = {
    11404223315612: { name: 'New', agent: 'Just received — not yet picked up', caller: 'Your issue has been logged and our team will be picking it up shortly.' },
    25999053375260: { name: 'Triage', agent: 'Being assessed by the IoT team', caller: 'Your issue has been received and our team is working out the best way to resolve it.' },
    25999053444508: { name: 'Investigating', agent: 'Being actively investigated', caller: 'Our team is actively looking into this right now.' },
    25999037104284: { name: 'Monitoring', agent: 'Being monitored — waiting to see if it settles', caller: 'Our team has made some changes and is monitoring the situation to make sure it’s resolved.' },
    25999056203932: { name: 'Awaiting Remote Fix', agent: 'A remote fix is being applied', caller: 'Our team is applying a fix remotely — this should take effect shortly.' },
    25999081452188: { name: 'Awaiting Customer Action', agent: 'Waiting for the site to do something', caller: 'We’re waiting for someone on site to take an action. Has that been done?' },
    25999056357276: { name: 'Follow Up Check', agent: 'Scheduled for a follow-up check', caller: 'This is scheduled for a follow-up check by our team.' },
    25999056432284: { name: 'Escalated to EM', agent: 'Escalated to the engineering manager', caller: 'This has been escalated to our senior team for action.' },
    25999081650076: { name: 'Sent to Repairs Admin', agent: 'Passed to the repair contractor', caller: 'This has been referred to the maintenance contractor. They should be in touch to arrange a visit. Please be aware that any visit may be chargeable, as all our work goes through GK Repairs Admin.' },
    25999081709724: { name: 'Sent to Network', agent: 'Passed to the network engineering team', caller: 'This has been referred to our specialist engineering team for investigation.' },
    25999056633884: { name: 'Awaiting GK Repair', agent: 'Waiting for GK repair contractor to attend', caller: 'A repair contractor has been notified. They should be in touch to arrange a visit. Please be aware that any visit may be chargeable, as all our work goes through GK Repairs Admin.' },
    25999056690332: { name: 'Post-Repair LH Check', agent: 'Repair done — our team needs to re-check', caller: 'The contractor has been out and our team just needs to do a final check on our system.' },
    25999067648796: { name: 'Escalation Query', agent: 'Query raised during escalation', caller: 'There’s a query being resolved before this can proceed — our team is on it.' },
    25999081991196: { name: 'Escalation Overdue', agent: 'Escalation is overdue — being chased', caller: 'This escalation is being chased — our team is following up.' },
    25999082641308: { name: 'Resolved', agent: 'Resolved', caller: 'This was marked as resolved.' },
    25999068372252: { name: 'Done', agent: 'Completed and closed', caller: 'This was completed and closed.' },
    25999038553244: { name: 'Closed', agent: 'Closed', caller: 'This ticket has been closed.' },
    26381319932188: { name: 'Customer Replied', agent: 'Customer has replied — being reviewed', caller: 'Your message has been received and our team will review it.' }
};

// Engineer-visit statuses always carry the chargeable-visit warning
const VISIT_STATUS_IDS = [25999081650076, 25999056633884];

// Closed fallback: never exposes raw Zendesk status to agents.
const STATUS_FALLBACK = { name: 'Being handled', agent: 'Being handled by the IoT team', caller: 'Our team is handling this.' };

function statusInfo(t) {
    if (STATUS_TRANSLATIONS[t.custom_status_id]) return STATUS_TRANSLATIONS[t.custom_status_id];
    // Merged ticket detection
    if (t.status === 'closed' && Array.isArray(t.tags) && t.tags.includes('merged')) {
        return { name: 'Merged', agent: 'Merged with another ticket — being handled by the IoT team', caller: 'This was merged with another issue and our team are handling it.' };
    }
    return STATUS_FALLBACK;
}

function friendlyTimeElapsed(dateStr) {
    const mins = Math.floor((Date.now() - new Date(dateStr).getTime()) / 60000);
    if (mins < 5) return 'just now';
    if (mins < 30) return `${mins} minutes ago`;
    if (mins < 90) return 'about an hour ago';
    if (mins < 360) return `${Math.floor(mins / 60)} hours ago`;
    if (mins < 720) return 'earlier today';
    if (mins < 1440) return new Date(dateStr).getHours() < 12 ? 'this morning' : 'last night';
    if (mins < 2880) return 'yesterday';
    if (mins < 10080) return `${Math.floor(mins / 1440)} days ago`;
    return 'about a week ago';
}

function translateComment(body) {
    if (!body) return '';
    let text = body
        .replace(/ThingsBoard|TB\b/gi, 'our monitoring system')
        .replace(/Tuya|Lighthouse|LH\b/gi, 'our control system')
        .replace(/Salus|Intesis/gi, 'the thermostat system')
        .replace(/Dragino|gateway|R10[aA]/gi, "the site's communication unit")
        .replace(/Tongou|[Pp]ower\s*[Pp]ause|[Cc]ontactor/g, 'the power control unit')
        .replace(/\[TRG\]/g, 'OOH agent:')
        .replace(/\[OOH NOTE\]/g, 'OOH note:');
    if (text.length > 220) text = text.substring(0, 220) + '…';
    return text;
}

function buildCallerScript(ticket, statusInfo) {
    const created = friendlyTimeElapsed(ticket.created_at);
    return `I can see your issue was reported ${created}. ${statusInfo.caller}`;
}

/**
 * Composite callback lookup for a resolved site: grouped, translated tickets with
 * caller scripts, timelines and the chargeable-visit warning.
 */
export async function callbackLookup(siteNo) {
    let rawTickets;
    if (!live()) {
        rawTickets = fixtureTickets.filter(t => t.siteNo === String(siteNo));
    } else {
        const zdMatch = await siteOptionsFor(siteNo);
        if (zdMatch.status !== 'one') {
            return { tickets: { active: [], recent: [], closed: [] }, totalFound: 0, unresolvedSiteTag: true };
        }
        const daysAgoStr = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
        // Rate limits are per replica; this doubles the per-search rate for the 69 two-tag sites.
        const searchResults = await Promise.allSettled(
            zdMatch.allTags.map(tag =>
                zd('GET', '/search.json', null, {
                    query: `type:ticket custom_field_${config.zendesk.siteFieldId}:${tag} created>${daysAgoStr}`,
                    sort_by: 'updated_at', sort_order: 'desc'
                })
            )
        );
        const ticketMap = new Map();
        for (const r of searchResults) {
            if (r.status === 'fulfilled') {
                for (const t of (r.value.results || [])) {
                    if (!ticketMap.has(t.id)) ticketMap.set(t.id, t);
                }
            } else {
                console.error(`[ZD] Callback search failed for site ${siteNo}: ${r.reason?.message}`);
            }
        }
        rawTickets = [...ticketMap.values()]
            .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at))
            .slice(0, 12);
    }

    // Q6: fetch comments for all tickets in parallel (capped at 4 concurrent), not serially.
    const CAP = 4;
    const commentsByTicketId = new Map();
    if (live()) {
        const tickets = [...rawTickets];
        // Process in batches of CAP
        for (let i = 0; i < tickets.length; i += CAP) {
            const batch = tickets.slice(i, i + CAP);
            const results = await Promise.allSettled(
                batch.map(t => zd('GET', `/tickets/${t.id}/comments.json`, null, { sort_order: 'desc' }))
            );
            for (let j = 0; j < batch.length; j++) {
                const r = results[j];
                commentsByTicketId.set(batch[j].id,
                    r.status === 'fulfilled' ? (r.value.comments || []) : []);
            }
        }
    }

    const groups = { active: [], recent: [], closed: [] };
    for (const t of rawTickets) {
        const info = statusInfo(t);
        const comments = live()
            ? commentsByTicketId.get(t.id) || []
            : [...(t.comments || [])].reverse();
        const visit = VISIT_STATUS_IDS.includes(t.custom_status_id) || !!t.visit;
        const enriched = {
            id: t.id,
            subject: t.subject,
            status: { raw: t.status, name: info.name, agent: info.agent, caller: info.caller },
            tags: Array.isArray(t.tags) ? t.tags : [],
            updatedAt: t.updated_at ?? null,
            zendeskUrl: live()
                ? `https://${config.zendesk.subdomain}.zendesk.com/agent/tickets/${t.id}`
                : `#fixture-ticket-${t.id}`,
            createdFriendly: friendlyTimeElapsed(t.created_at),
            updatedFriendly: friendlyTimeElapsed(t.updated_at),
            visit,
            script: buildCallerScript(t, info) + (visit ? ' A visit may be involved — if the fault isn’t Lighthouse equipment, the visit may be chargeable.' : ''),
            timeline: comments.slice(0, 6).map(c => ({
                at: c.created_at,
                atFriendly: friendlyTimeElapsed(c.created_at),
                text: translateComment(c.body)
            }))
        };
        const isClosed = ['closed'].includes(t.status);
        const isResolved = ['solved', 'closed'].includes(t.status);
        if (isClosed) groups.closed.push(enriched);
        else if (!isResolved) groups.active.push(enriched);
        groups.recent.push(enriched);
    }
    return { tickets: groups, totalFound: rawTickets.length };
}

/**
 * Recent OOH tickets for the Site Workspace side panel (last 4).
 */
export async function ticketsForSite(siteNo) {
    // OOHDASH-159 rev 5 (A1): only tickets raised from this dashboard (oohTag), still open, P1s first.
    const { tickets } = await callbackLookup(siteNo);
    const ooh = tickets.recent.filter(t => (t.tags || []).includes(config.zendesk.oohTag) && !['solved', 'closed'].includes(t.status.raw));
    const isP1 = t => (t.tags || []).includes('ooh_p1');
    return ooh.map(t => ({ ...t, isP1: isP1(t) })).sort((a, b) => Number(b.isP1) - Number(a.isP1)).slice(0, 6);
}

/**
 * OOHDASH-159 rev 5 (A1): the in-app ticket page (/ticket/:id, opened in a new tab). OOH agents have
 * no Zendesk access, so this is their only view: subject, plain current status, P1 badge, and the
 * OOH/TRG thread. Never returns a Zendesk URL.
 */
export async function ticketView(ticketId) {
    const id = Number(ticketId);
    let t;
    if (!live()) {
        t = fixtureTickets.find(x => x.id === id);
        if (!t) throw Object.assign(new Error('Ticket not found'), { status: 404 });
    } else {
        try {
            t = (await zd('GET', `/tickets/${id}.json`)).ticket;
        } catch (err) {
            if (err.response?.status === 404) throw Object.assign(new Error('Ticket not found'), { status: 404 });
            throw Object.assign(new Error('Status not available right now'), { status: 503 });
        }
    }
    const info = statusInfo(t);
    const tags = Array.isArray(t.tags) ? t.tags : [];
    const thread = await getFeedbackThread(id).catch(() => []);
    // siteNo is included for IDOR site-match check in api.js
    const siteNo = t.siteNo || null;
    // OOHDASH-167: pick-up status. != null covers both null (Zendesk unassigned) and undefined
    // (absent field on fixture tickets) via JS abstract equality — no false positives on absent fields.
    const isAssigned = t.assignee_id != null;
    let pickedUpBy = null;
    if (isAssigned) {
        const name = await _resolveAgentNameFn(t.assignee_id).catch(() => null);
        if (name) pickedUpBy = { name };
    }
    const fetchedAt = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    return {
        id, subject: t.title || t.subject, siteNo,
        status: { raw: t.status, agent: info.agent, caller: info.caller },
        isP1: tags.includes('ooh_p1'), fromOoh: tags.includes(config.zendesk.oohTag),
        isAssigned, pickedUpBy, fetchedAt,
        createdFriendly: friendlyTimeElapsed(t.created_at), updatedFriendly: friendlyTimeElapsed(t.updated_at),
        thread: thread.map(c => ({ at: c.at, text: translateComment(c.body) }))
    };
}

/** Returns the tag array for a ticket. Used by the IDOR ooh-tag check in api.js (fail-closed). */
export async function getTicketTags(ticketId) {
    const id = Number(ticketId);
    if (!live()) {
        const t = fixtureTickets.find(x => x.id === id);
        return Array.isArray(t?.tags) ? t.tags : [];
    }
    const data = await zd('GET', `/tickets/${id}/tags.json`);
    return Array.isArray(data.tags) ? data.tags : [];
}

/**
 * Module-level resolver reference for raiseQuery. In production this is always the
 * real resolveSiteName. Tests may call _setQueryResolver to inject a stub for R9/R10
 * coverage (throw path and 2-second timeout path). The leading underscore signals this
 * is a test-only escape hatch, not part of the public API.
 */
let _resolveForQuery = resolveSiteName;
export function _setQueryResolver(fn) { _resolveForQuery = fn; }

let _resolveAgentNameFn = resolveAgentName;
export function _setResolveAgentName(fn) { _resolveAgentNameFn = fn ?? resolveAgentName; }

/**
 * "Raise a query" from the Tonight view — lands on a ticket for the IoT team.
 * OOHDASH-137: looks up the pub name (via the 1-hour site-name cache) and passes it
 * to createOutcomeTicket so the title gets the site number and name. A 2-second timeout
 * guards against a cold-cache Zendesk read; on timeout or throw the title is number-only.
 */
export async function raiseQuery(operator, siteNo, text, additionalNotes) {
    const norm = normaliseSiteNo(siteNo);
    const digits = (norm && typeof norm === 'string') ? norm : null;
    let resolvedName = null;
    if (digits) {
        const RESOLVE_TIMEOUT_MS = 2000;
        const timeoutP = new Promise(res => setTimeout(() => res(null), RESOLVE_TIMEOUT_MS));
        try {
            resolvedName = await Promise.race([_resolveForQuery(digits), timeoutP]);
        } catch (_) {
            resolvedName = null;
        }
    }
    // summary keeps the original first-line text so the [TRG] note is unchanged.
    const summary = `OOH query${siteNo ? ` — site ${siteNo}` : ''}`;
    return createOutcomeTicket({
        operator,
        siteNo: siteNo || 'unknown',
        siteName: resolvedName,
        subject: 'OOH query',
        summary,
        transcript: [{ time: hhmm(new Date().toISOString()), text: `Query raised: ${text}` }],
        outcomeType: 'query',
        extraTags: ['ooh_query'],
        additionalNotes
    });
}

/* ------------------------------------------------------------------ */
/* F003 — call-ticket reconciliation (Zendesk Talk)                    */
/* ------------------------------------------------------------------ */

// Fixture Talk call tickets (dev/tests only). Seeded via the fixture-mode /api test route so
// reconciliation is exercisable without live Zendesk; empty in normal runs → reconciliation no-ops.
let fixtureCallTickets = [];

/**
 * FIXTURE ONLY — seeds a Zendesk Talk call ticket for reconciliation tests. No-op in live mode.
 */
export function seedFixtureCallTicket({ id, subject, siteHint, recordingUrl, answeredById, answeredByName, startedAt, from }) {
    if (live()) return null;
    const ticket = {
        id: Number(id), subject: subject || 'Inbound call', status: 'open',
        siteHint: siteHint || subject || '',
        voice: {
            recording_url: recordingUrl || null,
            answered_by_id: answeredById ?? null,
            answered_by_name: answeredByName || null,
            started_at: startedAt || new Date().toISOString(),
            from: from || null
        }
    };
    fixtureCallTickets.push(ticket);
    return ticket;
}

/** FIXTURE ONLY — resets seeded call tickets (test isolation). */
export function resetFixtureCallTickets() { fixtureCallTickets = []; }

/**
 * FIXTURE ONLY — seeds a ticket into the base fixture store.
 * Accepts all raw Zendesk ticket fields. Appends to fixtureTickets.
 * Returns the seeded ticket. No-op in live mode.
 */
export function seedFixtureTicket(ticket) {
    if (live()) return null;
    fixtureTickets.push({ ...ticket, id: ticket.id ?? ++fixtureSeq });
    return fixtureTickets[fixtureTickets.length - 1];
}

/**
 * FIXTURE ONLY — removes tickets added by seedFixtureTicket (those with id > initial set).
 * Call in afterEach to prevent cross-test contamination.
 */
export function resetSeededFixtureTickets() {
    if (live()) return;
    // The initial fixture set ends at id 45115. Remove anything seeded above that.
    const seededIds = new Set(fixtureTickets.filter(t => t.id > 45115).map(t => t.id));
    fixtureTickets.splice(0, fixtureTickets.length, ...fixtureTickets.filter(t => !seededIds.has(t.id)));
}

/** FIXTURE ONLY — returns a seeded call ticket by id (test assertions). */
export function getFixtureCallTicket(id) { return fixtureCallTickets.find(c => c.id === Number(id)) || null; }

/**
 * Pure mapping of raw Zendesk voice data (+ an optionally-resolved agent name) → the normalised
 * voice-meta shape reconciliation scores against. Exported so the live answered-by path is
 * unit-testable without hitting Zendesk (CR-01 regression guard).
 */
export function normalizeVoiceMeta(voiceData, ticket, answeredByName = null) {
    const d = voiceData || {};
    return {
        recording_url: d.recording_url || null,
        answered_by_id: d.answered_by_id ?? null,
        answered_by_name: answeredByName || d.answered_by_name || null,
        started_at: d.started_at || ticket?.created_at || null,
        from: d.from || null
    };
}

// Agent-name cache (IM-05): reconciliation runs on every outcome and can inspect up to 25 candidate
// call tickets, each triggering an answered-by lookup. OOH is handled by a handful of operators, so
// a per-process cache collapses the added GET /users/{id} calls to ~one-per-operator-per-boot and
// removes the N+1 fan-out the CR-01 fix would otherwise add. Successful names only — failures are
// not cached so a transient error retries next time.
const agentNameCache = new Map();

/**
 * Resolves a Zendesk agent's display name by id (the answered-by reconciliation signal). Cached.
 * Returns null on any failure — reconciliation then falls back to the agent-id-map signal or
 * degrades to link-only, never throws.
 */
async function resolveAgentName(agentId) {
    if (!live() && agentId === 21142139507484) return 'Jamie Ashton';
    if (agentId == null) return null;
    if (agentNameCache.has(agentId)) return agentNameCache.get(agentId);
    try {
        const data = await zd('GET', `/users/${agentId}.json`);
        const name = data?.user?.name || null;
        if (name) agentNameCache.set(agentId, name);
        return name;
    } catch (err) {
        console.error(`[ZD] Agent name lookup failed for user ${agentId}: ${err.message}`);
        return null;
    }
}

/**
 * Extracts the native VoiceComment metadata (recording, answered-by, started-at, caller) from a
 * call ticket. CR-01 fix: answered_by_name is derived from answered_by_id via a users lookup so the
 * name-match reconciliation signal works live WITHOUT requiring OOH_OPERATOR_AGENT_MAP to be set
 * (the map remains an optional, higher-precedence signal).
 */
async function extractVoiceMeta(ticket) {
    try {
        const data = await zd('GET', `/tickets/${ticket.id}/comments.json`);
        const vc = (data.comments || []).find(c => c.type === 'VoiceComment' || c.data?.recording_url);
        const d = vc?.data || {};
        const startedAt = d.started_at || vc?.created_at || ticket.created_at || null;
        const answeredByName = await resolveAgentName(d.answered_by_id);
        return normalizeVoiceMeta({ ...d, started_at: startedAt }, ticket, answeredByName);
    } catch (err) {
        console.error(`[ZD] Voice metadata read failed for call ticket ${ticket.id}: ${err.message}`);
        return normalizeVoiceMeta(null, ticket);
    }
}

/**
 * Candidate Zendesk Talk call tickets created since `sinceIso` (normalised for scoring).
 * Returns [] when nothing matches — reconciliation then no-ops.
 */
export async function findCallTickets({ sinceIso }) {
    if (!live()) {
        return fixtureCallTickets.map(c => ({ id: c.id, subject: c.subject, status: c.status, siteHint: c.siteHint, voice: { ...c.voice } }));
    }
    const dateStr = String(sinceIso).split('T')[0];
    const data = await zd('GET', '/search.json', null, {
        query: `type:ticket via:voice created>=${dateStr}`, sort_by: 'created_at', sort_order: 'desc'
    });
    const results = (data.results || []).slice(0, 25);
    const candidates = [];
    for (const t of results) {
        candidates.push({
            id: t.id,
            subject: t.subject,
            status: t.status,
            siteHint: `${t.subject || ''} ${t.raw_subject || ''}`.trim(),
            voice: await extractVoiceMeta(t)
        });
    }
    return candidates;
}

/**
 * Merges a Zendesk Talk call ticket INTO the OOH outcome ticket (OOH is the survivor and keeps
 * [TRG] as its first comment, so the oversight parse is preserved — freeze rule). The call's
 * comments (incl. the native VoiceComment) come across; the call ticket is closed as merged.
 */
export async function mergeTickets(oohTicketId, callTicketId, { targetComment, sourceComment } = {}) {
    if (!live()) {
        const src = fixtureCallTickets.find(c => c.id === Number(callTicketId));
        const target = fixtureTickets.find(x => x.id === Number(oohTicketId));
        if (src) { src.status = 'closed'; src.mergedInto = Number(oohTicketId); }
        if (target && src) {
            // Simulate the call's voice comment coming across onto the OOH ticket
            target.comments.push({
                public: false,
                body: `${targetComment || `Merged OOH call ticket #${callTicketId}.`}${src.voice?.recording_url ? `\nCall recording: ${src.voice.recording_url}` : ''}`,
                created_at: new Date().toISOString()
            });
            target.updated_at = new Date().toISOString();
        }
        return { ok: true, merged: true, oohTicketId: Number(oohTicketId), callTicketId: Number(callTicketId) };
    }
    await zd('POST', `/tickets/${oohTicketId}/merge.json`, {
        ids: [Number(callTicketId)],
        target_comment: targetComment,
        source_comment: sourceComment
    });
    return { ok: true, merged: true, oohTicketId: Number(oohTicketId), callTicketId: Number(callTicketId) };
}

/**
 * Posts an internal (public:false) provenance/recording note on the OOH ticket. NEVER the first
 * comment — [TRG] stays first — so the oversight parse is untouched (link-only / ambiguous paths).
 */
export async function addRecordingNote(oohTicketId, body) {
    return addInternalComment(oohTicketId, body);
}

/**
 * Health signal for /healthz.
 */
export function zendeskStatus() {
    return { mode: live() ? 'live' : 'fixture', healthy: live() ? zendeskHealthy : true, configured: !!(config.zendesk.subdomain && config.zendesk.email && config.zendesk.apiToken) };
}
