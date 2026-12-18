/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert';
import { KNOWN_GARDENS } from './knownGardens';
import { KNOWN_PARK_COORDS, KNOWN_PARKS } from './knownParks';
import { resolveGardenVolunteerLinks, resolveParksEventSpecificUrl } from '../services/api';
import { resolveParkCoordinates } from '../services/geocoding';

test('KNOWN_GARDENS contains valid URLs for established community gardens', () => {
  assert.ok(Object.keys(KNOWN_GARDENS).length > 0);
  for (const [key, garden] of Object.entries(KNOWN_GARDENS)) {
    assert.ok(key.length > 0, `Garden key is not empty: ${key}`);
    assert.ok(
      garden.volunteerUrl.startsWith('https://'),
      `Garden ${key} volunteerUrl starts with https://`
    );
    assert.ok(
      garden.websiteUrl.startsWith('https://'),
      `Garden ${key} websiteUrl starts with https://`
    );
  }
});

test('resolveGardenVolunteerLinks resolves curated garden URLs from KNOWN_GARDENS', () => {
  const albert = resolveGardenVolunteerLinks("Albert's Garden", 'MGT004');
  assert.strictEqual(albert.volunteerUrl, 'https://albertsgarden.org');
  assert.strictEqual(albert.websiteUrl, 'https://albertsgarden.org');

  const lizChristy = resolveGardenVolunteerLinks('Liz Christy Bowery-Houston Garden', '');
  assert.strictEqual(
    lizChristy.volunteerUrl,
    'https://www.nycgovparks.org/opportunities/volunteer/group/liz-christy-garden'
  );
  assert.strictEqual(
    lizChristy.websiteUrl,
    'https://www.nycgovparks.org/opportunities/volunteer/group/liz-christy-garden'
  );

  // Fallback for unlisted garden
  const generic = resolveGardenVolunteerLinks('Unknown Garden', 'UNKNOWN999');
  assert.strictEqual(generic.volunteerUrl, 'https://www.nycgovparks.org/greenthumb/community-gardens');
});

test('KNOWN_PARK_COORDS provides valid NYC geographic coordinates', () => {
  assert.ok(Object.keys(KNOWN_PARK_COORDS).length > 20);
  for (const [park, coords] of Object.entries(KNOWN_PARK_COORDS)) {
    assert.ok(
      coords.lat >= 40.5 && coords.lat <= 40.95,
      `Park ${park} latitude (${coords.lat}) is within NYC bounds`
    );
    assert.ok(
      coords.lng >= -74.3 && coords.lng <= -73.65,
      `Park ${park} longitude (${coords.lng}) is within NYC bounds`
    );
  }
});

test('resolveParkCoordinates uses KNOWN_PARK_COORDS fallback correctly', () => {
  const coords = resolveParkCoordinates('Prospect Park Picnic House', 'Brooklyn', new Map());
  assert.strictEqual(coords.lat, 40.6602);
  assert.strictEqual(coords.lng, -73.969);
});

test('KNOWN_PARKS contains valid NYC Parks URL slugs', () => {
  assert.ok(Object.keys(KNOWN_PARKS).length > 20);
  for (const [name, slug] of Object.entries(KNOWN_PARKS)) {
    assert.ok(name.length > 0, `Park name is not empty: ${name}`);
    assert.ok(slug.length > 0, `Park slug is not empty: ${slug}`);
    assert.ok(!slug.includes(' '), `Slug "${slug}" should not contain spaces`);
  }
});

test('resolveParksEventSpecificUrl resolves park directory URLs from KNOWN_PARKS', () => {
  const centralParkUrl = resolveParksEventSpecificUrl('Birding Walk', 'Central Park');
  assert.strictEqual(centralParkUrl, 'https://www.nycgovparks.org/parks/central-park/events');

  const prospectParkUrl = resolveParksEventSpecificUrl('Tree Tour', 'Prospect Park Audubon Center');
  assert.strictEqual(prospectParkUrl, 'https://www.nycgovparks.org/parks/prospect-park/events');

  // Date-based URL format takes priority when valid ISO date is passed
  const dateUrl = resolveParksEventSpecificUrl('Nature Walk', 'Central Park', '2026-12-25');
  assert.strictEqual(dateUrl, 'https://www.nycgovparks.org/events/2026/12/25');
});
