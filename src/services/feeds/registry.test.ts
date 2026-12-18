/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert';
import { INITIAL_DATA_SOURCES } from './registry.ts';
import {
  FEED_RUNNERS,
  NONPROFIT_PARTNER_EVENT_SOURCE_IDS,
  partitionFeedRunnerWaves,
} from './feedRunners.ts';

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

test('INITIAL_DATA_SOURCES registers Lower East Side Ecology Center metadata', () => {
  const les = INITIAL_DATA_SOURCES['les-ecology-center'];
  assert.ok(les, 'les-ecology-center source metadata exists');
  assert.strictEqual(les.id, 'les-ecology-center');
  assert.strictEqual(les.type, 'live_api');
  assert.strictEqual(
    les.portalUrl,
    'https://www.lesecologycenter.org/calendar/category/public-events-e-waste/'
  );
  assert.strictEqual(
    les.endpointUrl,
    'https://www.lesecologycenter.org/wp-json/tribe/events/v1/events?categories=public-events-e-waste'
  );
});

test('INITIAL_DATA_SOURCES registers Central Park Conservancy Winter Birding metadata', () => {
  const cpc = INITIAL_DATA_SOURCES['central-park-winter-birding'];
  assert.ok(cpc, 'central-park-winter-birding source metadata exists');
  assert.strictEqual(cpc.id, 'central-park-winter-birding');
  assert.strictEqual(cpc.type, 'live_api');
  assert.strictEqual(cpc.portalUrl, 'https://www.centralparknyc.org/activities/tours/winter-birding');
  assert.strictEqual(
    cpc.endpointUrl,
    'https://www.centralparknyc.org/eventInstances.json?eventId=2172567'
  );
});

test('FEED_RUNNERS covers every source defined in INITIAL_DATA_SOURCES', () => {
  const metadataIds = Object.keys(INITIAL_DATA_SOURCES).sort();
  const runnerIds = FEED_RUNNERS.map((r) => r.id).sort();
  assert.deepStrictEqual(runnerIds, metadataIds);
});

test('partitionFeedRunnerWaves prioritizes nonprofit partners ahead of NYC Parks Public and Permitted feeds', () => {
  const waves = partitionFeedRunnerWaves(FEED_RUNNERS);
  assert.strictEqual(waves.length, 3);
  const wave1Ids = waves[0].map((r) => r.id);
  for (const nonprofitId of NONPROFIT_PARTNER_EVENT_SOURCE_IDS) {
    assert.ok(wave1Ids.includes(nonprofitId), `${nonprofitId} runs in wave 1`);
  }
  assert.deepStrictEqual(
    waves[1].map((r) => r.id),
    ['nycparks-opendata']
  );
  assert.deepStrictEqual(
    waves[2].map((r) => r.id),
    ['nycparks-permits-opendata']
  );
});

test('INITIAL_DATA_SOURCES registers NYC Bird Alliance metadata', () => {
  const nycba = INITIAL_DATA_SOURCES['nyc-bird-alliance'];
  assert.ok(nycba, 'nyc-bird-alliance source metadata exists');
  assert.strictEqual(nycba.id, 'nyc-bird-alliance');
  assert.strictEqual(nycba.type, 'live_api');
  assert.strictEqual(
    nycba.portalUrl,
    'https://nycbirdalliance.org/events-birding/programs-and-events'
  );
  assert.strictEqual(
    nycba.endpointUrl,
    'https://neon-calendar-widget.vercel.app/api/events?pageSize=200'
  );
});
