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
    activityType: 'Birding & Wildlife',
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
  kidFilter: 'default',
  virtualFilter: 'all',
  durationFilter: 'all',
  volunteerFilter: 'all',
};

test('filterEvents returns all events when kidFilter is default', () => {
  const result = filterEvents(mockEvents, defaultFilters);
  assert.strictEqual(result.length, 2);
});

test('filterEvents filters correctly by kidFilter modes (default, best_for_kids, exclude_kids)', () => {
  const kidFocusedEvent: NatureEvent = {
    ...mockEvents[0],
    id: 'kid-1',
    title: 'Kids Week: Nature Puppet Show',
    activityType: 'Family & Youth Nature',
  };
  const familyFriendlyWalk: NatureEvent = {
    ...mockEvents[1],
    id: 'fam-1',
    title: 'Winter Bird Count',
    description: 'A family-friendly winter bird count open to all ages.',
  };
  const events = [...mockEvents, kidFocusedEvent, familyFriendlyWalk];

  // 1. Default shows all events
  const defaultResult = filterEvents(events, { ...defaultFilters, kidFilter: 'default' });
  assert.strictEqual(defaultResult.length, 4);

  // 2. Best for Kids & Families keeps kid-focused AND family-friendly events
  const bestForKidsResult = filterEvents(events, {
    ...defaultFilters,
    kidFilter: 'best_for_kids',
  });
  assert.strictEqual(bestForKidsResult.length, 2);
  assert.ok(bestForKidsResult.some((e) => e.id === 'kid-1'));
  assert.ok(bestForKidsResult.some((e) => e.id === 'fam-1'));

  // 3. Exclude Kid Events removes kid-focused events while keeping general & family-friendly events
  const excludeKidsResult = filterEvents(events, {
    ...defaultFilters,
    kidFilter: 'exclude_kids',
  });
  assert.strictEqual(excludeKidsResult.length, 3);
  assert.ok(!excludeKidsResult.some((e) => e.id === 'kid-1'));
  assert.ok(excludeKidsResult.some((e) => e.id === 'fam-1'));
});

test('filterEvents filters correctly by search query', () => {
  const filters: FilterState = { ...defaultFilters, searchQuery: 'compost' };
  const result = filterEvents(mockEvents, filters);
  assert.strictEqual(result.length, 1);
  assert.strictEqual(result[0].id, 'evt-1');
});

