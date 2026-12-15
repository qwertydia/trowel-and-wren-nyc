/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert';
import { filterEvents } from './useFilteredEvents';
import { NatureEvent, FilterState } from '../types/natureEvents';

const mockEvents: NatureEvent[] = [
  {
    id: 'evt-1',
    title: 'Composting Workshop at Liz Christy Garden',
    orgName: 'Liz Christy Community Garden',
    orgWebsite: 'https://lizchristygarden.us',
    isNonprofit: true,
    nonprofitType: '501(c)(3) Nonprofit',
    borough: 'Manhattan',
    neighborhood: 'Lower East Side',
    venueName: 'Liz Christy Community Garden',
    address: 'Bowery & Houston St, Manhattan, NY',
    coordinates: { lat: 40.725, lng: -73.991 },
    locationType: 'Community Garden',
    activityType: 'Workshops & Education',
    recurrence: 'Weekly',
    scheduleDetails: 'Every Saturday, 10:00 AM - 12:00 PM',
    nextDate: '2026-12-19',
    timeString: '10:00 AM - 12:00 PM',
    registrationType: 'Drop-in (No RSVP)',
    signUpUrl: 'https://lizchristygarden.us',
    description: 'Learn urban composting basics.',
    shortSummary: 'Learn urban composting basics.',
    nearestSubway: '2nd Ave (F line)',
    transitEstimates: {},
    dataSourceId: 'greenthumb-opendata',
  },
  {
    id: 'evt-2',
    title: 'Birding Walk at Prospect Park',
    orgName: 'NYC Parks & Recreation',
    orgWebsite: 'https://www.nycgovparks.org',
    isNonprofit: false,
    nonprofitType: 'NYC Municipal Agency',
    borough: 'Brooklyn',
    neighborhood: 'Prospect Park',
    venueName: 'Prospect Park Audubon Center',
    address: 'Prospect Park, Brooklyn, NY',
    coordinates: { lat: 40.66, lng: -73.969 },
    locationType: 'Wildlife Sanctuary & Nature Center',
    activityType: 'Nature Walks & Birding',
    recurrence: 'One-time',
    scheduleDetails: '2026-12-20, 9:00 AM - 11:00 AM',
    nextDate: '2026-12-20',
    timeString: '9:00 AM - 11:00 AM',
    registrationType: 'Free RSVP Required',
    signUpUrl: 'https://www.nycgovparks.org',
    description: 'Winter bird watching with Park Rangers.',
    shortSummary: 'Winter bird watching with Park Rangers.',
    nearestSubway: 'Grand Army Plaza (2/3 lines)',
    transitEstimates: {},
    dataSourceId: 'nycparks-opendata',
  },
];

const defaultFilters: FilterState = {
  searchQuery: '',
  activityTypes: [],
  locationTypes: [],
  recurrence: 'All',
  registrationTypes: [],
  selectedOrg: '',
  transitHubId: 'union_sq',
  maxTransitMinutes: 0,
  daysOfWeek: [],
  startHour: 0,
  endHour: 24,
  allHours: true,
  nonprofitOnly: false,
  dataSourceFilter: 'all',
};

test('filterEvents returns all events with default filters', () => {
  const result = filterEvents(mockEvents, defaultFilters);
  assert.strictEqual(result.length, 2);
});

test('filterEvents filters correctly by search query', () => {
  const filters: FilterState = { ...defaultFilters, searchQuery: 'compost' };
  const result = filterEvents(mockEvents, filters);
  assert.strictEqual(result.length, 1);
  assert.strictEqual(result[0].id, 'evt-1');
});

test('filterEvents filters correctly by activity type', () => {
  const filters: FilterState = { ...defaultFilters, activityTypes: ['Nature Walks & Birding'] };
  const result = filterEvents(mockEvents, filters);
  assert.strictEqual(result.length, 1);
  assert.strictEqual(result[0].id, 'evt-2');
});

test('filterEvents filters correctly by nonprofitOnly flag', () => {
  const filters: FilterState = { ...defaultFilters, nonprofitOnly: true };
  const result = filterEvents(mockEvents, filters);
  assert.strictEqual(result.length, 1);
  assert.strictEqual(result[0].id, 'evt-1');
  assert.strictEqual(result[0].isNonprofit, true);
});

test('filterEvents filters correctly by dataSourceFilter', () => {
  const filters: FilterState = { ...defaultFilters, dataSourceFilter: 'nycparks-opendata' };
  const result = filterEvents(mockEvents, filters);
  assert.strictEqual(result.length, 1);
  assert.strictEqual(result[0].id, 'evt-2');
  assert.strictEqual(result[0].dataSourceId, 'nycparks-opendata');

  const hgEvent: NatureEvent = {
    ...mockEvents[0],
    id: 'hg-1',
    orgName: 'Harlem Grown',
    dataSourceId: 'harlem-grown',
  };
  const hgResult = filterEvents([...mockEvents, hgEvent], {
    ...defaultFilters,
    dataSourceFilter: 'harlem-grown',
  });
  assert.strictEqual(hgResult.length, 1);
  assert.strictEqual(hgResult[0].id, 'hg-1');
});
