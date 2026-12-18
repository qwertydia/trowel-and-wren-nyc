/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert';
import {
  parseBoroughCode,
  cleanFeedDescription,
  computeDurationFromHoursString,
  classifyParkActivityType,
  classifyIsVolunteer,
  classifyRecurrence,
  inferBoroughFromCoords,
  parseCoordinatePair,
  parseEventTimeRange,
} from './geocoding';

test('parseBoroughCode correctly identifies boroughs', () => {
  assert.strictEqual(parseBoroughCode('M'), 'Manhattan');
  assert.strictEqual(parseBoroughCode('Manhattan'), 'Manhattan');
  assert.strictEqual(parseBoroughCode('B'), 'Brooklyn');
  assert.strictEqual(parseBoroughCode('KINGS'), 'Brooklyn');
  assert.strictEqual(parseBoroughCode('Q'), 'Queens');
  assert.strictEqual(parseBoroughCode('X'), 'Bronx');
  assert.strictEqual(parseBoroughCode('R'), 'Staten Island');
  assert.strictEqual(parseBoroughCode('unknown'), 'Manhattan');
});

test('cleanFeedDescription strips HTML tags and decodes entities', () => {
  const html = '<p>Join us for a <b>nature walk</b> &amp; birding!</p><br/>';
  const cleaned = cleanFeedDescription(html);
  assert.strictEqual(cleaned, 'Join us for a nature walk & birding!');
});

test('computeDurationFromHoursString parses hours correctly', () => {
  assert.strictEqual(computeDurationFromHoursString('10:00 AM – 12:30 PM'), 150);
  assert.strictEqual(computeDurationFromHoursString('9:00 AM - 11:00 AM'), 120);
  assert.strictEqual(computeDurationFromHoursString('invalid'), undefined);
});

test('classifyParkActivityType categorizes correctly', () => {
  assert.strictEqual(classifyParkActivityType('Weekend Volunteer Clean-up', 'volunteer'), 'Park Care & Cleanups');
  assert.strictEqual(classifyParkActivityType("It's My Park at GREENSTREET", 'volunteer'), 'Park Care & Cleanups');
  assert.strictEqual(classifyParkActivityType('Horticulture Helpers at Forest Park', 'volunteer'), 'Park Care & Cleanups');
  assert.strictEqual(classifyParkActivityType('Tree pruning and mulch', 'forestry'), 'Tree Care & Forestry');
  assert.strictEqual(classifyParkActivityType('Bird watching walk', 'nature'), 'Birding & Wildlife');
  assert.strictEqual(classifyParkActivityType('Seal Exploration at Pelham Bay Park', 'Nature | Urban Park Rangers'), 'Birding & Wildlife');
  assert.strictEqual(classifyParkActivityType('Discovery Hike: Winter Wildlife at Kissena Park', 'Nature'), 'Birding & Wildlife');
  assert.strictEqual(classifyParkActivityType('Garden & Conservatory Highlights Walk at Wave Hill', 'Nature'), 'Nature Walks');
  assert.strictEqual(classifyParkActivityType('Winter Solstice Garden Walk at Wave Hill', 'Nature'), 'Nature Walks');
  assert.strictEqual(classifyParkActivityType('Van Cortlandt Nature Group Walk', 'Walk'), 'Nature Walks');
  assert.strictEqual(classifyParkActivityType('Summer on the Hudson: Forest Bathing at Riverside Park', 'Nature'), 'Nature Walks');
  assert.strictEqual(classifyParkActivityType('Community Garden Planting & Open Hours', 'garden'), 'Garden Open Hours & Harvest');
  assert.strictEqual(classifyParkActivityType('Salt Marsh & Oyster Reef Survey', 'Waterfront | Nature'), 'Coastal & Wetland Restoration');
  assert.strictEqual(classifyParkActivityType('Estuary Ecology Kayak Paddle', 'Waterfront'), 'Coastal & Wetland Restoration');
  assert.notStrictEqual(classifyParkActivityType('Historic Harbor Tour', 'History | Tours | Waterfront'), 'Coastal & Wetland Restoration');
});

test('classifyIsVolunteer identifies volunteer shifts separately from activity type', () => {
  assert.strictEqual(classifyIsVolunteer('127th Annual Christmas Bird Count', 'Volunteer Events'), true);
  assert.strictEqual(classifyIsVolunteer('Floodplain Forest Fridays: Volunteer Tree Planting', 'Nature'), true);
  assert.strictEqual(classifyIsVolunteer('Weekend Farm Shift', '', '', 'harlem-grown'), true);
  assert.strictEqual(classifyIsVolunteer('Birding Walk at Prospect Park', 'Bird Outings', 'Join a guided walk.'), false);
  assert.strictEqual(classifyIsVolunteer('Reflections of a Collision Monitor', 'Lectures', 'NYC Bird Alliance Lecture Series with Project Safe Flight Volunteers help study collisions.'), false);
  assert.strictEqual(classifyIsVolunteer('Garden', '', 'Managed by a dedicated group of volunteers.', 'greenthumb-opendata'), false);
  assert.strictEqual(classifyIsVolunteer('Garden', '', 'We have volunteer day every Saturday from 10 am to 4 pm.', 'greenthumb-opendata'), true);
});

