/**
 * v1.8.2: Tuya rate limiter must not leak slots when queued waiters time out.
 * Before the fix, timed-out waiters stayed queued, were woken on the next release, took a slot
 * and never released it: after 4 leaks every Tuya call failed with "too many concurrent requests".
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { _limiterForTest, _resetForTest } from '../services/tuya-client.js';

const L = _limiterForTest();

test('timed-out waiters are removed and never take a slot', async () => {
    _resetForTest();
    for (let i = 0; i < 4; i++) await L.acquire(100);           // fill all 4 in-flight slots
    const waits = [1, 2, 3].map(() => L.acquire(30).then(() => 'ok', e => e.message));
    const results = await Promise.all(waits);
    assert.ok(results.every(r => /Rate limit/.test(r)), 'waiters time out');
    assert.equal(L.state().queued, 0, 'timed-out waiters are not left in the queue');
    for (let i = 0; i < 4; i++) L.release();
    assert.equal(L.state().inFlight, 0, 'no slot leaked to a stale waiter');
});

test('limiter keeps working after many timeouts', async () => {
    _resetForTest();
    for (let round = 0; round < 3; round++) {
        for (let i = 0; i < 4; i++) await L.acquire(2000);
        await Promise.all([1, 2].map(() => L.acquire(20).catch(() => null)));
        for (let i = 0; i < 4; i++) L.release();
        await new Promise(r => setTimeout(r, 1100));             // let the bucket refill
    }
    await L.acquire(2000);                                       // must still get a slot
    L.release();
    assert.equal(L.state().inFlight, 0);
});

test('a waiter is woken when the token bucket refills, not only on release', async () => {
    _resetForTest();
    for (let i = 0; i < 5; i++) { await L.acquire(100); L.release(); } // empty the bucket, no slots held
    const t0 = Date.now();
    await L.acquire(2500);
    const waited = Date.now() - t0;
    assert.ok(waited >= 500 && waited < 2500, `woken by refill after ${waited}ms`);
    L.release();
    _resetForTest();
});
