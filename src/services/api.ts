/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { DataSourceMetadata, DynamicPullOptions } from '../types/dataSources.ts';
import type { NatureEvent, Borough, LocationType, ActivityType, RecurrenceType, RegistrationType } from '../types/natureEvents.ts';
import { TRANSIT_HUBS } from '../data/transitHubs.ts';
import { formatLocalISODate, getCurrentWeekendRange } from '../utils/eventTimeFilters.ts';
import {
  parseBoroughCode,
  formatDateToFriendly,
  cleanFeedDescription,
  computeDurationFromHoursString,
  isValidOpenHours,
  normalizeGardenName,
  inferBoroughFromCoords,
  getBoroughCenter,
  calculateTransitEstimates,
  resolveParkCoordinates,
  classifyParkActivityType,
  classifyParkLocationType,
  parseCoordinatePair,
  parseEventTimeRange,
} from './geocoding.ts';
import {
  areSameParksSession,
  deduplicatePermittedAgainstPublic,
  createEventContentKey,
} from './deduplication.ts';
import { KNOWN_PARKS } from '../data/knownParks.ts';
import { KNOWN_GARDENS } from '../data/knownGardens.ts';

export { KNOWN_PARKS, KNOWN_GARDENS };

export function extractLastModifiedHeader(response: Response): string {
  return (
    response.headers.get('x-soda2-truth-last-modified') ||
    response.headers.get('last-modified') ||
    new Date().toUTCString()
  );
}

export const INITIAL_DATA_SOURCES: Record<string, DataSourceMetadata> = {
  'greenthumb-opendata': {
    id: 'greenthumb-opendata',
    name: 'NYC Parks GreenThumb Garden Directory',
    shortName: 'GreenThumb OpenData',
    publisher: 'NYC Parks & Recreation / NYC Open Data',
    agency: 'Department of Parks and Recreation (GreenThumb)',
    portalUrl: 'https://data.cityofnewyork.us/Environment/GreenThumb-Garden-Info/p78i-pat6',
    endpointUrl: 'https://data.cityofnewyork.us/resource/p78i-pat6.json',
    datasetId: 'p78i-pat6',
    type: 'live_api',
    format: 'SODA 2.0 REST API (JSON)',
    sourceLastUpdated: 'Sep 23, 2026, 2:02 PM GMT',
    lastPulledAt: null,
    recordCount: 0,
    status: 'idle',
    statusMessage: 'Ready for on-demand pull from NYC OpenData',
    updateFrequency: 'Weekly (Updated Live)',
    description: 'Citywide registry of over 500 active community gardens supported by NYC Parks GreenThumb, the largest urban gardening program in the United States. Includes garden names, public open hours (Saturdays/Sundays/weekdays), street addresses, and geographic coordinates.',
    fieldsUsed: ['gardenname', 'address', 'borough', 'lat', 'lon', 'openhrssa', 'openhrssu', 'openhrsf', 'parksid', 'status', 'crossstreets'],
  },
  'nycparks-opendata': {
    id: 'nycparks-opendata',
    name: 'NYC Parks Public Events (Upcoming 14 Days)',
    shortName: 'NYC Parks Public Events',
    publisher: 'NYC Department of Parks and Recreation / NYC Open Data',
    agency: 'Department of Parks and Recreation (Urban Park Rangers, Forestry & Public Programs)',
    portalUrl: 'https://data.cityofnewyork.us/City-Government/NYC-Parks-Public-Events-Upcoming-14-Days/w3wp-dpdi',
    endpointUrl: 'https://data.cityofnewyork.us/resource/w3wp-dpdi.json',
    datasetId: 'w3wp-dpdi',
    type: 'live_api',
    format: 'SODA 2.0 REST API (JSON)',
    sourceLastUpdated: 'Live Daily Feed',
    lastPulledAt: null,
    recordCount: 0,
    status: 'idle',
    statusMessage: 'Ready for on-demand pull from NYC OpenData',
    updateFrequency: 'Daily (14-Day Window)',
    description: 'Official NYC Parks public calendar for the upcoming 14 days, including Urban Park Rangers tours, birding walks, forestry workshops, and volunteer stewardship. Includes rich descriptions, category tags, RSVP links, and exact coordinates.',
    fieldsUsed: ['title', 'description', 'link', 'registration_url', 'parknames', 'location', 'coordinates', 'starttime', 'endtime', 'categories', 'parkids', 'guid'],
  },
  'nycparks-permits-opendata': {
    id: 'nycparks-permits-opendata',
    name: 'NYC Parks Permitted Special Events (30-Day Lookahead)',
    shortName: 'NYC Parks Permitted Events',
    publisher: 'NYC Mayor’s Office of Citywide Event Coordination (CECM) / NYC Open Data',
    agency: 'Department of Parks and Recreation (Permitted Special Events)',
    portalUrl: 'https://data.cityofnewyork.us/City-Government/NYC-Permitted-Event-Information/tvpp-9vvx',
    endpointUrl: 'https://data.cityofnewyork.us/resource/tvpp-9vvx.json',
    datasetId: 'tvpp-9vvx',
    type: 'live_api',
    format: 'SODA 2.0 REST API (JSON)',
    sourceLastUpdated: 'Live Daily Feed',
    lastPulledAt: null,
    recordCount: 0,
    status: 'idle',
    statusMessage: 'Ready for on-demand pull from NYC OpenData',
    updateFrequency: 'Daily (30-Day Window)',
    description: 'Permitted special events in NYC Parks filtered to nature, community gardens, hikes, birding, and stewardship across a 30-day lookahead. Complements w3wp-dpdi by adding external permitted events and dates beyond 14 days (deduplicated against Public Events).',
    fieldsUsed: ['event_id', 'event_name', 'event_agency', 'event_type', 'event_borough', 'event_location', 'start_date_time', 'end_date_time'],
  },
  'harlem-grown': {
    id: 'harlem-grown',
    name: 'Harlem Grown Urban Agriculture & Youth Education',
    shortName: 'Harlem Grown',
    publisher: 'Harlem Grown (501(c)(3) Nonprofit)',
    agency: 'Harlem Grown Urban Farms & Greenhouses',
    portalUrl: 'https://harlemgrown.volunteerhub.com/vv2/#_',
    endpointUrl: 'https://harlemgrown.volunteerhub.com/internalapi/volunteerview/view/index',
    type: 'live_api',
    format: 'VolunteerHub REST API (JSON)',
    sourceLastUpdated: 'Live Feed',
    lastPulledAt: null,
    recordCount: 0,
    status: 'idle',
    statusMessage: 'Ready for on-demand pull from Harlem Grown VolunteerHub',
    updateFrequency: 'Live Calendar (6h Auto-Sync)',
    description: 'Youth-centered urban agriculture nonprofit in Central Harlem operating soil-based urban farms, hydroponic greenhouses, mushroom cultivation, community composting, and neighborhood farm stands across 134th, 131st, and 127th Streets.',
    fieldsUsed: ['days[].events', 'guid', 'name', 'sTime', 'eTime', 'location', 'mappableLocations', 'slotsRemaining', 'shortDescription', 'longDescription'],
  },
  'van-cortlandt-alliance': {
    id: 'van-cortlandt-alliance',
    name: 'Van Cortlandt Park Alliance Calendar',
    shortName: 'Van Cortlandt Park Alliance',
    publisher: 'Van Cortlandt Park Alliance (501(c)(3) Nonprofit)',
    agency: 'Van Cortlandt Park Alliance Conservancy',
    portalUrl: 'https://vancortlandt.org/calendar-of-events/',
    endpointUrl: 'https://vancortlandt.org/wp-json/tribe/events/v1/events',
    type: 'live_api',
    format: 'The Events Calendar REST API (JSON)',
    sourceLastUpdated: 'Live Feed',
    lastPulledAt: null,
    recordCount: 0,
    status: 'idle',
    statusMessage: 'Ready for on-demand pull from Van Cortlandt Park Alliance',
    updateFrequency: 'Live Calendar (6h Auto-Sync)',
    description: 'Forest restoration, trail stewardship, urban farming, birding, and seasonal nature walks hosted by the Van Cortlandt Park Alliance in the Bronx.',
    fieldsUsed: ['id', 'title', 'url', 'description', 'start_date', 'end_date', 'all_day', 'categories', 'venue', 'cost', 'is_virtual'],
  },
};

