/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert';
import {
  checkRefreshCooldown,
  MANUAL_REFRESH_COOLDOWN_MS,
} from './refreshCooldown.ts';

test('checkRefreshCooldown allows refresh when no prior sync timestamp exists', () => {
  const res = checkRefreshCooldown({
    lastGlobalSyncMs: null,
    nowMs: 1_700_000_000_000,
  });
  assert.strictEqual(res.allowed, true);
  assert.strictEqual(res.retryAfterSeconds, 0);
});

test('checkRefreshCooldown rejects global refresh within 1 hour of last sync', () => {
  const lastSync = 1_700_000_000_000;
  const twentyMinsLater = lastSync + 20 * 60 * 1000;
  const res = checkRefreshCooldown({
    lastGlobalSyncMs: lastSync,
    nowMs: twentyMinsLater,
  });

  assert.strictEqual(res.allowed, false);
  assert.strictEqual(res.remainingMinutes, 40);
  assert.strictEqual(res.retryAfterSeconds, 40 * 60);
  assert.strictEqual(
    res.nextAllowedRefreshAt,
    new Date(lastSync + MANUAL_REFRESH_COOLDOWN_MS).toISOString()
  );
  assert.ok(res.message?.includes('40 minutes'));
});

test('checkRefreshCooldown rejects per-source refresh within 1 hour and allows after 1 hour passes', () => {
  const lastSourceSync = 1_700_000_000_000;
  const blocked = checkRefreshCooldown({
    sourceId: 'nyc-bird-alliance',
    lastGlobalSyncMs: null,
    lastSourceSyncMs: lastSourceSync,
    nowMs: lastSourceSync + 59 * 60 * 1000,
  });
  assert.strictEqual(blocked.allowed, false);
  assert.strictEqual(blocked.remainingMinutes, 1);
  assert.ok(blocked.message?.includes('1 minute '));

  const allowed = checkRefreshCooldown({
    sourceId: 'nyc-bird-alliance',
    lastGlobalSyncMs: null,
    lastSourceSyncMs: lastSourceSync,
    nowMs: lastSourceSync + MANUAL_REFRESH_COOLDOWN_MS,
  });
  assert.strictEqual(allowed.allowed, true);
  assert.strictEqual(allowed.retryAfterSeconds, 0);
});
