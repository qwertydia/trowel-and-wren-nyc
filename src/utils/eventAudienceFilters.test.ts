/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert';
import { isBestForKids, isKidFocusedEvent, isVolunteerEvent } from './eventAudienceFilters';
import type { NatureEvent } from '../types/natureEvents';

const baseEvent: NatureEvent = {
  id: 'evt-test',
  title: 'Urban Ecology Lecture',
  orgName: 'NYC Nature',
  orgWebsite: 'https://example.com',
  borough: 'Manhattan',
  neighborhood: 'Lower East Side',
  venueName: 'Community Center',
  address: '123 Main St, New York, NY',
  coordinates: { lat: 40.7, lng: -74.0 },
  locationType: 'Public Park',
  activityType: 'Workshops & Education',
  recurrence: 'One-time',
  scheduleDetails: 'Saturday, 10am',
  nextDate: '2026-12-20',
  timeString: '10:00 AM',
  registrationType: 'Drop-in (No RSVP)',
  signUpUrl: 'https://example.com',
  description: 'A deep dive into soil microbiology for research scientists.',
  shortSummary: 'Soil microbiology lecture.',
  nearestSubway: 'Spring St',
  transitEstimates: {},
};

test('isBestForKids returns true for Family & Youth Nature activity type', () => {
  const evt: NatureEvent = {
    ...baseEvent,
    activityType: 'Family & Youth Nature',
  };
  assert.strictEqual(isBestForKids(evt), true);
});

test('isBestForKids returns true when title or description mentions kids, children, or families', () => {
  const kidEvent: NatureEvent = {
    ...baseEvent,
    title: 'Kids Week: Fire Making and Campfire Stories',
  };
  assert.strictEqual(isBestForKids(kidEvent), true);

  const familyEvent: NatureEvent = {
    ...baseEvent,
    title: 'Winter Bird Walk',
    description: 'A fun bird count for families and children of all ages.',
  };
  assert.strictEqual(isBestForKids(familyEvent), true);
});

test('isBestForKids returns false for adult-only events even if other words match', () => {
  const adultEvent: NatureEvent = {
    ...baseEvent,
    title: 'Adults Only Wine & Composting Night',
    description: 'Strictly 21+ evening social.',
  };
  assert.strictEqual(isBestForKids(adultEvent), false);
});

test('isBestForKids returns false for general events with no youth or family mentions', () => {
  assert.strictEqual(isBestForKids(baseEvent), false);
});

test('isKidFocusedEvent identifies kid-specific events while keeping general family-friendly walks and community gardens', () => {
  const kidsWeekEvent: NatureEvent = {
    ...baseEvent,
    title: 'Kids Week: Animal Tracking at Inwood Hill Park',
    activityType: 'Family & Youth Nature',
  };
  assert.strictEqual(isKidFocusedEvent(kidsWeekEvent), true);

  const totTimeEvent: NatureEvent = {
    ...baseEvent,
    title: 'Ranger Tot Time at Inwood Hill Park',
    description: 'Toddlers and preschoolers explore the park.',
  };
  assert.strictEqual(isKidFocusedEvent(totTimeEvent), true);

  const familyFriendlyWalk: NatureEvent = {
    ...baseEvent,
    title: 'Winter Solstice Tree Walk',
    description: 'Easy-paced and family-friendly street tree identification walk.',
    activityType: 'Tree Care & Forestry',
  };
  assert.strictEqual(isBestForKids(familyFriendlyWalk), true);
  assert.strictEqual(isKidFocusedEvent(familyFriendlyWalk), false);

  const greenThumbGarden: NatureEvent = {
    ...baseEvent,
    title: "Children's Magical Garden Community Garden Open Hours & Stewardship",
    description: 'Open garden hours for children, families, and community.',
    dataSourceId: 'greenthumb-opendata',
    activityType: 'Garden Open Hours & Harvest',
  };
  assert.strictEqual(isKidFocusedEvent(greenThumbGarden), false);
});

test('isVolunteerEvent reads the ingested isVolunteer boolean flag directly', () => {
  assert.strictEqual(
    isVolunteerEvent({ ...baseEvent, isVolunteer: true, title: 'Guided Walk' }),
    true
  );
  assert.strictEqual(
    isVolunteerEvent({ ...baseEvent, isVolunteer: false, title: 'Volunteer Day' }),
    false
  );
  assert.strictEqual(
    isVolunteerEvent({ ...baseEvent, title: "It's My Park at Tompkins Square Park" }),
    false
  );
});
