/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { DynamicPullOptions } from '../../types/dataSources.ts';
import type { NatureEvent, Borough, RecurrenceType, RegistrationType } from '../../types/natureEvents.ts';
import { formatLocalISODate } from '../../utils/eventTimeFilters.ts';
import {
  cleanFeedDescription,
  inferBoroughFromCoords,
  getBoroughCenter,
  calculateTransitEstimates,
  classifyParkActivityType,
  classifyIsVolunteer,
  classifyRecurrence,
  classifyParkLocationType,
  parseCoordinatePair,
  parseEventTimeRange,
} from '../geocoding.ts';
import { createEventContentKey } from '../deduplication.ts';
import {
  buildVirtualTransitEstimates,
  extractLastModifiedHeader,
  resolveParksEventSpecificUrl,
} from './sharedHelpers.ts';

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
      const title = cleanFeedDescription(record.title || '') || 'NYC Parks Community Event';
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

      const rawParkName = cleanFeedDescription(record.parknames || '');
      const rawLocation = cleanFeedDescription(record.location || '');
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

      const baseEstimates = isVirtual
        ? buildVirtualTransitEstimates()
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
      const isVolunteer = classifyIsVolunteer(
        formattedTitle,
        record.categories || '',
        cleanDesc,
        'nycparks-opendata'
      );

      const evt: NatureEvent = {
        id: `nycparks-${record.guid || offset + idx}`,
        title: formattedTitle,
        orgName: 'NYC Parks & Recreation',
        orgWebsite: 'https://www.nycgovparks.org',
        isNonprofit: false,
        nonprofitType: 'NYC Municipal Parks Agency',
        isVolunteer,
        borough,
        neighborhood: cleanParkName || cleanLocation || borough,
        venueName: isVirtual ? cleanLocation || 'Virtual / Online Event' : venueName,
        address,
        isVirtual,
        coordinates: coords,
        locationType: locType,
        activityType: actType,
        recurrence: classifyRecurrence(formattedTitle, record.categories || '', cleanDesc),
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