test('classifyRecurrence infers Weekly, Monthly, Bi-weekly, and One-time series accurately', () => {
  assert.strictEqual(
    classifyRecurrence('Trail Work Thursdays: Volunteer Trail Care at Van Cortlandt Park'),
    'Weekly'
  );
  assert.strictEqual(
    classifyRecurrence('Trail Work Thursday Volunteer Stewardship at Van Cortlandt Park'),
    'Weekly'
  );
  assert.strictEqual(
    classifyRecurrence('Restoration Fridays at Highland Park'),
    'Weekly'
  );
  assert.strictEqual(
    classifyRecurrence('Floodplain Forest Fridays: Volunteer Tree Planting at Van Cortlandt Park'),
    'Weekly'
  );
  assert.strictEqual(
    classifyRecurrence('Thursday Morning Mushroom Growing at Harlem Grown'),
    'Weekly'
  );
  assert.strictEqual(
    classifyRecurrence('Friday Hydroponics'),
    'Weekly'
  );
  assert.strictEqual(
    classifyRecurrence(
      "Winter Composting with Big Reuse at Randall's Island Park",
      'Gardening',
      "Compost with Big Reuse at Randall's Island Urban Farm, weekly on Saturdays!"
    ),
    'Weekly'
  );
  assert.strictEqual(
    classifyRecurrence(
      '127th Street Weekday Farm Stand Early Bird',
      '',
      'Offers fresh produce on a weekly basis every Wednesday at our 127th Street location.'
    ),
    'Weekly'
  );
  assert.strictEqual(
    classifyRecurrence('Third Thursday Clean Ups at Washington Square Park'),
    'Monthly'
  );
  assert.strictEqual(
    classifyRecurrence('First Saturday Bird Walk at Prospect Park'),
    'Monthly'
  );
  assert.strictEqual(
    classifyRecurrence('Bi-weekly Forest Restoration at Inwood Hill Park'),
    'Bi-weekly'
  );
  assert.strictEqual(
    classifyRecurrence('Good Friday Nature Hike at Pelham Bay Park'),
    'One-time'
  );
  assert.strictEqual(
    classifyRecurrence('127th Annual Christmas Bird Count', 'Birding', 'Held every year across NYC.'),
    'One-time'
  );
  assert.strictEqual(
    classifyRecurrence('First Day Hike at Hunter’s Point South Park'),
    'One-time'
  );
});

test('inferBoroughFromCoords estimates borough correctly', () => {
  assert.strictEqual(inferBoroughFromCoords(40.7829, -73.9654), 'Manhattan');
  assert.strictEqual(inferBoroughFromCoords(40.66, -73.969), 'Brooklyn');
  assert.strictEqual(inferBoroughFromCoords(40.84, -73.86), 'Bronx');
  assert.strictEqual(inferBoroughFromCoords(40.60, -74.12), 'Staten Island');
});

test('parseCoordinatePair parses comma-separated lat/lng strings', () => {
  assert.deepStrictEqual(parseCoordinatePair('40.7829, -73.9654'), { lat: 40.7829, lng: -73.9654 });
  assert.deepStrictEqual(parseCoordinatePair('  40.6602 , -73.9690  '), { lat: 40.6602, lng: -73.969 });
  assert.strictEqual(parseCoordinatePair(''), null);
  assert.strictEqual(parseCoordinatePair(null), null);
  assert.strictEqual(parseCoordinatePair('invalid,coords'), null);
});

test('parseEventTimeRange extracts date, time range, and duration in minutes', () => {
  const result = parseEventTimeRange('2026-12-20T10:00:00.000', '2026-12-20T12:00:00.000');
  assert.strictEqual(result.startDate, '2026-12-20');
  assert.strictEqual(result.durationMinutes, 120);
  assert.ok(result.timeString.includes('10:00'));
  assert.ok(result.timeString.includes('12:00'));

  const singleResult = parseEventTimeRange('2026-12-20T10:00:00.000');
  assert.strictEqual(singleResult.startDate, '2026-12-20');
  assert.strictEqual(singleResult.durationMinutes, undefined);
  assert.ok(singleResult.timeString.includes('10:00'));
});
