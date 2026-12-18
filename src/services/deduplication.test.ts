/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert';
import {
  stripLeadingDatePrefix,
  extractTopicStems,
  areSameParksSession,
  deduplicateEventsAgainstPreferred,
  deduplicatePermittedAgainstPublic,
  createEventContentKey,
} from './deduplication.ts';
import type { NatureEvent } from '../types/natureEvents.ts';

function makeEvent(overrides: Partial<NatureEvent>): NatureEvent {
  return {
    id: 'evt-1',
    title: 'Sample Event',
    orgName: 'NYC Parks',
    orgWebsite: 'https://nyc.gov',
    borough: 'Bronx',
    neighborhood: 'Van Cortlandt',
    venueName: 'Van Cortlandt Park',
    address: 'Van Cortlandt Park, Bronx, NY',
    coordinates: { lat: 40.89, lng: -73.88 },
    locationType: 'Public Park',
    activityType: 'Nature Walks',
    recurrence: 'One-time',
    scheduleDetails: '2027-01-01, 6:30 AM',
    nextDate: '2027-01-01',
    timeString: '6:30 AM',
    registrationType: 'Drop-in (No RSVP)',
    signUpUrl: 'https://nyc.gov',
    description: 'Sample description.',
    shortSummary: 'Sample description.',
    nearestSubway: '242 St',
    transitEstimates: {},
    dataSourceId: 'nycparks-opendata',
    ...overrides,
  };
}

test('stripLeadingDatePrefix removes date prefixes', () => {
  assert.strictEqual(stripLeadingDatePrefix('2026.10.12 Bird Walk at Central Park'), 'bird walk at central park');
  assert.strictEqual(stripLeadingDatePrefix('10.12 Garden Cleanup'), 'garden cleanup');
  assert.strictEqual(stripLeadingDatePrefix('Regular Title'), 'regular title');
});

test('extractTopicStems extracts meaningful topic stems', () => {
  const stems = extractTopicStems('Bird Watching and Eco Tour');
  assert.ok(stems.includes('bird'));
  assert.ok(stems.includes('watc'));
  assert.ok(!stems.includes('the'));
});

test('areSameParksSession identifies matching sessions', () => {
  const eventA = {
    title: 'Birding Tour in Central Park',
    nextDate: '2026-12-20',
    timeString: '9:00 AM – 11:00 AM',
    venueName: 'Central Park',
  };
  const eventB = {
    title: 'Birding Tour in Central Park',
    nextDate: '2026-12-20',
    timeString: '9:00 AM – 11:00 AM',
    venueName: 'Central Park',
  };
  assert.strictEqual(areSameParksSession(eventA, eventB), true);
});

test('deduplicatePermittedAgainstPublic filters duplicates correctly', () => {
  const publicEvents: NatureEvent[] = [
    makeEvent({
      id: 'pub-1',
      title: 'Compost Workshop',
      borough: 'Manhattan',
      neighborhood: 'Lower East Side',
      venueName: 'Tompkins Square Park',
      address: 'Avenue A, Manhattan, NY',
      coordinates: { lat: 40.726, lng: -73.982 },
      activityType: 'Workshops & Education',
      nextDate: '2026-12-20',
      timeString: '10:00 AM',
      scheduleDetails: '2026-12-20, 10:00 AM',
      dataSourceId: 'nycparks-opendata',
    }),
  ];

  const permitEvents: NatureEvent[] = [
    makeEvent({
      id: 'perm-1',
      title: 'Compost Workshop',
      borough: 'Manhattan',
      neighborhood: 'Lower East Side',
      venueName: 'Tompkins Square Park',
      address: 'Avenue A, Manhattan, NY',
      coordinates: { lat: 40.726, lng: -73.982 },
      activityType: 'Workshops & Education',
      nextDate: '2026-12-20',
      timeString: '10:00 AM',
      scheduleDetails: '2026-12-20, 10:00 AM',
      dataSourceId: 'nycparks-permits-opendata',
    }),
    makeEvent({
      id: 'perm-2',
      title: 'Unique Unique Unique Hike',
      nextDate: '2026-12-21',
      timeString: '1:00 PM',
      scheduleDetails: '2026-12-21, 1:00 PM',
      dataSourceId: 'nycparks-permits-opendata',
    }),
  ];

  const deduped = deduplicatePermittedAgainstPublic(publicEvents, permitEvents);
  assert.strictEqual(deduped.length, 1);
  assert.strictEqual(deduped[0].id, 'perm-2');
});