/**
 * Resolves a specific NYC Parks date calendar or park calendar URL as a fallback
 * when a permit feed record does not yet have an individual event page in w3wp-dpdi.
 */
export function resolveParksEventSpecificUrl(
  eventName: string,
  location: string,
  startDate?: string
): string {
  const normLocation = (location || '').toLowerCase();
  const normName = (eventName || '').toLowerCase();

  if (startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
    return `https://www.nycgovparks.org/events/${startDate.replace(/-/g, '/')}`;
  }

  for (const [key, slug] of Object.entries(KNOWN_PARKS)) {
    if (normLocation.includes(key) || normName.includes(key)) {
      return `https://www.nycgovparks.org/parks/${slug}/events`;
    }
  }

  if (normName.includes('volunteer') || normLocation.includes('volunteer')) {
    return 'https://www.nycgovparks.org/events/volunteer';
  }
  if (normName.includes('nature') || normName.includes('bird') || normName.includes('tree')) {
    return 'https://www.nycgovparks.org/events/nature';
  }

  return 'https://www.nycgovparks.org/events';
}

/**
 * Resolves accurate volunteer and organization links for community gardens.
 */
export function resolveGardenVolunteerLinks(gardenName: string, parksId: string): {
  volunteerUrl: string;
  websiteUrl: string;
  parksVolunteerUrl: string;
} {
  const normName = (gardenName || '').toLowerCase().trim();
  const normId = (parksId || '').toLowerCase().trim();

  if (normId && KNOWN_GARDENS[normId]) {
    const match = KNOWN_GARDENS[normId];
    return {
      volunteerUrl: match.volunteerUrl,
      websiteUrl: match.websiteUrl,
      parksVolunteerUrl: match.volunteerUrl,
    };
  }

  for (const [key, val] of Object.entries(KNOWN_GARDENS)) {
    if (normName.includes(key)) {
      return {
        volunteerUrl: val.volunteerUrl,
        websiteUrl: val.websiteUrl,
        parksVolunteerUrl: val.volunteerUrl,
      };
    }
  }

  const greenthumbDirectoryUrl = 'https://www.nycgovparks.org/greenthumb/community-gardens';

  return {
    volunteerUrl: greenthumbDirectoryUrl,
    websiteUrl: 'https://www.nycgovparks.org/greenthumb',
    parksVolunteerUrl: greenthumbDirectoryUrl,
  };
}

