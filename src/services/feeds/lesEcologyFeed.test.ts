/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert';
import { fetchLesEcologyEvents } from './lesEcologyFeed.ts';

test('fetchLesEcologyEvents parses virtual panels, tree walks, and filters out e-waste recycling items', async () => {
  const originalFetch = globalThis.fetch;
  const now = new Date();
  const inTwoWeeks = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 14);
  const targetDateStr = `${inTwoWeeks.getFullYear()}-${String(inTwoWeeks.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(inTwoWeeks.getDate()).padStart(2, '0')}`;

  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        total: 4,
        total_pages: 1,
        events: [
          {
            id: 56256,
            global_id: 'www.lesecologycenter.org?id=56256',
            url: 'https://www.lesecologycenter.org/calendar/community-composting-virtual-panel/',
            title: 'Community Composting Virtual Panel',
            description:
              '<p>In this virtual panel, tune in for local composters.</p><p><button id="eventbrite-widget-modal-trigger-2004827354586" type="button">Sign Up</button></p>',
            all_day: false,
            start_date: `${targetDateStr} 18:30:00`,
            end_date: `${targetDateStr} 19:30:00`,
            categories: [
              { name: 'Community Events', slug: 'public-events-e-waste' },
              { name: 'Environmental Education', slug: 'environmental-education' },
            ],
            venue: [],
            cost_details: { values: [] },
            is_virtual: false,
          },
          {
            id: 56057,
            global_id: 'www.lesecologycenter.org?id=56057',
            url: 'https://www.lesecologycenter.org/calendar/glen-oaks/',
            title: 'Glen Oaks',
            description: '<p>We accept working and non-working electronic equipment.</p>',
            all_day: false,
            start_date: `${targetDateStr} 10:00:00`,
            end_date: `${targetDateStr} 14:00:00`,
            categories: [
              { name: 'Community Events', slug: 'public-events-e-waste' },
              { name: 'Community Recycling Events', slug: 'community-recycling-events' },
            ],
            venue: {
              venue: 'Queens County Farm Museum',
              address: '73-50 Little Neck Pkwy, Glen Oaks, NY',
              city: 'Glen Oaks',
              province: 'Queens',
              zip: '11004',
              geo_lat: 40.747256,
              geo_lng: -73.719484,
            },
            cost_details: { values: [] },
            is_virtual: false,
          },
          {
            id: 56263,
            global_id: 'www.lesecologycenter.org?id=56263',
            url: 'https://www.lesecologycenter.org/calendar/winter-solstice-tree-walk/',
            website: 'https://nyccommunitycompostnetwork.org/mc-registration',
            title: 'Winter Solstice Tree Walk',
            description: '<p>Join the Ecology Center Street Tree Care team by the flagpole.</p>',
            all_day: false,
            start_date: `${targetDateStr} 11:00:00`,
            end_date: `${targetDateStr} 12:30:00`,
            categories: [
              { name: 'Community Events', slug: 'public-events-e-waste' },
              { name: 'Environmental Education', slug: 'environmental-education' },
            ],
            venue: {
              venue: 'Seward Park',
              address: 'East Broadway and Essex Street',
              city: 'New York',
              zip: '10002',
              geo_lat: 40.7144072,
              geo_lng: -73.9902307,
            },
            cost_details: { values: [] },
            is_virtual: false,
          },
          {
            id: 99999,
            global_id: 'www.lesecologycenter.org?id=99999',
            url: 'https://www.lesecologycenter.org/calendar/far-future/',
            title: 'Far Future Event',
            description: '<p>Outside lookahead window.</p>',
            all_day: false,
            start_date: '2029-05-01 10:00:00',
            end_date: '2029-05-01 12:00:00',
            categories: [{ name: 'Community Events', slug: 'public-events-e-waste' }],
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
    const result = await fetchLesEcologyEvents();
    // Glen Oaks e-waste recycling item should be filtered out, leaving only the 2 nature/education events
    assert.strictEqual(result.count, 2);

    const virtualPanel = result.events.find((e) => e.id === 'les-56256');
    assert.ok(virtualPanel);
    assert.strictEqual(virtualPanel.isVirtual, true);
    assert.strictEqual(virtualPanel.activityType, 'Workshops & Education');
    assert.strictEqual(virtualPanel.registrationType, 'Free RSVP Required');
    assert.strictEqual(virtualPanel.transitEstimates.union_sq.durationMinutes, 0);

    const recyclingEvent = result.events.find((e) => e.id === 'les-56057');
    assert.strictEqual(recyclingEvent, undefined, 'E-waste recycling items should be filtered out');

    const treeWalk = result.events.find((e) => e.id === 'les-56263');
    assert.ok(treeWalk);
    assert.strictEqual(treeWalk.borough, 'Manhattan');
    assert.strictEqual(treeWalk.activityType, 'Tree Care & Forestry');
    assert.strictEqual(treeWalk.dataSourceId, 'les-ecology-center');
    assert.strictEqual(treeWalk.registrationType, 'Free RSVP Required');
    assert.strictEqual(
      treeWalk.signUpUrl,
      'https://www.lesecologycenter.org/calendar/winter-solstice-tree-walk/'
    );
    assert.strictEqual(
      treeWalk.parkUrl,
      'https://www.lesecologycenter.org/calendar/winter-solstice-tree-walk/'
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
