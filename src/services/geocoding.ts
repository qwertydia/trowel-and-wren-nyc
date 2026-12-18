/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Borough, LocationType, ActivityType, RecurrenceType } from '../types/natureEvents.ts';
import { TRANSIT_HUBS } from '../data/transitHubs.ts';
import { KNOWN_PARK_COORDS } from '../data/knownParks.ts';

export { KNOWN_PARK_COORDS };

export function parseBoroughCode(code: string): Borough {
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

export function cleanFeedDescription(raw: unknown): string {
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
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const cp = Number(dec);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeDurationFromHoursString(hoursStr: string): number | undefined {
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

export function isValidOpenHours(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    !/^closed$/i.test(value.trim())
  );
}

export function normalizeGardenName(name: string): string {
  return (name || '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeParkNameForMatch(name: string): string {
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

export function inferBoroughFromCoords(lat: number, lng: number): Borough {
  if (lat > 40.82 && lng > -73.94 && lng < -73.75) return 'Bronx';
  if (lat < 40.655 && lng < -74.05) return 'Staten Island';
  if ((lng > -73.87 && lat < 40.81) || (lat > 40.738 && lat < 40.80 && lng > -73.96 && lng <= -73.87)) {
    return 'Queens';
  }
  if (lat < 40.738 && lng > -74.04 && lng < -73.85) return 'Brooklyn';
  return 'Manhattan';
}

export function getBoroughCenter(borough: Borough): { lat: number; lng: number } {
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

export function calculateTransitEstimates(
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

export function resolveParkCoordinates(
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

export function classifyParkActivityType(title: string, categories: string = ''): ActivityType {
  const cats = categories.toLowerCase();
  const lowerTitle = title.toLowerCase();
  const titleForForestCheck = lowerTitle
    .replace(/\bat\s+forest\s+park\b/g, '')
    .replace(/\bforest\s+bathing\b/g, '');

  if (
    /\btrees?\b/i.test(cats) ||
    /\btrees?\b/i.test(lowerTitle) ||
    titleForForestCheck.includes('forest') ||
    lowerTitle.includes('arbor') ||
    lowerTitle.includes('mulch') ||
    lowerTitle.includes('evergreen') ||
    lowerTitle.includes('pine grove')
  ) {
    return 'Tree Care & Forestry';
  }
  if (
    lowerTitle.includes('wetland') ||
    lowerTitle.includes('reservoir') ||
    lowerTitle.includes('shoreline') ||
    lowerTitle.includes('oyster') ||
    lowerTitle.includes('marsh') ||
    lowerTitle.includes('coastal') ||
    (cats.includes('waterfront') &&
      (cats.includes('restoration') ||
        lowerTitle.includes('restoration') ||
        cats.includes('volunteer') ||
        lowerTitle.includes('cleanup') ||
        lowerTitle.includes('clean up') ||
        lowerTitle.includes('kayak') ||
        lowerTitle.includes('canoe') ||
        lowerTitle.includes('ecology')))
  ) {
    return 'Coastal & Wetland Restoration';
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
    /\b(birds?|birding|eagle|owls?|waterfowl|wildlife|animals?|seals?|fauna|hawks?|ducks?|audubon)\b/i.test(
      cats
    ) ||
    /\b(birds?|birding|eagle|owls?|waterfowl|wildlife|animals?|seals?|fauna|hawks?|ducks?|audubon)\b/i.test(
      lowerTitle
    )
  ) {
    return 'Birding & Wildlife';
  }
  if (
    cats.includes('tours') ||
    cats.includes('hiking') ||
    cats.includes('walk') ||
    /\b(walks?|walking|tours?|hikes?|hiking|strolls?|forest\s+bathing)\b/i.test(lowerTitle)
  ) {
    return 'Nature Walks';
  }
  if (
    cats.includes('garden') ||
    cats.includes('compost') ||
    lowerTitle.includes('garden') ||
    lowerTitle.includes('compost') ||
    lowerTitle.includes('harvest') ||
    lowerTitle.includes('planting') ||
    lowerTitle.includes('farm') ||
    lowerTitle.includes('mushroom') ||
    lowerTitle.includes('hydroponic')
  ) {
    return 'Garden Open Hours & Harvest';
  }
  if (
    cats.includes('workshop') ||
    cats.includes('education') ||
    cats.includes('urban park rangers') ||
    lowerTitle.includes('workshop')
  ) {
    return 'Workshops & Education';
  }
  if (
    cats.includes('volunteer') ||
    cats.includes('cleanup') ||
    lowerTitle.includes('steward') ||
    lowerTitle.includes('clean up') ||
    lowerTitle.includes('cleanup') ||
    lowerTitle.includes('clean-up') ||
    lowerTitle.includes('volunteer') ||
    lowerTitle.includes('hort helper') ||
    lowerTitle.includes('horticulture helper') ||
    lowerTitle.includes('trail work') ||
    lowerTitle.includes('restoration') ||
    /\bit['’]?s\s+my\s+park\b/i.test(lowerTitle)
  ) {
    return 'Park Care & Cleanups';
  }
  return 'Nature Walks';
}

export function classifyIsVolunteer(
  title: string,
  categories: string = '',
  description: string = '',
  dataSourceId: string = ''
): boolean {
  if (dataSourceId === 'harlem-grown') {
    return true;
  }

  if (dataSourceId === 'greenthumb-opendata') {
    return /\b(volunteer\s+(?:day|shift|opportunit|workday)|open\s+to\s+volunteers)\b/i.test(
      description
    );
  }

  if (/\b(volunteer|cleanup|stewardship)\b/i.test(categories)) {
    return true;
  }

  if (
    /\b(volunteers?|volunteering|steward(?:s|ship)?|clean[- ]?ups?|it['’]?s\s+my\s+park|hort(?:iculture)?\s+helpers?|trail\s+(?:work|care)|restoration|christmas\s+bird\s+count)\b/i.test(
      title
    )
  ) {
    return true;
  }

  if (
    !/\blecture\s+series\b/i.test(description) &&
    /\b(volunteer\s+(?:with|shift|work|event|workday|opportunit|team)|volunteers?\s+(?:will|are|needed|welcome|assist|help)|it['’]?s\s+my\s+park|help\s+us\s+(?:maintain|weed|clean|restore|remove|care\s+for)|horticulture\s+helpers|trail\s+(?:work|care)|community[- ]science\s+(?:bird\s+)?project|restore\s+and\s+maintain)\b/i.test(
      description
    )
  ) {
    return true;
  }

  return false;
}

const WEEKDAY_TOKEN = '(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)';
const MONTHLY_ORDINAL_WEEKDAY_RE = new RegExp(
  `\\b(?:first|1st|second|2nd|third|3rd|fourth|4th|last)\\s+${WEEKDAY_TOKEN}s?\\b`,
  'i'
);
const MONTHLY_EXPLICIT_RE = /\b(?:monthly|every\s+month|once\s+a\s+month)\b/i;
const BIWEEKLY_RE = new RegExp(
  `\\b(?:bi-?weekly|every\\s+other\\s+(?:week|${WEEKDAY_TOKEN}s?)|twice\\s+a\\s+month)\\b`,
  'i'
);
const WEEKLY_EXPLICIT_RE = new RegExp(
  `\\b(?:weekly|every\\s+week|on\\s+a\\s+weekly\\s+basis|(?:every|weekly\\s+on)\\s+${WEEKDAY_TOKEN}s?)\\b`,
  'i'
);
const HOLIDAY_WEEKDAY_TITLE_RE =
  /\b(?:good\s+friday|black\s+friday|easter\s+sunday|palm\s+sunday|ash\s+wednesday|fat\s+tuesday|cyber\s+monday|super\s+tuesday)\b/gi;
const DATED_WEEKDAY_TITLE_RE = new RegExp(
  `\\b${WEEKDAY_TOKEN},?\\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|\\d{1,2}\\/\\d{1,2})\\b`,
  'gi'
);
const SERIES_WEEKDAY_TITLE_RE = new RegExp(`\\b${WEEKDAY_TOKEN}(?:'?s|s)?\\b`, 'i');

export function classifyRecurrence(
  title: string,
  categories: string = '',
  description: string = '',
  scheduleDetails: string = ''
): RecurrenceType {
  const cleanTitle = (title || '').trim();
  const combined = `${cleanTitle} ${categories || ''} ${description || ''} ${scheduleDetails || ''}`;

  if (MONTHLY_ORDINAL_WEEKDAY_RE.test(combined) || MONTHLY_EXPLICIT_RE.test(combined)) {
    return 'Monthly';
  }

  if (BIWEEKLY_RE.test(combined)) {
    return 'Bi-weekly';
  }

  if (WEEKLY_EXPLICIT_RE.test(combined)) {
    return 'Weekly';
  }

  const sanitizedTitle = cleanTitle
    .replace(HOLIDAY_WEEKDAY_TITLE_RE, ' ')
    .replace(DATED_WEEKDAY_TITLE_RE, ' ');

  if (SERIES_WEEKDAY_TITLE_RE.test(sanitizedTitle)) {
    return 'Weekly';
  }

  return 'One-time';
}

export function classifyParkLocationType(venueName: string, locationLabel: string): LocationType {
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

export function parseStartTimeMinutes(timeStr: string): number | null {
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

/**
 * Parses a comma-separated latitude/longitude string (e.g. "40.7829, -73.9654") into coordinates.
 */
export function parseCoordinatePair(raw: unknown): { lat: number; lng: number } | null {
  if (typeof raw !== 'string') return null;
  const parts = raw.split(',');
  if (parts.length === 2) {
    const lat = parseFloat(parts[0].trim());
    const lng = parseFloat(parts[1].trim());
    if (!isNaN(lat) && !isNaN(lng) && lat !== 0) {
      return { lat, lng };
    }
  }
  return null;
}

/**
 * Parses ISO start and end timestamp strings into formatted start date, time range string, and duration.
 */
export function parseEventTimeRange(
  startIso?: string,
  endIso?: string,
  fallbackDate: string = ''
): {
  startDate: string;
  timeString: string;
  durationMinutes?: number;
} {
  let startDate = fallbackDate;
  let timeStr = '';
  let durationMins: number | undefined = undefined;

  if (startIso) {
    startDate = startIso.split('T')[0];
    const startMs = new Date(startIso).getTime();
    const startTimeFormatted = new Date(startIso).toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    });

    if (endIso) {
      const endMs = new Date(endIso).getTime();
      const endTimeFormatted = new Date(endIso).toLocaleTimeString('en-US', {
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

  return { startDate, timeString: timeStr, durationMinutes: durationMins };
}

