import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  Filter,
  X,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Building2,
  Calendar,
  Layers,
  Sparkles,
  Database,
  Clock,
  Baby,
  Video,
  Hourglass,
  HandHeart,
  Link2,
  Check,
} from 'lucide-react';
import {
  Borough,
  ActivityType,
  LocationType,
  RecurrenceType,
  RegistrationType,
  FilterState,
  DayOfWeek,
  NatureEvent,
  KidFilterMode,
  VirtualFilterMode,
  DurationFilterMode,
  VolunteerFilterMode,
} from '../types/natureEvents';
import {
  ALL_DAYS_OF_WEEK,
  DAY_OF_WEEK_SHORT,
  formatHourDisplay,
  isGreenThumbSeason,
  getEventDaysOfWeek,
} from '../utils/eventTimeFilters';
import { isBestForKids, isKidFocusedEvent, isVolunteerEvent } from '../utils/eventAudienceFilters';
import { isVirtualEvent, getEventDurationMinutes } from '../utils/transitUtils';
import { INITIAL_DATA_SOURCES } from '../services/feeds/registry';
import { TransitSelector } from './TransitSelector';
import { useCopyToClipboard } from '../hooks/useCopyToClipboard';
import { DEFAULT_FILTERS, buildUrlWithFilters } from '../utils/filterUrlParams';
import { filterEvents } from '../hooks/useFilteredEvents';
import { AnalyticsEventProps, trackEvent } from '../utils/analytics';

interface FilterBarProps {
  filters: FilterState;
  onFilterChange: (filters: FilterState) => void;
  onResetFilters: () => void;
  availableOrgs: string[];
  totalResultsCount: number;
  currentHubName?: string;
  events?: NatureEvent[];
}

const ACTIVITY_TYPES: ActivityType[] = [
  'Park Care & Cleanups',
  'Tree Care & Forestry',
  'Nature Walks',
  'Birding & Wildlife',
  'Workshops & Education',
  'Coastal & Wetland Restoration',
  'Garden Open Hours & Harvest',
  'Family & Youth Nature',
];

const LOCATION_TYPES: LocationType[] = [
  'Public Park',
  'Community Garden',
  'Urban Farm',
  'Rooftop Farm',
  'Hydroponic or Aquaponic Farm',
  'Wildlife Sanctuary & Nature Center',
];

const RECURRENCES: (RecurrenceType | 'All')[] = [
  'All',
  'Weekly',
  'Bi-weekly',
  'Monthly',
  'One-time',
  'Seasonal Ongoing',
];

const REGISTRATION_TYPES: RegistrationType[] = [
  'Drop-in (No RSVP)',
  'Free RSVP Required',
  'Paid / Ticketed',
];

function arraysMatchUnordered(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  return b.every((item) => setA.has(item));
}

function areFiltersEqual(a: FilterState, b: FilterState): boolean {
  return (
    a.searchQuery === b.searchQuery &&
    arraysMatchUnordered(a.activityTypes, b.activityTypes) &&
    arraysMatchUnordered(a.locationTypes, b.locationTypes) &&
    a.recurrence === b.recurrence &&
    arraysMatchUnordered(a.registrationTypes, b.registrationTypes) &&
    a.selectedOrg === b.selectedOrg &&
    a.transitHubId === b.transitHubId &&
    a.maxTransitMinutes === b.maxTransitMinutes &&
    arraysMatchUnordered(a.daysOfWeek || [], b.daysOfWeek || []) &&
    a.startHour === b.startHour &&
    a.endHour === b.endHour &&
    a.allHours === b.allHours &&
    a.nonprofitOnly === b.nonprofitOnly &&
    a.dataSourceFilter === b.dataSourceFilter &&
    a.kidFilter === b.kidFilter &&
    a.virtualFilter === b.virtualFilter &&
    a.durationFilter === b.durationFilter &&
    a.volunteerFilter === b.volunteerFilter
  );
}

