/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { DynamicPullOptions } from '../../types/dataSources.ts';
import type { NatureEvent, LocationType, ActivityType, RecurrenceType, RegistrationType } from '../../types/natureEvents.ts';
import { formatLocalISODate, getCurrentWeekendRange } from '../../utils/eventTimeFilters.ts';
import {
  parseBoroughCode,
  cleanFeedDescription,
  computeDurationFromHoursString,
  isValidOpenHours,
  normalizeGardenName,
  calculateTransitEstimates,
  classifyIsVolunteer,
} from '../geocoding.ts';
import {
  extractLastModifiedHeader,
  extractSocrataUrl,
  resolveGardenVolunteerLinks,
} from './sharedHelpers.ts';

/**
 * Dynamic Pull from NYC Parks GreenThumb Garden Directory (SODA endpoint: p78i-pat6)
 * Enriched with NYC Parks Volunteer Group Directory (cjw9-h5zw).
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
      isVolunteer: classifyIsVolunteer(gardenName, '', rawDirDesc, 'greenthumb-opendata'),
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
