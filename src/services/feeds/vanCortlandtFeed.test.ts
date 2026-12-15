/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert';
import { fetchVanCortlandtEvents } from './vanCortlandtFeed.ts';

test('fetchVanCortlandtEvents parses WordPress Events API records and extracts RSVP links', async () => {
  const originalFetch = globalThis.fetch;
  const now = new Date();
  const nextMonthDate = new Date(now.getFullYear(), now.getMonth() + 1, 3);
  const yyyy = nextMonthDate.getFullYear();
  const mm = String(nextMonthDate.getMonth() + 1).padStart(2, '0');
  const dd = String(nextMonthDate.getDate()).padStart(2, '0');
  const targetDateStr = `${yyyy}-${mm}-${dd}`;

  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        total: 2,
        total_pages: 1,
        events: [
          {
            id: 23510,
            global_id: 'vancortlandt.org?id=23510',
            url: 'https://vancortlandt.org/event/van-cortlandt-nature-group-walk-14/',
            title: 'Van Cortlandt Nature Group Walk',
            description:
              '<p>Take a slow walk and watch birds.</p><p><a href="https://www.eventbrite.com/e/van-cortlandt-nature-group-tickets-2006068005406">RSVP Now</a></p>',
            all_day: false,
            start_date: `${targetDateStr} 14:00:00`,
            end_date: `${targetDateStr} 15:30:00`,
            categories: [{ name: 'Community' }, { name: 'Hikes' }],
            venue: [],
            cost_details: { values: [] },
            is_virtual: false,
          },
          {
            id: 99999,
            global_id: 'vancortlandt.org?id=99999',
            url: 'https://vancortlandt.org/event/far-future-event/',
            title: 'Far Future Park Gala',
            description: '<p>Way out in the future.</p>',
            all_day: false,
            start_date: '2029-06-15 10:00:00',
            end_date: '2029-06-15 12:00:00',
            categories: [{ name: 'Community' }],
            venue: [],
            cost_details: { values: [] },
            is_virtual: false,
          },
        ],
      }),
      {
        status: 200,
        headers: { 'last-modified': 'Tue, 15 Dec 2026 12:00:00 GMT' },
      }
    )) as typeof fetch;

  try {
    const result = await fetchVanCortlandtEvents();
    assert.strictEqual(result.count, 1);

    const evt = result.events[0];
    assert.strictEqual(evt.id, 'vcpa-23510');
    assert.strictEqual(evt.orgName, 'Van Cortlandt Park Alliance');
    assert.strictEqual(evt.isNonprofit, true);
    assert.strictEqual(evt.borough, 'Bronx');
    assert.strictEqual(evt.nextDate, targetDateStr);
    assert.strictEqual(evt.durationMinutes, 90);
    assert.strictEqual(evt.activityType, 'Nature Walks & Birding');
    assert.strictEqual(evt.registrationType, 'Free RSVP Required');
    assert.strictEqual(
      evt.signUpUrl,
      'https://www.eventbrite.com/e/van-cortlandt-nature-group-tickets-2006068005406'
    );
    assert.strictEqual(
      evt.parkUrl,
      'https://vancortlandt.org/event/van-cortlandt-nature-group-walk-14/'
    );
    assert.strictEqual(evt.dataSourceId, 'van-cortlandt-alliance');
    assert.ok(evt.transitEstimates.union_sq, 'computes transit estimates');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
