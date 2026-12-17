import { NatureEvent, TransitEstimate } from '../types/natureEvents';
import { TRANSIT_HUBS } from '../data/transitHubs';

export interface EventTimeBreakdown {
  isVirtual: boolean;
  oneWayTransitMinutes: number;
  roundTripTransitMinutes: number;
  eventDurationMinutes: number;
  totalOverallMinutes: number;
  formattedOneWay: string; // e.g. "25 min"
  formattedRoundTrip: string; // e.g. "50 min"
  formattedEventDuration: string; // e.g. "3 hrs" or "2h 30m"
  formattedTotalOverall: string; // e.g. "3h 50m"
  routes: string[];
}

export function isVirtualEvent(event: NatureEvent): boolean {
  return (
    Boolean(event.isVirtual) ||
    /\b(virtual|online)\b/i.test(event.venueName || '') ||
    /\b(virtual|online)\b/i.test(event.address || '') ||
    /\b(virtual|online)\b/i.test(event.nearestSubway || '')
  );
}

/**
 * Parses time strings like "10:00 AM – 1:00 PM" or "10:00 AM - 1:30 PM"
 * and calculates duration in minutes. Fallback to 120 minutes if unparseable.
 */
export function calculateEventDurationMinutes(timeString: string, fallback = 120): number {
  if (!timeString) return fallback;
  try {
    const parts = timeString.split(/[–—-]/);
    if (parts.length === 2) {
      const startMins = parseTimeToMinutes(parts[0].trim());
      const endMins = parseTimeToMinutes(parts[1].trim());
      if (startMins !== null && endMins !== null) {
        let diff = endMins - startMins;
        if (diff <= 0) diff += 24 * 60; // Handle overnight if any
        if (diff > 0 && diff <= 12 * 60) return diff;
      }
    }
  } catch {
    // ignore and fallback
  }
  return fallback;
}

function parseTimeToMinutes(tStr: string): number | null {
  const match = tStr.match(/(\d{1,2}):?(\d{2})?\s*(AM|PM)?/i);
  if (!match) return null;
  let hours = parseInt(match[1], 10);
  const minutes = match[2] ? parseInt(match[2], 10) : 0;
  const period = match[3] ? match[3].toUpperCase() : null;

  if (period === 'PM' && hours < 12) hours += 12;
  if (period === 'AM' && hours === 12) hours = 0;

  return hours * 60 + minutes;
}

function formatMinutesCompact(mins: number): string {
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (remMins === 0) return `${hrs}h`;
  return `${hrs}h ${remMins}m`;
}

function formatEventDurationFriendly(mins: number): string {
  if (mins < 60) return `${mins} mins`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (remMins === 0) return `${hrs} hr${hrs > 1 ? 's' : ''}`;
  if (remMins === 30) return `${hrs}.5 hrs`;
  return `${hrs}h ${remMins}m`;
}

export function getEventDurationMinutes(event: NatureEvent): number {
  return event.durationMinutes ?? calculateEventDurationMinutes(event.timeString, 0);
}

export function getEventTimeBreakdown(event: NatureEvent, hubId: string): EventTimeBreakdown {
  const virtual = isVirtualEvent(event);
  const transit = getTransitForEvent(event, hubId);
  const oneWay = virtual ? 0 : transit.durationMinutes;
  const roundTrip = virtual ? 0 : oneWay * 2;
  const eventDuration = getEventDurationMinutes(event);
  const hasKnownDuration = eventDuration > 0;
  const totalOverall = hasKnownDuration ? roundTrip + eventDuration : 0;

  return {
    isVirtual: virtual,
    oneWayTransitMinutes: oneWay,
    roundTripTransitMinutes: roundTrip,
    eventDurationMinutes: eventDuration,
    totalOverallMinutes: totalOverall,
    formattedOneWay: virtual ? '0 min' : `${oneWay} min`,
    formattedRoundTrip: virtual ? '0 min' : `${roundTrip} min RT`,
    formattedEventDuration: hasKnownDuration ? formatEventDurationFriendly(eventDuration) : '',
    formattedTotalOverall: hasKnownDuration ? formatMinutesCompact(totalOverall) : '',
    routes: virtual ? ['Online'] : transit.routes,
  };
}

