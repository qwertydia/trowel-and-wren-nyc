/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert';
import {
  fetchCentralParkWinterBirdingEvents,
  parseTourPageHtml,
  formatNySessionDateTime,
} from './centralParkWinterBirdingFeed.ts';

test('parseTourPageHtml extracts dynamic eventId, duration, location, and description', () => {
  const sampleHtml = `
    <html>
      <body>
        <h1>Winter Birding Tour</h1>
        <div class="rich-text"><p>Spot wintering ducks, hawks, and songbirds in Central Park.</p></div>
        <dl>
          <dt>Tour Length</dt>
          <dd>90 minutes</dd>
          <dt>Starting Location</dt>
          <dd><a href="https://www.centralparknyc.org/locations/belvedere-castle">Belvedere Castle</a></dd>
        </dl>
        <event-instance-list
          heading="BUY TICKETS"
          id="2172567"
          event-slug="winter-birding"
          event-name="Winter Birding Tour"
          event-type="tour"
        ></event-instance-list>
      </body>
    </html>
  `;

  const parsed = parseTourPageHtml(sampleHtml);
  assert.strictEqual(parsed.eventId, '2172567');
  assert.strictEqual(parsed.title, 'Winter Birding Tour');
  assert.strictEqual(parsed.durationMinutes, 90);
  assert.strictEqual(parsed.startingLocation, 'Belvedere Castle');
  assert.ok(parsed.description.includes('Spot wintering ducks'));
});

test('formatNySessionDateTime formats America/New_York date and 90-minute range accurately', () => {
  const res = formatNySessionDateTime('2026-12-19T10:00:00-05:00', 90);
  assert.deepStrictEqual(res, {
    startDate: '2026-12-19',
    timeString: '10:00 AM – 11:30 AM',
  });
});

test('fetchCentralParkWinterBirdingEvents filters sold-out/out-of-window sessions and enriches pricing', async () => {
  const originalFetch = globalThis.fetch;
  const now = new Date();
  const inTenDays = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 10);
  const inTwentyDays = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 20);
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(
      2,
      '0'
    )}`;
  const validDate1 = fmt(inTenDays);
  const validDate2 = fmt(inTwentyDays);

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);

    if (url.includes('/activities/tours/winter-birding')) {
      return new Response(
        `
          <html>
            <body>
              <div class="rich-text"><p>Explore Central Park’s wintering bird species.</p></div>
              <dl><dt>Tour Length</dt><dd>90 minutes</dd><dt>Starting Location</dt><dd>Belvedere Castle</dd></dl>
              <event-instance-list id="2172567" event-name="Winter Birding Tour"></event-instance-list>
            </body>
          </html>
        `,
        { status: 200 }
      );
    }

    if (url.includes('/eventInstances.json')) {
      return new Response(
        JSON.stringify({
          data: [
            {
              id: 2172567,
              title: 'Winter Birding Tour',
              slug: 'winter-birding',
              instances: {
                [validDate1]: {
                  '10:00:00': [
                    {
                      instanceId: 'inst-1',
                      instanceDate: `${validDate1}T10:00:00-05:00`,
                      sessionId: 'sess-1',
                      isTicketure: true,
                      ticketureCheckoutURL: 'https://checkout.ticketure.com/cpc/sess-1',
                      isSoldOut: false,
                    },
                  ],
                },
                [validDate2]: {
                  '10:00:00': [
                    {
                      instanceId: 'inst-soldout',
                      instanceDate: `${validDate2}T10:00:00-05:00`,
                      sessionId: 'sess-soldout',
                      isTicketure: true,
                      ticketureCheckoutURL: 'https://checkout.ticketure.com/cpc/sess-soldout',
                      isSoldOut: true,
                    },
                  ],
                },
                '2029-06-01': {
                  '10:00:00': [
                    {
                      instanceId: 'inst-far',
                      instanceDate: '2029-06-01T10:00:00-04:00',
                      sessionId: 'sess-far',
                      isTicketure: true,
                      ticketureCheckoutURL: 'https://checkout.ticketure.com/cpc/sess-far',
                      isSoldOut: false,
                    },
                  ],
                },
              },
            },
          ],
        }),
        {
          status: 200,
          headers: { 'last-modified': 'Wed, 16 Dec 2026 12:00:00 GMT' },
        }
      );
    }

    if (url.includes('/api-ticketure/get-tickets')) {
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            tickets: {
              adult: { _rank: 1, available: true, name: 'Adult', currency_amount: '35' },
              senior: { _rank: 2, available: true, name: 'Senior/Student', currency_amount: '29.75' },
              child: { _rank: 3, available: true, name: 'Child (0-12)', currency_amount: '0' },
            },
          },
        }),
        { status: 200 }
      );
    }

    return new Response('Not Found', { status: 404 });
  }) as typeof fetch;

  try {
    const result = await fetchCentralParkWinterBirdingEvents();
    assert.strictEqual(result.count, 1);

    const evt = result.events[0];
    assert.strictEqual(evt.id, 'cpc-birding-inst-1');
    assert.strictEqual(evt.title, 'Winter Birding Tour');
    assert.strictEqual(evt.orgName, 'Central Park Conservancy');
    assert.strictEqual(evt.borough, 'Manhattan');
    assert.strictEqual(evt.venueName, 'Belvedere Castle, Central Park');
    assert.strictEqual(evt.coordinates.lat, 40.7794);
    assert.strictEqual(evt.coordinates.lng, -73.9691);
    assert.strictEqual(evt.nextDate, validDate1);
    assert.strictEqual(evt.timeString, '10:00 AM – 11:30 AM');
    assert.strictEqual(evt.durationMinutes, 90);
    assert.strictEqual(evt.activityType, 'Nature Walks & Birding');
    assert.strictEqual(evt.registrationType, 'Paid / Ticketed');
    assert.strictEqual(evt.signUpUrl, 'https://checkout.ticketure.com/cpc/sess-1');
    assert.strictEqual(evt.dataSourceId, 'central-park-winter-birding');
    assert.ok(evt.description.includes('Adult: $35'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});
