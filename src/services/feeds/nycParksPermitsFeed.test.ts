/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert';
import { fetchNYCParksPermittedEvents } from './nycParksPermitsFeed.ts';
import type { NatureEvent } from '../../types/natureEvents.ts';

test('fetchNYCParksPermittedEvents parses permitted events and deduplicates overlapping public sessions', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('tvpp-9vvx')) {
      return new Response(
        JSON.stringify([
          {
            event_id: 'permit-101',
            event_name: 'Bald Eagle Watch',
            event_borough: 'Manhattan',
            event_location: 'Inwood Hill Park: Nature Center',
            start_date_time: '2026-12-19T09:00:00.000',
            end_date_time: '2026-12-19T11:00:00.000',
          },
          {
            event_id: 'permit-102',
            event_name: 'Winter Shoreline Cleanup',
            event_borough: 'Brooklyn',
            event_location: 'Marine Park: Salt Marsh',
            start_date_time: '2026-12-28T10:00:00.000',
            end_date_time: '2026-12-28T13:00:00.000',
          },
        ]),
        {
          status: 200,
          headers: { 'last-modified': 'Tue, 15 Dec 2026 12:00:00 GMT' },
        }
      );
    }
    return new Response(JSON.stringify([]), { status: 200 });
  }) as typeof fetch;

  const existingPublic: NatureEvent[] = [
    {
      id: 'nycparks-3000001',
      title: 'Bald Eagle Watch at Inwood Hill Park',
      orgName: 'NYC Parks & Recreation',
      orgWebsite: 'https://www.nycgovparks.org',
      isNonprofit: false,
      nonprofitType: 'NYC Municipal Parks Agency',
      borough: 'Manhattan',
      neighborhood: 'Inwood Hill Park',
      venueName: 'Inwood Hill Park',
      address: 'Inwood Hill Park, Manhattan, NY',
      coordinates: { lat: 40.8677, lng: -73.9212 },
      locationType: 'Public Park',
      activityType: 'Nature Walks & Birding',
      recurrence: 'One-time',
      scheduleDetails: '2026-12-19, 9:00 AM - 11:00 AM',
      nextDate: '2026-12-19',
      timeString: '9:00 AM - 11:00 AM',
      registrationType: 'Drop-in (No RSVP)',
      signUpUrl: 'https://www.nycgovparks.org',
      shortSummary: 'Birding.',
      description: 'Birding.',
      nearestSubway: '',
      transitEstimates: {},
      dataSourceId: 'nycparks-opendata',
    },
  ];

  try {
    const result = await fetchNYCParksPermittedEvents({ existingPublicEvents: existingPublic });
    assert.strictEqual(result.count, 1);

    const evt = result.events[0];
    assert.strictEqual(evt.title, 'Winter Shoreline Cleanup at Marine Park');
    assert.strictEqual(evt.borough, 'Brooklyn');
    assert.strictEqual(evt.dataSourceId, 'nycparks-permits-opendata');
    assert.strictEqual(evt.durationMinutes, 180);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
