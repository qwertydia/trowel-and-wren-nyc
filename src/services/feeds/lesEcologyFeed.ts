/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { DynamicPullOptions } from '../../types/dataSources.ts';
import type {
  ActivityType,
  Borough,
  LocationType,
  NatureEvent,
  RegistrationType,
} from '../../types/natureEvents.ts';
import { formatLocalISODate } from '../../utils/eventTimeFilters.ts';
import {
  cleanFeedDescription,
  calculateTransitEstimates,
  resolveParkCoordinates,
  classifyParkActivityType,
  classifyIsVolunteer,
  classifyRecurrence,
  classifyParkLocationType,
  inferBoroughFromCoords,
  getBoroughCenter,
  parseEventTimeRange,
} from '../geocoding.ts';
import {
  buildVirtualTransitEstimates,
  extractLastModifiedHeader,
  extractRsvpUrlFromHtml,
} from './sharedHelpers.ts';

const LES_PORTAL_URL = 'https://www.lesecologycenter.org/calendar/category/public-events-e-waste/';
const LES_API_BASE =
  'https://www.lesecologycenter.org/wp-json/tribe/events/v1/events?categories=public-events-e-waste';

function resolveLesBorough(
  venueObj: Record<string, any> | null,
  coords: { lat: number; lng: number } | null
): Borough {
  const zip = typeof venueObj?.zip === 'string' ? venueObj.zip.trim() : '';
  if (/^10[012]/.test(zip)) return 'Manhattan';
  if (/^103/.test(zip)) return 'Staten Island';
  if (/^104/.test(zip)) return 'Bronx';
  if (/^112/.test(zip)) return 'Brooklyn';
  if (/^(110|111|113|114|116)/.test(zip)) return 'Queens';

  const candidates = [
    venueObj?.province,
    venueObj?.stateprovince,
    venueObj?.city,
    venueObj?.address,
  ]
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .map((v) => v.toLowerCase());

  for (const text of candidates) {
    if (text.includes('brooklyn')) return 'Brooklyn';
    if (
      text.includes('queens') ||
      text.includes('astoria') ||
      text.includes('ridgewood') ||
      text.includes('glen oaks') ||
      text.includes('st. albans') ||
      text.includes('st albans') ||
      text.includes('flushing') ||
      text.includes('jamaica') ||
      text.includes('long island city')
    ) {
      return 'Queens';
    }
    if (text.includes('bronx') || text.includes('throggs neck')) return 'Bronx';
    if (text.includes('staten island')) return 'Staten Island';
    if (text.includes('manhattan') || text.trim() === 'new york') return 'Manhattan';
  }

  if (coords && Number.isFinite(coords.lat) && Number.isFinite(coords.lng)) {
    return inferBoroughFromCoords(coords.lat, coords.lng);
  }

  return 'Manhattan';
}

export function isLesEwasteEvent(
  rawTitle: string,
  catSlugs: string[],
  catNamesList: string[],
  description: string
): boolean {
  if (catSlugs.includes('community-recycling-events')) return true;
  if (catNamesList.some((name) => /e-waste|electronic/i.test(name))) return true;
  if (
    /\b(e-waste|electronic\s*(?:waste|equipment|recycling)?|electronics\s*recycling)\b/i.test(
      rawTitle
    )
  ) {
    return true;
  }
  if (
    /\b(e-waste|electronic\s+equipment)\b/i.test(description) &&
    /\b(recycle|recycling|disposal|drop-?off|accepted)\b/i.test(description)
  ) {
    return true;
  }
  return false;
}

function resolveLesActivityType(
  rawTitle: string,
  catNames: string,
  catSlugs: string[]
): ActivityType {
  const lower = rawTitle.toLowerCase();

  if (
    !/\bforest\s+bathing\b/i.test(lower) &&
    /\b(tree walk|tree care|street tree|forest|arbor)\b/i.test(lower)
  ) {
    return 'Tree Care & Forestry';
  }

  if (
    /\b(workshop|panel|info session|webinar|lecture|seminar|class|training)\b/i.test(lower) ||
    catSlugs.includes('public-program') ||
    catSlugs.includes('environmental-education') ||
    catSlugs.includes('mastercomposter')
  ) {
    return 'Workshops & Education';
  }

  return classifyParkActivityType(rawTitle, catNames);
}

function resolveLesLocationType(venueName: string, title: string, catNames: string): LocationType {
  const combined = `${venueName} ${title} ${catNames}`.toLowerCase();
  if (combined.includes('farm')) return 'Urban Farm';
  if (combined.includes('garden')) return 'Community Garden';
  return classifyParkLocationType(venueName, `${title} ${catNames}`);
}

/**
 * Dynamic Pull from Lower East Side Ecology Center (WordPress The Events Calendar REST API)
 */
