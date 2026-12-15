/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Borough, LocationType, ActivityType } from '../types/natureEvents.ts';
import { TRANSIT_HUBS } from '../data/transitHubs.ts';

export const KNOWN_PARK_COORDS: Record<string, { lat: number; lng: number }> = {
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
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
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
