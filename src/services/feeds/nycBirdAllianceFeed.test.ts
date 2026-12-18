/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert';
import {
  fetchNycBirdAllianceEvents,
  parseNycBirdAllianceTimeRange,
} from './nycBirdAllianceFeed.ts';

test('parseNycBirdAllianceTimeRange formats wall-clock times and untimed events cleanly', () => {
  assert.deepStrictEqual(parseNycBirdAllianceTimeRange('09:00:00', '10:30:00'), {
    timeString: '9:00 AM – 10:30 AM',
    durationMinutes: 90,
  });
  assert.deepStrictEqual(parseNycBirdAllianceTimeRange(null, null), {
    timeString: 'All Day / See Event Page',
    durationMinutes: undefined,
  });
});

test('fetchNycBirdAllianceEvents paginates, classifies registration/virtual/parks, and filters out past/full events', async () => {
  const originalFetch = globalThis.fetch;
  const now = new Date();
  const inFiveDays = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 5);
  const inTenDays = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 10);
  const pastDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 5);
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(
      2,
      '0'
    )}`;

  const validDate1 = fmt(inFiveDays);
  const validDate2 = fmt(inTenDays);
  const oldDate = fmt(pastDate);

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('page=1')) {
      return new Response(
        JSON.stringify({
          pagination: { currentPage: 1, pageSize: 200, totalPages: 2 },
          events: [
            {
              id: 23743,
              startDate: validDate1,
              startTime: null,
              endTime: null,
              locationName: 'Central Park',
              category: 'Volunteer Events',
              name: '127th Annual Christmas Bird Count',
              summary: 'Free. Registration required.',
              isFree: true,
              isFull: false,
              borough: 'Manhattan',
              url: 'https://nycbirdalliance.app.neoncrm.com/np/clients/nycbirdalliance/event.jsp?event=23743',
            },
            {
              id: 11111,
              startDate: oldDate,
              startTime: '09:00:00',
              endTime: '10:30:00',
              locationName: 'Prospect Park',
              category: 'Bird Outings',
              name: 'Past Bird Walk',
              summary: 'Past walk',
              isFree: true,
              isFull: false,
              borough: 'Brooklyn',
              url: 'https://nycbirdalliance.app.neoncrm.com/np/clients/nycbirdalliance/event.jsp?event=11111',
            },
          ],
        }),
        {
          status: 200,
          headers: { 'last-modified': 'Wed, 16 Dec 2026 12:00:00 GMT' },
        }
      );
    }

    return new Response(
      JSON.stringify({
        pagination: { currentPage: 2, pageSize: 200, totalPages: 2 },
        events: [
          {
            id: 23894,
            startDate: validDate1,
            startTime: '19:00:00',
            endTime: '20:00:00',
            locationName: '',
            category: 'Lectures',
            name: 'Bird Song Poetry Lecture (Free) (Virtual)',
            summary: 'Free online lecture.',
            isFree: false,
            isFull: false,
            borough: '',
            url: 'https://nycbirdalliance.app.neoncrm.com/np/clients/nycbirdalliance/event.jsp?event=23894',
          },
          {
            id: 24006,
            startDate: validDate2,
            startTime: '08:00:00',
            endTime: '11:00:00',
            locationName: '77th St and Central Park West, New York',
            category: 'Classes & Workshops',
            name: 'Winter Birding in Central Park (PAID)',
            summary: 'Registration required. $30 for members, $45 for non-members.',
            isFree: false,
            isFull: false,
            borough: 'Manhattan',
            url: 'https://nycbirdalliance.app.neoncrm.com/np/clients/nycbirdalliance/event.jsp?event=24006',
          },
          {
            id: 23941,
            startDate: validDate2,
            startTime: '09:00:00',
            endTime: '10:30:00',
            locationName: 'Orchard Beach Parking Lot, Bronx',
            category: 'Bird Outings',
            name: 'Winter Birding at Pelham Bay Park',
            summary: 'Registration not required but highly encouraged.',
            isFree: false,
            isFull: false,
            borough: 'Bronx',
            url: 'https://nycbirdalliance.app.neoncrm.com/np/clients/nycbirdalliance/event.jsp?event=23941',
          },
          {
            id: 99999,
            startDate: validDate2,
            startTime: '09:00:00',
            endTime: '10:30:00',
            locationName: 'Brooklyn',
            category: 'Bird Outings',
            name: 'Full Walk',
            summary: 'Sold out.',
            isFree: true,
            isFull: true,
            borough: 'Brooklyn',
            url: 'https://nycbirdalliance.app.neoncrm.com/np/clients/nycbirdalliance/event.jsp?event=99999',
          },
        ],
      }),
      { status: 200 }
    );
  }) as typeof fetch;

  try {
    const res = await fetchNycBirdAllianceEvents();
    assert.strictEqual(res.count, 4);

    const cbc = res.events.find((e) => e.id === 'nycba-23743');
    assert.ok(cbc);
    assert.strictEqual(cbc.activityType, 'Birding & Wildlife');
    assert.strictEqual(cbc.isVolunteer, true);
    assert.strictEqual(cbc.registrationType, 'Free RSVP Required');
    assert.strictEqual(cbc.dataSourceId, 'nyc-bird-alliance');

    const virtualLecture = res.events.find((e) => e.id === 'nycba-23894');
    assert.ok(virtualLecture);
    assert.strictEqual(virtualLecture.isVirtual, true);
    assert.strictEqual(virtualLecture.activityType, 'Workshops & Education');
    assert.strictEqual(virtualLecture.isVolunteer, false);
    assert.strictEqual(virtualLecture.registrationType, 'Free RSVP Required');
    assert.strictEqual(virtualLecture.timeString, '7:00 PM – 8:00 PM');
    assert.strictEqual(virtualLecture.transitEstimates.union_sq.durationMinutes, 0);

    const paidWalk = res.events.find((e) => e.id === 'nycba-24006');
    assert.ok(paidWalk);
    assert.strictEqual(paidWalk.registrationType, 'Paid / Ticketed');
    assert.strictEqual(paidWalk.durationMinutes, 180);

    const dropInWalk = res.events.find((e) => e.id === 'nycba-23941');
    assert.ok(dropInWalk);
    assert.strictEqual(dropInWalk.borough, 'Bronx');
    assert.strictEqual(dropInWalk.activityType, 'Birding & Wildlife');
    assert.strictEqual(dropInWalk.registrationType, 'Drop-in (No RSVP)');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
