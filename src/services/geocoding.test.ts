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
  inferBoroughFromCoords,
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
  assert.strictEqual(classifyParkActivityType('Weekend Volunteer Clean-up', 'volunteer'), 'Volunteer Stewardship');
  assert.strictEqual(classifyParkActivityType('Tree pruning and mulch', 'forestry'), 'Tree Care & Forestry');
  assert.strictEqual(classifyParkActivityType('Bird watching walk', 'nature'), 'Nature Walks & Birding');
});

test('inferBoroughFromCoords estimates borough correctly', () => {
  assert.strictEqual(inferBoroughFromCoords(40.7829, -73.9654), 'Manhattan');
  assert.strictEqual(inferBoroughFromCoords(40.66, -73.969), 'Brooklyn');
  assert.strictEqual(inferBoroughFromCoords(40.84, -73.86), 'Bronx');
  assert.strictEqual(inferBoroughFromCoords(40.60, -74.12), 'Staten Island');
});
