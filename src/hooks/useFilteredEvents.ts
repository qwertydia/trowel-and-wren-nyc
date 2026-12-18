/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo } from 'react';
import { NatureEvent, FilterState } from '../types/natureEvents';
import { getTransitForEvent, isVirtualEvent, getEventDurationMinutes } from '../utils/transitUtils';
import { getEventDaysOfWeek, getEventTimeRange } from '../utils/eventTimeFilters';
import { isBestForKids, isKidFocusedEvent, isVolunteerEvent } from '../utils/eventAudienceFilters';

function getSortableDateKey(nextDate?: string): string {
  return nextDate && /^\d{4}-\d{2}-\d{2}$/.test(nextDate) ? nextDate : '9999-12-31';
}

function getSortableStartMinutes(evt: NatureEvent): number {
  const range = getEventTimeRange(evt.timeString || evt.scheduleDetails || '');
  return range ? range.startMinutes : Number.MAX_SAFE_INTEGER;
}

export function sortEventsByDateAscending(events: NatureEvent[]): NatureEvent[] {
  return [...events].sort((a, b) => {
    const dateDiff = getSortableDateKey(a.nextDate).localeCompare(getSortableDateKey(b.nextDate));
    if (dateDiff !== 0) return dateDiff;

    const timeDiff = getSortableStartMinutes(a) - getSortableStartMinutes(b);
    if (timeDiff !== 0) return timeDiff;

    return a.title.localeCompare(b.title);
  });
}

export function filterEvents(events: NatureEvent[], filters: FilterState): NatureEvent[] {
  const filtered = events.filter((evt) => {
    // 1. Search Query
    if (filters.searchQuery.trim()) {
      const q = filters.searchQuery.toLowerCase().trim();
      const matchTitle = evt.title.toLowerCase().includes(q);
      const matchDesc = evt.description.toLowerCase().includes(q);
      const matchVenue = evt.venueName.toLowerCase().includes(q);
      const matchOrg = evt.orgName.toLowerCase().includes(q);
      const matchNeighborhood = evt.neighborhood.toLowerCase().includes(q);
      const matchSubway = evt.nearestSubway.toLowerCase().includes(q);
      if (!matchTitle && !matchDesc && !matchVenue && !matchOrg && !matchNeighborhood && !matchSubway) {
        return false;
      }
    }

    // 2. Activity Type
    if (
      filters.activityTypes.length > 0 &&
      !filters.activityTypes.includes(evt.activityType)
    ) {
      return false;
    }

    // 3. Location Type
    if (
      filters.locationTypes.length > 0 &&
      !filters.locationTypes.includes(evt.locationType)
    ) {
      return false;
    }

    // 4. Recurrence
    if (filters.recurrence !== 'All' && evt.recurrence !== filters.recurrence) {
      return false;
    }

    // 5. Registration Type
    if (
      filters.registrationTypes.length > 0 &&
      !filters.registrationTypes.includes(evt.registrationType)
    ) {
      return false;
    }

    // 6. Organization Name
    if (filters.selectedOrg && evt.orgName !== filters.selectedOrg) {
      return false;
    }

    // 7. Transit Travel Time in 1 Direction from Designated Location
    if (filters.maxTransitMinutes > 0) {
      const tr = getTransitForEvent(evt, filters.transitHubId);
      if (tr.durationMinutes > filters.maxTransitMinutes) {
        return false;
      }
    }

    // 8. Day of Week Filter (Default: all days)
    if (filters.daysOfWeek && filters.daysOfWeek.length > 0 && filters.daysOfWeek.length < 7) {
      const eventDays = getEventDaysOfWeek(evt);
      const matchesDay = eventDays.some((d) => filters.daysOfWeek.includes(d));
      if (!matchesDay) {
        return false;
      }
    }

    // 9. Activity Hours of Day Filter (Default: all hours)
    if (!filters.allHours && (filters.startHour > 0 || filters.endHour < 24)) {
      const timeRange = getEventTimeRange(evt.timeString || evt.scheduleDetails);
      if (timeRange) {
        const userStartMinutes = filters.startHour * 60;
        const userEndMinutes = filters.endHour * 60;
        const overlaps = timeRange.startMinutes < userEndMinutes && timeRange.endMinutes > userStartMinutes;
        if (!overlaps) {
          return false;
        }
      }
    }

    // 10. Nonprofit Organizations Only
    if (filters.nonprofitOnly && !evt.isNonprofit) {
      return false;
    }

    // 11. Data Source Filter
    if (
      filters.dataSourceFilter &&
      filters.dataSourceFilter !== 'all' &&
      evt.dataSourceId !== filters.dataSourceFilter
    ) {
      return false;
    }

    // 12. Kid & Family Audience Filter ('default' | 'best_for_kids' | 'exclude_kids')
    if (filters.kidFilter === 'best_for_kids' && !isBestForKids(evt)) {
      return false;
    }
    if (filters.kidFilter === 'exclude_kids' && isKidFocusedEvent(evt)) {
      return false;
    }

    // 13. Virtual Filter ('all' | 'virtual_only' | 'in_person_only')
    if (filters.virtualFilter === 'virtual_only' && !isVirtualEvent(evt)) {
      return false;
    }
    if (filters.virtualFilter === 'in_person_only' && isVirtualEvent(evt)) {
      return false;
    }

    // 14. Event Commitment / Duration Length Filter ('all' | 'micro' | 'medium' | 'half_day')
    if (filters.durationFilter && filters.durationFilter !== 'all') {
      const dur = getEventDurationMinutes(evt);
      if (filters.durationFilter === 'micro') {
        if (dur <= 0 || dur > 120) return false;
      } else if (filters.durationFilter === 'medium') {
        if (dur <= 120 || dur >= 180) return false;
      } else if (filters.durationFilter === 'half_day') {
        if (dur < 180) return false;
      }
    }

    // 15. Volunteer Opportunities Filter ('all' | 'volunteer_only' | 'non_volunteer_only')
    if (filters.volunteerFilter === 'volunteer_only' && !isVolunteerEvent(evt)) {
      return false;
    }
    if (filters.volunteerFilter === 'non_volunteer_only' && isVolunteerEvent(evt)) {
      return false;
    }

    return true;
  });

  return sortEventsByDateAscending(filtered);
}

export function useFilteredEvents(events: NatureEvent[], filters: FilterState): NatureEvent[] {
  return useMemo(() => filterEvents(events, filters), [events, filters]);
}
