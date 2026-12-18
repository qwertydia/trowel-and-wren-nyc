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
  parseBoroughCode,
  cleanFeedDescription,
  calculateTransitEstimates,
  resolveParkCoordinates,
  classifyParkActivityType,
  classifyIsVolunteer,
  classifyRecurrence,
  classifyParkLocationType,
  getBoroughCenter,
} from '../geocoding.ts';
import { buildVirtualTransitEstimates, extractLastModifiedHeader } from './sharedHelpers.ts';

export const NYCBA_PORTAL_URL = 'https://nycbirdalliance.org/events-birding/programs-and-events';
export const NYCBA_API_BASE = 'https://neon-calendar-widget.vercel.app/api/events';

interface NeonEventRecord {
  id: number | string;
  code?: string;
  startDate?: string;
  startTime?: string | null;
  endDate?: string;
  endTime?: string | null;
  locationName?: string;
  category?: string;
  name?: string;
  summary?: string;
  isFree?: boolean;
  isFull?: boolean;
  borough?: string;
  url?: string;
}

function formatWallClockTime(hms: string): { formatted: string; minutes: number } | null {
  const match = (hms || '').trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!match) return null;
  const h24 = parseInt(match[1], 10);
  const mins = parseInt(match[2], 10);
  if (h24 < 0 || h24 > 23 || mins < 0 || mins > 59) return null;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return {
    formatted: `${h12}:${String(mins).padStart(2, '0')} ${period}`,
    minutes: h24 * 60 + mins,
  };
}

export function parseNycBirdAllianceTimeRange(
  startTime?: string | null,
  endTime?: string | null
): { timeString: string; durationMinutes?: number } {
  const start = startTime ? formatWallClockTime(startTime) : null;
  if (!start) {
    return { timeString: 'All Day / See Event Page', durationMinutes: undefined };
  }

  const end = endTime ? formatWallClockTime(endTime) : null;
  if (!end) {
    return { timeString: start.formatted, durationMinutes: undefined };
  }

  const diff = end.minutes - start.minutes;
  const durationMinutes = diff > 0 && diff <= 12 * 60 ? diff : undefined;
  return {
    timeString: `${start.formatted} – ${end.formatted}`,
    durationMinutes,
  };
}

function resolveNycbaBorough(rawBorough: string, locationName: string, title: string): Borough {
  const raw = (rawBorough || '').trim();
  if (raw) {
    return parseBoroughCode(raw);
  }
  const combined = `${locationName} ${title}`.toLowerCase();
  if (combined.includes('brooklyn') || combined.includes('prospect park') || combined.includes('floyd bennett')) {
    return 'Brooklyn';
  }
  if (combined.includes('bronx') || combined.includes('van cortlandt') || combined.includes('pelham bay')) {
    return 'Bronx';
  }
  if (combined.includes('queens') || combined.includes('forest park') || combined.includes('ridgewood reservoir')) {
    return 'Queens';
  }
  if (combined.includes('staten island') || combined.includes('mount loretto') || combined.includes('brookfield')) {
    return 'Staten Island';
  }
  return 'Manhattan';
}

function resolveNycbaActivityType(title: string, category: string): ActivityType {
  const cat = (category || '').toLowerCase();
  if (cat.includes('lecture') || cat.includes('class') || cat.includes('workshop')) {
    return 'Workshops & Education';
  }
  if (
    cat.includes('bird outing') ||
    cat.includes('accessible') ||
    /\b(christmas\s+bird\s+count|bird\s+count)\b/i.test(title)
  ) {
    return 'Birding & Wildlife';
  }
  return classifyParkActivityType(title, category);
}