test('deduplicateEventsAgainstPreferred lets nonprofit partner events take precedence over NYC Parks feeds', () => {
  const nonprofitEvents: NatureEvent[] = [
    makeEvent({
      id: 'vcpa-23526',
      title: '4th Annual Hatsuhinode (初日の出)',
      orgName: 'Van Cortlandt Park Alliance',
      isNonprofit: true,
      nextDate: '2027-01-01',
      timeString: '6:30 AM – 9:00 AM',
      dataSourceId: 'van-cortlandt-alliance',
    }),
    makeEvent({
      id: 'vcpa-23510',
      title: 'Van Cortlandt Nature Group Walk',
      orgName: 'Van Cortlandt Park Alliance',
      isNonprofit: true,
      nextDate: '2027-01-01',
      timeString: '2:00 PM – 3:30 PM',
      dataSourceId: 'van-cortlandt-alliance',
    }),
  ];

  const nycParksPublic: NatureEvent[] = [
    makeEvent({
      id: 'nycparks-2330527',
      title: 'New Year’s Day Sunrise Hike & Meditation at Van Cortlandt Park',
      nextDate: '2027-01-01',
      timeString: '6:30 AM – 8:30 AM',
      dataSourceId: 'nycparks-opendata',
    }),
    makeEvent({
      id: 'nycparks-2310453',
      title: 'Birding: Winter Waterfowl at Van Cortlandt Park',
      nextDate: '2026-12-26',
      timeString: '1:00 PM – 2:00 PM',
      dataSourceId: 'nycparks-opendata',
    }),
  ];

  const dedupedPublic = deduplicateEventsAgainstPreferred(nonprofitEvents, nycParksPublic);
  assert.deepStrictEqual(
    dedupedPublic.map((e) => e.id),
    ['nycparks-2310453']
  );

  const nycParksPermits: NatureEvent[] = [
    makeEvent({
      id: 'opendata-park-994448',
      title: 'Van Cortlandt Nature Group Walks at Van Cortlandt Park',
      nextDate: '2027-01-01',
      timeString: '1:30 PM – 4:00 PM',
      dataSourceId: 'nycparks-permits-opendata',
    }),
    makeEvent({
      id: 'opendata-park-996118',
      title: 'Trail Work Thursday Volunteer Stewardship at Van Cortlandt Park',
      nextDate: '2027-01-07',
      timeString: '8:00 AM – 1:00 PM',
      dataSourceId: 'nycparks-permits-opendata',
    }),
  ];

  const dedupedPermits = deduplicateEventsAgainstPreferred(
    [...nonprofitEvents, ...dedupedPublic],
    nycParksPermits
  );
  assert.deepStrictEqual(
    dedupedPermits.map((e) => e.id),
    ['opendata-park-996118']
  );
});

test('createEventContentKey formats normalized pipe-delimited string', () => {
  const key = createEventContentKey({
    title: '  Spring Planting  ',
    nextDate: '2026-05-01',
    timeString: '10:00 AM - 1:00 PM',
    venueName: 'Liz Christy Garden',
    address: 'Bowery & Houston, Manhattan, NY',
  });
  assert.strictEqual(
    key,
    'spring planting|2026-05-01|10:00 am - 1:00 pm|liz christy garden|bowery & houston, manhattan, ny'
  );
});
