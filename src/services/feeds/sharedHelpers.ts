/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { TransitEstimate } from '../../types/natureEvents.ts';
import { TRANSIT_HUBS } from '../../data/transitHubs.ts';
import { KNOWN_PARKS } from '../../data/knownParks.ts';
import { KNOWN_GARDENS } from '../../data/knownGardens.ts';

export function extractLastModifiedHeader(response: Response): string {
  return (
    response.headers.get('x-soda2-truth-last-modified') ||
    response.headers.get('last-modified') ||
    new Date().toUTCString()
  );
}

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

export function buildVirtualTransitEstimates(): Record<string, TransitEstimate> {
  return Object.fromEntries(
    TRANSIT_HUBS.map((hub) => [
      hub.id,
      {
        hubId: hub.id,
        durationMinutes: 0,
        routes: ['Online'],
        description: 'Virtual / Online event — no transit required',
      },
    ])
  );
}

export function extractRsvpUrlFromHtml(html: string): string {
  if (!html) return '';
  const hrefMatches = [...html.matchAll(/href=["'](https?:\/\/[^"']+)["']/gi)].map((m) => m[1]);
  const rsvpHost = hrefMatches.find((u) =>
    /eventbrite\.|volunteerhub\.|signupgenius\.|givepulse\.|tfaforms\.|docs\.google\.com\/forms/i.test(u)
  );
  return rsvpHost || '';
}