export function extractSocrataUrl(value: unknown): string | null {
  let raw = '';
  if (typeof value === 'string') {
    raw = value.trim();
  } else if (value && typeof value === 'object' && typeof (value as { url?: unknown }).url === 'string') {
    raw = ((value as { url: string }).url || '').trim();
  }
  if (!raw || !/^https?:\/\//i.test(raw)) return null;
  if (/^http:\/\/(www\.)?nycgovparks\.org/i.test(raw)) {
    return raw.replace(/^http:\/\//i, 'https://');
  }
  return raw;
}

/**
 * Dynamic Pull from NYC Parks GreenThumb Garden Directory (SODA endpoint: p78i-pat6)
 */
export async function fetchGreenThumbGardens(options: DynamicPullOptions = {}): Promise<{
  events: NatureEvent[];
  lastModifiedHeader: string | null;
  count: number;
}> {
  const limit = options.batchSize || 500;
  const offset = options.offset || 0;
  
  const soqlWhere = "status='Active' AND lat IS NOT NULL AND lon IS NOT NULL";
  const url = `https://data.cityofnewyork.us/resource/p78i-pat6.json?$where=${encodeURIComponent(
    soqlWhere
  )}&$limit=${limit}&$offset=${offset}&$order=gardenname%20ASC`;

  const volunteerDirUrl = 'https://data.cityofnewyork.us/resource/cjw9-h5zw.json?$limit=1000';

  const [response, dirResponse] = await Promise.all([
    fetch(url, { headers: { Accept: 'application/json' } }),
    fetch(volunteerDirUrl, { headers: { Accept: 'application/json' } }).catch(() => null),
  ]);

  if (!response.ok) {
    throw new Error(`NYC OpenData responded with status ${response.status}: ${response.statusText}`);
  }

  const lastModifiedHeader = extractLastModifiedHeader(response);

  const records = await response.json();

  const volunteerGroupByPropId = new Map<string, any>();
  const volunteerGroupByName = new Map<string, any>();

  if (dirResponse && dirResponse.ok) {
    try {
      const dirRecords = await dirResponse.json();
      if (Array.isArray(dirRecords)) {
        for (const entry of dirRecords) {
          const propIds = typeof entry.prop_ids === 'string' ? entry.prop_ids.split(',') : [];
          for (const rawId of propIds) {
            const cleanId = rawId.trim().toUpperCase();
            if (cleanId && !volunteerGroupByPropId.has(cleanId)) {
              volunteerGroupByPropId.set(cleanId, entry);
            }
          }
          if (typeof entry.name === 'string' && entry.name.trim()) {
            const normName = normalizeGardenName(entry.name);
            if (normName && !volunteerGroupByName.has(normName)) {
              volunteerGroupByName.set(normName, entry);
            }
          }
        }
      }
    } catch {
      // Non-fatal
    }
  }

  const weekendRange = getCurrentWeekendRange();
  const todayStr = formatLocalISODate(new Date());

  const events: NatureEvent[] = records.map((record: any, idx: number) => {
    const borough = parseBoroughCode(record.borough);
    const lat = parseFloat(record.lat);
    const lng = parseFloat(record.lon);
    const gardenName = record.gardenname || 'GreenThumb Community Garden';
    const rawAddress = (record.address || '').trim();
    const address = rawAddress
      ? /,\s*ny\b/i.test(rawAddress)
        ? rawAddress
        : `${rawAddress}, ${borough}, NY`
      : `${record.crossstreets || gardenName}, ${borough}, NY`;
    const parksId = (record.parksid || '').trim();

    const dirEntry =
      (parksId && volunteerGroupByPropId.get(parksId.toUpperCase())) ||
      volunteerGroupByName.get(normalizeGardenName(gardenName));

    const dayEntries: Array<{ day: string; hours: string }> = [
      { day: 'Monday', hours: record.openhrsm || dirEntry?.garden_mon_hours },
      { day: 'Tuesday', hours: record.openhrstu || record.openhrst || dirEntry?.garden_tues_hours },
      { day: 'Wednesday', hours: record.openhrsw || dirEntry?.garden_wed_hours },
      { day: 'Thursday', hours: record.openhrsth || dirEntry?.garden_thurs_hours },
      { day: 'Friday', hours: record.openhrsf || dirEntry?.garden_fri_ours },
      { day: 'Saturday', hours: record.openhrssa || dirEntry?.garden_sat_hours },
      { day: 'Sunday', hours: record.openhrssu || dirEntry?.garden_sun_hours },
    ].filter((entry) => isValidOpenHours(entry.hours));

    const scheduleStr =
      dayEntries.length > 0
        ? `Every ${dayEntries.map((d) => `${d.day} (${d.hours.trim()})`).join(', ')}`
        : '';

    const rawSat = record.openhrssa || dirEntry?.garden_sat_hours;
    const rawSun = record.openhrssu || dirEntry?.garden_sun_hours;
    const openSat = isValidOpenHours(rawSat) ? rawSat.trim() : '';
    const openSun = isValidOpenHours(rawSun) ? rawSun.trim() : '';
    const timeStr = openSat || openSun || dayEntries[0]?.hours?.trim() || '';
    const durationMins = computeDurationFromHoursString(timeStr);
    const computedNextDate = openSat
      ? weekendRange.saturdayStr
      : openSun
      ? weekendRange.sundayStr
      : todayStr;

    const baseEstimates = calculateTransitEstimates(lat, lng, borough, gardenName);

    const resolvedLinks = resolveGardenVolunteerLinks(gardenName, parksId);
    const directoryUrl = extractSocrataUrl(dirEntry?.url);
    const externalWebsite = extractSocrataUrl(dirEntry?.website);

    const officialParkUrl = directoryUrl || resolvedLinks.parksVolunteerUrl;
    const primarySignUpUrl = externalWebsite || directoryUrl || resolvedLinks.volunteerUrl;
    const orgWebsiteUrl =
      externalWebsite ||
      (resolvedLinks.websiteUrl !== 'https://www.nycgovparks.org/greenthumb'
        ? resolvedLinks.websiteUrl
        : directoryUrl || 'https://www.nycgovparks.org/greenthumb/community-gardens');

    const rawDirDesc = cleanFeedDescription(dirEntry?.description);

    return {
      id: `opendata-gt-${parksId || offset + idx}`,
      title: `${gardenName} Community Garden Open Hours & Stewardship`,
      orgName: 'GreenThumb (NYC Parks)',
      orgWebsite: orgWebsiteUrl,
      isNonprofit: true,
      nonprofitType: 'NYC Parks Community Land Initiative',
      borough,
      neighborhood: record.nta ? record.nta.replace('/', '').trim() : borough,
      venueName: gardenName,
      address,
      coordinates: { lat, lng },
      locationType: 'Community Garden' as LocationType,
      activityType: 'Garden Open Hours & Harvest' as ActivityType,
      recurrence: (dayEntries.length > 0 ? 'Weekly' : 'Seasonal Ongoing') as RecurrenceType,
      scheduleDetails: scheduleStr,
      nextDate: computedNextDate,
      timeString: timeStr,
      durationMinutes: durationMins,
      registrationType: 'Drop-in (No RSVP)' as RegistrationType,
      signUpUrl: primarySignUpUrl,
      shortSummary: rawDirDesc
        ? rawDirDesc.length > 155
          ? rawDirDesc.slice(0, 155) + '...'
          : rawDirDesc
        : '',
      description: rawDirDesc,
      nearestSubway: '',
      transitEstimates: baseEstimates,
      dataSourceId: 'greenthumb-opendata',
      dataSourceName: 'NYC Parks GreenThumb (OpenData)',
      dataSourceUrl: 'https://data.cityofnewyork.us/Environment/GreenThumb-Garden-Info/p78i-pat6',
      parkUrl: officialParkUrl,
      sourceRecordId: parksId || String(idx),
      lastFetchedAt: new Date().toISOString(),
      scheduleVerification: 'needs_confirmation',
      verificationNote: 'Standard GreenThumb open-hours season runs April 1 – October 31. Check the official garden page to confirm it is currently open before adding to your calendar.',
    };
  });

  return {
    events,
    lastModifiedHeader,
    count: events.length,
  };
}

/**
 * Dynamic Pull from NYC Parks Public Events (Upcoming 14 Days: w3wp-dpdi)
 */
export async function fetchNYCParksPublicEvents(options: DynamicPullOptions = {}): Promise<{
  events: NatureEvent[];
  lastModifiedHeader: string | null;
  count: number;
}> {
  const limit = options.batchSize || 500;
  const offset = options.offset || 0;
  const todayStr = formatLocalISODate(new Date());
  const todayISOStart = `${todayStr}T00:00:00.000`;

  const thirtyDaysLater = new Date();
  thirtyDaysLater.setDate(thirtyDaysLater.getDate() + 30);
  const thirtyDaysISOEnd = `${formatLocalISODate(thirtyDaysLater)}T23:59:59.000`;

  const soqlParksWhere = `starttime >= '${todayISOStart}' AND starttime <= '${thirtyDaysISOEnd}' AND NOT lower(title) like 'canceled%' AND NOT lower(title) like '%museum exhibit%' AND NOT lower(title) like '%gallery exhibit%' AND (lower(categories) like '%nature%' OR lower(categories) like '%garden%' OR lower(categories) like '%volunteer%' OR lower(categories) like '%bird%' OR lower(categories) like '%urban park rangers%' OR lower(categories) like '%waterfront%' OR lower(title) like '%tree%')`;
  const urlPublic14Days = `https://data.cityofnewyork.us/resource/w3wp-dpdi.json?$where=${encodeURIComponent(
    soqlParksWhere
  )}&$order=starttime%20ASC&$limit=${limit}&$offset=${offset}`;

  const response = await fetch(urlPublic14Days, { headers: { Accept: 'application/json' } });
  if (!response.ok) {
    throw new Error(`NYC Parks Public Events API responded with status ${response.status}: ${response.statusText}`);
  }

  const lastModifiedHeader = extractLastModifiedHeader(response);

  const records = await response.json();
  const dedupedEvents: NatureEvent[] = [];
  const seenContentKeys = new Map<string, number>();

  if (Array.isArray(records)) {
    records.forEach((record: any, idx: number) => {
      const title = (record.title || 'NYC Parks Community Event').trim();
      const lowerTitle = title.toLowerCase();
      const rawCats = (record.categories || '').toLowerCase();

      // Filter out historic and indoor art/museum exhibitions that do not involve volunteer stewardship
      if (
        (lowerTitle.includes('museum exhibit') ||
          lowerTitle.includes('gallery exhibit') ||
          lowerTitle.startsWith('ongoing museum') ||
          lowerTitle.startsWith('ongoing outdoor museum')) &&
        !lowerTitle.includes('volunteer') &&
        !lowerTitle.includes('steward') &&
        !rawCats.includes('volunteer')
      ) {
        return;
      }

      const rawParkName = (record.parknames || '').trim();
      const rawLocation = (record.location || '').trim();
      const parkId = (record.parkids || '').trim();
      const isVirtual =
        /\b(virtual|online|zoom)\b/i.test(rawLocation) ||
        /virtual\/online|\bvirtual\b/i.test(record.categories || '') ||
        /\((virtual|online)\)/i.test(title);

      const cleanParkName =
        rawParkName && !/^nyc public park$/i.test(rawParkName) ? rawParkName : '';
      const cleanLocation =
        rawLocation && !/^nyc public park$/i.test(rawLocation) ? rawLocation : '';

      const parsedCoords = parseCoordinatePair(record.coordinates);

      let borough: Borough = 'Manhattan';
      if (parkId.startsWith('B')) borough = 'Brooklyn';
      else if (parkId.startsWith('X')) borough = 'Bronx';
      else if (parkId.startsWith('Q')) borough = 'Queens';
      else if (parkId.startsWith('R')) borough = 'Staten Island';
      else if (parkId.startsWith('M')) borough = 'Manhattan';
      else if (parsedCoords) {
        borough = inferBoroughFromCoords(parsedCoords.lat, parsedCoords.lng);
      }

      const coords = parsedCoords || getBoroughCenter(borough);
      const venueName =
        cleanParkName ||
        cleanLocation ||
        (isVirtual ? 'Virtual / Online Event' : '');
      const locationLabel = cleanLocation || cleanParkName || venueName || borough;

      let address = '';
      if (isVirtual) {
        address = cleanLocation || 'Virtual / Online Event';
      } else if (cleanLocation && cleanParkName) {
        if (cleanLocation.toLowerCase().includes(cleanParkName.toLowerCase())) {
          address = `${cleanLocation}, ${borough}, NY`;
        } else {
          address = `${cleanLocation}, ${cleanParkName}, ${borough}, NY`;
        }
      } else if (cleanLocation || cleanParkName) {
        address = `${cleanLocation || cleanParkName}, ${borough}, NY`;
      } else if (parsedCoords) {
        address = `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)} (${borough}, NY)`;
      } else {
        address = `${borough}, NY`;
      }

      const { startDate, timeString: timeStr, durationMinutes: durationMins } =
        parseEventTimeRange(record.starttime, record.endtime, todayStr);

      const actType = classifyParkActivityType(title, record.categories || '');
      const locType = classifyParkLocationType(venueName, locationLabel);

      let eventUrl = `https://www.nycgovparks.org/events/${startDate.replace(/-/g, '/')}`;
      if (record.link && record.link.url) {
        eventUrl = record.link.url.replace(/^http:\/\//, 'https://');
      } else if (record.guid) {
        eventUrl = `https://www.nycgovparks.org/events/guid/${record.guid}`;
      }

      const baseEstimates: Record<string, any> = isVirtual
        ? Object.fromEntries(
            TRANSIT_HUBS.map((hub) => [
              hub.id,
              {
                hubId: hub.id,
                durationMinutes: 0,
                routes: ['Online'],
                description: 'Virtual / Online event — no transit required',
              },
            ])
          )
        : calculateTransitEstimates(coords.lat, coords.lng, borough, locationLabel);

      const regUrl =
        record.registration_url && record.registration_url.url
          ? record.registration_url.url.replace(/^http:\/\//, 'https://')
          : '';
      const parkCalendarUrl = resolveParksEventSpecificUrl(title, venueName);

      const formattedTitle =
        cleanParkName && !title.toLowerCase().includes(cleanParkName.toLowerCase())
          ? `${title} at ${cleanParkName}`
          : title;

      const cleanDesc = cleanFeedDescription(record.description);

      const evt: NatureEvent = {
        id: `nycparks-${record.guid || offset + idx}`,
        title: formattedTitle,
        orgName: 'NYC Parks & Recreation',
        orgWebsite: 'https://www.nycgovparks.org',
        isNonprofit: false,
        nonprofitType: 'NYC Municipal Parks Agency',
        borough,
        neighborhood: cleanParkName || cleanLocation || borough,
        venueName: isVirtual ? cleanLocation || 'Virtual / Online Event' : venueName,
        address,
        isVirtual,
        coordinates: coords,
        locationType: locType,
        activityType: actType,
        recurrence: 'One-time' as RecurrenceType,
        scheduleDetails: timeStr ? `${startDate}, ${timeStr}` : startDate,
        nextDate: startDate,
        timeString: timeStr,
        durationMinutes: durationMins,
        registrationType: regUrl ? ('Free RSVP Required' as RegistrationType) : ('Drop-in (No RSVP)' as RegistrationType),
        signUpUrl: regUrl || eventUrl,
        shortSummary: cleanDesc
          ? cleanDesc.length > 155
            ? cleanDesc.slice(0, 155) + '...'
            : cleanDesc
          : '',
        description: cleanDesc,
        nearestSubway: isVirtual ? 'Online / Virtual Event' : '',
        transitEstimates: baseEstimates,
        dataSourceId: 'nycparks-opendata',
        dataSourceName: 'NYC Parks Public Events (OpenData)',
        dataSourceUrl: 'https://data.cityofnewyork.us/City-Government/NYC-Parks-Public-Events-Upcoming-14-Days/w3wp-dpdi',
        parkUrl: eventUrl || parkCalendarUrl,
        sourceRecordId: record.guid,
        lastFetchedAt: new Date().toISOString(),
        scheduleVerification: 'confirmed',
        verificationNote: 'Confirmed upcoming scheduled session in NYC Parks 14-day public events feed.',
      };

      const contentKey = createEventContentKey(evt);

      const existingIdx = seenContentKeys.get(contentKey);
      if (existingIdx === undefined) {
        seenContentKeys.set(contentKey, dedupedEvents.length);
        dedupedEvents.push(evt);
      }
    });
  }

  dedupedEvents.sort((a, b) => (a.nextDate || '').localeCompare(b.nextDate || ''));

  return {
    events: dedupedEvents,
    lastModifiedHeader,
    count: dedupedEvents.length,
  };
}

/**
 * Dynamic Pull from NYC Permitted Event Information (Upcoming 30 Days: tvpp-9vvx)
 */
export async function fetchNYCParksPermittedEvents(
  options: DynamicPullOptions & { existingPublicEvents?: NatureEvent[] } = {}
): Promise<{
  events: NatureEvent[];
  lastModifiedHeader: string | null;
  count: number;
}> {
  const limit = options.batchSize || 500;
  const offset = options.offset || 0;
  const todayStr = formatLocalISODate(new Date());
  const todayISOStart = `${todayStr}T00:00:00.000`;

  const thirtyDaysLater = new Date();
  thirtyDaysLater.setDate(thirtyDaysLater.getDate() + 30);
  const thirtyDaysISOEnd = `${formatLocalISODate(thirtyDaysLater)}T23:59:59.000`;

  const soqlPermitsWhere = `event_agency='Parks Department' AND event_type='Special Event' AND start_date_time >= '${todayISOStart}' AND start_date_time <= '${thirtyDaysISOEnd}' AND NOT lower(event_name) like '%tree lighting%' AND NOT lower(event_name) like '%treelighting%' AND NOT lower(event_name) like '%christmas%' AND NOT lower(event_name) like '%menorah%' AND NOT lower(event_name) like '%closure%' AND NOT lower(event_name) like '%renovation%' AND NOT lower(event_name) like '%construction%' AND (lower(event_name) like '%garden%' OR lower(event_name) like '%nature%' OR lower(event_name) like '%bird%' OR lower(event_name) like '%volunteer%' OR lower(event_name) like '%steward%' OR lower(event_name) like '%cleanup%' OR lower(event_name) like '%clean up%' OR lower(event_name) like '%compost%' OR lower(event_name) like '%plant%' OR lower(event_name) like '%forest%' OR lower(event_name) like '%tree care%' OR lower(event_name) like '%arbor%' OR lower(event_name) like '%botan%' OR lower(event_name) like '%ecology%' OR lower(event_name) like '%wildlife%' OR lower(event_name) like '%hike%' OR lower(event_name) like '%wetland%' OR lower(event_name) like '%mulch%' OR lower(event_name) like '%urban park ranger%' OR lower(event_name) like '%audubon%')`;
  const urlPermits30Days = `https://data.cityofnewyork.us/resource/tvpp-9vvx.json?$where=${encodeURIComponent(
    soqlPermitsWhere
  )}&$order=start_date_time%20ASC&$limit=${limit}&$offset=${offset}`;

  const urlAllPublicLookup = `https://data.cityofnewyork.us/resource/w3wp-dpdi.json?$where=${encodeURIComponent(
    `starttime >= '${todayISOStart}' AND NOT lower(title) like 'canceled%'`
  )}&$limit=1000`;

  const [permitResp, allPublicResp] = await Promise.all([
    fetch(urlPermits30Days, { headers: { Accept: 'application/json' } }),
    fetch(urlAllPublicLookup, { headers: { Accept: 'application/json' } }).catch(() => null),
  ]);

  if (!permitResp.ok) {
    throw new Error(`NYC Parks Permitted Events API responded with status ${permitResp.status}: ${permitResp.statusText}`);
  }

  const lastModifiedHeader = extractLastModifiedHeader(permitResp);

  const allPublicByDate = new Map<
    string,
    Array<{
      title: string;
      nextDate: string;
      timeString: string;
      venueName: string;
      eventUrl: string;
      regUrl: string;
      description: string;
      coordinates: { lat: number; lng: number } | null;
      guid?: string;
    }>
  >();

  if (allPublicResp && allPublicResp.ok) {
    try {
      const allPubRecords = await allPublicResp.json();
      if (Array.isArray(allPubRecords)) {
        for (const pubRec of allPubRecords) {
          if (!pubRec?.starttime) continue;
          const { startDate: pubDate, timeString: startFormatted } =
            parseEventTimeRange(pubRec.starttime, undefined, todayStr);
          const pubVenue = (pubRec.parknames || pubRec.location || '').trim();
          const pubTitle = (pubRec.title || '').trim();
          const eventUrl = extractSocrataUrl(pubRec.link) || '';
          const regUrl = extractSocrataUrl(pubRec.registration_url) || '';
          const parsedCoords = parseCoordinatePair(pubRec.coordinates);
          const list = allPublicByDate.get(pubDate) || [];
          list.push({
            title: pubTitle,
            nextDate: pubDate,
            timeString: startFormatted,
            venueName: pubVenue,
            eventUrl,
            regUrl,
            description: cleanFeedDescription(pubRec.description),
            coordinates: parsedCoords,
            guid: pubRec.guid,
          });
          allPublicByDate.set(pubDate, list);
        }
      }
    } catch {
      // Non-fatal
    }
  }

  const parkCoordsIndex = new Map<string, { lat: number; lng: number }>();
  if (Array.isArray(options.existingPublicEvents)) {
    for (const pub of options.existingPublicEvents) {
      if (pub.venueName && pub.coordinates && !pub.isVirtual) {
        const key = pub.venueName.toLowerCase().trim();
        if (key && !parkCoordsIndex.has(key)) {
          parkCoordsIndex.set(key, pub.coordinates);
        }
      }
    }
  }

  const permitRecords = await permitResp.json();
  const permitEvents: NatureEvent[] = [];

  if (Array.isArray(permitRecords)) {
    permitRecords.forEach((record: any, idx: number) => {
      const rawBorough = record.event_borough || 'Manhattan';
      const borough = parseBoroughCode(rawBorough);
      const eventName = (record.event_name || 'NYC Parks Event').trim();
      const rawLocation = (record.event_location || '').trim();
      const firstLocationSegment = rawLocation ? rawLocation.split(',')[0].trim() : '';
      const parkBaseName = firstLocationSegment ? firstLocationSegment.split(':')[0].trim() : '';
      const subArea = firstLocationSegment.includes(':')
        ? firstLocationSegment.split(':').slice(1).join(':').trim()
        : '';
      const venueName = parkBaseName || '';
      const address =
        subArea && parkBaseName && !subArea.toLowerCase().includes(parkBaseName.toLowerCase())
          ? `${subArea}, ${parkBaseName}, ${borough}, NY`
          : parkBaseName
          ? `${parkBaseName}, ${borough}, NY`
          : `${borough}, NY`;
      const { startDate, timeString: timeStr, durationMinutes: durationMins } =
        parseEventTimeRange(record.start_date_time, record.end_date_time, todayStr);

      const formattedTitle =
        parkBaseName && !eventName.toLowerCase().includes(parkBaseName.toLowerCase())
          ? `${eventName} at ${parkBaseName}`
          : eventName;

      const sameDatePublic = allPublicByDate.get(startDate) || [];
      const matchedPublic = sameDatePublic.find((pub) =>
        areSameParksSession(
          { title: formattedTitle, nextDate: startDate, timeString: timeStr, venueName },
          pub
        )
      );

      const coords =
        matchedPublic?.coordinates ||
        resolveParkCoordinates(parkBaseName, borough, parkCoordsIndex);
      const baseEstimates = calculateTransitEstimates(coords.lat, coords.lng, borough, venueName || borough);
      const actType = classifyParkActivityType(eventName);
      const locType = classifyParkLocationType(venueName, rawLocation);

      const fallbackUrl = resolveParksEventSpecificUrl(eventName, rawLocation || venueName, startDate);
      const directEventUrl = matchedPublic?.eventUrl || fallbackUrl;
      const directRegUrl = matchedPublic?.regUrl || '';
      const enrichedDesc = matchedPublic?.description || '';

      permitEvents.push({
        id: `opendata-park-${record.event_id || offset + idx}-${startDate}-${idx}`,
        title: formattedTitle,
        orgName: 'NYC Parks & Recreation',
        orgWebsite: 'https://www.nycgovparks.org',
        isNonprofit: false,
        nonprofitType: 'NYC Municipal Parks Agency',
        borough,
        neighborhood: parkBaseName || borough,
        venueName,
        address,
        coordinates: coords,
        locationType: locType,
        activityType: actType,
        recurrence: 'One-time' as RecurrenceType,
        scheduleDetails: timeStr ? `${startDate}, ${timeStr}` : startDate,
        nextDate: startDate,
        timeString: timeStr,
        durationMinutes: durationMins,
        registrationType: directRegUrl
          ? ('Free RSVP Required' as RegistrationType)
          : ('Drop-in (No RSVP)' as RegistrationType),
        signUpUrl: directRegUrl || directEventUrl,
        shortSummary: enrichedDesc
          ? enrichedDesc.length > 155
            ? enrichedDesc.slice(0, 155) + '...'
            : enrichedDesc
          : '',
        description: enrichedDesc,
        nearestSubway: '',
        transitEstimates: baseEstimates,
        dataSourceId: 'nycparks-permits-opendata',
        dataSourceName: 'NYC Parks Permitted Events (OpenData)',
        dataSourceUrl: 'https://data.cityofnewyork.us/City-Government/NYC-Permitted-Event-Information/tvpp-9vvx',
        parkUrl: directEventUrl,
        sourceRecordId: record.event_id,
        lastFetchedAt: new Date().toISOString(),
        scheduleVerification: 'confirmed',
        verificationNote: 'Scheduled permitted parks event (30-day lookahead) from NYC OpenData.',
      });
    });
  }

  const deduped = deduplicatePermittedAgainstPublic(
    options.existingPublicEvents || [],
    permitEvents
  );

  return {
    events: deduped,
    lastModifiedHeader,
    count: deduped.length,
  };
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
              borough: 'Manhattan',
              neighborhood: 'Central Harlem',
              venueName: site.venueName,
              address: site.address,
              coordinates: site.coordinates,
              locationType: site.locationType,
              activityType: 'Volunteer Stewardship',
              recurrence: 'One-time',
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
        borough: 'Manhattan',
        neighborhood: 'Central Harlem',
        venueName: 'Harlem Grown 134th Street Farm',
        address: '116 W 134th St, Manhattan, NY 10030',
        coordinates: farm134Coords,
        locationType: 'Urban Farm',
        activityType: 'Volunteer Stewardship',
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
        borough: 'Manhattan',
        neighborhood: 'Central Harlem',
        venueName: 'Harlem Grown 127th Street Farm',
        address: '77 W 127th St, Manhattan, NY 10027',
        coordinates: farm127Coords,
        locationType: 'Urban Farm',
        activityType: 'Volunteer Stewardship',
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
        borough: 'Manhattan',
        neighborhood: 'Central Harlem',
        venueName: 'Harlem Grown 134th Street Farm',
        address: '116 W 134th St, Manhattan, NY 10030',
        coordinates: farm134Coords,
        locationType: 'Urban Farm',
        activityType: 'Volunteer Stewardship',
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

const VANCORTLANDT_PORTAL_URL = 'https://vancortlandt.org/calendar-of-events/';
const VANCORTLANDT_API_BASE = 'https://vancortlandt.org/wp-json/tribe/events/v1/events';

function extractRsvpUrlFromHtml(html: string): string {
  if (!html) return '';
  const hrefMatches = [...html.matchAll(/href=["'](https?:\/\/[^"']+)["']/gi)].map((m) => m[1]);
  const rsvpHost = hrefMatches.find((u) =>
    /eventbrite\.|volunteerhub\.|signupgenius\.|givepulse\.|tfaforms\.|docs\.google\.com\/forms/i.test(u)
  );
  return rsvpHost || '';
}

/**
 * Dynamic Pull from Van Cortlandt Park Alliance (WordPress The Events Calendar REST API)
 */
export async function fetchVanCortlandtEvents(options: DynamicPullOptions = {}): Promise<{
  events: NatureEvent[];
  lastModifiedHeader: string | null;
  count: number;
}> {
  const perPage = Math.min(options.batchSize || 50, 50);
  const todayStr = formatLocalISODate(new Date());
  const maxDateObj = new Date();
  maxDateObj.setDate(maxDateObj.getDate() + 62);
  const maxDateStr = formatLocalISODate(maxDateObj);

  const parsedEvents: NatureEvent[] = [];
  const seenIds = new Set<string>();
  let lastModifiedHeader: string | null = new Date().toUTCString();

  const requestHeaders = {
    'User-Agent':
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Accept: 'application/json',
    'Accept-Language': 'en-US,en;q=0.9',
  };

  let page = 1;
  let totalPages = 1;
  const maxPages = 5;

  while (page <= totalPages && page <= maxPages) {
    const pageUrl = `${VANCORTLANDT_API_BASE}?start_date=${encodeURIComponent(todayStr)}&per_page=${perPage}&page=${page}&status=publish`;
    const resp = await fetch(pageUrl, { headers: requestHeaders });
    if (!resp.ok) {
      if (page === 1) {
        throw new Error(`Van Cortlandt Park Alliance API responded with status ${resp.status}: ${resp.statusText}`);
      }
      break;
    }

    if (page === 1) {
      lastModifiedHeader = extractLastModifiedHeader(resp);
    }

    const payload = await resp.json();
    totalPages = typeof payload?.total_pages === 'number' ? payload.total_pages : 1;

    const rawEvents = Array.isArray(payload?.events) ? payload.events : [];
    for (const ev of rawEvents) {
      if (!ev || ev.hide_from_listings) continue;

      const title = cleanFeedDescription(ev.title || '');
      if (!title || /^canceled\b/i.test(title)) continue;

      const eventId = String(ev.global_id || ev.id || parsedEvents.length);
      if (seenIds.has(eventId)) continue;
      seenIds.add(eventId);

      const startIsoLike = typeof ev.start_date === 'string' ? ev.start_date.replace(' ', 'T') : '';
      const endIsoLike = typeof ev.end_date === 'string' ? ev.end_date.replace(' ', 'T') : '';
      const parsedTime = parseEventTimeRange(startIsoLike, endIsoLike || undefined, todayStr);
      const startDate = parsedTime.startDate || todayStr;

      if (startDate > maxDateStr) continue;

      const timeStr = ev.all_day ? 'All Day' : parsedTime.timeString || 'See Event Page';
      const durationMinutes = ev.all_day ? undefined : parsedTime.durationMinutes;

      const catNames = Array.isArray(ev.categories)
        ? ev.categories.map((c: any) => c?.name || '').filter(Boolean).join(' | ')
        : '';

      const rawDescription = String(ev.description || ev.excerpt || '');
      const cleanDesc = cleanFeedDescription(rawDescription);
      const shortSummary = cleanDesc
        ? cleanDesc.length > 155
          ? cleanDesc.slice(0, 155) + '...'
          : cleanDesc
        : `${title} hosted by Van Cortlandt Park Alliance.`;

      const isVirtual = Boolean(ev.is_virtual);
      const venueObj = ev.venue && !Array.isArray(ev.venue) ? ev.venue : null;
      const venueName =
        (venueObj?.venue && String(venueObj.venue).trim()) ||
        (isVirtual ? 'Virtual / Online Event' : 'Van Cortlandt Park');

      const lat = venueObj?.geo_lat ? parseFloat(String(venueObj.geo_lat)) : NaN;
      const lng = venueObj?.geo_lng ? parseFloat(String(venueObj.geo_lng)) : NaN;
      const coords =
        Number.isFinite(lat) && Number.isFinite(lng)
          ? { lat, lng }
          : resolveParkCoordinates('van cortlandt park', 'Bronx', new Map());

      const address = isVirtual
        ? 'Virtual / Online Event'
        : venueObj?.address
        ? `${venueObj.address}, Bronx, NY`
        : 'Van Cortlandt Park, Bronx, NY';

      const eventUrl =
        typeof ev.url === 'string' && ev.url.startsWith('http') ? ev.url : VANCORTLANDT_PORTAL_URL;
      const externalRsvp =
        (typeof ev.website === 'string' && ev.website.startsWith('http') ? ev.website : '') ||
        extractRsvpUrlFromHtml(rawDescription);

      const costValues = Array.isArray(ev.cost_details?.values) ? ev.cost_details.values : [];
      const hasPaidCost = costValues.some((v: any) => Number(v) > 0);
      const mentionsRsvp =
        Boolean(externalRsvp) || /\b(rsvp|register|registration|sign up)\b/i.test(cleanDesc);
      const registrationType: RegistrationType = hasPaidCost
        ? 'Paid / Ticketed'
        : mentionsRsvp
        ? 'Free RSVP Required'
        : 'Drop-in (No RSVP)';

      const activityType = classifyParkActivityType(title, catNames);
      const locationType = classifyParkLocationType(venueName, `${title} ${catNames}`);

      const transitEstimates = isVirtual
        ? Object.fromEntries(
            TRANSIT_HUBS.map((hub) => [
              hub.id,
              {
                hubId: hub.id,
                durationMinutes: 0,
                routes: ['Online'],
                description: 'Virtual / Online event — no transit required',
              },
            ])
          )
        : calculateTransitEstimates(coords.lat, coords.lng, 'Bronx', venueName);

      parsedEvents.push({
        id: `vcpa-${ev.id || parsedEvents.length}`,
        title,
        orgName: 'Van Cortlandt Park Alliance',
        orgWebsite: 'https://vancortlandt.org',
        isNonprofit: true,
        nonprofitType: '501(c)(3) Nonprofit Conservancy',
        borough: 'Bronx',
        neighborhood: 'Van Cortlandt Park',
        venueName,
        address,
        isVirtual,
        coordinates: coords,
        locationType,
        activityType,
        recurrence: 'One-time',
        scheduleDetails: `${startDate}, ${timeStr}`,
        nextDate: startDate,
        timeString: timeStr,
        durationMinutes,
        registrationType,
        signUpUrl: externalRsvp || eventUrl,
        shortSummary,
        description: cleanDesc || shortSummary,
        nearestSubway: isVirtual ? 'Online / Virtual Event' : '242nd St – Van Cortlandt Park (1) or Woodlawn (4)',
        transitEstimates,
        dataSourceId: 'van-cortlandt-alliance',
        dataSourceName: 'Van Cortlandt Park Alliance Calendar',
        dataSourceUrl: VANCORTLANDT_PORTAL_URL,
        parkUrl: eventUrl,
        sourceRecordId: ev.id ? String(ev.id) : undefined,
        lastFetchedAt: new Date().toISOString(),
        scheduleVerification: 'confirmed',
        verificationNote: 'Confirmed upcoming scheduled session from Van Cortlandt Park Alliance.',
      });
    }

    page += 1;
  }

  parsedEvents.sort((a, b) => (a.nextDate || '').localeCompare(b.nextDate || ''));

  return {
    events: parsedEvents,
    lastModifiedHeader,
    count: parsedEvents.length,
  };
}

export interface SharedEventsPayload {
  events: NatureEvent[];
  sources: Record<string, DataSourceMetadata>;
  lastSyncedAt: string | null;
  nextScheduledSyncAt: string | null;
  refreshIntervalHours: number;
  syncing: boolean;
}

export async function fetchSharedEventsCache(): Promise<SharedEventsPayload> {
  const response = await fetch('/api/events', {
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error(`Shared events API responded with status ${response.status}`);
  }
  return response.json();
}

export async function refreshSharedEventsCache(options?: {
  batchSize?: number;
  sourceId?: string;
}): Promise<SharedEventsPayload> {
  const response = await fetch('/api/events/refresh', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(options || {}),
  });
  if (!response.ok) {
    const errBody = await response.json().catch(() => ({}));
    throw new Error(errBody?.error || `Refresh API responded with status ${response.status}`);
  }
  return response.json();
}
