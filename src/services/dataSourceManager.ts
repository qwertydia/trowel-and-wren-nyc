import type { DataSourceMetadata, DynamicPullOptions } from '../types/dataSources.ts';
import type { NatureEvent, Borough, LocationType, ActivityType, RecurrenceType, RegistrationType } from '../types/natureEvents.ts';
import { TRANSIT_HUBS } from '../data/transitHubs.ts';
import { formatLocalISODate, getCurrentWeekendRange } from '../utils/eventTimeFilters.ts';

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

  // Prefer the exact date calendar page (e.g. /events/2027/01/01) when available
  if (startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
    return `https://www.nycgovparks.org/events/${startDate.replace(/-/g, '/')}`;
  }

  // Known major park directory slugs on NYC Parks (maps to /parks/<slug>/events)
  const KNOWN_PARKS: Record<string, string> = {
    'central park': 'central-park',
    'prospect park': 'prospect-park',
    'van cortlandt': 'van-cortlandt-park',
    'pelham bay': 'pelham-bay-park',
    'flushing meadows': 'flushing-meadows-corona-park',
    'riverside park': 'riverside-park',
    'inwood hill': 'inwood-hill-park',
    'forest park': 'forest-park',
    'highbridge': 'highbridge-park',
    'fort tryon': 'fort-tryon-park',
    'carl schurz': 'carl-schurz-park',
    'washington square': 'washington-square-park',
    'astoria park': 'astoria-park',
    'mccarren park': 'mccarren-park',
    'wave hill': 'wave-hill',
    'snug harbor': 'snug-harbor-cultural-center-and-botanical-garden',
    'alyssa park': 'alyssa-park',
    'alyssa': 'alyssa-park',
    'harris park': 'harris-park',
    "st. mary's": 'st-marys-park',
    'st marys': 'st-marys-park',
    'crotona park': 'crotona-park',
    'soundview park': 'soundview-park',
    'marine park': 'marine-park',
    'cunningham park': 'cunningham-park',
    'alley pond': 'alley-pond-park',
    'kissena park': 'kissena-park',
    'silver lake park': 'silver-lake-park',
    'clove lakes park': 'clove-lakes-park',
    'morningside park': 'morningside-park',
    'bryant park': 'bryant-park',
  };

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
 * Addresses the discrepancy where NYC OpenData returns internal database keys (e.g. MGT004)
 * while public human-facing volunteer opportunities are published on NYC Parks Volunteer Groups CMS
 * (e.g., https://www.nycgovparks.org/opportunities/volunteer/group/albert-s-garden)
 * and independent garden nonprofit domains (e.g., https://albertsgarden.org).
 */
export function resolveGardenVolunteerLinks(gardenName: string, parksId: string): {
  volunteerUrl: string;
  websiteUrl: string;
  parksVolunteerUrl: string;
} {
  const normName = (gardenName || '').toLowerCase().trim();
  const normId = (parksId || '').toLowerCase().trim();

  // Curated directory for established community gardens and historic green spaces
  const KNOWN_GARDENS: Record<string, { volunteerUrl: string; websiteUrl: string }> = {
    mgt004: {
      volunteerUrl: 'https://albertsgarden.org',
      websiteUrl: 'https://albertsgarden.org',
    },
    albert: {
      volunteerUrl: 'https://albertsgarden.org',
      websiteUrl: 'https://albertsgarden.org',
    },
    mgt001: {
      volunteerUrl: 'https://www.6bcgarden.org/',
      websiteUrl: 'https://www.6bcgarden.org/',
    },
    '6bc': {
      volunteerUrl: 'https://www.6bcgarden.org/',
      websiteUrl: 'https://www.6bcgarden.org/',
    },
    mgt005: {
      volunteerUrl: 'https://www.allpeoplesgarden.org',
      websiteUrl: 'https://www.allpeoplesgarden.org',
    },
    'all people': {
      volunteerUrl: 'https://www.allpeoplesgarden.org',
      websiteUrl: 'https://www.allpeoplesgarden.org',
    },
    'liz christy': {
      volunteerUrl: 'https://www.lizchristygarden.us/volunteer',
      websiteUrl: 'https://www.lizchristygarden.us',
    },
    campos: {
      volunteerUrl: 'https://www.camposcommunitygarden.org',
      websiteUrl: 'https://www.camposcommunitygarden.org',
    },
    'la plaza cultural': {
      volunteerUrl: 'https://laplazacultural.com',
      websiteUrl: 'https://laplazacultural.com',
    },
    'el sol brillante': {
      volunteerUrl: 'https://elsolbrillante.org',
      websiteUrl: 'https://elsolbrillante.org',
    },
    '6th & b': {
      volunteerUrl: 'https://www.6bgarden.org/',
      websiteUrl: 'https://www.6bgarden.org/',
    },
    'east new york farms': {
      volunteerUrl: 'https://www.eastnewyorkfarms.org',
      websiteUrl: 'https://www.eastnewyorkfarms.org',
    },
  };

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

// Map NYC borough codes
function parseBoroughCode(code: string): Borough {
  const norm = (code || '').toUpperCase().trim();
  if (norm === 'M' || norm === 'MANHATTAN') return 'Manhattan';
  if (norm === 'B' || norm === 'K' || norm === 'BROOKLYN' || norm === 'KINGS') return 'Brooklyn';
  if (norm === 'Q' || norm === 'QUEENS') return 'Queens';
  if (norm === 'X' || norm === 'BRONX') return 'Bronx';
  if (norm === 'R' || norm === 'STATEN ISLAND' || norm === 'RICHMOND') return 'Staten Island';
  return 'Manhattan';
}

export function formatDateToFriendly(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      });
    }
  } catch {
    // fallback
  }
  return dateStr;
}

