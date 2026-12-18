/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { DynamicPullOptions } from '../../types/dataSources.ts';
import type { NatureEvent, RecurrenceType, RegistrationType } from '../../types/natureEvents.ts';
import { formatLocalISODate } from '../../utils/eventTimeFilters.ts';
import {
  parseBoroughCode,
  cleanFeedDescription,
  calculateTransitEstimates,
  resolveParkCoordinates,
  classifyParkActivityType,
  classifyIsVolunteer,
  classifyRecurrence,
  classifyParkLocationType,
  parseCoordinatePair,
  parseEventTimeRange,
} from '../geocoding.ts';
import {
  areSameParksSession,
  deduplicatePermittedAgainstPublic,
} from '../deduplication.ts';
import {
  extractLastModifiedHeader,
  extractSocrataUrl,
  resolveParksEventSpecificUrl,
} from './sharedHelpers.ts';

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
      const eventName = cleanFeedDescription(record.event_name || '') || 'NYC Parks Event';
      const rawLocation = cleanFeedDescription(record.event_location || '');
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
      const isVolunteer = classifyIsVolunteer(
        formattedTitle,
        '',
        enrichedDesc,
        'nycparks-permits-opendata'
      );

      permitEvents.push({
        id: `opendata-park-${record.event_id || offset + idx}-${startDate}-${idx}`,
        title: formattedTitle,
        orgName: 'NYC Parks & Recreation',
        orgWebsite: 'https://www.nycgovparks.org',
        isNonprofit: false,
        nonprofitType: 'NYC Municipal Parks Agency',
        isVolunteer,
        borough,
        neighborhood: parkBaseName || borough,
        venueName,
        address,
        coordinates: coords,
        locationType: locType,
        activityType: actType,
        recurrence: classifyRecurrence(formattedTitle, '', enrichedDesc),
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