export async function fetchLesEcologyEvents(options: DynamicPullOptions = {}): Promise<{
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
    const pageUrl = `${LES_API_BASE}&start_date=${encodeURIComponent(todayStr)}&per_page=${perPage}&page=${page}&status=publish`;
    const resp = await fetch(pageUrl, { headers: requestHeaders });
    if (!resp.ok) {
      if (page === 1) {
        throw new Error(
          `LES Ecology Center API responded with status ${resp.status}: ${resp.statusText}`
        );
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

      const rawTitle = cleanFeedDescription(ev.title || '');
      if (!rawTitle || /^canceled\b/i.test(rawTitle)) continue;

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

      const catNamesList = Array.isArray(ev.categories)
        ? ev.categories.map((c: any) => c?.name || '').filter(Boolean)
        : [];
      const catSlugs = Array.isArray(ev.categories)
        ? ev.categories.map((c: any) => String(c?.slug || '').toLowerCase()).filter(Boolean)
        : [];
      const catNames = catNamesList.join(' | ');

      const rawDescription = String(ev.description || ev.excerpt || '');
      const cleanDesc = cleanFeedDescription(rawDescription);

      // Filter out e-waste and electronics recycling items from the feed
      if (isLesEwasteEvent(rawTitle, catSlugs, catNamesList, cleanDesc)) {
        continue;
      }

      const title = rawTitle;
      const shortSummary = cleanDesc
        ? cleanDesc.length > 155
          ? cleanDesc.slice(0, 155) + '...'
          : cleanDesc
        : `${title} hosted by Lower East Side Ecology Center.`;

      const venueObj = ev.venue && !Array.isArray(ev.venue) ? ev.venue : null;
      const hasVenue = Boolean(venueObj && (venueObj.venue || venueObj.address));
      const isVirtual =
        Boolean(ev.is_virtual) ||
        (!hasVenue && /\b(virtual|online|zoom|webinar)\b/i.test(`${title} ${cleanDesc}`));

      const venueName = isVirtual
        ? 'Virtual / Online Event'
        : cleanFeedDescription(venueObj?.venue || '') ||
          cleanFeedDescription(venueObj?.address || '') ||
          'Lower East Side Ecology Center';

      const rawLat = venueObj?.geo_lat ? parseFloat(String(venueObj.geo_lat)) : NaN;
      const rawLng = venueObj?.geo_lng ? parseFloat(String(venueObj.geo_lng)) : NaN;
      const validGeo =
        Number.isFinite(rawLat) && Number.isFinite(rawLng)
          ? { lat: rawLat, lng: rawLng }
          : null;

      const borough: Borough = isVirtual ? 'Manhattan' : resolveLesBorough(venueObj, validGeo);

      const coords = isVirtual
        ? getBoroughCenter('Manhattan')
        : validGeo || resolveParkCoordinates(venueName, borough, new Map());

      const rawAddr = cleanFeedDescription(venueObj?.address || '');
      const rawZip = venueObj?.zip ? String(venueObj.zip).trim() : '';
      const address = isVirtual
        ? 'Virtual / Online Event'
        : rawAddr
        ? /,?\s*ny\b/i.test(rawAddr)
          ? [rawAddr, rawZip].filter(Boolean).join(' ')
          : [rawAddr, borough, 'NY', rawZip].filter(Boolean).join(', ').replace(/, NY, /, ', NY ')
        : `${venueName}, ${borough}, NY`;

      const neighborhood = isVirtual
        ? 'Online / Virtual'
        : rawAddr.includes('Avenue D') || venueName.includes('Seward Park')
        ? 'Lower East Side'
        : cleanFeedDescription(venueObj?.city || '') || borough;

      const eventUrl =
        typeof ev.url === 'string' && ev.url.startsWith('http') ? ev.url : LES_PORTAL_URL;
      const externalRsvp =
        (typeof ev.website === 'string' && ev.website.startsWith('http') ? ev.website : '') ||
        extractRsvpUrlFromHtml(rawDescription);
      const hasEventbriteWidget = /eventbrite-widget-modal-trigger-/i.test(rawDescription);

      const costValues = Array.isArray(ev.cost_details?.values) ? ev.cost_details.values : [];
      const hasPaidCost = costValues.some((v: any) => Number(v) > 0);
      const mentionsRsvp =
        Boolean(externalRsvp) ||
        hasEventbriteWidget ||
        /\b(rsvp|register|registration|sign up)\b/i.test(cleanDesc);
      const registrationType: RegistrationType = hasPaidCost
        ? 'Paid / Ticketed'
        : mentionsRsvp
        ? 'Free RSVP Required'
        : 'Drop-in (No RSVP)';

      const activityType = resolveLesActivityType(rawTitle, catNames, catSlugs);
      const isVolunteer = classifyIsVolunteer(
        title,
        catNames,
        cleanDesc,
        'les-ecology-center'
      );
      const locationType = resolveLesLocationType(venueName, title, catNames);

      const transitEstimates = isVirtual
        ? buildVirtualTransitEstimates()
        : calculateTransitEstimates(coords.lat, coords.lng, borough, venueName);

      parsedEvents.push({
        id: `les-${ev.id || parsedEvents.length}`,
        title,
        orgName: 'Lower East Side Ecology Center',
        orgWebsite: 'https://www.lesecologycenter.org',
        isNonprofit: true,
        nonprofitType: '501(c)(3) Nonprofit',
        isVolunteer,
        borough,
        neighborhood,
        venueName,
        address,
        isVirtual,
        coordinates: coords,
        locationType,
        activityType,
        recurrence: classifyRecurrence(title, catNames, cleanDesc),
        scheduleDetails: `${startDate}, ${timeStr}`,
        nextDate: startDate,
        timeString: timeStr,
        durationMinutes,
        registrationType,
        signUpUrl: eventUrl,
        shortSummary,
        description: cleanDesc || shortSummary,
        nearestSubway: isVirtual ? 'Online / Virtual Event' : 'See event map & transit guide',
        transitEstimates,
        dataSourceId: 'les-ecology-center',
        dataSourceName: 'Lower East Side Ecology Center Calendar',
        dataSourceUrl: LES_PORTAL_URL,
        parkUrl: eventUrl,
        sourceRecordId: ev.id ? String(ev.id) : undefined,
        lastFetchedAt: new Date().toISOString(),
        scheduleVerification: 'confirmed',
        verificationNote:
          'Confirmed upcoming scheduled session from Lower East Side Ecology Center.',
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
