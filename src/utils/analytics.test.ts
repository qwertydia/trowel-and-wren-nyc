/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert';
import {
  isValidEventName,
  sanitizeEventProps,
  trackEvent,
} from './analytics.ts';

function withMockWindow(
  hostname: string,
  disabled: string | null,
  fn: (calls: Array<{ name: string; data?: Record<string, string | number | boolean> }>) => void
) {
  const originalWindow = (globalThis as Record<string, unknown>).window;
  const calls: Array<{ name: string; data?: Record<string, string | number | boolean> }> = [];

  (globalThis as Record<string, unknown>).window = {
    location: { hostname },
    localStorage: {
      getItem: (key: string) => (key === 'umami.disabled' ? disabled : null),
    },
    umami: {
      track: (name: string, data?: Record<string, string | number | boolean>) => {
        calls.push({ name, data });
      },
    },
  };

  try {
    fn(calls);
  } finally {
    if (originalWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      (globalThis as Record<string, unknown>).window = originalWindow;
    }
  }
}

test('isValidEventName enforces portable snake_case names up to 40 chars', () => {
  assert.strictEqual(isValidEventName('event_opened'), true);
  assert.strictEqual(isValidEventName('filter_applied_2'), true);
  assert.strictEqual(isValidEventName('a'.repeat(40)), true);

  assert.strictEqual(isValidEventName('EventOpened'), false);
  assert.strictEqual(isValidEventName('event opened'), false);
  assert.strictEqual(isValidEventName('1_event'), false);
  assert.strictEqual(isValidEventName('a'.repeat(41)), false);
  assert.strictEqual(isValidEventName(''), false);
});

test('sanitizeEventProps removes undefined and non-finite numbers', () => {
  const result = sanitizeEventProps({
    borough: 'Brooklyn',
    count: 3,
    saved: true,
    empty: undefined,
    badNan: Number.NaN,
    badInf: Number.POSITIVE_INFINITY,
  });

  assert.deepStrictEqual(result, {
    borough: 'Brooklyn',
    count: 3,
    saved: true,
  });
});

test('trackEvent sends sanitized payloads on production hostnames', () => {
  withMockWindow('trowelandwren.nyc', null, (calls) => {
    trackEvent('event_opened', {
      borough: 'Queens',
      count: 1,
      skipped: undefined,
    });
    trackEvent('view_switched');

    assert.deepStrictEqual(calls, [
      { name: 'event_opened', data: { borough: 'Queens', count: 1 } },
      { name: 'view_switched', data: undefined },
    ]);
  });
});

test('trackEvent skips localhost and umami.disabled opt-out', () => {
  withMockWindow('localhost', null, (calls) => {
    trackEvent('event_opened', { borough: 'Manhattan' });
    assert.strictEqual(calls.length, 0);
  });

  withMockWindow('trowelandwren.nyc', '1', (calls) => {
    trackEvent('event_opened', { borough: 'Bronx' });
    assert.strictEqual(calls.length, 0);
  });
});
