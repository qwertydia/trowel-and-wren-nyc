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
  deduplicatePermittedAgainstPublic,
  createEventContentKey,
} from './deduplication';
import { NatureEvent } from '../types/natureEvents';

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
    {
      id: 'pub-1',
      title: 'Compost Workshop',
      orgName: 'NYC Parks',
      orgWebsite: 'https://nyc.gov',
      borough: 'Manhattan',
      neighborhood: 'Lower East Side',
      venueName: 'Tompkins Square Park',
      address: 'Avenue A, Manhattan, NY',
      coordinates: { lat: 40.726, lng: -73.982 },
      locationType: 'Public Park',
      activityType: 'Workshops & Education',
      recurrence: 'One-time',
      scheduleDetails: '2026-12-20, 10:00 AM',
      nextDate: '2026-12-20',
      timeString: '10:00 AM',
      registrationType: 'Drop-in (No RSVP)',
      signUpUrl: 'https://nyc.gov',
      description: 'Learn composting.',
      shortSummary: 'Learn composting.',
      nearestSubway: '1st Ave',
      transitEstimates: {},
      dataSourceId: 'nycparks-opendata',
    },
  ];

  const permitEvents: NatureEvent[] = [
    {
      id: 'perm-1',
      title: 'Compost Workshop',
      orgName: 'NYC Parks',
      orgWebsite: 'https://nyc.gov',
      borough: 'Manhattan',
      neighborhood: 'Lower East Side',
      venueName: 'Tompkins Square Park',
      address: 'Avenue A, Manhattan, NY',
      coordinates: { lat: 40.726, lng: -73.982 },
      locationType: 'Public Park',
      activityType: 'Workshops & Education',
      recurrence: 'One-time',
      scheduleDetails: '2026-12-20, 10:00 AM',
      nextDate: '2026-12-20',
      timeString: '10:00 AM',
      registrationType: 'Drop-in (No RSVP)',
      signUpUrl: 'https://nyc.gov',
      description: 'Learn composting.',
      shortSummary: 'Learn composting.',
      nearestSubway: '1st Ave',
      transitEstimates: {},
      dataSourceId: 'nycparks-permits-opendata',
    },
    {
      id: 'perm-2',
      title: 'Unique Unique Unique Hike',
      orgName: 'NYC Parks',
      orgWebsite: 'https://nyc.gov',
      borough: 'Bronx',
      neighborhood: 'Van Cortlandt',
      venueName: 'Van Cortlandt Park',
      address: 'Van Cortlandt, Bronx, NY',
      coordinates: { lat: 40.89, lng: -73.88 },
      locationType: 'Public Park',
      activityType: 'Nature Walks & Birding',
      recurrence: 'One-time',
      scheduleDetails: '2026-12-21, 1:00 PM',
      nextDate: '2026-12-21',
      timeString: '1:00 PM',
      registrationType: 'Drop-in (No RSVP)',
      signUpUrl: 'https://nyc.gov',
      description: 'Unique hike.',
      shortSummary: 'Unique hike.',
      nearestSubway: '242 St',
      transitEstimates: {},
      dataSourceId: 'nycparks-permits-opendata',
    },
  ];

  const deduped = deduplicatePermittedAgainstPublic(publicEvents, permitEvents);
  assert.strictEqual(deduped.length, 1);
  assert.strictEqual(deduped[0].id, 'perm-2');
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