function resolveNycbaRegistrationType(
  ev: NeonEventRecord,
  cleanDesc: string,
  title: string
): RegistrationType {
  if (
    /\(paid\)/i.test(title) ||
    /\$\s*\d+(?:\.\d{2})?\s*(?:for|per|non-member|member|ticket|admission|fee)/i.test(cleanDesc)
  ) {
    return 'Paid / Ticketed';
  }
  if (/\bregistration\s+not\s+required\b/i.test(cleanDesc)) {
    return 'Drop-in (No RSVP)';
  }
  if (
    ev.isFree ||
    /\(free\)/i.test(title) ||
    /\b(free\.\s*registration|registration\s+(?:is\s+free|required)|register\s+to\s+join|limited\s+to\s+\d+)\b/i.test(
      cleanDesc
    ) ||
    (ev.url && ev.url.includes('neoncrm.com'))
  ) {
    return 'Free RSVP Required';
  }
  return 'Drop-in (No RSVP)';
}

function resolveNycbaLocationType(venueName: string, title: string, desc: string): LocationType {
  const combined = `${venueName} ${title} ${desc}`.toLowerCase();
  if (
    combined.includes('floyd bennett') ||
    combined.includes('mount loretto') ||
    combined.includes('wildlife sanctuary') ||
    combined.includes('nature center') ||
    combined.includes('reservoir')
  ) {
    return 'Wildlife Sanctuary & Nature Center';
  }
  return classifyParkLocationType(venueName, `${title} ${desc}`);
}

/**
 * Dynamic Pull from NYC Bird Alliance (NeonCRM Calendar Widget API)
 */
