/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ActivityType, NatureEvent, LocationType } from '../../types/natureEvents.ts';
import { formatLocalISODate, getCurrentWeekendRange } from '../../utils/eventTimeFilters.ts';
import {
  cleanFeedDescription,
  calculateTransitEstimates,
  classifyRecurrence,
  parseEventTimeRange,
} from '../geocoding.ts';

function resolveHarlemGrownActivityType(title: string): ActivityType {
  if (/\b(tree|orchard|arbor|mulch)\b/i.test(title)) {
    return 'Tree Care & Forestry';
  }
  if (/\b(workshop|class|training)\b/i.test(title)) {
    return 'Workshops & Education';
  }
  return 'Garden Open Hours & Harvest';
}

const HARLEM_GROWN_VOLUNTEERHUB_PORTAL = 'https://harlemgrown.volunteerhub.com/vv2/#_';
const HARLEM_GROWN_VOLUNTEERHUB_API =
  'https://harlemgrown.volunteerhub.com/internalapi/volunteerview/view/index';

interface VolunteerHubRawEvent {
  id?: number;
  guid?: string;
  name?: string;
  sTime?: string;
  eTime?: string;
  location?: string;
  locationId?: number;
  slotsRemaining?: number;
  showTimePill?: boolean;
  shortDescription?: string;
  longDescription?: string;
}

interface VolunteerHubIndexPayload {
  days?: Array<{
    date?: string;
    events?: VolunteerHubRawEvent[];
  }>;
  mappableLocations?: Array<{
    locationId: number;
    position?: { lat: number; lng: number };
  }>;
  nextBlockUrl?: string | null;
}

function resolveHarlemGrownSiteMeta(
  rawLocation: string,
  locationId: number | undefined,
  mappableMap: Map<number, { lat: number; lng: number }>,
  eventTitle: string
): {
  venueName: string;
  address: string;
  coordinates: { lat: number; lng: number };
  nearestSubway: string;
  locationType: LocationType;
} {
  const lowerLoc = (rawLocation || '').toLowerCase();
  const lowerTitle = (eventTitle || '').toLowerCase();
  const liveCoords = locationId !== undefined ? mappableMap.get(locationId) : undefined;

  let venueName = 'Harlem Grown Urban Farm';
  let address = rawLocation ? rawLocation.replace(/,\s*USA$/i, '').trim() : 'Central Harlem, NY';
  let fallbackCoords = { lat: 40.8140325, lng: -73.9429791 };
  let nearestSubway = '135th St (2/3 lines or B/C lines)';

  if (lowerLoc.includes('116 west 134') || lowerLoc.includes('116 w 134')) {
    venueName = 'Harlem Grown 134th Street Farm';
    address = '116 W 134th St, Manhattan, NY 10030';
    fallbackCoords = { lat: 40.8140325, lng: -73.9429791 };
    nearestSubway = '135th St (2/3 lines or B/C lines)';
  } else if (lowerLoc.includes('106 west 134') || lowerLoc.includes('106 w 134')) {
    venueName = 'Harlem Grown 134th St Mushroom & Compost Annex';
    address = '106 W 134th St, Manhattan, NY 10030';
    fallbackCoords = { lat: 40.8135882, lng: -73.9422378 };
    nearestSubway = '135th St (2/3 lines or B/C lines)';
  } else if (lowerLoc.includes('77 west 127') || lowerLoc.includes('77 w 127')) {
    venueName = 'Harlem Grown 127th Street Farm';
    address = '77 W 127th St, Manhattan, NY 10027';
    fallbackCoords = { lat: 40.8089864, lng: -73.9437567 };
    nearestSubway = '125th St (2/3 lines or A/B/C/D lines)';
  } else if (lowerLoc.includes('34 w 131') || lowerLoc.includes('34 west 131')) {
    venueName = 'Harlem Grown 131st Street Farm';
    address = '34 W 131st St, Manhattan, NY 10037';
    fallbackCoords = { lat: 40.810721, lng: -73.9411631 };
    nearestSubway = '135th St (2/3 lines) or 125th St (2/3 lines)';
  } else if (lowerLoc.includes('669 malcolm x')) {
    venueName = 'Frederick E. Samuel Community Center Farm Stand';
    address = '669 Malcolm X Blvd, Manhattan, NY 10030';
    fallbackCoords = { lat: 40.8196777, lng: -73.937239 };
    nearestSubway = '145th St (3 line)';
  }

  const locationType: LocationType = lowerTitle.includes('hydroponic')
    ? 'Hydroponic or Aquaponic Farm'
    : 'Urban Farm';

  return {
    venueName,
    address,
    coordinates: liveCoords || fallbackCoords,
    nearestSubway,
    locationType,
  };
}

