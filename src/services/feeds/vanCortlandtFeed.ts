/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { DynamicPullOptions } from '../../types/dataSources.ts';
import type { NatureEvent, RegistrationType } from '../../types/natureEvents.ts';
import { formatLocalISODate } from '../../utils/eventTimeFilters.ts';
import {
  cleanFeedDescription,
  calculateTransitEstimates,
  resolveParkCoordinates,
  classifyParkActivityType,
  classifyIsVolunteer,
  classifyRecurrence,
  classifyParkLocationType,
  parseEventTimeRange,
} from '../geocoding.ts';
import {
  buildVirtualTransitEstimates,
  extractLastModifiedHeader,
  extractRsvpUrlFromHtml,
} from './sharedHelpers.ts';

const VANCORTLANDT_PORTAL_URL = 'https://vancortlandt.org/calendar-of-events/';
const VANCORTLANDT_API_BASE = 'https://vancortlandt.org/wp-json/tribe/events/v1/events';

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
      const isVolunteer = classifyIsVolunteer(
        title,
        catNames,
        cleanDesc,
        'van-cortlandt-alliance'
      );
      const locationType = classifyParkLocationType(venueName, `${title} ${catNames}`);

      const transitEstimates = isVirtual
        ? buildVirtualTransitEstimates()
        : calculateTransitEstimates(coords.lat, coords.lng, 'Bronx', venueName);

      parsedEvents.push({
        id: `vcpa-${ev.id || parsedEvents.length}`,
        title,
        orgName: 'Van Cortlandt Park Alliance',
        orgWebsite: 'https://vancortlandt.org',
        isNonprofit: true,
        nonprofitType: '501(c)(3) Nonprofit Conservancy',
        isVolunteer,
        borough: 'Bronx',
        neighborhood: 'Van Cortlandt Park',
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
