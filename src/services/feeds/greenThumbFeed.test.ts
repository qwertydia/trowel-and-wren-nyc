/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert';
import { fetchGreenThumbGardens } from './greenThumbFeed.ts';

test('fetchGreenThumbGardens parses garden records and enriches hours/links from volunteer directory', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('p78i-pat6')) {
      return new Response(
        JSON.stringify([
          {
            gardenname: 'El Sol Brillante',
            address: '522 E 12th St',
            borough: 'M',
            lat: '40.7289',
            lon: '-73.9806',
            openhrssa: '11:00 AM - 3:00 PM',
            parksid: 'M301',
            nta: 'Lower East Side',
          },
        ]),
        {
          status: 200,
          headers: { 'x-soda2-truth-last-modified': 'Tue, 15 Dec 2026 10:00:00 GMT' },
        }
      );
    }
    return new Response(
      JSON.stringify([
        {
          prop_ids: 'M301',
          name: 'El Sol Brillante',
          website: 'https://elsolbrillante.org',
          url: 'https://www.nycgovparks.org/greenthumb/gardens/el-sol-brillante',
          description: '<p>Community garden in the East Village.</p>',
        },
      ]),
      { status: 200 }
    );
  }) as typeof fetch;

  try {
    const result = await fetchGreenThumbGardens();
    assert.strictEqual(result.count, 1);
    assert.strictEqual(result.lastModifiedHeader, 'Tue, 15 Dec 2026 10:00:00 GMT');

    const evt = result.events[0];
    assert.strictEqual(evt.id, 'opendata-gt-M301');
    assert.strictEqual(evt.borough, 'Manhattan');
    assert.strictEqual(evt.dataSourceId, 'greenthumb-opendata');
    assert.strictEqual(evt.signUpUrl, 'https://elsolbrillante.org');
    assert.strictEqual(
      evt.parkUrl,
      'https://www.nycgovparks.org/greenthumb/gardens/el-sol-brillante'
    );
    assert.strictEqual(evt.durationMinutes, 240);
    assert.ok(evt.transitEstimates.union_sq, 'computes transit estimates');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
