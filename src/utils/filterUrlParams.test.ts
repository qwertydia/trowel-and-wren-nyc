/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert';
import {
  DEFAULT_FILTERS,
  buildUrlWithFilters,
  parseFiltersFromSearch,
} from './filterUrlParams.ts';

test('parseFiltersFromSearch returns defaults when no filter query params exist', () => {
  const res = parseFiltersFromSearch('?page=map&event=nycparks-1');
  assert.strictEqual(res.hasExplicitFilters, false);
  assert.deepStrictEqual(res.filters, DEFAULT_FILTERS);
});

test('buildUrlWithFilters and parseFiltersFromSearch round-trip all filter options while preserving route params', () => {
  const custom = {
    ...DEFAULT_FILTERS,
    searchQuery: 'bird walk',
    activityTypes: ['Birding & Wildlife', 'Nature Walks'] as typeof DEFAULT_FILTERS.activityTypes,
    locationTypes: ['Public Park'] as typeof DEFAULT_FILTERS.locationTypes,
    recurrence: 'Weekly' as const,
    registrationTypes: ['Free RSVP Required'] as typeof DEFAULT_FILTERS.registrationTypes,
    selectedOrg: 'NYC Bird Alliance',
    transitHubId: 'grand_central',
    maxTransitMinutes: 45,
    daysOfWeek: ['Saturday', 'Sunday'] as typeof DEFAULT_FILTERS.daysOfWeek,
    startHour: 8,
    endHour: 13,
    allHours: false,
    nonprofitOnly: true,
    dataSourceFilter: 'nyc-bird-alliance',
    kidFilter: 'best_for_kids' as const,
    virtualFilter: 'in_person_only' as const,
    durationFilter: 'micro' as const,
    volunteerFilter: 'volunteer_only' as const,
  };

  const url = buildUrlWithFilters(
    'https://trowelandwren.nyc/?page=by-date&tab=grid&event=abc#',
    custom
  );
  const parsedUrl = new URL(url);
  assert.strictEqual(parsedUrl.searchParams.get('page'), 'by-date');
  assert.strictEqual(parsedUrl.searchParams.get('tab'), 'grid');
  assert.strictEqual(parsedUrl.searchParams.get('event'), 'abc');

  const parsed = parseFiltersFromSearch(parsedUrl.search);
  assert.strictEqual(parsed.hasExplicitFilters, true);
  assert.deepStrictEqual(parsed.filters, custom);
});

test('parseFiltersFromSearch ignores invalid values and buildUrlWithFilters keeps default URL clean', () => {
  const parsed = parseFiltersFromSearch(
    '?q=compost&activity=Bogus,Nature+Walks&hub=nonexistent&hours=20-5&kids=invalid&maxMins=-10'
  );
  assert.strictEqual(parsed.hasExplicitFilters, true);
  assert.strictEqual(parsed.filters.searchQuery, 'compost');
  assert.deepStrictEqual(parsed.filters.activityTypes, ['Nature Walks']);
  assert.strictEqual(parsed.filters.transitHubId, 'union_sq');
  assert.strictEqual(parsed.filters.allHours, true);
  assert.strictEqual(parsed.filters.kidFilter, 'default');
  assert.strictEqual(parsed.filters.maxTransitMinutes, 0);

  const cleanUrl = buildUrlWithFilters(
    'https://trowelandwren.nyc/?q=compost&page=map',
    DEFAULT_FILTERS
  );
  assert.strictEqual(cleanUrl, 'https://trowelandwren.nyc/?page=map');
});
