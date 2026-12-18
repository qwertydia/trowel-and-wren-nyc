/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert';
import { fetchNYCParksPublicEvents } from './nycParksPublicFeed.ts';

test('fetchNYCParksPublicEvents excludes historic/indoor museum exhibits while keeping nature and volunteer events', async () => {
  const originalFetch = globalThis.fetch;
  let capturedUrl = '';
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    capturedUrl = String(input);
    return new Response(
      JSON.stringify([
        {
          guid: '2247663',
          title: 'Ongoing Museum Exhibit: Voices of 1776',
          parkids: 'R006',
          parknames: 'Conference House Park',
          starttime: '2026-12-15T10:00:00.000',
          endtime: '2026-12-15T15:00:00.000',
          location: 'Conference House Museum',
          categories: 'Art | History | Tours | Waterfront',
          coordinates: '40.5019, -74.2514',
          description: 'Historic exhibit in the visitor center.',
        },
        {
          guid: '2197765',
          title: "Ongoing Outdoor Museum Exhibit: Alice's Terracotta Garden Sculpture Show",
          parkids: 'R006',
          parknames: 'Conference House Park',
          starttime: '2026-12-15T10:00:00.000',
          endtime: '2026-12-15T15:00:00.000',
          location: 'Biddle House',
          categories: 'Art | History | Waterfront',
          coordinates: '40.5019, -74.2514',
          description: 'Architectural terracotta ornaments.',
        },
        {
          guid: '3000001',
          title: 'Bald Eagle Watch',
          parkids: 'M042',
          parknames: 'Inwood Hill Park',
          starttime: '2026-12-19T09:00:00.000',
          endtime: '2026-12-19T11:00:00.000',
          location: 'Inwood Hill Nature Center',
          categories: 'Birding | Nature | Urban Park Rangers',
          coordinates: '40.8677, -73.9212',
          description: 'Join the Urban Park Rangers for winter birding.',
        },
        {
          guid: '2330527',
          title: 'New Year&#8217;s Day Sunrise Hike &amp; Meditation',
          parkids: 'X092',
          parknames: 'Van Cortlandt Park',
          starttime: '2027-01-01T06:30:00.000',
          endtime: '2027-01-01T08:30:00.000',
          location: 'VCPA Learning Garden',
          categories: 'Nature | Tours',
          coordinates: '40.8861, -73.8975',
          description: 'Join us for the 4th Annual Hatsuhinode.',
        },
      ]),
      {
        status: 200,
        headers: { 'last-modified': 'Tue, 15 Dec 2026 12:00:00 GMT' },
      }
    );
  }) as typeof fetch;

  try {
    const result = await fetchNYCParksPublicEvents();
    const decodedUrl = decodeURIComponent(capturedUrl);
    assert.ok(decodedUrl.includes("NOT lower(title) like '%museum exhibit%'"));
    assert.ok(decodedUrl.includes("NOT lower(title) like '%gallery exhibit%'"));

    assert.strictEqual(result.count, 2);
    assert.strictEqual(result.events[0].title, 'Bald Eagle Watch at Inwood Hill Park');
    assert.strictEqual(result.events[0].activityType, 'Birding & Wildlife');
    assert.strictEqual(
      result.events[1].title,
      'New Year\u2019s Day Sunrise Hike & Meditation at Van Cortlandt Park'
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