function extractSocrataUrl(value: unknown): string | null {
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

function normalizeGardenName(name: string): string {
  return (name || '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isValidOpenHours(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    !/^closed$/i.test(value.trim())
  );
}

function cleanFeedDescription(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  return raw
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/p>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&rsquo;|&lsquo;/gi, "'")
    .replace(/&rdquo;|&ldquo;/gi, '"')
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, ' ')
    .trim();
}

function computeDurationFromHoursString(hoursStr: string): number | undefined {
  if (!hoursStr) return undefined;
  const parts = hoursStr.split(/[–—-]/);
  if (parts.length < 2) return undefined;
  const parsePart = (raw: string): number | null => {
    const match = raw.trim().match(/(\d{1,2}):?(\d{2})?\s*(AM|PM)?/i);
    if (!match) return null;
    let h = parseInt(match[1], 10);
    const m = match[2] ? parseInt(match[2], 10) : 0;
    const p = match[3] ? match[3].toUpperCase() : null;
    if (p === 'PM' && h < 12) h += 12;
    if (p === 'AM' && h === 12) h = 0;
    return h * 60 + m;
  };
  let start = parsePart(parts[0]);
  let end = parsePart(parts[1]);
  if (start === null || end === null) return undefined;
  const startHasPeriod = /(am|pm)/i.test(parts[0]);
  const endHasPeriod = /(am|pm)/i.test(parts[1]);
  if (!startHasPeriod && endHasPeriod && /pm/i.test(parts[1]) && start < 12 * 60 && start + 12 * 60 < end) {
    start += 12 * 60;
  }
  if (!endHasPeriod && end <= start && end + 12 * 60 > start) {
    end += 12 * 60;
  }
  if (end <= start) end += 12 * 60;
  const diff = end - start;
  return diff > 0 && diff <= 12 * 60 ? diff : undefined;
}