export function getTransitForEvent(event: NatureEvent, hubId: string): TransitEstimate {
  if (isVirtualEvent(event)) {
    return {
      hubId,
      durationMinutes: 0,
      routes: ['Online'],
      description: 'Virtual / Online event — no transit required',
    };
  }

  // If explicitly pre-calculated in data:
  if (event.transitEstimates && event.transitEstimates[hubId]) {
    return event.transitEstimates[hubId];
  }

  // Fallback calculation based on hub coordinates and event coordinates
  const hub = TRANSIT_HUBS.find((h) => h.id === hubId) || TRANSIT_HUBS[0];
  
  // Approximate distance using haversine formula in miles
  const lat1 = hub.coordinates.lat;
  const lon1 = hub.coordinates.lng;
  const lat2 = event.coordinates.lat;
  const lon2 = event.coordinates.lng;

  const R = 3958.8; // Radius of the Earth in miles
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distanceMiles = R * c;

  // In NYC, average subway transit speed including walking and transfers is ~12-15 mph + 10 min base wait/walk
  let estMinutes = Math.round(12 + distanceMiles * 4.2);
  if (hub.borough !== event.borough) {
    estMinutes += 8; // Cross-borough transfer penalty
  }

  const subwayRoute = event.nearestSubway ? event.nearestSubway.split(' ')[0] : 'Transit';
  return {
    hubId,
    durationMinutes: Math.max(10, estMinutes),
    routes: [subwayRoute],
    description: event.nearestSubway
      ? `Est. ${estMinutes} min to ${event.venueName || event.borough} via ${event.nearestSubway}`
      : `Est. ${estMinutes} min transit to ${event.venueName || event.borough}`,
  };
}

function stripGenericParkPlaceholders(value: string): string {
  return (value || '')
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && !/^nyc public park$/i.test(part))
    .join(', ');
}

export function formatEventLocation(event: NatureEvent): string {
  const rawVenue = stripGenericParkPlaceholders(event.venueName || '');
  const rawAddress = stripGenericParkPlaceholders(event.address || '');
  const boroughFallback = event.borough ? `${event.borough}, NY` : 'New York, NY';

  if (/virtual|online/i.test(rawVenue) || /virtual|online/i.test(rawAddress)) {
    return rawAddress || 'Virtual / Online Event';
  }

  const venueMatchesTitle =
    rawVenue.length > 0 && rawVenue.toLowerCase() === (event.title || '').trim().toLowerCase();
  const isGenericVenue =
    !rawVenue ||
    venueMatchesTitle ||
    /^(manhattan|brooklyn|queens|bronx|staten island) park( location)?$/i.test(rawVenue);

  if (isGenericVenue) {
    if (
      rawAddress &&
      rawAddress.toLowerCase() !== boroughFallback.toLowerCase()
    ) {
      return rawAddress;
    }
    if (event.coordinates && event.coordinates.lat && event.coordinates.lng) {
      return `${event.coordinates.lat.toFixed(5)}, ${event.coordinates.lng.toFixed(5)} (${boroughFallback})`;
    }
    return boroughFallback;
  }

  if (!rawAddress) {
    return `${rawVenue}, ${boroughFallback}`;
  }

  const lowerAddr = rawAddress.toLowerCase();
  const lowerVenue = rawVenue.toLowerCase();
  if (lowerAddr.includes(lowerVenue)) {
    return rawAddress;
  }
  if (lowerVenue.includes(lowerAddr)) {
    return /,\s*ny\b/i.test(rawVenue) ? rawVenue : `${rawVenue}, ${boroughFallback}`;
  }

  return `${rawVenue}, ${rawAddress}`;
}
