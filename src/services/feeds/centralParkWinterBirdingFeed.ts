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
} from '../geocoding.ts';
import { extractLastModifiedHeader } from './sharedHelpers.ts';

export const CPC_WINTER_BIRDING_URL = 'https://www.centralparknyc.org/activities/tours/winter-birding';
export const CPC_INSTANCES_BASE = 'https://www.centralparknyc.org/eventInstances.json';
export const CPC_TICKETS_BASE = 'https://www.centralparknyc.org/api-ticketure/get-tickets';
const DEFAULT_EVENT_ID = '2172567';
const DEFAULT_DURATION_MINUTES = 90;

interface ParsedTourPageMetadata {
  eventId: string;
  title: string;
  durationMinutes: number;
  startingLocation: string;
  description: string;
}

interface TicketPricingSummary {
  registrationType: RegistrationType;
  pricingNote: string;
}

function formatNyDateISO(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function formatNyTime(date: Date): string {
  return date.toLocaleTimeString('en-US', {
    timeZone: 'America/New_York',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatNySessionDateTime(
  instanceDateIso: string,
  durationMinutes: number = DEFAULT_DURATION_MINUTES
): { startDate: string; timeString: string } | null {
  if (!instanceDateIso) return null;
  const parsed = new Date(instanceDateIso);
  if (Number.isNaN(parsed.getTime())) return null;

  const startDate = formatNyDateISO(parsed);
  const endDateObj = new Date(parsed.getTime() + durationMinutes * 60 * 1000);
  const timeString = `${formatNyTime(parsed)} – ${formatNyTime(endDateObj)}`;
  return { startDate, timeString };
}

export function parseTourPageHtml(html: string): ParsedTourPageMetadata {
  const idMatch =
    html.match(/<event-instance-list[^>]*\bid=["'](\d+)["']/i) ||
    html.match(/eventId=(\d+)/i);
  const eventId = idMatch?.[1] || DEFAULT_EVENT_ID;

  const nameAttrMatch = html.match(/<event-instance-list[^>]*\bevent-name=["']([^"']+)["']/i);
  const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const title =
    cleanFeedDescription(nameAttrMatch?.[1] || h1Match?.[1] || '') || 'Winter Birding Tour';

  let durationMinutes = DEFAULT_DURATION_MINUTES;
  const lengthDlMatch =
    html.match(/<dt[^>]*>\s*Tour Length\s*<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/i) ||
    html.match(/Tour Length[\s\S]{0,160}?(\d+\s*(?:minutes?|mins?|hours?|hrs?))/i);
  if (lengthDlMatch?.[1]) {
    const lengthText = cleanFeedDescription(lengthDlMatch[1]);
    const minMatch = lengthText.match(/(\d+)\s*(?:minutes?|mins?)/i);
    const hrMatch = lengthText.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?)/i);
    if (minMatch) {
      const mins = parseInt(minMatch[1], 10);
      if (mins > 0 && mins <= 12 * 60) durationMinutes = mins;
    } else if (hrMatch) {
      const mins = Math.round(parseFloat(hrMatch[1]) * 60);
      if (mins > 0 && mins <= 12 * 60) durationMinutes = mins;
    }
  }

  const startLocMatch = html.match(
    /<dt[^>]*>\s*Starting Location\s*<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/i
  );
  const startingLocation =
    cleanFeedDescription(startLocMatch?.[1] || '') || 'Belvedere Castle';

  const richTextMatch = html.match(
    /<div[^>]*class=["'][^"']*rich-text[^"']*["'][^>]*>([\s\S]*?)<\/div>/i
  );
  const metaDescMatch = html.match(
    /<meta\s+name=["']description["']\s+content=["']([^"']+)["']/i
  );
  const description =
    cleanFeedDescription(richTextMatch?.[1] || metaDescMatch?.[1] || '') ||
    'Some of Central Park’s feathered residents are seasonal, while others enjoy the Park year-round. Spot wintering ducks, hawks, and songbirds on a guided 90-minute walk.';

  return {
    eventId,
    title,
    durationMinutes,
    startingLocation,
    description,
  };
}

function formatPriceUsd(raw: unknown): string | null {
  const num = typeof raw === 'number' ? raw : typeof raw === 'string' ? parseFloat(raw) : NaN;
  if (!Number.isFinite(num)) return null;
  if (num === 0) return 'Free';
  return Number.isInteger(num) ? `$${num}` : `$${num.toFixed(2)}`;
}

function parseTicketPricing(payload: any): TicketPricingSummary {
  const defaultSummary: TicketPricingSummary = {
    registrationType: 'Paid / Ticketed',
    pricingNote: '',
  };

  const ticketsRaw = payload?.data?.tickets;
  if (!ticketsRaw || typeof ticketsRaw !== 'object') {
    return defaultSummary;
  }

  const ticketList = Array.isArray(ticketsRaw) ? ticketsRaw : Object.values(ticketsRaw);
  const validTickets = ticketList
    .filter((t: any) => t && typeof t === 'object' && t.available !== false)
    .sort((a: any, b: any) => (Number(a._rank) || 0) - (Number(b._rank) || 0));
  if (validTickets.length === 0) {
    return defaultSummary;
  }

  let hasNumericPrice = false;
  let hasPaidTicket = false;
  const parts: string[] = [];
  for (const t of validTickets) {
    const label = cleanFeedDescription(t.name || t.title || t.ticket_name || '');
    const rawPrice =
      t.currency_amount ??
      t.currency_amount_nominal ??
      t.price ??
      t.amount ??
      t.face_value ??
      t.cost;
    const priceNum =
      typeof rawPrice === 'number'
        ? rawPrice
        : typeof rawPrice === 'string'
        ? parseFloat(rawPrice.replace(/[^0-9.]/g, ''))
        : NaN;
    if (Number.isFinite(priceNum)) {
      hasNumericPrice = true;
      if (priceNum > 0) {
        hasPaidTicket = true;
      }
    }
    const formattedPrice = Number.isFinite(priceNum) ? formatPriceUsd(priceNum) : null;
    if (label && formattedPrice) {
      parts.push(`${label}: ${formattedPrice}`);
    }
  }

  const pricingNote =
    parts.length > 0 ? `Tickets (${parts.slice(0, 4).join(', ')}).` : '';

  return {
    registrationType: !hasNumericPrice || hasPaidTicket ? 'Paid / Ticketed' : 'Free RSVP Required',
    pricingNote,
  };
}

/**
 * Dynamic Pull from Central Park Conservancy (Winter Birding Tour live instances & Ticketure pricing)
 */
export async function fetchCentralParkWinterBirdingEvents(
  options: DynamicPullOptions = {}
): Promise<{
  events: NatureEvent[];
  lastModifiedHeader: string | null;
  count: number;
}> {
  const maxItems = Math.min(options.batchSize || 100, 100);
  const todayStr = formatLocalISODate(new Date());
  const maxDateObj = new Date();
  maxDateObj.setDate(maxDateObj.getDate() + 62);
  const maxDateStr = formatLocalISODate(maxDateObj);

  const htmlHeaders = {
    'User-Agent':
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
  };

  const jsonHeaders = {
    'User-Agent':
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Accept: 'application/json',
    'Accept-Language': 'en-US,en;q=0.9',
  };

  let pageMeta: ParsedTourPageMetadata = {
    eventId: DEFAULT_EVENT_ID,
    title: 'Winter Birding Tour',
    durationMinutes: DEFAULT_DURATION_MINUTES,
    startingLocation: 'Belvedere Castle',
    description:
      'Some of Central Park’s feathered residents are seasonal, while others enjoy the Park year-round. Spot wintering ducks, hawks, and songbirds on a guided 90-minute walk.',
  };

  try {
    const pageResp = await fetch(CPC_WINTER_BIRDING_URL, { headers: htmlHeaders });
    if (pageResp.ok) {
      const html = await pageResp.text();
      pageMeta = parseTourPageHtml(html);
    }
  } catch {
    // Non-fatal fallback to default event ID & metadata if HTML page temporarily rate-limits
  }

  const instancesUrl = `${CPC_INSTANCES_BASE}?eventId=${encodeURIComponent(pageMeta.eventId)}`;
  const instancesResp = await fetch(instancesUrl, { headers: jsonHeaders });
  if (!instancesResp.ok) {
    throw new Error(
      `Central Park Conservancy instances API responded with status ${instancesResp.status}: ${instancesResp.statusText}`
    );
  }

  const lastModifiedHeader = extractLastModifiedHeader(instancesResp);
  const payload = await instancesResp.json();
  const dataEntries = Array.isArray(payload?.data) ? payload.data : [];
  const primaryTour =
    dataEntries.find((entry: any) => String(entry?.id || '') === pageMeta.eventId) ||
    dataEntries[0];

  const instancesByDate =
    primaryTour?.instances && typeof primaryTour.instances === 'object' ? primaryTour.instances : {};

  interface RawInstanceCandidate {
    instanceId: string;
    instanceDate: string;
    sessionId: string;
    checkoutUrl: string;
    startDate: string;
    timeString: string;
  }

  const candidates: RawInstanceCandidate[] = [];
  const seenKeys = new Set<string>();

  for (const dateSlots of Object.values(instancesByDate)) {
    if (!dateSlots || typeof dateSlots !== 'object') continue;
    for (const slotArray of Object.values(dateSlots as Record<string, unknown>)) {
      if (!Array.isArray(slotArray)) continue;
      for (const inst of slotArray) {
        if (!inst || inst.isSoldOut === true) continue;

        const instanceDate = typeof inst.instanceDate === 'string' ? inst.instanceDate : '';
        const formatted = formatNySessionDateTime(instanceDate, pageMeta.durationMinutes);
        if (!formatted) continue;

        const { startDate, timeString } = formatted;
        if (startDate < todayStr || startDate > maxDateStr) continue;

        const instanceId = String(inst.instanceId || `${startDate}-${timeString}`);
        if (seenKeys.has(instanceId)) continue;
        seenKeys.add(instanceId);

        const checkoutUrl =
          typeof inst.ticketureCheckoutURL === 'string' && inst.ticketureCheckoutURL.startsWith('http')
            ? inst.ticketureCheckoutURL
            : CPC_WINTER_BIRDING_URL;

        candidates.push({
          instanceId,
          instanceDate,
          sessionId: typeof inst.sessionId === 'string' ? inst.sessionId : '',
          checkoutUrl,
          startDate,
          timeString,
        });
      }
    }
  }

  candidates.sort((a, b) => a.instanceDate.localeCompare(b.instanceDate));
  const boundedCandidates = candidates.slice(0, maxItems);

  // Fetch Ticketure pricing once from the first available session (non-fatal)
  let pricingSummary: TicketPricingSummary = {
    registrationType: 'Paid / Ticketed',
    pricingNote: '',
  };
  const firstSessionId = boundedCandidates.find((c) => c.sessionId)?.sessionId;
  if (firstSessionId) {
    try {
      const ticketsUrl = `${CPC_TICKETS_BASE}?id=${encodeURIComponent(
        firstSessionId
      )}&craft-id=${encodeURIComponent(pageMeta.eventId)}`;
      const ticketsResp = await fetch(ticketsUrl, { headers: jsonHeaders });
      if (ticketsResp.ok) {
        const ticketsPayload = await ticketsResp.json();
        pricingSummary = parseTicketPricing(ticketsPayload);
      }
    } catch {
      // Non-fatal fallback to Paid / Ticketed
    }
  }

  const isBelvedere = /belvedere castle/i.test(pageMeta.startingLocation);
  const venueName = /central park/i.test(pageMeta.startingLocation)
    ? pageMeta.startingLocation
    : `${pageMeta.startingLocation}, Central Park`;

  const coords = resolveParkCoordinates(pageMeta.startingLocation, 'Manhattan', new Map());
  const address = isBelvedere
    ? 'Belvedere Castle, 79th St Transverse, Central Park, New York, NY 10024'
    : `${venueName}, New York, NY 10024`;
  const neighborhood = isBelvedere ? 'Central Park (Mid-Park at 79th St)' : 'Central Park';
  const nearestSubway = isBelvedere
    ? '81st St – Museum of Natural History (B/C) or 77th St (6)'
    : 'See Central Park Conservancy starting location';

  const fullDescription = [
    pageMeta.description,
    `Starting Location: ${pageMeta.startingLocation} in Central Park (${pageMeta.durationMinutes}-minute guided tour).`,
    pricingSummary.pricingNote,
  ]
    .filter(Boolean)
    .join(' ');

  const shortSummary =
    fullDescription.length > 155 ? `${fullDescription.slice(0, 155)}...` : fullDescription;

  const transitEstimates = calculateTransitEstimates(coords.lat, coords.lng, 'Manhattan', venueName);
  const activityType = classifyParkActivityType(pageMeta.title, 'Birding Tours');
  const isVolunteer = classifyIsVolunteer(
    pageMeta.title,
    'Birding Tours',
    fullDescription,
    'central-park-winter-birding'
  );
  const nowIso = new Date().toISOString();

  const parsedEvents: NatureEvent[] = boundedCandidates.map((cand) => ({
    id: `cpc-birding-${cand.instanceId}`,
    title: cleanFeedDescription(primaryTour?.title || '') || pageMeta.title,
    orgName: 'Central Park Conservancy',
    orgWebsite: 'https://www.centralparknyc.org',
    isNonprofit: true,
    nonprofitType: '501(c)(3) Park Conservancy',
    isVolunteer,
    borough: 'Manhattan',
    neighborhood,
    venueName,
    address,
    isVirtual: false,
    coordinates: coords,
    locationType: 'Public Park',
    activityType,
    recurrence: classifyRecurrence(
      cleanFeedDescription(primaryTour?.title || '') || pageMeta.title,
      '',
      fullDescription
    ),
    scheduleDetails: `${cand.startDate}, ${cand.timeString}`,
    nextDate: cand.startDate,
    timeString: cand.timeString,
    durationMinutes: pageMeta.durationMinutes,
    registrationType: pricingSummary.registrationType,
    signUpUrl: cand.checkoutUrl,
    shortSummary,
    description: fullDescription,
    nearestSubway,
    transitEstimates,
    dataSourceId: 'central-park-winter-birding',
    dataSourceName: 'Central Park Conservancy Winter Birding Tours',
    dataSourceUrl: CPC_WINTER_BIRDING_URL,
    parkUrl: CPC_WINTER_BIRDING_URL,
    sourceRecordId: cand.instanceId,
    lastFetchedAt: nowIso,
    scheduleVerification: 'confirmed',
    verificationNote: 'Confirmed upcoming scheduled session from Central Park Conservancy.',
  }));

  return {
    events: parsedEvents,
    lastModifiedHeader,
    count: parsedEvents.length,
  };
}