function buildFilterAnalyticsProps(
  next: FilterState,
  resultsCount: number,
  trigger: 'button' | 'enter'
): AnalyticsEventProps {
  const hasDayFilter =
    next.daysOfWeek && next.daysOfWeek.length > 0 && next.daysOfWeek.length < 7;
  const hasHourFilter = !next.allHours && (next.startHour > 0 || next.endHour < 24);
  const trimmedQuery = next.searchQuery.trim().toLowerCase().slice(0, 80);

  const props: AnalyticsEventProps = {
    trigger,
    results_count: resultsCount,
    active_filter_count:
      next.activityTypes.length +
      next.locationTypes.length +
      (next.recurrence !== 'All' ? 1 : 0) +
      next.registrationTypes.length +
      (next.selectedOrg ? 1 : 0) +
      (next.nonprofitOnly ? 1 : 0) +
      (next.kidFilter !== 'default' ? 1 : 0) +
      (next.virtualFilter !== 'all' ? 1 : 0) +
      (next.volunteerFilter !== 'all' ? 1 : 0) +
      (next.durationFilter !== 'all' ? 1 : 0) +
      (next.dataSourceFilter !== 'all' ? 1 : 0) +
      (next.maxTransitMinutes > 0 ? 1 : 0) +
      (next.transitHubId && next.transitHubId !== 'union_sq' ? 1 : 0) +
      (hasDayFilter ? 1 : 0) +
      (hasHourFilter ? 1 : 0) +
      (trimmedQuery ? 1 : 0),
  };

  if (trimmedQuery) props.search_query = trimmedQuery;
  if (next.activityTypes.length > 0) {
    props.activity_types = [...next.activityTypes].sort().join(', ');
  }
  if (next.locationTypes.length > 0) {
    props.location_types = [...next.locationTypes].sort().join(', ');
  }
  if (hasDayFilter) {
    props.days_of_week = next.daysOfWeek.map((d) => DAY_OF_WEEK_SHORT[d]).join(', ');
  }
  if (hasHourFilter) {
    props.hour_window = `${next.startHour}-${next.endHour}`;
  }
  if (next.recurrence !== 'All') props.recurrence = next.recurrence;
  if (next.registrationTypes.length > 0) {
    props.registration_types = [...next.registrationTypes].sort().join(', ');
  }
  if (next.selectedOrg) props.selected_org = next.selectedOrg;
  if (next.transitHubId && next.transitHubId !== 'union_sq') {
    props.transit_hub = next.transitHubId;
  }
  if (next.maxTransitMinutes > 0) props.max_transit_minutes = next.maxTransitMinutes;
  if (next.kidFilter !== 'default') props.kid_filter = next.kidFilter;
  if (next.virtualFilter !== 'all') props.virtual_filter = next.virtualFilter;
  if (next.durationFilter !== 'all') props.duration_filter = next.durationFilter;
  if (next.volunteerFilter !== 'all') props.volunteer_filter = next.volunteerFilter;
  if (next.nonprofitOnly) props.nonprofit_only = true;
  if (next.dataSourceFilter && next.dataSourceFilter !== 'all') {
    props.data_source = next.dataSourceFilter;
  }

  return props;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  filters,
  onFilterChange,
  onResetFilters,
  availableOrgs,
  totalResultsCount,
  currentHubName = 'Union Square',
  events = [],
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [draftFilters, setDraftFilters] = useState<FilterState>(filters);

  useEffect(() => {
    setDraftFilters(filters);
  }, [filters]);

  const hasPendingChanges = useMemo(
    () => !areFiltersEqual(draftFilters, filters),
    [draftFilters, filters]
  );

  const previewResultsCount = useMemo(() => {
    if (!hasPendingChanges) {
      return totalResultsCount;
    }
    return filterEvents(events, draftFilters).length;
  }, [hasPendingChanges, totalResultsCount, events, draftFilters]);

  const shareFiltersUrl =
    typeof window !== 'undefined' ? buildUrlWithFilters(window.location.href, filters) : '';
  const { copied: copiedFilterLink, copy: copyFilterLink } = useCopyToClipboard(
    shareFiltersUrl,
    2000
  );

  const handleApplyFilters = (trigger: 'button' | 'enter' = 'button') => {
    if (!hasPendingChanges) return;
    trackEvent(
      'filters_applied',
      buildFilterAnalyticsProps(draftFilters, previewResultsCount, trigger)
    );
    onFilterChange(draftFilters);
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    handleApplyFilters('button');
  };

  const handleResetAll = () => {
    setDraftFilters(DEFAULT_FILTERS);
    onResetFilters();
  };

  // Compute counts of events matching each individual filter option
  const {
    activityCounts,
    locationCounts,
    recurrenceCounts,
    registrationCounts,
    orgCounts,
    dataSourceCounts,
    nonprofitCount,
    bestForKidsCount,
    excludeKidsCount,
    virtualCount,
    inPersonCount,
    volunteerCount,
    nonVolunteerCount,
    durationCounts,
    dayCounts,
    weekendCount,
    weekdayCount,
  } = useMemo(() => {
    const act: Record<string, number> = {};
    const loc: Record<string, number> = {};
    const rec: Record<string, number> = {};
    const reg: Record<string, number> = {};
    const org: Record<string, number> = {};
    const src: Record<string, number> = {};
    const dayMap: Record<string, number> = {};
    let nonprofit = 0;
    let kids = 0;
    let excludeKids = 0;
    let virtual = 0;
    let inPerson = 0;
    let volunteer = 0;
    let nonVolunteer = 0;
    let micro = 0;
    let medium = 0;
    let halfDay = 0;
    let weekend = 0;
    let weekday = 0;

    events.forEach((evt) => {
      if (evt.activityType) {
        act[evt.activityType] = (act[evt.activityType] || 0) + 1;
      }
      if (evt.locationType) {
        loc[evt.locationType] = (loc[evt.locationType] || 0) + 1;
      }
      if (evt.recurrence) {
        rec[evt.recurrence] = (rec[evt.recurrence] || 0) + 1;
      }
      if (evt.registrationType) {
        reg[evt.registrationType] = (reg[evt.registrationType] || 0) + 1;
      }
      if (evt.orgName) {
        org[evt.orgName] = (org[evt.orgName] || 0) + 1;
      }
      if (evt.isNonprofit) {
        nonprofit++;
      }
      if (isBestForKids(evt)) {
        kids++;
      }
      if (!isKidFocusedEvent(evt)) {
        excludeKids++;
      }
      if (isVirtualEvent(evt)) {
        virtual++;
      } else {
        inPerson++;
      }
      if (isVolunteerEvent(evt)) {
        volunteer++;
      } else {
        nonVolunteer++;
      }
      const dur = getEventDurationMinutes(evt);
      if (dur > 0 && dur <= 120) {
        micro++;
      } else if (dur > 120 && dur < 180) {
        medium++;
      } else if (dur >= 180) {
        halfDay++;
      }
      const srcId = evt.dataSourceId || 'other';
      src[srcId] = (src[srcId] || 0) + 1;

      const days = getEventDaysOfWeek(evt);
      let hasWeekend = false;
      let hasWeekday = false;
      days.forEach((d) => {
        dayMap[d] = (dayMap[d] || 0) + 1;
        if (d === 'Saturday' || d === 'Sunday') {
          hasWeekend = true;
        } else {
          hasWeekday = true;
        }
      });
      if (hasWeekend) weekend++;
      if (hasWeekday) weekday++;
    });

    return {
      activityCounts: act,
      locationCounts: loc,
      recurrenceCounts: rec,
      registrationCounts: reg,
      orgCounts: org,
      dataSourceCounts: src,
      nonprofitCount: nonprofit,
      bestForKidsCount: kids,
      excludeKidsCount: excludeKids,
      virtualCount: virtual,
      inPersonCount: inPerson,
      volunteerCount: volunteer,
      nonVolunteerCount: nonVolunteer,
      durationCounts: {
        micro,
        medium,
        halfDay,
      },
      dayCounts: dayMap,
      weekendCount: weekend,
      weekdayCount: weekday,
    };
  }, [events]);

  // Check if Day of Week filter is active in draft (not all days)
  const isDraftDayFilterActive =
    draftFilters.daysOfWeek &&
    draftFilters.daysOfWeek.length > 0 &&
    draftFilters.daysOfWeek.length < 7;

  // Check if Hours of Day filter is active in draft
  const isDraftHourFilterActive =
    !draftFilters.allHours &&
    (draftFilters.startHour > 0 || draftFilters.endHour < 24);

  // Applied state checks for collapsed summary chips
  const isAppliedDayFilterActive =
    filters.daysOfWeek &&
    filters.daysOfWeek.length > 0 &&
    filters.daysOfWeek.length < 7;

  const isAppliedHourFilterActive =
    !filters.allHours &&
    (filters.startHour > 0 || filters.endHour < 24);

  // Count active non-default filters in draft (for drawer badge feedback)
  const draftActiveFiltersCount =
    draftFilters.activityTypes.length +
    draftFilters.locationTypes.length +
    (draftFilters.recurrence !== 'All' ? 1 : 0) +
    draftFilters.registrationTypes.length +
    (draftFilters.selectedOrg ? 1 : 0) +
    (draftFilters.nonprofitOnly ? 1 : 0) +
    (draftFilters.kidFilter !== 'default' ? 1 : 0) +
    (draftFilters.virtualFilter !== 'all' ? 1 : 0) +
    (draftFilters.volunteerFilter && draftFilters.volunteerFilter !== 'all' ? 1 : 0) +
    (draftFilters.durationFilter && draftFilters.durationFilter !== 'all' ? 1 : 0) +
    (draftFilters.dataSourceFilter && draftFilters.dataSourceFilter !== 'all' ? 1 : 0) +
    (draftFilters.maxTransitMinutes > 0 ? 1 : 0) +
    (draftFilters.transitHubId && draftFilters.transitHubId !== 'union_sq' ? 1 : 0) +
    (isDraftDayFilterActive ? 1 : 0) +
    (isDraftHourFilterActive ? 1 : 0) +
    (draftFilters.searchQuery.trim().length > 0 ? 1 : 0);

  // Count active non-default filters currently applied (for URL/reset/chips)
  const activeFiltersCount =
    filters.activityTypes.length +
    filters.locationTypes.length +
    (filters.recurrence !== 'All' ? 1 : 0) +
    filters.registrationTypes.length +
    (filters.selectedOrg ? 1 : 0) +
    (filters.nonprofitOnly ? 1 : 0) +
    (filters.kidFilter !== 'default' ? 1 : 0) +
    (filters.virtualFilter !== 'all' ? 1 : 0) +
    (filters.volunteerFilter && filters.volunteerFilter !== 'all' ? 1 : 0) +
    (filters.durationFilter && filters.durationFilter !== 'all' ? 1 : 0) +
    (filters.dataSourceFilter && filters.dataSourceFilter !== 'all' ? 1 : 0) +
    (filters.maxTransitMinutes > 0 ? 1 : 0) +
    (filters.transitHubId && filters.transitHubId !== 'union_sq' ? 1 : 0) +
    (isAppliedDayFilterActive ? 1 : 0) +
    (isAppliedHourFilterActive ? 1 : 0) +
    (filters.searchQuery.trim().length > 0 ? 1 : 0);

  const handleActivityToggle = (act: ActivityType) => {
    const exists = draftFilters.activityTypes.includes(act);
    const updated = exists
      ? draftFilters.activityTypes.filter((a) => a !== act)
      : [...draftFilters.activityTypes, act];
    setDraftFilters({ ...draftFilters, activityTypes: updated });
  };

  const handleLocationToggle = (loc: LocationType) => {
    const exists = draftFilters.locationTypes.includes(loc);
    const updated = exists
      ? draftFilters.locationTypes.filter((l) => l !== loc)
      : [...draftFilters.locationTypes, loc];
    setDraftFilters({ ...draftFilters, locationTypes: updated });
  };

  const handleRegistrationToggle = (reg: RegistrationType) => {
    const exists = draftFilters.registrationTypes.includes(reg);
    const updated = exists
      ? draftFilters.registrationTypes.filter((r) => r !== reg)
      : [...draftFilters.registrationTypes, reg];
    setDraftFilters({ ...draftFilters, registrationTypes: updated });
  };

  // Day of Week handlers
  const handleToggleDay = (day: DayOfWeek) => {
    const current = draftFilters.daysOfWeek || [];
    let updated: DayOfWeek[];
    if (current.includes(day)) {
      updated = current.filter((d) => d !== day);
    } else {
      updated = [...current, day];
    }
    setDraftFilters({ ...draftFilters, daysOfWeek: updated });
  };

  const handleSetAllDays = () => {
    setDraftFilters({ ...draftFilters, daysOfWeek: [] });
  };

  const handleSetWeekendDays = () => {
    setDraftFilters({ ...draftFilters, daysOfWeek: ['Saturday', 'Sunday'] });
  };

  const handleSetWeekdayDays = () => {
    setDraftFilters({
      ...draftFilters,
      daysOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    });
  };

  // Hours of Day handlers
  const handleToggleAllHours = () => {
    if (draftFilters.allHours) {
      // Switch from all hours to standard daytime
      setDraftFilters({
        ...draftFilters,
        allHours: false,
        startHour: 9,
        endHour: 17,
      });
    } else {
      // Revert to all hours
      setDraftFilters({
        ...draftFilters,
        allHours: true,
        startHour: 0,
        endHour: 24,
      });
    }
  };

  const handleSetHourPreset = (start: number, end: number, all = false) => {
    setDraftFilters({
      ...draftFilters,
      allHours: all,
      startHour: start,
      endHour: end,
    });
  };

  const handleStartHourChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const val = parseInt(e.target.value, 10);
    if (!isNaN(val)) {
      const newStart = Math.max(0, Math.min(23, val));
      const newEnd = Math.max(newStart + 1, draftFilters.endHour);
      setDraftFilters({
        ...draftFilters,
        allHours: false,
        startHour: newStart,
        endHour: newEnd,
      });
    }
  };

  const handleEndHourChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const val = parseInt(e.target.value, 10);
    if (!isNaN(val)) {
      const newEnd = Math.max(1, Math.min(24, val));
      const newStart = Math.min(newEnd - 1, draftFilters.startHour);
      setDraftFilters({
        ...draftFilters,
        allHours: false,
        startHour: newStart,
        endHour: newEnd,
      });
    }
  };

  const removeAppliedFilter = (updated: FilterState) => {
    setDraftFilters(updated);
    onFilterChange(updated);
  };

  const handleFormKeyDown = (e: React.KeyboardEvent<HTMLFormElement>) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) {
      return;
    }

    const target = e.target as HTMLElement | null;
    if (!target) {
      return;
    }

    const tagName = target.tagName;
    if (tagName === 'BUTTON' || tagName === 'A' || tagName === 'TEXTAREA') {
      return;
    }

    if (tagName === 'INPUT' || tagName === 'SELECT') {
      e.preventDefault();
      handleApplyFilters('enter');
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      onKeyDown={handleFormKeyDown}
      noValidate
      className="bg-white border border-stone-200 rounded-lg p-4 sm:p-5 shadow-xs space-y-4"
    >
      {/* Top Search & Filter Toggle Row */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        {/* Search Input + Submit */}
        <div className="flex flex-1 gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
            <input
              type="text"
              placeholder="Search by garden name, park, activity, plant, or host..."
              value={draftFilters.searchQuery}
              onChange={(e) =>
                setDraftFilters({ ...draftFilters, searchQuery: e.target.value })
              }
              className="w-full bg-stone-50 border border-stone-300 rounded-md pl-9 pr-8 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:bg-white focus:ring-2 focus:ring-emerald-800 focus:outline-hidden"
            />
            {draftFilters.searchQuery && (
              <button
                type="button"
                onClick={() => setDraftFilters({ ...draftFilters, searchQuery: '' })}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 cursor-pointer"
                title="Clear search text"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="submit"
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs ${
              hasPendingChanges
                ? 'bg-[#1B3C2C] text-white hover:bg-[#12281D] ring-2 ring-emerald-500/40'
                : 'bg-stone-900 text-white hover:bg-stone-800'
            }`}
            title="Apply search and filter settings"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Get events</span>
          </button>
        </div>

        {/* Action button toggling advanced filters drawer & quick filters */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
              isExpanded || draftActiveFiltersCount > 0
                ? 'border-emerald-800 bg-emerald-50 text-emerald-900'
                : 'border-stone-300 text-stone-700 hover:bg-stone-50'
            }`}
          >
            <Filter className="w-3.5 h-3.5 text-emerald-800" />
            <span>{isExpanded ? 'Collapse Filters' : 'More Filters'}</span>
            {draftActiveFiltersCount > 0 && (
              <span className="w-4 h-4 bg-emerald-800 text-white rounded-full text-[10px] flex items-center justify-center font-bold">
                {draftActiveFiltersCount}
              </span>
            )}
            {isExpanded ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>

          {activeFiltersCount > 0 && (
            <button
              type="button"
              onClick={() => copyFilterLink(shareFiltersUrl)}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                copiedFilterLink
                  ? 'bg-emerald-700 border-emerald-700 text-white'
                  : 'border-stone-300 text-stone-700 hover:bg-stone-50'
              }`}
              title="Copy direct link to these applied search filters"
              aria-label={
                copiedFilterLink
                  ? 'Direct link to filtered search copied'
                  : 'Copy direct link to filtered search'
              }
            >
              {copiedFilterLink ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Link2 className="w-3.5 h-3.5 text-emerald-800" />
                  <span>Copy link</span>
                </>
              )}
            </button>
          )}

          {(activeFiltersCount > 0 || draftActiveFiltersCount > 0) && (
            <button
              type="button"
              onClick={handleResetAll}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-stone-300 text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
              title="Reset all filters to defaults"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>


      {/* Expanded Multi-Filter Panel */}
      {isExpanded && (
        <div className="pt-4 border-t border-stone-200 space-y-6">
          {/* Transit Hub & Travel Time Filter */}
          <TransitSelector
            selectedHubId={draftFilters.transitHubId}
            onSelectHub={(hubId) => setDraftFilters({ ...draftFilters, transitHubId: hubId })}
            maxTransitMinutes={draftFilters.maxTransitMinutes}
            onChangeMaxTransit={(mins) =>
              setDraftFilters({ ...draftFilters, maxTransitMinutes: mins })
            }
          />

          {/* TOP SECTION: Days of Week & Hours of Day */}
          <div className="bg-stone-50/80 border border-stone-200/90 rounded-lg p-4 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* 1. Day of Week Filter */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-emerald-800" />
                    <h4 className="text-xs uppercase tracking-wider font-semibold text-stone-800">
                      Day of Week
                    </h4>
                  </div>
                  <span className="text-[11px] text-stone-500 font-medium">
                    {isDraftDayFilterActive
                      ? `${draftFilters.daysOfWeek.length} day${draftFilters.daysOfWeek.length > 1 ? 's' : ''}`
                      : 'All days (default)'}
                  </span>
                </div>

                {/* Preset Chips */}
                <div className="flex items-center gap-1 flex-wrap">
                  <button
                    type="button"
                    onClick={handleSetAllDays}
                    className={`px-2 py-0.5 text-[11px] font-medium rounded-xs transition-colors cursor-pointer ${
                      !isDraftDayFilterActive
                        ? 'bg-emerald-800 text-white shadow-2xs font-semibold'
                        : 'bg-white border border-stone-200 text-stone-600 hover:bg-stone-100'
                    }`}
                  >
                    All Days ({events.length})
                  </button>
                  <button
                    type="button"
                    onClick={handleSetWeekendDays}
                    className={`px-2 py-0.5 text-[11px] font-medium rounded-xs transition-colors cursor-pointer ${
                      draftFilters.daysOfWeek?.length === 2 &&
                      draftFilters.daysOfWeek.includes('Saturday') &&
                      draftFilters.daysOfWeek.includes('Sunday')
                        ? 'bg-emerald-800 text-white shadow-2xs font-semibold'
                        : 'bg-white border border-stone-200 text-stone-600 hover:bg-stone-100'
                    }`}
                  >
                    Weekends ({weekendCount})
                  </button>
                  <button
                    type="button"
                    onClick={handleSetWeekdayDays}
                    className={`px-2 py-0.5 text-[11px] font-medium rounded-xs transition-colors cursor-pointer ${
                      draftFilters.daysOfWeek?.length === 5 &&
                      !draftFilters.daysOfWeek.includes('Saturday') &&
                      !draftFilters.daysOfWeek.includes('Sunday')
                        ? 'bg-emerald-800 text-white shadow-2xs font-semibold'
                        : 'bg-white border border-stone-200 text-stone-600 hover:bg-stone-100'
                    }`}
                  >
                    Weekdays ({weekdayCount})
                  </button>
                </div>

                {/* 7-Day Toggle Buttons */}
                <div className="grid grid-cols-7 gap-1 pt-1">
                  {ALL_DAYS_OF_WEEK.map((day) => {
                    const isStrictlyFiltered =
                      isDraftDayFilterActive && draftFilters.daysOfWeek.includes(day);

                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => handleToggleDay(day)}
                        title={`${day}: ${dayCounts[day] || 0} events`}
                        className={`py-1 text-center text-xs font-semibold rounded-md border transition-all cursor-pointer ${
                          isStrictlyFiltered
                            ? 'bg-[#1B3C2C] text-white border-[#1B3C2C] shadow-2xs'
                            : isDraftDayFilterActive
                            ? 'bg-white text-stone-400 border-stone-200 hover:bg-stone-100'
                            : 'bg-white text-stone-800 border-stone-200 hover:border-emerald-700'
                        }`}
                      >
                        <div>{DAY_OF_WEEK_SHORT[day]}</div>
                        <div
                          className={`text-[10px] font-mono leading-tight ${
                            isStrictlyFiltered ? 'text-emerald-100' : 'text-stone-400'
                          }`}
                        >
                          ({dayCounts[day] || 0})
                        </div>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-stone-500">
                  Select specific days or keep all active to match events on any schedule.
                </p>
              </div>

              {/* 2. Hours of Day Filter (Input hours) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-emerald-800" />
                    <h4 className="text-xs uppercase tracking-wider font-semibold text-stone-800">
                      Activity Hours of Day
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleAllHours}
                    className={`text-[11px] px-2 py-0.5 rounded-xs transition-colors cursor-pointer ${
                      draftFilters.allHours
                        ? 'bg-emerald-100 text-emerald-900 font-semibold'
                        : 'text-stone-500 hover:text-stone-900 underline'
                    }`}
                  >
                    {draftFilters.allHours ? 'All Hours' : 'Reset to All'}
                  </button>
                </div>

                {/* Quick Preset Buttons */}
                <div className="flex items-center gap-1 flex-wrap">
                  <button
                    type="button"
                    onClick={() => handleSetHourPreset(0, 24, true)}
                    className={`px-2 py-0.5 text-[11px] font-medium rounded-xs transition-colors cursor-pointer ${
                      draftFilters.allHours
                        ? 'bg-emerald-800 text-white shadow-2xs font-semibold'
                        : 'bg-white border border-stone-200 text-stone-600 hover:bg-stone-100'
                    }`}
                  >
                    All Hours
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetHourPreset(6, 12, false)}
                    className={`px-2 py-0.5 text-[11px] font-medium rounded-xs transition-colors cursor-pointer ${
                      !draftFilters.allHours && draftFilters.startHour === 6 && draftFilters.endHour === 12
                        ? 'bg-emerald-800 text-white shadow-2xs font-semibold'
                        : 'bg-white border border-stone-200 text-stone-600 hover:bg-stone-100'
                    }`}
                  >
                    Morning (6am–12pm)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetHourPreset(12, 17, false)}
                    className={`px-2 py-0.5 text-[11px] font-medium rounded-xs transition-colors cursor-pointer ${
                      !draftFilters.allHours && draftFilters.startHour === 12 && draftFilters.endHour === 17
                        ? 'bg-emerald-800 text-white shadow-2xs font-semibold'
                        : 'bg-white border border-stone-200 text-stone-600 hover:bg-stone-100'
                    }`}
                  >
                    Afternoon (12pm–5pm)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetHourPreset(17, 22, false)}
                    className={`px-2 py-0.5 text-[11px] font-medium rounded-xs transition-colors cursor-pointer ${
                      !draftFilters.allHours && draftFilters.startHour === 17 && draftFilters.endHour === 22
                        ? 'bg-emerald-800 text-white shadow-2xs font-semibold'
                        : 'bg-white border border-stone-200 text-stone-600 hover:bg-stone-100'
                    }`}
                  >
                    Evening (5pm–10pm)
                  </button>
                </div>

                {/* Direct User Input for Hours */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div>
                    <label className="block text-[11px] font-medium text-stone-600 mb-1">
                      Start Hour
                    </label>
                    <select
                      value={draftFilters.startHour}
                      onChange={handleStartHourChange}
                      className="w-full bg-white border border-stone-300 rounded-md px-2 py-1.5 text-xs text-stone-900 focus:ring-1 focus:ring-emerald-800 focus:outline-hidden"
                    >
                      {Array.from({ length: 24 }, (_, i) => (
                        <option key={i} value={i}>
                          {formatHourDisplay(i)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-stone-600 mb-1">
                      End Hour
                    </label>
                    <select
                      value={draftFilters.endHour}
                      onChange={handleEndHourChange}
                      className="w-full bg-white border border-stone-300 rounded-md px-2 py-1.5 text-xs text-stone-900 focus:ring-1 focus:ring-emerald-800 focus:outline-hidden"
                    >
                      {Array.from({ length: 24 }, (_, i) => i + 1).map((h) => (
                        <option key={h} value={h}>
                          {formatHourDisplay(h)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Active Window Readout */}
                <div className="text-[11px] text-stone-600 bg-white border border-stone-200 rounded px-2.5 py-1 flex items-center justify-between">
                  <span>
                    {draftFilters.allHours ? (
                      <span className="text-emerald-800 font-medium">Any hour of day</span>
                    ) : (
                      <span>
                        Open between{' '}
                        <strong className="text-stone-900">
                          {formatHourDisplay(draftFilters.startHour)}
                        </strong>{' '}
                        and{' '}
                        <strong className="text-stone-900">
                          {formatHourDisplay(draftFilters.endHour)}
                        </strong>
                      </span>
                    )}
                  </span>
                  {!draftFilters.allHours && (
                    <span className="text-[10px] text-stone-400 font-mono">
                      {draftFilters.endHour - draftFilters.startHour} hr span
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* LOWER SECTION: Activity Types, Locations, Host Orgs, Registration, etc. */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 pt-1">
            {/* 1. Activity Type */}
            <div>
              <div className="flex items-center gap-1.5 mb-2">
                <Sparkles className="w-3.5 h-3.5 text-emerald-800" />
                <h4 className="text-xs uppercase tracking-wider font-semibold text-stone-700">
                  Activity Type
                </h4>
              </div>
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {ACTIVITY_TYPES.map((act) => {
                  const checked = draftFilters.activityTypes.includes(act);
                  const count = activityCounts[act] || 0;
                  return (
                    <label
                      key={act}
                      className="flex items-center justify-between text-xs text-stone-700 hover:text-stone-900 cursor-pointer py-0.5"
                    >
                      <div className="flex items-center gap-2 min-w-0 pr-1">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleActivityToggle(act)}
                          className="rounded-xs border-stone-300 text-emerald-800 focus:ring-emerald-700 shrink-0"
                        />
                        <span className="truncate">{act}</span>
                      </div>
                      <span className="text-stone-400 font-mono text-[11px] shrink-0">
                        ({count})
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* 2. Location Type */}
            <div>
              <div className="flex items-center gap-1.5 mb-2">
                <Layers className="w-3.5 h-3.5 text-emerald-800" />
                <h4 className="text-xs uppercase tracking-wider font-semibold text-stone-700">
                  Location Type
                </h4>
              </div>
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {LOCATION_TYPES.map((loc) => {
                  const checked = draftFilters.locationTypes.includes(loc);
                  const count = locationCounts[loc] || 0;
                  return (
                    <label
                      key={loc}
                      className="flex items-center justify-between text-xs text-stone-700 hover:text-stone-900 cursor-pointer py-0.5"
                    >
                      <div className="flex items-center gap-2 min-w-0 pr-1">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleLocationToggle(loc)}
                          className="rounded-xs border-stone-300 text-emerald-800 focus:ring-emerald-700 shrink-0"
                        />
                        <span className="truncate">{loc}</span>
                      </div>
                      <span className="text-stone-400 font-mono text-[11px] shrink-0">
                        ({count})
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* 3. Recurrence, Duration & Registration */}
            <div className="space-y-4">
              <div>
                <div className="flex items-center gap-1.5 mb-2">
                  <Calendar className="w-3.5 h-3.5 text-emerald-800" />
                  <h4 className="text-xs uppercase tracking-wider font-semibold text-stone-700">
                    Recurrence
                  </h4>
                </div>
                <select
                  value={draftFilters.recurrence}
                  onChange={(e) =>
                    setDraftFilters({
                      ...draftFilters,
                      recurrence: e.target.value as RecurrenceType | 'All',
                    })
                  }
                  className="w-full bg-stone-50 border border-stone-300 text-xs rounded-md px-2.5 py-1.5 text-stone-800 focus:ring-2 focus:ring-emerald-800 focus:outline-hidden"
                >
                  {RECURRENCES.map((r) => {
                    const count = r === 'All' ? events.length : recurrenceCounts[r] || 0;
                    return (
                      <option key={r} value={r}>
                        {r === 'All' ? `All Frequencies (${count})` : `${r} (${count})`}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <div className="flex items-center gap-1.5 mb-2">
                  <Hourglass className="w-3.5 h-3.5 text-emerald-800" />
                  <h4 className="text-xs uppercase tracking-wider font-semibold text-stone-700">
                    Commitment / Duration
                  </h4>
                </div>
                <select
                  value={draftFilters.durationFilter}
                  onChange={(e) =>
                    setDraftFilters({
                      ...draftFilters,
                      durationFilter: e.target.value as DurationFilterMode,
                    })
                  }
                  className="w-full bg-stone-50 border border-stone-300 text-xs rounded-md px-2.5 py-1.5 text-stone-800 focus:ring-2 focus:ring-emerald-800 focus:outline-hidden"
                >
                  <option value="all">All Durations ({events.length})</option>
                  <option value="micro">1–2 hr Micro-shifts ({durationCounts.micro})</option>
                  <option value="medium">2–3 Hours ({durationCounts.medium})</option>
                  <option value="half_day">Half-day &amp; Longer (3+ hrs) ({durationCounts.halfDay})</option>
                </select>
              </div>

              <div>
                <h4 className="text-xs uppercase tracking-wider font-semibold text-stone-700 mb-2">
                  Sign-up / Registration
                </h4>
                <div className="space-y-1.5">
                  {REGISTRATION_TYPES.map((reg) => {
                    const checked = draftFilters.registrationTypes.includes(reg);
                    const count = registrationCounts[reg] || 0;
                    return (
                      <label
                        key={reg}
                        className="flex items-center justify-between text-xs text-stone-700 hover:text-stone-900 cursor-pointer py-0.5"
                      >
                        <div className="flex items-center gap-2 min-w-0 pr-1">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleRegistrationToggle(reg)}
                            className="rounded-xs border-stone-300 text-emerald-800 focus:ring-emerald-700 shrink-0"
                          />
                          <span className="truncate">{reg}</span>
                        </div>
                        <span className="text-stone-400 font-mono text-[11px] shrink-0">
                          ({count})
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 4. Host Organization & Data Source */}
            <div className="space-y-4">
              <div>
                <div className="flex items-center gap-1.5 mb-2">
                  <Building2 className="w-3.5 h-3.5 text-emerald-800" />
                  <h4 className="text-xs uppercase tracking-wider font-semibold text-stone-700">
                    Host Organization
                  </h4>
                </div>
                <select
                  value={draftFilters.selectedOrg}
                  onChange={(e) =>
                    setDraftFilters({ ...draftFilters, selectedOrg: e.target.value })
                  }
                  className="w-full bg-stone-50 border border-stone-300 text-xs rounded-md px-2.5 py-1.5 text-stone-800 focus:ring-2 focus:ring-emerald-800 focus:outline-hidden"
                >
                  <option value="">All Organizations & Parks ({events.length})</option>
                  {availableOrgs.map((org) => (
                    <option key={org} value={org}>
                      {org} ({orgCounts[org] || 0})
                    </option>
                  ))}
                </select>

                <div className="pt-2 space-y-2.5">
                  <div>
                    <label className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-stone-700 mb-1">
                      <Baby className="w-3.5 h-3.5 text-amber-700" />
                      <span>Kids &amp; Family Setting</span>
                    </label>
                    <select
                      value={draftFilters.kidFilter}
                      onChange={(e) =>
                        setDraftFilters({
                          ...draftFilters,
                          kidFilter: e.target.value as KidFilterMode,
                        })
                      }
                      className="w-full bg-stone-50 border border-stone-300 text-xs rounded-md px-2.5 py-1.5 text-stone-800 focus:ring-2 focus:ring-emerald-800 focus:outline-hidden"
                    >
                      <option value="default">Default — All Events ({events.length})</option>
                      <option value="best_for_kids">
                        Best for Kids &amp; Families ({bestForKidsCount})
                      </option>
                      <option value="exclude_kids">
                        Exclude Kid Events ({excludeKidsCount})
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-stone-700 mb-1">
                      <Video className="w-3.5 h-3.5 text-emerald-800" />
                      <span>Event Format</span>
                    </label>
                    <select
                      value={draftFilters.virtualFilter}
                      onChange={(e) =>
                        setDraftFilters({
                          ...draftFilters,
                          virtualFilter: e.target.value as VirtualFilterMode,
                        })
                      }
                      className="w-full bg-stone-50 border border-stone-300 text-xs rounded-md px-2.5 py-1.5 text-stone-800 focus:ring-2 focus:ring-emerald-800 focus:outline-hidden"
                    >
                      <option value="all">All Formats ({events.length})</option>
                      <option value="in_person_only">In-Person Only ({inPersonCount})</option>
                      <option value="virtual_only">Virtual / Online Only ({virtualCount})</option>
                    </select>
                  </div>

                  <div>
                    <label className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-stone-700 mb-1">
                      <HandHeart className="w-3.5 h-3.5 text-teal-800" />
                      <span>Volunteer Opportunities</span>
                    </label>
                    <select
                      value={draftFilters.volunteerFilter || 'all'}
                      onChange={(e) =>
                        setDraftFilters({
                          ...draftFilters,
                          volunteerFilter: e.target.value as VolunteerFilterMode,
                        })
                      }
                      className="w-full bg-stone-50 border border-stone-300 text-xs rounded-md px-2.5 py-1.5 text-stone-800 focus:ring-2 focus:ring-emerald-800 focus:outline-hidden"
                    >
                      <option value="all">All Activities ({events.length})</option>
                      <option value="volunteer_only">
                        Volunteer Opportunities Only ({volunteerCount})
                      </option>
                      <option value="non_volunteer_only">
                        Non-Volunteer Events Only ({nonVolunteerCount})
                      </option>
                    </select>
                  </div>

                  <label className="flex items-center justify-between text-xs text-stone-700 hover:text-stone-900 cursor-pointer pt-1">
                    <div className="flex items-center gap-2 min-w-0 pr-1">
                      <input
                        type="checkbox"
                        checked={draftFilters.nonprofitOnly}
                        onChange={() =>
                          setDraftFilters({
                            ...draftFilters,
                            nonprofitOnly: !draftFilters.nonprofitOnly,
                          })
                        }
                        className="rounded-xs border-stone-300 text-emerald-800 focus:ring-emerald-700 shrink-0"
                      />
                      <span className="truncate">Only registered 501(c)(3) nonprofits</span>
                    </div>
                    <span className="text-stone-400 font-mono text-[11px] shrink-0">
                      ({nonprofitCount})
                    </span>
                  </label>
                </div>
              </div>

              <div>
                <div className="flex items-center gap-1.5 mb-2">
                  <Database className="w-3.5 h-3.5 text-emerald-800" />
                  <h4 className="text-xs uppercase tracking-wider font-semibold text-stone-700">
                    Data Source
                  </h4>
                </div>
                <select
                  value={draftFilters.dataSourceFilter || 'all'}
                  onChange={(e) =>
                    setDraftFilters({ ...draftFilters, dataSourceFilter: e.target.value })
                  }
                  className="w-full bg-stone-50 border border-stone-300 text-xs rounded-md px-2.5 py-1.5 text-stone-800 focus:ring-2 focus:ring-emerald-800 focus:outline-hidden"
                >
                  <option value="all">All Sources ({events.length})</option>
                  {Object.values(INITIAL_DATA_SOURCES).map((source) => (
                    <option key={source.id} value={source.id}>
                      {source.name} ({dataSourceCounts[source.id] || 0})
                      {source.id === 'greenthumb-opendata' && !isGreenThumbSeason()
                        ? ' (Winter Recess until Apr 1)'
                        : ''}
                    </option>
                  ))}
                </select>
                {draftFilters.dataSourceFilter === 'greenthumb-opendata' && !isGreenThumbSeason() && (
                  <p className="mt-1.5 text-[11px] text-amber-800 bg-amber-50 border border-amber-200/80 rounded px-2 py-1 leading-snug">
                    GreenThumb community gardens are in winter recess (Nov 1 – Mar 31). Regular public open hours resume April 1.
                  </p>
                )}
              </div>
            </div>
          </div>

        </div>
      )}

      {/* Results Count & Action Buttons Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-stone-500 pt-3 border-t border-stone-200">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-stone-900 tabular-nums">
              {previewResultsCount}
            </span>
            <span>activities matching criteria</span>
            {hasPendingChanges && (
              <span className="text-amber-700 font-medium ml-1">
                · Unapplied changes (press Enter or click Get events)
              </span>
            )}
          </div>

          {!isExpanded && activeFiltersCount > 0 && (() => {

            const items: { label: string; isKids?: boolean; isVolunteer?: boolean; onRemove?: () => void }[] = [];
            if (filters.volunteerFilter === 'volunteer_only') {
              items.push({
                label: 'Volunteer Opportunities Only',
                isVolunteer: true,
                onRemove: () => removeAppliedFilter({ ...filters, volunteerFilter: 'all' }),
              });
            } else if (filters.volunteerFilter === 'non_volunteer_only') {
              items.push({
                label: 'Non-Volunteer Events Only',
                onRemove: () => removeAppliedFilter({ ...filters, volunteerFilter: 'all' }),
              });
            }
            if (filters.kidFilter === 'best_for_kids') {
              items.push({
                label: 'Best for Kids & Families',
                isKids: true,
                onRemove: () => removeAppliedFilter({ ...filters, kidFilter: 'default' }),
              });
            } else if (filters.kidFilter === 'exclude_kids') {
              items.push({
                label: 'Exclude Kid Events',
                onRemove: () => removeAppliedFilter({ ...filters, kidFilter: 'default' }),
              });
            }
            if (filters.virtualFilter === 'virtual_only') {
              items.push({
                label: 'Virtual / Online Only',
                onRemove: () => removeAppliedFilter({ ...filters, virtualFilter: 'all' }),
              });
            } else if (filters.virtualFilter === 'in_person_only') {
              items.push({
                label: 'In-Person Only',
                onRemove: () => removeAppliedFilter({ ...filters, virtualFilter: 'all' }),
              });
            }
            if (filters.durationFilter === 'micro') {
              items.push({
                label: '1–2 hr Micro-shifts',
                onRemove: () => removeAppliedFilter({ ...filters, durationFilter: 'all' }),
              });
            } else if (filters.durationFilter === 'medium') {
              items.push({
                label: '2–3 Hours',
                onRemove: () => removeAppliedFilter({ ...filters, durationFilter: 'all' }),
              });
            } else if (filters.durationFilter === 'half_day') {
              items.push({
                label: 'Half-day+ (3+ hrs)',
                onRemove: () => removeAppliedFilter({ ...filters, durationFilter: 'all' }),
              });
            }
            if (filters.searchQuery.trim()) {
              items.push({ label: `Search: "${filters.searchQuery.trim()}"` });
            }
            if (filters.transitHubId && filters.transitHubId !== 'union_sq') {
              items.push({ label: `From: ${currentHubName}` });
            }
            if (filters.maxTransitMinutes > 0) {
              items.push({ label: `≤ ${filters.maxTransitMinutes} min transit` });
            }
            if (isAppliedDayFilterActive) {
              const isWeekend =
                filters.daysOfWeek.length === 2 &&
                filters.daysOfWeek.includes('Saturday') &&
                filters.daysOfWeek.includes('Sunday');
              const isWeekday =
                filters.daysOfWeek.length === 5 &&
                !filters.daysOfWeek.includes('Saturday') &&
                !filters.daysOfWeek.includes('Sunday');
              items.push({
                label: isWeekend
                  ? 'Weekends'
                  : isWeekday
                  ? 'Weekdays'
                  : filters.daysOfWeek.map((d) => DAY_OF_WEEK_SHORT[d]).join(', '),
              });
            }
            if (isAppliedHourFilterActive) {
              items.push({
                label: `${formatHourDisplay(filters.startHour)} – ${formatHourDisplay(filters.endHour)}`,
              });
            }
            filters.activityTypes.forEach((act) => items.push({ label: act }));
            filters.locationTypes.forEach((loc) => items.push({ label: loc }));
            if (filters.recurrence !== 'All') {
              items.push({ label: filters.recurrence });
            }
            filters.registrationTypes.forEach((reg) => items.push({ label: reg }));
            if (filters.selectedOrg) {
              items.push({ label: `Host: ${filters.selectedOrg}` });
            }
            if (filters.nonprofitOnly) {
              items.push({ label: '501(c)(3) Nonprofits Only' });
            }
            if (filters.dataSourceFilter && filters.dataSourceFilter !== 'all') {
              const sourceMeta = INITIAL_DATA_SOURCES[filters.dataSourceFilter];
              items.push({
                label: sourceMeta?.shortName || sourceMeta?.name || filters.dataSourceFilter,
              });
            }

            if (items.length === 0) return null;

            return (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-stone-300" aria-hidden="true">·</span>
                {items.map((item) => (
                  <span
                    key={item.label}
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium border ${
                      item.isVolunteer
                        ? 'bg-teal-50 text-teal-900 border-teal-300/90 shadow-2xs'
                        : item.isKids
                        ? 'bg-amber-50 text-amber-900 border-amber-300/80 shadow-2xs'
                        : 'bg-stone-100 text-stone-700 border-stone-200/80'
                    }`}
                  >
                    {item.isVolunteer && <HandHeart className="w-3 h-3 text-teal-800" />}
                    {item.isKids && <Baby className="w-3 h-3 text-amber-700" />}
                    <span>{item.label}</span>
                    {item.onRemove && (
                      <button
                        type="button"
                        onClick={item.onRemove}
                        className="hover:text-stone-950 cursor-pointer ml-0.5"
                        title="Reset filter"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            );
          })()}
        </div>

        {/* Right side controls: Search, Collapse & Reset when expanded, or Clear when collapsed */}
        {isExpanded ? (
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="submit"
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs ${
                hasPendingChanges
                  ? 'bg-[#1B3C2C] text-white hover:bg-[#12281D] ring-2 ring-emerald-500/40'
                  : 'bg-stone-900 text-white hover:bg-stone-800'
              }`}
              title="Apply search and filter settings"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Get events</span>
            </button>
            <button
              type="button"
              onClick={() => setIsExpanded(false)}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-emerald-800 bg-emerald-50 text-emerald-900 transition-colors cursor-pointer"
            >
              <Filter className="w-3.5 h-3.5 text-emerald-800" />
              <span>Collapse Filters</span>
              {draftActiveFiltersCount > 0 && (
                <span className="w-4 h-4 bg-emerald-800 text-white rounded-full text-[10px] flex items-center justify-center font-bold">
                  {draftActiveFiltersCount}
                </span>
              )}
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
            {(activeFiltersCount > 0 || draftActiveFiltersCount > 0) && (
              <button
                type="button"
                onClick={handleResetAll}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-stone-300 text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
                title="Reset all filters to defaults"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        ) : (
          activeFiltersCount > 0 && (
            <button
              type="button"
              onClick={handleResetAll}
              className="text-emerald-800 hover:underline font-medium cursor-pointer shrink-0"
            >
              Clear all filters ({activeFiltersCount})
            </button>
          )
        )}
      </div>
    </form>
  );
};