export async function fetchNycBirdAllianceEvents(options: DynamicPullOptions = {}): Promise<{
  events: NatureEvent[];
  lastModifiedHeader: string | null;
  count: number;
}> {
  const todayStr = formatLocalISODate(new Date());
  const maxDateObj = new Date();
  maxDateObj.setDate(maxDateObj.getDate() + 62);
  const maxDateStr = formatLocalISODate(maxDateObj);
  const maxItems = Math.min(options.batchSize || 200, 200);

  const jsonHeaders = {
    'User-Agent':
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Accept: 'application/json',
    'Accept-Language': 'en-US,en;q=0.9',
  };

  const page1Resp = await fetch(`${NYCBA_API_BASE}?pageSize=200&page=1`, { headers: jsonHeaders });
  if (!page1Resp.ok) {
    throw new Error(
      `NYC Bird Alliance API responded with status ${page1Resp.status}: ${page1Resp.statusText}`
    );
  }

  const lastModifiedHeader = extractLastModifiedHeader(page1Resp);
  const page1Payload = await page1Resp.json();
  const totalPages = Math.min(
    typeof page1Payload?.pagination?.totalPages === 'number'
      ? page1Payload.pagination.totalPages
      : 1,
    25
  );

  const rawRecords: NeonEventRecord[] = Array.isArray(page1Payload?.events)
    ? [...page1Payload.events]
    : [];

  // Fetch remaining pages in batches of 3 (mirrors widget.js behavior since NeonCRM pages are unsorted)
  for (let pg = 2; pg <= totalPages; pg += 3) {
    const batchEnd = Math.min(pg + 2, totalPages);
    const pageNumbers = Array.from({ length: batchEnd - pg + 1 }, (_, i) => pg + i);
    const batchResults = await Promise.allSettled(
      pageNumbers.map(async (pageNum) => {
        const resp = await fetch(`${NYCBA_API_BASE}?pageSize=200&page=${pageNum}`, {
          headers: jsonHeaders,
        });
        if (!resp.ok) return [];
        const data = await resp.json();
        return Array.isArray(data?.events) ? (data.events as NeonEventRecord[]) : [];
      })
    );
    for (const res of batchResults) {
      if (res.status === 'fulfilled' && res.value.length > 0) {
        rawRecords.push(...res.value);
      }
    }
  }

  const parsedEvents: NatureEvent[] = [];
  const seenIds = new Set<string>();
  const nowIso = new Date().toISOString();

  for (const ev of rawRecords) {
    if (!ev || ev.isFull === true) continue;

    const idStr = String(ev.id || '');
    if (!idStr || seenIds.has(idStr)) continue;
    seenIds.add(idStr);

    const title = cleanFeedDescription(ev.name || '');
    if (!title || /^canceled\b/i.test(title)) continue;

    const startDate = typeof ev.startDate === 'string' ? ev.startDate.trim() : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) continue;
    if (startDate < todayStr || startDate > maxDateStr) continue;

    const { timeString, durationMinutes } = parseNycBirdAllianceTimeRange(
      ev.startTime,
      ev.endTime
    );

    const rawSummary = cleanFeedDescription(ev.summary || '');
    const shortSummary = rawSummary
      ? rawSummary.length > 155
        ? `${rawSummary.slice(0, 155)}...`
        : rawSummary
      : `${title} hosted by NYC Bird Alliance.`;

    const rawLoc = cleanFeedDescription(ev.locationName || '');
    const isVirtual =
      (/\((?:free\s+)?virtual\)|\b(virtual|online|zoom|webinar)\b/i.test(title) && !rawLoc) ||
      (!rawLoc && /\bvirtual\b/i.test(title));

    const borough: Borough = isVirtual
      ? 'Manhattan'
      : resolveNycbaBorough(ev.borough || '', rawLoc, title);

    const venueName = isVirtual
      ? 'Virtual / Online Event'
      : rawLoc || `${borough} Birding Location`;

    const coords = isVirtual
      ? getBoroughCenter('Manhattan')
      : resolveParkCoordinates(`${title} ${rawLoc}`, borough, new Map());

    const address = isVirtual
      ? 'Virtual / Online Event'
      : rawLoc
      ? rawLoc.toLowerCase().includes(borough.toLowerCase()) || /\bny\b/i.test(rawLoc)
        ? rawLoc
        : `${rawLoc}, ${borough}, NY`
      : `${borough}, NY`;

    const eventUrl =
      typeof ev.url === 'string' && ev.url.startsWith('http') ? ev.url : NYCBA_PORTAL_URL;
    const registrationType = resolveNycbaRegistrationType(ev, rawSummary, title);
    const activityType = resolveNycbaActivityType(title, ev.category || '');
    const isVolunteer = classifyIsVolunteer(
      title,
      ev.category || '',
      rawSummary,
      'nyc-bird-alliance'
    );
    const locationType = isVirtual
      ? 'Public Park'
      : resolveNycbaLocationType(venueName, title, rawSummary);

    const transitEstimates = isVirtual
      ? buildVirtualTransitEstimates()
      : calculateTransitEstimates(coords.lat, coords.lng, borough, venueName);

    parsedEvents.push({
      id: `nycba-${idStr}`,
      title,
      orgName: 'NYC Bird Alliance',
      orgWebsite: 'https://nycbirdalliance.org',
      isNonprofit: true,
      nonprofitType: '501(c)(3) Nonprofit',
      isVolunteer,
      borough,
      neighborhood: isVirtual ? 'Online / Virtual' : borough,
      venueName,
      address,
      isVirtual,
      coordinates: coords,
      locationType,
      activityType,
      recurrence: classifyRecurrence(title, ev.category || '', rawSummary),
      scheduleDetails: `${startDate}, ${timeString}`,
      nextDate: startDate,
      timeString,
      durationMinutes,
      registrationType,
      signUpUrl: eventUrl,
      shortSummary,
      description: rawSummary || shortSummary,
      nearestSubway: isVirtual ? 'Online / Virtual Event' : 'See event details & directions',
      transitEstimates,
      dataSourceId: 'nyc-bird-alliance',
      dataSourceName: 'NYC Bird Alliance Programs & Events Calendar',
      dataSourceUrl: NYCBA_PORTAL_URL,
      parkUrl: eventUrl,
      sourceRecordId: idStr,
      lastFetchedAt: nowIso,
      scheduleVerification: 'confirmed',
      verificationNote: 'Confirmed upcoming scheduled program from NYC Bird Alliance.',
    });
  }

  parsedEvents.sort((a, b) => (a.nextDate || '').localeCompare(b.nextDate || ''));

  return {
    events: parsedEvents.slice(0, maxItems),
    lastModifiedHeader,
    count: Math.min(parsedEvents.length, maxItems),
  };
}
