/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ActivityType,
  DayOfWeek,
  DurationFilterMode,
  FilterState,
  KidFilterMode,
  LocationType,
  RecurrenceType,
  RegistrationType,
  VirtualFilterMode,
  VolunteerFilterMode,
} from '../types/natureEvents';
import { TRANSIT_HUBS } from '../data/transitHubs';
import { ALL_DAYS_OF_WEEK, isGreenThumbSeason } from './eventTimeFilters';
import { INITIAL_DATA_SOURCES } from '../services/feeds/registry';

export const DEFAULT_FILTERS: FilterState = {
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

export const VALID_ACTIVITY_TYPES = new Set<ActivityType>([
  'Park Care & Cleanups',
  'Tree Care & Forestry',
  'Nature Walks',
  'Birding & Wildlife',
  'Workshops & Education',
  'Coastal & Wetland Restoration',
  'Garden Open Hours & Harvest',
  'Family & Youth Nature',
]);

export const VALID_LOCATION_TYPES = new Set<LocationType>([
  'Public Park',
  'Community Garden',
  'Urban Farm',
  'Rooftop Farm',
  'Hydroponic or Aquaponic Farm',
  'Wildlife Sanctuary & Nature Center',
]);

export const VALID_RECURRENCES = new Set<RecurrenceType | 'All'>([
  'All',
  'One-time',
  'Weekly',
  'Bi-weekly',
  'Monthly',
  'Seasonal Ongoing',
]);

export const VALID_REGISTRATION_TYPES = new Set<RegistrationType>([
  'Drop-in (No RSVP)',
  'Free RSVP Required',
  'Paid / Ticketed',
]);

const VALID_DAYS = new Set<DayOfWeek>(ALL_DAYS_OF_WEEK);
const VALID_HUB_IDS = new Set<string>(TRANSIT_HUBS.map((h) => h.id));
const VALID_DATA_SOURCES = new Set<string>(['all', ...Object.keys(INITIAL_DATA_SOURCES)]);

export const FILTER_QUERY_KEYS = [
  'q',
  'activity',
  'location',
  'recurrence',
  'reg',
  'org',
  'hub',
  'maxMins',
  'days',
  'hours',
  'nonprofit',
  'source',
  'kids',
  'format',
  'duration',
  'volunteer',
] as const;

function parseCommaList<T extends string>(raw: string | null, validSet: Set<T>): T[] {
  if (!raw) return [];
  const unique: T[] = [];
  const seen = new Set<T>();
  raw
    .split(',')
    .map((item) => item.trim())
    .forEach((item) => {
      if (validSet.has(item as T) && !seen.has(item as T)) {
        seen.add(item as T);
        unique.push(item as T);
      }
    });
  return unique;
}

export function isValidDataSourceFilter(source: string | null | undefined): source is string {
  if (!source || !VALID_DATA_SOURCES.has(source)) return false;
  if (source === 'greenthumb-opendata' && !isGreenThumbSeason()) return false;
  return true;
}

/**
 * Parses shared filter query parameters from `window.location.search`.
 * Returns `hasExplicitFilters: true` when any recognized filter query param is present.
 */
export function parseFiltersFromSearch(search: string): {
  filters: FilterState;
  hasExplicitFilters: boolean;
} {
  const params = new URLSearchParams(search);
  const hasExplicitFilters = FILTER_QUERY_KEYS.some((key) => params.has(key));

  if (!hasExplicitFilters) {
    return { filters: { ...DEFAULT_FILTERS }, hasExplicitFilters: false };
  }

  const searchQuery = params.get('q') || '';
  const activityTypes = parseCommaList(params.get('activity'), VALID_ACTIVITY_TYPES);
  const locationTypes = parseCommaList(params.get('location'), VALID_LOCATION_TYPES);

  const rawRecurrence = params.get('recurrence')?.trim() || '';
  const recurrence: RecurrenceType | 'All' = VALID_RECURRENCES.has(
    rawRecurrence as RecurrenceType | 'All'
  )
    ? (rawRecurrence as RecurrenceType | 'All')
    : 'All';

  const registrationTypes = parseCommaList(params.get('reg'), VALID_REGISTRATION_TYPES);
  const selectedOrg = params.get('org')?.trim() || '';

  const rawHub = params.get('hub')?.trim() || '';
  const transitHubId = VALID_HUB_IDS.has(rawHub) ? rawHub : DEFAULT_FILTERS.transitHubId;

  const rawMaxMins = parseInt(params.get('maxMins') || '', 10);
  const maxTransitMinutes =
    Number.isFinite(rawMaxMins) && rawMaxMins > 0 ? Math.min(rawMaxMins, 240) : 0;

  const parsedDays = parseCommaList(params.get('days'), VALID_DAYS);
  const daysOfWeek = parsedDays.length === 7 ? [] : parsedDays;

  let allHours = true;
  let startHour = 0;
  let endHour = 24;
  const rawHours = params.get('hours')?.trim() || '';
  const hoursMatch = rawHours.match(/^(\d{1,2})-(\d{1,2})$/);
  if (hoursMatch) {
    const s = parseInt(hoursMatch[1], 10);
    const e = parseInt(hoursMatch[2], 10);
    if (s >= 0 && e <= 24 && s < e && !(s === 0 && e === 24)) {
      allHours = false;
      startHour = s;
      endHour = e;
    }
  }

  const rawNonprofit = params.get('nonprofit')?.trim().toLowerCase();
  const nonprofitOnly = rawNonprofit === '1' || rawNonprofit === 'true';

  const rawSource = params.get('source')?.trim() || '';
  const dataSourceFilter = isValidDataSourceFilter(rawSource) ? rawSource : 'all';

  const rawKids = params.get('kids')?.trim() || '';
  const kidFilter: KidFilterMode =
    rawKids === 'best_for_kids' || rawKids === 'exclude_kids' ? rawKids : 'default';

  const rawFormat = params.get('format')?.trim() || '';
  const virtualFilter: VirtualFilterMode =
    rawFormat === 'virtual_only' || rawFormat === 'in_person_only' ? rawFormat : 'all';

  const rawDuration = params.get('duration')?.trim() || '';
  const durationFilter: DurationFilterMode =
    rawDuration === 'micro' || rawDuration === 'medium' || rawDuration === 'half_day'
      ? rawDuration
      : 'all';

  const rawVolunteer = params.get('volunteer')?.trim() || '';
  const volunteerFilter: VolunteerFilterMode =
    rawVolunteer === 'volunteer_only' || rawVolunteer === 'non_volunteer_only'
      ? rawVolunteer
      : 'all';

  return {
    hasExplicitFilters: true,
    filters: {
      searchQuery,
      activityTypes,
      locationTypes,
      recurrence,
      registrationTypes,
      selectedOrg,
      transitHubId,
      maxTransitMinutes,
      daysOfWeek,
      startHour,
      endHour,
      allHours,
      nonprofitOnly,
      dataSourceFilter,
      kidFilter,
      virtualFilter,
      durationFilter,
      volunteerFilter,
    },
  };
}

/**
 * Serializes non-default filter state into URL query parameters,
 * preserving unrelated parameters such as `page`, `tab`, and `event`.
 */
export function buildUrlWithFilters(baseUrl: string, filters: FilterState): string {
  const url = new URL(baseUrl);
  url.hash = '';
  FILTER_QUERY_KEYS.forEach((key) => url.searchParams.delete(key));

  if (filters.searchQuery.trim()) {
    url.searchParams.set('q', filters.searchQuery.trim());
  }
  if (filters.activityTypes.length > 0) {
    url.searchParams.set('activity', filters.activityTypes.join(','));
  }
  if (filters.locationTypes.length > 0) {
    url.searchParams.set('location', filters.locationTypes.join(','));
  }
  if (filters.recurrence !== 'All') {
    url.searchParams.set('recurrence', filters.recurrence);
  }
  if (filters.registrationTypes.length > 0) {
    url.searchParams.set('reg', filters.registrationTypes.join(','));
  }
  if (filters.selectedOrg.trim()) {
    url.searchParams.set('org', filters.selectedOrg.trim());
  }
  if (filters.transitHubId && filters.transitHubId !== DEFAULT_FILTERS.transitHubId) {
    url.searchParams.set('hub', filters.transitHubId);
  }
  if (filters.maxTransitMinutes > 0) {
    url.searchParams.set('maxMins', String(filters.maxTransitMinutes));
  }
  if (filters.daysOfWeek.length > 0 && filters.daysOfWeek.length < 7) {
    url.searchParams.set('days', filters.daysOfWeek.join(','));
  }
  if (!filters.allHours && (filters.startHour > 0 || filters.endHour < 24)) {
    url.searchParams.set('hours', `${filters.startHour}-${filters.endHour}`);
  }
  if (filters.nonprofitOnly) {
    url.searchParams.set('nonprofit', '1');
  }
  if (filters.dataSourceFilter && filters.dataSourceFilter !== 'all') {
    url.searchParams.set('source', filters.dataSourceFilter);
  }
  if (filters.kidFilter !== 'default') {
    url.searchParams.set('kids', filters.kidFilter);
  }
  if (filters.virtualFilter !== 'all') {
    url.searchParams.set('format', filters.virtualFilter);
  }
  if (filters.durationFilter !== 'all') {
    url.searchParams.set('duration', filters.durationFilter);
  }
  if (filters.volunteerFilter !== 'all') {
    url.searchParams.set('volunteer', filters.volunteerFilter);
  }

  return url.toString();
}
