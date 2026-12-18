/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { NatureEvent } from '../types/natureEvents.ts';
import { normalizeParkNameForMatch, parseStartTimeMinutes } from './geocoding.ts';

const MATCH_STOP_WORDS = new Set([
  'park',
  'nyc',
  'city',
  'with',
  'from',
  'the',
  'and',
  'for',
  'event',
  'series',
  'volunteer',
  'rangers',
  'urban',
  'nature',
  'cortlandt',
  'bronx',
  'manhattan',
  'brooklyn',
  'queens',
  'staten',
  'island',
]);

export function extractTopicStems(title: string): string[] {
  return (title || '')
    .toLowerCase()
    .replace(/\bat\s+[a-z0-9\s]+$/i, '')
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !MATCH_STOP_WORDS.has(w))
    .map((w) => w.slice(0, 4));
}

export function stripLeadingDatePrefix(title: string): string {
  return (title || '')
    .toLowerCase()
    .replace(/^(?:\d{4}\.\d{1,2}\.\d{1,2}|\d{1,2}\.\d{1,2})\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function areSameParksSession(
  a: { title: string; nextDate: string; timeString: string; venueName: string },
  b: { title: string; nextDate: string; timeString: string; venueName: string }
): boolean {
  if (!a.nextDate || a.nextDate !== b.nextDate) return false;

  const titleA = stripLeadingDatePrefix(a.title);
  const titleB = stripLeadingDatePrefix(b.title);
  const baseA = titleA.split(' at ')[0].trim();
  const baseB = titleB.split(' at ')[0].trim();
  if (titleA === titleB || (baseA && baseB && (baseA === baseB || (baseA.length >= 12 && baseB.includes(baseA)) || (baseB.length >= 12 && baseA.includes(baseB))))) {
    return true;
  }

  const parkA = normalizeParkNameForMatch(a.venueName);
  const parkB = normalizeParkNameForMatch(b.venueName);
  const hayA = normalizeParkNameForMatch(`${a.venueName} ${a.title}`);
  const hayB = normalizeParkNameForMatch(`${b.venueName} ${b.title}`);

  const parksOverlap =
    (Boolean(parkA) && (hayB.includes(parkA) || (Boolean(parkB) && parkA.includes(parkB)))) ||
    (Boolean(parkB) && hayA.includes(parkB));
  if (!parksOverlap) return false;

  const stemsA = extractTopicStems(titleA);
  const stemsB = new Set(extractTopicStems(titleB));
  const hasStemOverlap = stemsA.some((stem) => stemsB.has(stem));
  if (hasStemOverlap) return true;

  const minsA = parseStartTimeMinutes(a.timeString);
  const minsB = parseStartTimeMinutes(b.timeString);
  if (minsA !== null && minsB !== null && Math.abs(minsA - minsB) <= 45) {
    return true;
  }

  return false;
}

/**
 * Normalizes event fields into a deduplication content key.
 */
export function createEventContentKey(event: {
  title?: string;
  nextDate?: string;
  timeString?: string;
  venueName?: string;
  address?: string;
}): string {
  return [
    event.title,
    event.nextDate,
    event.timeString,
    event.venueName,
    event.address,
  ]
    .map((part) => (part || '').toLowerCase().replace(/\s+/g, ' ').trim())
    .join('|');
}

/**
 * Deduplicate secondary events (e.g. NYC Parks Public/Permitted listings) against higher-priority
 * preferred events (e.g. nonprofit partner calendars or richer public listings) and within the
 * secondary events list itself.
 */
export function deduplicateEventsAgainstPreferred(
  preferredEvents: NatureEvent[],
  secondaryEvents: NatureEvent[]
): NatureEvent[] {
  const preferredByDate = new Map<string, NatureEvent[]>();
  for (const preferred of preferredEvents) {
    if (!preferred.nextDate) continue;
    const list = preferredByDate.get(preferred.nextDate) || [];
    list.push(preferred);
    preferredByDate.set(preferred.nextDate, list);
  }

  const seenContentKeys = new Set<string>();
  const dedupedSecondary: NatureEvent[] = [];

  for (const candidate of secondaryEvents) {
    const sameDayPreferred = preferredByDate.get(candidate.nextDate) || [];
    if (sameDayPreferred.some((preferred) => areSameParksSession(candidate, preferred))) {
      continue;
    }

    const contentKey = createEventContentKey(candidate);

    if (seenContentKeys.has(contentKey)) {
      continue;
    }
    seenContentKeys.add(contentKey);
    dedupedSecondary.push(candidate);
  }

  dedupedSecondary.sort((a, b) => (a.nextDate || '').localeCompare(b.nextDate || ''));
  return dedupedSecondary;
}

export const deduplicatePermittedAgainstPublic = deduplicateEventsAgainstPreferred;