test('filterEvents filters correctly by activity type', () => {
  const filters: FilterState = { ...defaultFilters, activityTypes: ['Birding & Wildlife'] };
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

test('filterEvents filters correctly by virtualFilter modes (all, virtual_only, in_person_only)', () => {
  const virtualEvent: NatureEvent = {
    ...mockEvents[0],
    id: 'virt-1',
    title: 'Virtual Composting Seminar',
    isVirtual: true,
  };
  const events = [...mockEvents, virtualEvent];

  // 1. All
  const allRes = filterEvents(events, { ...defaultFilters, virtualFilter: 'all' });
  assert.strictEqual(allRes.length, 3);

  // 2. Virtual Only
  const virtRes = filterEvents(events, { ...defaultFilters, virtualFilter: 'virtual_only' });
  assert.strictEqual(virtRes.length, 1);
  assert.strictEqual(virtRes[0].id, 'virt-1');

  // 3. In-Person Only
  const inPersonRes = filterEvents(events, { ...defaultFilters, virtualFilter: 'in_person_only' });
  assert.strictEqual(inPersonRes.length, 2);
  assert.ok(!inPersonRes.some((e) => e.id === 'virt-1'));
});

test('filterEvents filters correctly by durationFilter (micro <=2h, medium 2-3h, half_day >=3h)', () => {
  const halfDayEvent: NatureEvent = {
    ...mockEvents[0],
    id: 'halfday-1',
    title: 'Park Stewardship Day',
    timeString: '10:00 AM - 2:00 PM', // 240 mins (4 hrs)
    durationMinutes: 240,
  };
  const mediumEvent: NatureEvent = {
    ...mockEvents[0],
    id: 'med-1',
    title: 'Community Tree Planting',
    timeString: '10:00 AM - 12:30 PM', // 150 mins (2.5 hrs)
    durationMinutes: 150,
  };
  // mockEvents[0] is 120 mins (micro)
  const events = [...mockEvents, halfDayEvent, mediumEvent];

  // 1. All
  const allRes = filterEvents(events, { ...defaultFilters, durationFilter: 'all' });
  assert.strictEqual(allRes.length, 4);

  // 2. Micro (<= 2 hrs)
  const microRes = filterEvents(events, { ...defaultFilters, durationFilter: 'micro' });
  assert.strictEqual(microRes.length, 2); // mockEvents[0] and mockEvents[1] (both 120m)
  assert.ok(microRes.some((e) => e.id === 'evt-1'));
  assert.ok(microRes.some((e) => e.id === 'evt-2'));

  // 3. Medium (2–3 hrs)
  const medRes = filterEvents(events, { ...defaultFilters, durationFilter: 'medium' });
  assert.strictEqual(medRes.length, 1);
  assert.strictEqual(medRes[0].id, 'med-1');

  // 4. Half-day (3+ hrs)
  const halfDayRes = filterEvents(events, { ...defaultFilters, durationFilter: 'half_day' });
  assert.strictEqual(halfDayRes.length, 1);
  assert.strictEqual(halfDayRes[0].id, 'halfday-1');
});

test('filterEvents filters correctly by volunteerFilter modes (all, volunteer_only, non_volunteer_only)', () => {
  const volunteerBirdCount: NatureEvent = {
    ...mockEvents[1],
    id: 'vol-bird-1',
    title: '127th Annual Christmas Bird Count',
    activityType: 'Birding & Wildlife',
    isVolunteer: true,
  };
  const volunteerTreePlanting: NatureEvent = {
    ...mockEvents[1],
    id: 'vol-tree-1',
    title: 'Floodplain Forest Fridays: Volunteer Tree Planting',
    activityType: 'Tree Care & Forestry',
    isVolunteer: true,
  };
  const events = [...mockEvents, volunteerBirdCount, volunteerTreePlanting];

  // 1. All
  const allRes = filterEvents(events, { ...defaultFilters, volunteerFilter: 'all' });
  assert.strictEqual(allRes.length, 4);

  // 2. Volunteer Only (across multiple activity types!)
  const volOnlyRes = filterEvents(events, { ...defaultFilters, volunteerFilter: 'volunteer_only' });
  assert.strictEqual(volOnlyRes.length, 2);
  assert.ok(volOnlyRes.some((e) => e.id === 'vol-bird-1'));
  assert.ok(volOnlyRes.some((e) => e.id === 'vol-tree-1'));

  // 3. Volunteer Only + specific ActivityType combined
  const volBirdRes = filterEvents(events, {
    ...defaultFilters,
    volunteerFilter: 'volunteer_only',
    activityTypes: ['Birding & Wildlife'],
  });
  assert.strictEqual(volBirdRes.length, 1);
  assert.strictEqual(volBirdRes[0].id, 'vol-bird-1');

  // 4. Non-Volunteer Only
  const nonVolRes = filterEvents(events, {
    ...defaultFilters,
    volunteerFilter: 'non_volunteer_only',
  });
  assert.strictEqual(nonVolRes.length, 2);
  assert.ok(nonVolRes.some((e) => e.id === 'evt-1'));
  assert.ok(nonVolRes.some((e) => e.id === 'evt-2'));
});

test('filterEvents sorts results by nextDate ascending, then start time ascending', () => {
  const laterDate: NatureEvent = {
    ...mockEvents[0],
    id: 'later-date',
    title: 'January Walk',
    nextDate: '2027-01-03',
    timeString: '9:00 AM - 10:00 AM',
  };
  const sameDayAfternoon: NatureEvent = {
    ...mockEvents[0],
    id: 'same-day-pm',
    title: 'Afternoon Cleanup',
    nextDate: '2026-12-18',
    timeString: '2:00 PM - 4:00 PM',
  };
  const sameDayMorning: NatureEvent = {
    ...mockEvents[0],
    id: 'same-day-am',
    title: 'Morning Birding',
    nextDate: '2026-12-18',
    timeString: '8:30 AM - 10:30 AM',
  };
  const undated: NatureEvent = {
    ...mockEvents[0],
    id: 'undated',
    title: 'Flexible Garden Shift',
    nextDate: '',
    timeString: 'Hours vary',
  };

  const result = filterEvents(
    [laterDate, undated, sameDayAfternoon, sameDayMorning],
    defaultFilters
  );

  assert.deepStrictEqual(
    result.map((e) => e.id),
    ['same-day-am', 'same-day-pm', 'later-date', 'undated']
  );
});