/**
 * Dynamic Pull from Harlem Grown (501(c)(3) Youth Urban Agriculture in Central Harlem)
 * Fetches live upcoming volunteer opportunities from Harlem Grown's VolunteerHub calendar
 * (`https://harlemgrown.volunteerhub.com/vv2/#_`) and falls back to verified schedules if offline.
 */
export async function fetchHarlemGrownEvents(): Promise<{
  events: NatureEvent[];
  lastModifiedHeader: string | null;
  count: number;
}> {
  let lastModifiedHeader: string | null = new Date().toUTCString();
  const todayStr = formatLocalISODate(new Date());
  const parsedEvents: NatureEvent[] = [];
  const seenGuids = new Set<string>();
  const mappableMap = new Map<number, { lat: number; lng: number }>();

  let nextUrl: string | null = HARLEM_GROWN_VOLUNTEERHUB_API;
  let pagesFetched = 0;

  while (nextUrl && pagesFetched < 3) {
    try {
      const response = await fetch(nextUrl, {
        headers: {
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
      });
      if (!response.ok) break;

      if (pagesFetched === 0) {
        lastModifiedHeader =
          response.headers.get('last-modified') ||
          response.headers.get('date') ||
          lastModifiedHeader;
      }

      const payload = (await response.json()) as VolunteerHubIndexPayload;
      if (Array.isArray(payload.mappableLocations)) {
        for (const loc of payload.mappableLocations) {
          if (loc?.locationId && loc.position?.lat && loc.position?.lng) {
            mappableMap.set(loc.locationId, {
              lat: loc.position.lat,
              lng: loc.position.lng,
            });
          }
        }
      }

      if (Array.isArray(payload.days)) {
        for (const dayEntry of payload.days) {
          for (const ev of dayEntry.events || []) {
            const title = (ev.name || '').replace(/\s+/g, ' ').trim();
            if (!title) continue;

            const uniqueKey = ev.guid || `${ev.id || title}-${ev.sTime || ''}`;
            if (seenGuids.has(uniqueKey)) continue;
            seenGuids.add(uniqueKey);

            const site = resolveHarlemGrownSiteMeta(
              ev.location || '',
              ev.locationId,
              mappableMap,
              title
            );

            const isMidnightPlaceholder =
              ev.showTimePill === false ||
              (Boolean(ev.sTime?.endsWith('T00:00:00')) &&
                Boolean(ev.eTime?.endsWith('T00:00:00')));

            let startDate = ev.sTime ? ev.sTime.split('T')[0] : todayStr;
            let timeStr: string;
            let durationMinutes: number | undefined;

            if (isMidnightPlaceholder) {
              timeStr = title.toLowerCase().includes('morning')
                ? 'Morning Shift (See VolunteerHub)'
                : 'See VolunteerHub for shift hours';
              durationMinutes = 120;
            } else {
              const parsedTime = parseEventTimeRange(ev.sTime, ev.eTime, todayStr);
              startDate = parsedTime.startDate || startDate;
              timeStr = parsedTime.timeString || 'See VolunteerHub';
              durationMinutes = parsedTime.durationMinutes;
            }

            const cleanLong = cleanFeedDescription(ev.longDescription || ev.shortDescription || '');
            const cleanShort = cleanFeedDescription(ev.shortDescription || ev.longDescription || '');
            const shortSummary = cleanShort
              ? cleanShort.length > 155
                ? cleanShort.slice(0, 155) + '...'
                : cleanShort
              : `${title} with Harlem Grown at ${site.venueName}.`;

            const eventSignupUrl = ev.guid
              ? `https://harlemgrown.volunteerhub.com/vv2/event/${ev.guid}`
              : HARLEM_GROWN_VOLUNTEERHUB_PORTAL;

            const slotsNote =
              typeof ev.slotsRemaining === 'number'
                ? ` (${ev.slotsRemaining} volunteer ${ev.slotsRemaining === 1 ? 'slot' : 'slots'} remaining)`
                : '';

            parsedEvents.push({
              id: `harlem-grown-vh-${ev.guid || ev.id || parsedEvents.length}`,
              title,
              orgName: 'Harlem Grown',
              orgWebsite: 'https://www.harlemgrown.org',
              isNonprofit: true,
              nonprofitType: '501(c)(3) Nonprofit',
              isVolunteer: true,
              borough: 'Manhattan',
              neighborhood: 'Central Harlem',
              venueName: site.venueName,
              address: site.address,
              coordinates: site.coordinates,
              locationType: site.locationType,
              activityType: resolveHarlemGrownActivityType(title),
              recurrence: classifyRecurrence(title, '', cleanLong || shortSummary),
              scheduleDetails: `${startDate}, ${timeStr}`,
              nextDate: startDate,
              timeString: timeStr,
              durationMinutes,
              registrationType: 'Free RSVP Required',
              signUpUrl: eventSignupUrl,
              shortSummary,
              description: cleanLong || shortSummary,
              nearestSubway: site.nearestSubway,
              transitEstimates: calculateTransitEstimates(
                site.coordinates.lat,
                site.coordinates.lng,
                'Manhattan',
                site.venueName
              ),
              dataSourceId: 'harlem-grown',
              dataSourceName: 'Harlem Grown (VolunteerHub API)',
              dataSourceUrl: HARLEM_GROWN_VOLUNTEERHUB_PORTAL,
              parkUrl: HARLEM_GROWN_VOLUNTEERHUB_PORTAL,
              sourceRecordId: ev.guid || (ev.id ? String(ev.id) : undefined),
              lastFetchedAt: new Date().toISOString(),
              scheduleVerification: 'confirmed',
              verificationNote: `Live Harlem Grown VolunteerHub calendar shift${slotsNote}.`,
            });
          }
        }
      }

      if (payload.nextBlockUrl) {
        nextUrl = payload.nextBlockUrl.startsWith('http')
          ? payload.nextBlockUrl
          : `https://harlemgrown.volunteerhub.com/internalapi${payload.nextBlockUrl}`;
      } else {
        nextUrl = null;
      }
      pagesFetched += 1;
    } catch {
      nextUrl = null;
    }
  }

  // Fallback to verified recurring schedules only if the live VolunteerHub API returned zero shifts
  if (parsedEvents.length === 0) {
    const weekendRange = getCurrentWeekendRange();
    const nextSaturday = weekendRange.saturdayStr;
    const farm134Coords = { lat: 40.8140325, lng: -73.9429791 };
    const farm127Coords = { lat: 40.8089864, lng: -73.9437567 };

    parsedEvents.push(
      {
        id: `harlem-grown-sat-134-${nextSaturday}`,
        title: 'Saturdays on the Farm: Urban Agriculture & Youth Education',
        orgName: 'Harlem Grown',
        orgWebsite: 'https://www.harlemgrown.org',
        isNonprofit: true,
        nonprofitType: '501(c)(3) Nonprofit',
        isVolunteer: true,
        borough: 'Manhattan',
        neighborhood: 'Central Harlem',
        venueName: 'Harlem Grown 134th Street Farm',
        address: '116 W 134th St, Manhattan, NY 10030',
        coordinates: farm134Coords,
        locationType: 'Urban Farm',
        activityType: 'Garden Open Hours & Harvest',
        recurrence: 'Weekly',
        scheduleDetails: 'Every Saturday, 10:00 AM – 3:00 PM',
        nextDate: nextSaturday,
        timeString: '10:00 AM – 3:00 PM',
        durationMinutes: 300,
        registrationType: 'Free RSVP Required',
        signUpUrl: HARLEM_GROWN_VOLUNTEERHUB_PORTAL,
        shortSummary:
          'Free hands-on urban farming, soil health maintenance, and youth agricultural activities at Harlem Grown’s flagship 134th Street farm.',
        description:
          'Join Harlem Grown on the farm! Volunteers work alongside staff and neighborhood youth tending hydroponic systems, aerating compost, and weeding raised vegetable beds. Wear closed-toe shoes and bring water.',
        nearestSubway: '135th St (2/3 lines or B/C lines)',
        transitEstimates: calculateTransitEstimates(
          farm134Coords.lat,
          farm134Coords.lng,
          'Manhattan',
          'Harlem Grown 134th St Farm'
        ),
        dataSourceId: 'harlem-grown',
        dataSourceName: 'Harlem Grown (VolunteerHub API)',
        dataSourceUrl: HARLEM_GROWN_VOLUNTEERHUB_PORTAL,
        parkUrl: HARLEM_GROWN_VOLUNTEERHUB_PORTAL,
        sourceRecordId: 'hg-weekly-sat-134',
        lastFetchedAt: new Date().toISOString(),
        scheduleVerification: 'needs_confirmation',
        verificationNote: 'Fallback schedule — check VolunteerHub for current shift openings.',
      },
      {
        id: `harlem-grown-sat-127-${nextSaturday}`,
        title: 'Saturdays on the Farm: Raised Bed Stewardship & Harvest',
        orgName: 'Harlem Grown',
        orgWebsite: 'https://www.harlemgrown.org',
        isNonprofit: true,
        nonprofitType: '501(c)(3) Nonprofit',
        isVolunteer: true,
        borough: 'Manhattan',
        neighborhood: 'Central Harlem',
        venueName: 'Harlem Grown 127th Street Farm',
        address: '77 W 127th St, Manhattan, NY 10027',
        coordinates: farm127Coords,
        locationType: 'Urban Farm',
        activityType: 'Garden Open Hours & Harvest',
        recurrence: 'Weekly',
        scheduleDetails: 'Every Saturday, 10:00 AM – 3:00 PM',
        nextDate: nextSaturday,
        timeString: '10:00 AM – 3:00 PM',
        durationMinutes: 300,
        registrationType: 'Free RSVP Required',
        signUpUrl: HARLEM_GROWN_VOLUNTEERHUB_PORTAL,
        shortSummary:
          'Community urban farming workday on 127th Street focusing on organic crop cultivation and farm stand prep.',
        description:
          'Support local food production in Central Harlem at the 127th Street Farm. Tasks include seeding, transplanting seedlings, compost distribution, and bed preparation.',
        nearestSubway: '125th St (2/3 lines or A/B/C/D lines)',
        transitEstimates: calculateTransitEstimates(
          farm127Coords.lat,
          farm127Coords.lng,
          'Manhattan',
          'Harlem Grown 127th St Farm'
        ),
        dataSourceId: 'harlem-grown',
        dataSourceName: 'Harlem Grown (VolunteerHub API)',
        dataSourceUrl: HARLEM_GROWN_VOLUNTEERHUB_PORTAL,
        parkUrl: HARLEM_GROWN_VOLUNTEERHUB_PORTAL,
        sourceRecordId: 'hg-weekly-sat-127',
        lastFetchedAt: new Date().toISOString(),
        scheduleVerification: 'needs_confirmation',
        verificationNote: 'Fallback schedule — check VolunteerHub for current shift openings.',
      },
      {
        id: 'harlem-grown-weekday-134',
        title: 'Weekday Farm Stewardship & Composting',
        orgName: 'Harlem Grown',
        orgWebsite: 'https://www.harlemgrown.org',
        isNonprofit: true,
        nonprofitType: '501(c)(3) Nonprofit',
        isVolunteer: true,
        borough: 'Manhattan',
        neighborhood: 'Central Harlem',
        venueName: 'Harlem Grown 134th Street Farm',
        address: '116 W 134th St, Manhattan, NY 10030',
        coordinates: farm134Coords,
        locationType: 'Urban Farm',
        activityType: 'Garden Open Hours & Harvest',
        recurrence: 'Weekly',
        scheduleDetails: 'Every Monday–Thursday, 2:00 PM – 4:00 PM',
        nextDate: todayStr,
        timeString: '2:00 PM – 4:00 PM',
        durationMinutes: 120,
        registrationType: 'Free RSVP Required',
        signUpUrl: HARLEM_GROWN_VOLUNTEERHUB_PORTAL,
        shortSummary:
          'Weekday afternoon farming shifts supporting food scrap collection, crop maintenance, and greenhouse operations.',
        description:
          'Assist farm managers during weekday open hours (Monday–Thursday). Volunteer tasks vary by season and include compost turning, bed maintenance, seed starting, and farm stand food preparation.',
        nearestSubway: '135th St (2/3 lines or B/C lines)',
        transitEstimates: calculateTransitEstimates(
          farm134Coords.lat,
          farm134Coords.lng,
          'Manhattan',
          'Harlem Grown 134th St Farm'
        ),
        dataSourceId: 'harlem-grown',
        dataSourceName: 'Harlem Grown (VolunteerHub API)',
        dataSourceUrl: HARLEM_GROWN_VOLUNTEERHUB_PORTAL,
        parkUrl: HARLEM_GROWN_VOLUNTEERHUB_PORTAL,
        sourceRecordId: 'hg-weekday-shifts',
        lastFetchedAt: new Date().toISOString(),
        scheduleVerification: 'needs_confirmation',
        verificationNote:
          'Fallback weekday schedule (Monday–Thursday) — see VolunteerHub for current shift openings.',
      }
    );
  }

  return {
    events: parsedEvents,
    lastModifiedHeader,
    count: parsedEvents.length,
  };
}
