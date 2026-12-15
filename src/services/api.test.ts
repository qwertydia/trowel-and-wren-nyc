/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert';
import { INITIAL_DATA_SOURCES, fetchHarlemGrownEvents } from './api';
import { getExplicitScheduledDays } from '../utils/eventTimeFilters';

test('INITIAL_DATA_SOURCES registers Harlem Grown VolunteerHub metadata', () => {
  const hg = INITIAL_DATA_SOURCES['harlem-grown'];
  assert.ok(hg, 'harlem-grown source metadata exists');
  assert.strictEqual(hg.id, 'harlem-grown');
  assert.strictEqual(hg.type, 'live_api');
  assert.strictEqual(hg.portalUrl, 'https://harlemgrown.volunteerhub.com/vv2/#_');
  assert.ok(hg.endpointUrl?.includes('harlemgrown.volunteerhub.com/internalapi'));
  assert.ok(!hg.portalUrl.includes('volunteer-faq'));
});

test('fetchHarlemGrownEvents parses live VolunteerHub shifts and handles un-timed shifts', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        mappableLocations: [
          { locationId: 89254, position: { lat: 40.8140325, lng: -73.9429791 } },
          { locationId: 120759, position: { lat: 40.8135882, lng: -73.9422378 } },
        ],
        days: [
          {
            date: '2026-12-15T00:00:00',
            events: [
              {
                id: 25121814,
                guid: '3a64c910-2495-45b1-b257-6ab01d61870d',
                name: 'Compost Volunteering',
                sTime: '2026-12-15T14:00:00',
                eTime: '2026-12-15T16:00:00',
                location: '116 West 134th Street, New York, NY, USA',
                locationId: 89254,
                slotsRemaining: 5,
                showTimePill: true,
                shortDescription: '<p>Volunteer at our 134th Street Farm!</p>',
                longDescription: '<p>Maintain our 3-bin compost systems.</p>',
              },
            ],
          },
          {
            date: '2026-12-17T00:00:00',
            events: [
              {
                id: 25069334,
                guid: '9d84b4c7-e54e-48b0-a620-da6a05ca8713',
                name: 'Thursday Morning Mushroom Growing at Harlem Grown',
                sTime: '2026-12-17T00:00:00',
                eTime: '2026-12-18T00:00:00',
                location: '106 West 134th Street, New York, NY, USA',
                locationId: 120759,
                slotsRemaining: 2,
                showTimePill: false,
                shortDescription: '<p>Assist with Harlem Grown Mushroom Chamber.</p>',
                longDescription: '<p>Meet at 106 West 134th Street.</p>',
              },
            ],
          },
        ],
        nextBlockUrl: null,
      }),
      {
        status: 200,
        headers: { 'last-modified': 'Tue, 15 Dec 2026 12:00:00 GMT' },
      }
    )) as typeof fetch;

  try {
    const result = await fetchHarlemGrownEvents();
    assert.strictEqual(result.count, 2);
    assert.strictEqual(result.lastModifiedHeader, 'Tue, 15 Dec 2026 12:00:00 GMT');

    const [compost, mushroom] = result.events;
    assert.strictEqual(compost.title, 'Compost Volunteering');
    assert.strictEqual(compost.nextDate, '2026-12-15');
    assert.strictEqual(compost.durationMinutes, 120);
    assert.strictEqual(
      compost.signUpUrl,
      'https://harlemgrown.volunteerhub.com/vv2/event/3a64c910-2495-45b1-b257-6ab01d61870d'
    );
    assert.strictEqual(compost.dataSourceUrl, 'https://harlemgrown.volunteerhub.com/vv2/#_');
    assert.ok(compost.transitEstimates.union_sq, 'computes transit estimates');

    assert.strictEqual(mushroom.nextDate, '2026-12-17');
    assert.strictEqual(mushroom.timeString, 'Morning Shift (See VolunteerHub)');
    assert.strictEqual(mushroom.venueName, 'Harlem Grown 134th St Mushroom & Compost Annex');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('fetchHarlemGrownEvents falls back gracefully with Monday–Thursday weekday schedule and VolunteerHub links', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error('Network unreachable');
  }) as typeof fetch;

  try {
    const result = await fetchHarlemGrownEvents();
    assert.strictEqual(result.events.length, 3);
    assert.ok(result.lastModifiedHeader);

    for (const evt of result.events) {
      assert.strictEqual(evt.dataSourceUrl, 'https://harlemgrown.volunteerhub.com/vv2/#_');
      assert.strictEqual(evt.parkUrl, 'https://harlemgrown.volunteerhub.com/vv2/#_');
      assert.ok(!evt.signUpUrl.includes('volunteer-faq'));
      assert.ok(!evt.parkUrl?.includes('volunteer-faq'));
    }

    const weekdayShift = result.events.find((e) => e.id === 'harlem-grown-weekday-134');
    assert.ok(weekdayShift, 'includes fallback weekday shift');
    assert.ok(weekdayShift.scheduleDetails.includes('Monday–Thursday'));
    const days = getExplicitScheduledDays(weekdayShift);
    assert.deepStrictEqual(days, ['Monday', 'Tuesday', 'Wednesday', 'Thursday']);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
