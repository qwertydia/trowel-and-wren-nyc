/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo } from 'react';
import { NatureEvent, FilterState } from '../types/natureEvents';
import { getTransitForEvent } from '../utils/transitUtils';
import { getEventDaysOfWeek, getEventTimeRange } from '../utils/eventTimeFilters';
import { isBestForKids, isKidFocusedEvent } from '../utils/eventAudienceFilters';

export function filterEvents(events: NatureEvent[], filters: FilterState): NatureEvent[] {
  return events.filter((evt) => {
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
    if (filters.dataSourceFilter && filters.dataSourceFilter !== 'all') {
      if (
        filters.dataSourceFilter === 'greenthumb-opendata' ||
        filters.dataSourceFilter === 'nycparks-opendata' ||
        filters.dataSourceFilter === 'nycparks-permits-opendata' ||
        filters.dataSourceFilter === 'harlem-grown' ||
        filters.dataSourceFilter === 'van-cortlandt-alliance' ||
        filters.dataSourceFilter === 'les-ecology-center' ||
        filters.dataSourceFilter === 'central-park-winter-birding'
      ) {
        if (evt.dataSourceId !== filters.dataSourceFilter) {
          return false;
        }
      }
    }

    // 12. Kid & Family Audience Filter ('default' | 'best_for_kids' | 'exclude_kids')
    if (filters.kidFilter === 'best_for_kids' && !isBestForKids(evt)) {
      return false;
    }
    if (filters.kidFilter === 'exclude_kids' && isKidFocusedEvent(evt)) {
      return false;
    }

    return true;
  });
}

export function useFilteredEvents(events: NatureEvent[], filters: FilterState): NatureEvent[] {
  return useMemo(() => filterEvents(events, filters), [events, filters]);
}
