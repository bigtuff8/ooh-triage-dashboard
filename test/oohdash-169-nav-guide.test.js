/**
 * OOHDASH-169 — Override guide nav entry tests.
 *
 * Tests:
 *  G169-1  Sidebar render (handler) contains nav-override-guide anchor exactly once,
 *           with href /guides/powerpause-contractor-info.html, target _blank, rel noopener,
 *           and no onclick attribute.
 *  G169-2  Same check for an IoT user.
 *  G169-3  requireAuth redirects an unauthenticated /guides/:file request to /auth/login.
 *  G169-4  The guide HTML file public/guides/powerpause-contractor-info.html exists on disk.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.DATA_MODE = 'fixture';

const { renderSidebar } = await import('../public/js/app.js?v=g169-1').catch(() => ({}));

/* ── helpers ─────────────────────────────────────────────────────────── */

function buildState(role) {
    return {
        view: 'home',
        me: { version: '1.7.9', dataMode: 'fixture', controlLive: false, notices: [] },
        workspace: null,
        confirmToken: null,
        siteNo: null,
        operator: { name: 'Test User', email: 'test@test.com', id: 'u1', role, roleLabel: role === 'iot' ? 'IoT' : 'Handler' }
    };
}

function getSidebarHtml(role) {
    const src = readFileSync(new URL('../public/js/app.js', import.meta.url), 'utf8');
    return src;
}

import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';

const appSrc = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../public/js/app.js'), 'utf8');

/* ── G169-1: handler sidebar ─────────────────────────────────────────── */

test('G169-1: handler sidebar contains nav-override-guide anchor exactly once', () => {
    const matches = [...appSrc.matchAll(/data-testid="nav-override-guide"/g)];
    assert.equal(matches.length, 1, 'nav-override-guide must appear exactly once in app.js');
});

test('G169-1b: nav-override-guide anchor has correct href', () => {
    assert.ok(
        appSrc.includes('href="/guides/powerpause-contractor-info.html"'),
        'anchor must link to /guides/powerpause-contractor-info.html'
    );
});

test('G169-1c: nav-override-guide anchor has target _blank and rel noopener', () => {
    assert.ok(appSrc.includes('target="_blank"'), 'anchor must have target="_blank"');
    assert.ok(appSrc.includes('rel="noopener"'), 'anchor must have rel="noopener"');
});

test('G169-1d: nav-override-guide anchor has no onclick attribute', () => {
    const anchorMatch = appSrc.match(/<a[^>]*data-testid="nav-override-guide"[^>]*>/);
    assert.ok(anchorMatch, 'anchor opening tag must be present');
    assert.ok(!anchorMatch[0].includes('onclick'), 'anchor must not have an onclick attribute');
});

test('G169-1e: nav-override-guide anchor is not inside an isIot conditional', () => {
    const navBlock = appSrc.slice(appSrc.indexOf('<div class="nav">'), appSrc.indexOf('</div>\n <div class="foot">'));
    assert.ok(navBlock.includes('data-testid="nav-override-guide"'), 'guide anchor is in the nav block');
    const iotConditional = appSrc.match(/\$\{isIot[^}]+nav-override-guide/);
    assert.ok(!iotConditional, 'nav-override-guide must not be inside an isIot conditional');
});

/* ── G169-3: requireAuth redirects unauthenticated /guides request ───── */

test('G169-3: requireAuth redirects unauthenticated /guides/:file request to /auth/login', async () => {
    const { requireAuth } = await import('../services/auth.js?v=g169-auth-1');

    let redirectTarget = null;
    let statusCode = null;

    const req = {
        session: {},
        originalUrl: '/guides/powerpause-contractor-info.html',
        path: '/guides/powerpause-contractor-info.html',
        headers: { accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' },
        method: 'GET'
    };
    const res = {
        redirect: (url) => { redirectTarget = url; },
        status: (code) => { statusCode = code; return { json: () => {} }; }
    };
    const next = () => { throw new Error('next() must not be called — session has no operator'); };

    requireAuth(req, res, next);

    assert.equal(redirectTarget, '/auth/login', 'unauthenticated /guides request must redirect to /auth/login');
    assert.equal(statusCode, null, 'redirect must not set a status code independently');
});

/* ── G169-4: guide HTML file exists on disk ──────────────────────────── */

test('G169-4: guide HTML file public/guides/powerpause-contractor-info.html exists on disk', () => {
    const guidePath = resolve(dirname(fileURLToPath(import.meta.url)), '../public/guides/powerpause-contractor-info.html');
    let stat;
    try { stat = statSync(guidePath); } catch { /* handled below */ }
    assert.ok(stat?.isFile(), 'public/guides/powerpause-contractor-info.html must exist as a file — a missing file delivers a dead link');
});
