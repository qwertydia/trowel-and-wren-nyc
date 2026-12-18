/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { NatureEvent } from '../types/natureEvents.ts';
import { INITIAL_DATA_SOURCES } from '../services/api.ts';

export interface EventDetailsLink {
  url: string;
  modalLabel: string;
  cardLabel: string;
  cardTitle: string;
}

export interface EventDataSourceLink {
  url: string;
  label: string;
  linkText: string;
}

function getHostname(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.toLowerCase();
  } catch {
    return '';
  }
}

function isNycParksHost(rawUrl: string): boolean {
  const host = getHostname(rawUrl);
  return host === 'nycgovparks.org' || host.endsWith('.nycgovparks.org');
}

/**
 * Resolves the primary external event link URL and human-facing labels
 * generically from the event's metadata and destination domain, avoiding
 * per-organization conditional chains as new nonprofits are added.
 */
export function resolveEventDetailsLink(event: NatureEvent): EventDetailsLink {
  const isNycParksFeed = Boolean(event.dataSourceId?.startsWith('nycparks-'));
  const preferSignUpUrl =
    !isNycParksFeed &&
    event.dataSourceId !== 'greenthumb-opendata' &&
    event.dataSourceId !== 'les-ecology-center';

  const url = (preferSignUpUrl ? event.signUpUrl || event.parkUrl : event.parkUrl || event.signUpUrl) || '#';

  if (isNycParksHost(url)) {
    if (/\/greenthumb\b/i.test(url)) {
      return {
        url,
        modalLabel: 'View Official Garden Page',
        cardLabel: 'Garden Directory',
        cardTitle: 'Open GreenThumb Garden Directory in new tab',
      };
    }

    if (/\/events\/\d{4}\/\d{2}\/\d{2}$/.test(url)) {
      return {
        url,
        modalLabel: 'View NYC Parks Calendar for Date',
        cardLabel: 'NYC Parks Calendar',
        cardTitle: 'Open NYC Parks calendar for this date in new tab',
      };
    }

    return {
      url,
      modalLabel: 'View Event Details on NYC Parks',
      cardLabel: 'NYC Parks Page',
      cardTitle: 'Open official NYC Parks page in new tab',
    };
  }

  if (event.locationType === 'Community Garden') {
    const gardenTarget = event.venueName || event.orgName || 'Garden';
    return {
      url,
      modalLabel: 'View Official Garden Page',
      cardLabel: 'Garden Page',
      cardTitle: `Open ${gardenTarget} official page in new tab`,
    };
  }

  const orgDisplay = event.orgName?.trim() || 'Organization';
  const isDirectRsvpPage =
    Boolean(event.signUpUrl) &&
    url === event.signUpUrl &&
    event.registrationType !== 'Drop-in (No RSVP)';

  return {
    url,
    modalLabel: isDirectRsvpPage
      ? `View & Sign Up on ${orgDisplay}`
      : `View Event Details on ${orgDisplay}`,
    cardLabel: 'Event Page',
    cardTitle: `Open ${orgDisplay} event page in new tab`,
  };
}

/**
 * Resolves the data-source portal URL and attribution label using the central
 * INITIAL_DATA_SOURCES registry so newly added nonprofits work automatically.
 */
export function resolveEventDataSourceLink(event: NatureEvent): EventDataSourceLink {
  const sourceMeta = event.dataSourceId
    ? INITIAL_DATA_SOURCES[event.dataSourceId]
    : undefined;

  const url =
    event.dataSourceUrl ||
    sourceMeta?.portalUrl ||
    'https://opendata.cityofnewyork.us';

  const label =
    event.dataSourceName ||
    sourceMeta?.name ||
    event.orgName ||
    'External Data Source';

  const host = getHostname(url);
  const linkText =
    host.includes('cityofnewyork.us') || url.includes('opendata')
      ? 'NYC OpenData'
      : sourceMeta?.shortName || event.orgName || 'Source Portal';

  return { url, label, linkText };
}

export const EVENT_QUERY_PARAM = 'event';

/**
 * Builds a shareable URL that deep-links directly to a specific event modal.
 */
export function buildEventShareUrl(eventId: string, baseUrl: string): string {
  const url = new URL(baseUrl);
  url.searchParams.set(EVENT_QUERY_PARAM, eventId);
  url.hash = '';
  return url.toString();
}

/**
 * Extracts a shared event ID from a URL search string (e.g. "?event=abc").
 */
export function parseSharedEventId(search: string): string | null {
  const params = new URLSearchParams(search);
  const raw = params.get(EVENT_QUERY_PARAM)?.trim();
  return raw ? raw : null;
}

/**
 * Removes the shared event query parameter while preserving the rest of the URL.
 */
export function buildUrlWithoutSharedEvent(baseUrl: string): string {
  const url = new URL(baseUrl);
  url.searchParams.delete(EVENT_QUERY_PARAM);
  url.hash = '';
  return url.toString();
}

/**
 * Looks up a shared event by ID, preferring resolved active events and falling back to raw cached events.
 */
export function resolveSharedEvent(
  activeEvents: NatureEvent[],
  allEvents: NatureEvent[],
  sharedEventId: string
): NatureEvent | null {
  if (!sharedEventId) return null;
  return (
    activeEvents.find((evt) => evt.id === sharedEventId) ||
    allEvents.find((evt) => evt.id === sharedEventId) ||
    null
  );
}