/**
 * Dynamic Pull from NYC Parks GreenThumb Garden Directory (SODA endpoint: p78i-pat6)
 * Enriched with dedicated garden pages, websites, descriptions, and hours from
 * NYC Parks Volunteer Group Directory (SODA endpoint: cjw9-h5zw).
 */
export async function fetchGreenThumbGardens(options: DynamicPullOptions = {}): Promise<{
  events: NatureEvent[];
  lastModifiedHeader: string | null;
  count: number;
}> {
  const limit = options.batchSize || 500;
  const offset = options.offset || 0;
  
  // SoQL Query: Active gardens with coordinates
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

  // Extract real source last modified timestamp from Socrata headers
  const lastModifiedHeader =
    response.headers.get('x-soda2-truth-last-modified') ||
    response.headers.get('last-modified') ||
    new Date().toUTCString();

  const records = await response.json();

  // Index NYC Parks Volunteer Group Directory (cjw9-h5zw) by prop_ids and normalized name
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
      // Non-fatal: continue with primary GreenThumb fields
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

    // Base transit estimate from Union Square (calculates all other hubs dynamically)
    const baseEstimates: Record<string, any> = {};
    TRANSIT_HUBS.forEach((hub) => {
      const dLat = (lat - hub.coordinates.lat) * 69;
      const dLng = (lng - hub.coordinates.lng) * 53;
      const miles = Math.sqrt(dLat * dLat + dLng * dLng);
      let mins = Math.round(15 + miles * 4.3);
      if (hub.borough !== borough) mins += 8;

      baseEstimates[hub.id] = {
        hubId: hub.id,
        durationMinutes: Math.max(12, mins),
        routes: ['Subway / Bus'],
        description: `Approx. ${mins} min to ${gardenName} via MTA Transit`,
      };
    });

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

function inferBoroughFromCoords(lat: number, lng: number): Borough {
  if (lat > 40.82 && lng > -73.94 && lng < -73.75) return 'Bronx';
  if (lat < 40.655 && lng < -74.05) return 'Staten Island';
  // Western Queens (LIC, Astoria, Sunnyside) & Central/Eastern Queens
  if ((lng > -73.87 && lat < 40.81) || (lat > 40.738 && lat < 40.80 && lng > -73.96 && lng <= -73.87)) {
    return 'Queens';
  }
  if (lat < 40.738 && lng > -74.04 && lng < -73.85) return 'Brooklyn';
  return 'Manhattan';
}

function getBoroughCenter(borough: Borough): { lat: number; lng: number } {
  switch (borough) {
    case 'Brooklyn': return { lat: 40.6782, lng: -73.9442 };
    case 'Bronx': return { lat: 40.8448, lng: -73.8648 };
    case 'Queens': return { lat: 40.7282, lng: -73.7949 };
    case 'Staten Island': return { lat: 40.5795, lng: -74.1502 };
    case 'Manhattan':
    default:
      return { lat: 40.7829, lng: -73.9654 };
  }
}

function calculateTransitEstimates(
  lat: number,
  lng: number,
  borough: Borough,
  locationLabel: string
): Record<string, any> {
  const baseEstimates: Record<string, any> = {};
  TRANSIT_HUBS.forEach((hub) => {
    const dLat = (lat - hub.coordinates.lat) * 69;
    const dLng = (lng - hub.coordinates.lng) * 53;
    const miles = Math.sqrt(dLat * dLat + dLng * dLng);
    let mins = Math.round(15 + miles * 4.2);
    if (hub.borough !== borough) mins += 8;

    baseEstimates[hub.id] = {
      hubId: hub.id,
      durationMinutes: Math.max(12, mins),
      routes: ['MTA Subway / Bus'],
      description: `Approx. ${mins} min to ${locationLabel}`,
    };
  });
  return baseEstimates;
}

const KNOWN_PARK_COORDS: Record<string, { lat: number; lng: number }> = {
  'central park': { lat: 40.7829, lng: -73.9654 },
  'prospect park': { lat: 40.6602, lng: -73.969 },
  'van cortlandt park': { lat: 40.8972, lng: -73.8861 },
  'pelham bay park': { lat: 40.8673, lng: -73.8065 },
  'flushing meadows corona park': { lat: 40.74, lng: -73.8407 },
  'forest park': { lat: 40.7016, lng: -73.8543 },
  'alley pond park': { lat: 40.7453, lng: -73.743 },
  'kissena park': { lat: 40.7484, lng: -73.8066 },
  'astoria park': { lat: 40.7785, lng: -73.923 },
  'highland park': { lat: 40.6869, lng: -73.8878 },
  'crotona park': { lat: 40.8396, lng: -73.8955 },
  'silver lake park': { lat: 40.6256, lng: -74.0933 },
  'clove lakes park': { lat: 40.6186, lng: -74.1112 },
  'inwood hill park': { lat: 40.8712, lng: -73.9255 },
  'washington square park': { lat: 40.7308, lng: -73.9973 },
  'riverside park': { lat: 40.8012, lng: -73.9721 },
  'marine park': { lat: 40.6061, lng: -73.9327 },
  'cunningham park': { lat: 40.7366, lng: -73.7689 },
  'mill pond park': { lat: 40.8226, lng: -73.9296 },
  'queensbridge park': { lat: 40.7565, lng: -73.949 },
  "hunter's point south park": { lat: 40.7421, lng: -73.9612 },
  'jackie robinson park': { lat: 40.8242, lng: -73.9422 },
  'fort tryon park': { lat: 40.8626, lng: -73.9313 },
  'soundview park': { lat: 40.8186, lng: -73.8706 },
  'bryant park': { lat: 40.7536, lng: -73.9832 },
  'mccarren park': { lat: 40.7204, lng: -73.9514 },
};

function classifyParkActivityType(title: string, categories: string = ''): ActivityType {
  const cats = categories.toLowerCase();
  const lowerTitle = title.toLowerCase();

  if (
    cats.includes('volunteer') ||
    cats.includes('cleanup') ||
    lowerTitle.includes('steward') ||
    lowerTitle.includes('clean up') ||
    lowerTitle.includes('cleanup') ||
    lowerTitle.includes('volunteer') ||
    lowerTitle.includes('hort helper') ||
    lowerTitle.includes('trail work') ||
    lowerTitle.includes('restoration')
  ) {
    return 'Volunteer Stewardship';
  }
  if (
    cats.includes('tree') ||
    lowerTitle.includes('tree') ||
    lowerTitle.includes('forest') ||
    lowerTitle.includes('arbor') ||
    lowerTitle.includes('mulch') ||
    lowerTitle.includes('evergreen')
  ) {
    return 'Tree Care & Forestry';
  }
  if (
    cats.includes('waterfront') ||
    lowerTitle.includes('wetland') ||
    lowerTitle.includes('reservoir') ||
    lowerTitle.includes('shoreline') ||
    lowerTitle.includes('oyster')
  ) {
    return 'Coastal & Wetland Restoration';
  }
  if (
    cats.includes('garden') ||
    cats.includes('compost') ||
    lowerTitle.includes('garden') ||
    lowerTitle.includes('compost') ||
    lowerTitle.includes('harvest')
  ) {
    return 'Garden Open Hours & Harvest';
  }
  if (
    lowerTitle.includes('kid') ||
    lowerTitle.includes('family') ||
    lowerTitle.includes('youth') ||
    lowerTitle.includes('puppet')
  ) {
    return 'Family & Youth Nature';
  }
  if (
    cats.includes('workshop') ||
    cats.includes('education') ||
    cats.includes('urban park rangers') ||
    lowerTitle.includes('workshop')
  ) {
    return 'Workshops & Education';
  }
  return 'Nature Walks & Birding';
}

function classifyParkLocationType(venueName: string, locationLabel: string): LocationType {
  const combined = `${venueName} ${locationLabel}`.toLowerCase();
  if (combined.includes('garden')) return 'Community Garden';
  if (
    combined.includes('nature center') ||
    combined.includes('sanctuary') ||
    combined.includes('beach') ||
    combined.includes('water') ||
    combined.includes('cove') ||
    combined.includes('reservoir')
  ) {
    return 'Wildlife Sanctuary & Nature Center';
  }
  return 'Public Park';
}

function resolveParkCoordinates(
  parkName: string,
  borough: Borough,
  parkCoordsIndex: Map<string, { lat: number; lng: number }>
): { lat: number; lng: number } {
  const norm = (parkName || '').toLowerCase().trim();
  if (norm) {
    const fromLive = parkCoordsIndex.get(norm);
    if (fromLive) return fromLive;

    for (const [key, coords] of parkCoordsIndex.entries()) {
      if (norm.includes(key) || key.includes(norm)) {
        return coords;
      }
    }

    for (const [key, coords] of Object.entries(KNOWN_PARK_COORDS)) {
      if (norm.includes(key) || key.includes(norm)) {
        return coords;
      }
    }
  }
  return getBoroughCenter(borough);
}

function normalizeParkNameForMatch(name: string): string {
  return (name || '')
    .toLowerCase()
    .split(':')[0]
    .split(',')[0]
    .replace(/\band\s+orchard\s+beach\b/g, '')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseStartTimeMinutes(timeStr: string): number | null {
  if (!timeStr) return null;
  const firstSegment = timeStr.split(/[–—-]/)[0].trim();
  const match = firstSegment.match(/(\d{1,2}):(\d{2})\s*(am|pm)?/i);
  if (!match) return null;
  let h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  const p = match[3] ? match[3].toLowerCase() : null;
  if (p === 'pm' && h < 12) h += 12;
  if (p === 'am' && h === 12) h = 0;
  return h * 60 + m;
}

const MATCH_STOP_WORDS = new Set([
  'park',
  'nyc',
  'city',
  'with',
  'from',
  'the',
  'and',
  'for',
  'event',
  'series',
  'volunteer',
  'rangers',
  'urban',
  'nature',
]);

function extractTopicStems(title: string): string[] {
  return (title || '')
    .toLowerCase()
    .replace(/\bat\s+[a-z0-9\s]+$/i, '')
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !MATCH_STOP_WORDS.has(w))
    .map((w) => w.slice(0, 4));
}

function stripLeadingDatePrefix(title: string): string {
  return (title || '')
    .toLowerCase()
    .replace(/^(?:\d{4}\.\d{1,2}\.\d{1,2}|\d{1,2}\.\d{1,2})\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function areSameParksSession(
  a: { title: string; nextDate: string; timeString: string; venueName: string },
  b: { title: string; nextDate: string; timeString: string; venueName: string }
): boolean {
  if (!a.nextDate || a.nextDate !== b.nextDate) return false;

  const titleA = stripLeadingDatePrefix(a.title);
  const titleB = stripLeadingDatePrefix(b.title);
  const baseA = titleA.split(' at ')[0].trim();
  const baseB = titleB.split(' at ')[0].trim();
  if (titleA === titleB || (baseA && baseB && (baseA === baseB || (baseA.length >= 12 && baseB.includes(baseA)) || (baseB.length >= 12 && baseA.includes(baseB))))) {
    return true;
  }

  const parkA = normalizeParkNameForMatch(a.venueName);
  const parkB = normalizeParkNameForMatch(b.venueName);
  const hayA = normalizeParkNameForMatch(`${a.venueName} ${a.title}`);
  const hayB = normalizeParkNameForMatch(`${b.venueName} ${b.title}`);

  const parksOverlap =
    (Boolean(parkA) && (hayB.includes(parkA) || (Boolean(parkB) && parkA.includes(parkB)))) ||
    (Boolean(parkB) && hayA.includes(parkB));
  if (!parksOverlap) return false;

  const stemsA = extractTopicStems(titleA);
  const stemsB = new Set(extractTopicStems(titleB));
  const hasStemOverlap = stemsA.some((stem) => stemsB.has(stem));
  if (hasStemOverlap) return true;

  const minsA = parseStartTimeMinutes(a.timeString);
  const minsB = parseStartTimeMinutes(b.timeString);
  if (minsA !== null && minsB !== null && Math.abs(minsA - minsB) <= 45) {
    return true;
  }

  return false;
}

/**
 * Deduplicate NYC Parks Permitted Events (tvpp-9vvx) against richer 14-day Public Events (w3wp-dpdi)
 * and within the permitted events list itself.
 */
export function deduplicatePermittedAgainstPublic(
  publicEvents: NatureEvent[],
  permitEvents: NatureEvent[]
): NatureEvent[] {
  const publicByDate = new Map<string, NatureEvent[]>();
  for (const pub of publicEvents) {
    if (!pub.nextDate) continue;
    const list = publicByDate.get(pub.nextDate) || [];
    list.push(pub);
    publicByDate.set(pub.nextDate, list);
  }

  const seenContentKeys = new Set<string>();
  const dedupedPermits: NatureEvent[] = [];

  for (const permit of permitEvents) {
    const sameDayPublic = publicByDate.get(permit.nextDate) || [];
    if (sameDayPublic.some((pub) => areSameParksSession(permit, pub))) {
      continue;
    }

    const contentKey = [
      permit.title,
      permit.nextDate,
      permit.timeString,
      permit.venueName,
      permit.address,
    ]
      .map((part) => (part || '').toLowerCase().replace(/\s+/g, ' ').trim())
      .join('|');

    if (seenContentKeys.has(contentKey)) {
      continue;
    }
    seenContentKeys.add(contentKey);
    dedupedPermits.push(permit);
  }

  dedupedPermits.sort((a, b) => (a.nextDate || '').localeCompare(b.nextDate || ''));
  return dedupedPermits;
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

  const soqlParksWhere = `starttime >= '${todayISOStart}' AND starttime <= '${thirtyDaysISOEnd}' AND NOT lower(title) like 'canceled%' AND (lower(categories) like '%nature%' OR lower(categories) like '%garden%' OR lower(categories) like '%volunteer%' OR lower(categories) like '%bird%' OR lower(categories) like '%urban park rangers%' OR lower(categories) like '%waterfront%' OR lower(title) like '%tree%')`;
  const urlPublic14Days = `https://data.cityofnewyork.us/resource/w3wp-dpdi.json?$where=${encodeURIComponent(
    soqlParksWhere
  )}&$order=starttime%20ASC&$limit=${limit}&$offset=${offset}`;

  const response = await fetch(urlPublic14Days, { headers: { Accept: 'application/json' } });
  if (!response.ok) {
    throw new Error(`NYC Parks Public Events API responded with status ${response.status}: ${response.statusText}`);
  }

  const lastModifiedHeader =
    response.headers.get('x-soda2-truth-last-modified') ||
    response.headers.get('last-modified') ||
    new Date().toUTCString();

  const records = await response.json();
  const dedupedEvents: NatureEvent[] = [];
  const seenContentKeys = new Map<string, number>();

  if (Array.isArray(records)) {
    records.forEach((record: any, idx: number) => {
      const title = (record.title || 'NYC Parks Community Event').trim();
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

      let parsedCoords: { lat: number; lng: number } | null = null;
      if (record.coordinates) {
        const parts = record.coordinates.split(',');
        if (parts.length === 2) {
          const lat = parseFloat(parts[0].trim());
          const lng = parseFloat(parts[1].trim());
          if (!isNaN(lat) && !isNaN(lng) && lat !== 0) {
            parsedCoords = { lat, lng };
          }
        }
      }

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

      let startDate = todayStr;
      let timeStr = '';
      let durationMins: number | undefined = undefined;
      if (record.starttime) {
        startDate = record.starttime.split('T')[0];
        const startMs = new Date(record.starttime).getTime();
        const startTimeFormatted = new Date(record.starttime).toLocaleTimeString('en-US', {
          hour: 'numeric',
          minute: '2-digit',
        });
        if (record.endtime) {
          const endMs = new Date(record.endtime).getTime();
          const endTimeFormatted = new Date(record.endtime).toLocaleTimeString('en-US', {
            hour: 'numeric',
            minute: '2-digit',
          });
          timeStr = `${startTimeFormatted} – ${endTimeFormatted}`;
          const diffMins = Math.round((endMs - startMs) / 60000);
          if (diffMins > 0 && diffMins <= 12 * 60) {
            durationMins = diffMins;
          }
        } else {
          timeStr = startTimeFormatted;
        }
      }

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

      const contentKey = [evt.title, evt.nextDate, evt.timeString, evt.venueName, evt.address]
        .map((part) => (part || '').toLowerCase().replace(/\s+/g, ' ').trim())
        .join('|');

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
 * Filtered to Parks Department special events focused on nature, gardening, hikes, and stewardship.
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

  const lastModifiedHeader =
    permitResp.headers.get('x-soda2-truth-last-modified') ||
    permitResp.headers.get('last-modified') ||
    new Date().toUTCString();

  // Build lookup of ALL upcoming w3wp-dpdi public events so permit records can inherit exact event links/descriptions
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
          const pubDate = pubRec.starttime.split('T')[0];
          const pubVenue = (pubRec.parknames || pubRec.location || '').trim();
          const pubTitle = (pubRec.title || '').trim();
          const startFormatted = new Date(pubRec.starttime).toLocaleTimeString('en-US', {
            hour: 'numeric',
            minute: '2-digit',
          });
          const eventUrl = extractSocrataUrl(pubRec.link) || '';
          const regUrl = extractSocrataUrl(pubRec.registration_url) || '';
          let parsedCoords: { lat: number; lng: number } | null = null;
          if (typeof pubRec.coordinates === 'string') {
            const parts = pubRec.coordinates.split(',');
            if (parts.length === 2) {
              const lat = parseFloat(parts[0].trim());
              const lng = parseFloat(parts[1].trim());
              if (!isNaN(lat) && !isNaN(lng) && lat !== 0) {
                parsedCoords = { lat, lng };
              }
            }
          }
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
      // Non-fatal: continue with date-specific NYC Parks fallback links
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
      const startDate = record.start_date_time ? record.start_date_time.split('T')[0] : todayStr;
      let timeStr = '';
      let durationMins: number | undefined = undefined;
      if (record.start_date_time) {
        const startMs = new Date(record.start_date_time).getTime();
        const startTimeFormatted = new Date(record.start_date_time).toLocaleTimeString('en-US', {
          hour: 'numeric',
          minute: '2-digit',
        });
        if (record.end_date_time) {
          const endMs = new Date(record.end_date_time).getTime();
          const endTimeFormatted = new Date(record.end_date_time).toLocaleTimeString('en-US', {
            hour: 'numeric',
            minute: '2-digit',
          });
          timeStr = `${startTimeFormatted} – ${endTimeFormatted}`;
          const diffMins = Math.round((endMs - startMs) / 60000);
          if (diffMins > 0 && diffMins <= 12 * 60) {
            durationMins = diffMins;
          }
        } else {
          timeStr = startTimeFormatted;
        }
      }

      const formattedTitle =
        parkBaseName && !eventName.toLowerCase().includes(parkBaseName.toLowerCase())
          ? `${eventName} at ${parkBaseName}`
          : eventName;

      // Check if full w3wp-dpdi feed has this exact event (even under a non-nature category)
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
