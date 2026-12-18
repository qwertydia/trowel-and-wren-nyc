/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { NatureEvent } from '../types/natureEvents';

/**
 * Determines whether an event is suitable and recommended for kids,
 * youth, toddlers, children, and families.
 */
export function isBestForKids(event: NatureEvent): boolean {
  if (event.activityType === 'Family & Youth Nature') {
    return true;
  }

  const combined = `${event.title} ${event.description || ''} ${event.shortSummary || ''} ${event.venueName || ''}`.toLowerCase();

  // Exclude explicitly adult-only events
  if (/\b(adults?\s*only|18\+|21\+|must\s*be\s*18|must\s*be\s*at\s*least\s*18|strictly\s*18)\b/i.test(combined)) {
    return false;
  }

  // Keywords that designate family, youth, children, or all-ages programming
  const kidKeywords = [
    /\bkids?\b/i,
    /\bchildren\b/i,
    /\bchild\b/i,
    /\bfamil(y|ies)\b/i,
    /\byouth\b/i,
    /\btoddlers?\b/i,
    /\bteens?\b/i,
    /\ball\s*ages\b/i,
    /\ball-ages\b/i,
    /\bstory\s*time\b/i,
    /\bpuppet\b/i,
    /\bjr\.?\s*ranger\b/i,
    /\branger\s*tot\b/i,
    /\bcritters?\b/i,
    /\bcraft\b/i,
    /\bparent\b/i,
    /\bintergenerational\b/i,
    /\bschool-age\b/i,
    /\bgrades?\s*[k0-9]/i,
  ];

  return kidKeywords.some((pattern) => pattern.test(combined));
}

/**
 * Determines whether an event is specifically a kid/youth-focused program
 * (e.g., Kids Week, Tot Time, Story Time, Puppet Shows, Family & Youth Nature),
 * as opposed to general all-ages or adult nature/stewardship events that merely
 * mention being "family-friendly".
 */
export function isKidFocusedEvent(event: NatureEvent): boolean {
  if (event.activityType === 'Family & Youth Nature') {
    return true;
  }

  // Community garden open hours are open to the general public
  if (event.dataSourceId === 'greenthumb-opendata') {
    return false;
  }

  const title = (event.title || '').toLowerCase();
  const body = `${title} ${event.description || ''} ${event.shortSummary || ''}`.toLowerCase();

  // Title directly names kids, toddlers, children, youth, story time, puppets, or junior rangers
  if (
    /\b(kids?|tots?|toddlers?|children(?:'s)?|youth|story\s*time|puppet|jr\.?\s*ranger|junior\s*ranger)\b/i.test(
      title
    )
  ) {
    return true;
  }

  // Description explicitly describes a kid/toddler/children-focused program
  if (
    /\b(even\s+when\s+school's\s+out|bring\s+(?:your|the)\s+kids|children['’]s\s+books|geared\s+toward\s+(?:kids|children|toddlers)|designed\s+for\s+(?:kids|children|toddlers)|for\s+(?:kids|children|toddlers|youth)\b|toddlers?\s+and\s+preschoolers?|ages\s+[0-9]+\s*[-–to]+\s*(?:[0-9]|1[0-4])\b)\b/i.test(
      body
    )
  ) {
    return true;
  }

  return false;
}

/**
 * Determines whether an event is a volunteer opportunity from its ingested `isVolunteer` flag.
 */
export function isVolunteerEvent(event: NatureEvent): boolean {
  return Boolean(event.isVolunteer);
}
