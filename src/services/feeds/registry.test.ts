/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert';
import { INITIAL_DATA_SOURCES } from './registry.ts';

test('INITIAL_DATA_SOURCES registers NYC OpenData feeds', () => {
  const gt = INITIAL_DATA_SOURCES['greenthumb-opendata'];
  const pub = INITIAL_DATA_SOURCES['nycparks-opendata'];
  const perm = INITIAL_DATA_SOURCES['nycparks-permits-opendata'];

  assert.strictEqual(gt?.datasetId, 'p78i-pat6');
  assert.strictEqual(pub?.datasetId, 'w3wp-dpdi');
  assert.strictEqual(perm?.datasetId, 'tvpp-9vvx');
});

test('INITIAL_DATA_SOURCES registers Harlem Grown VolunteerHub metadata', () => {
  const hg = INITIAL_DATA_SOURCES['harlem-grown'];
  assert.ok(hg, 'harlem-grown source metadata exists');
  assert.strictEqual(hg.id, 'harlem-grown');
  assert.strictEqual(hg.type, 'live_api');
  assert.strictEqual(hg.portalUrl, 'https://harlemgrown.volunteerhub.com/vv2/#_');
  assert.ok(hg.endpointUrl?.includes('harlemgrown.volunteerhub.com/internalapi'));
  assert.ok(!hg.portalUrl.includes('volunteer-faq'));
});

test('INITIAL_DATA_SOURCES registers Van Cortlandt Park Alliance metadata', () => {
  const vcpa = INITIAL_DATA_SOURCES['van-cortlandt-alliance'];
  assert.ok(vcpa, 'van-cortlandt-alliance source metadata exists');
  assert.strictEqual(vcpa.id, 'van-cortlandt-alliance');
  assert.strictEqual(vcpa.type, 'live_api');
  assert.strictEqual(vcpa.portalUrl, 'https://vancortlandt.org/calendar-of-events/');
  assert.strictEqual(vcpa.endpointUrl, 'https://vancortlandt.org/wp-json/tribe/events/v1/events');
});
