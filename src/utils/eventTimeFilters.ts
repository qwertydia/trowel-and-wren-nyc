import type { NatureEvent, DayOfWeek } from '../types/natureEvents.ts';
export type { DayOfWeek };

export const ALL_DAYS_OF_WEEK: DayOfWeek[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

export const DAY_OF_WEEK_SHORT: Record<DayOfWeek, string> = {
  Monday: 'Mon',
  Tuesday: 'Tue',
  Wednesday: 'Wed',
  Thursday: 'Thu',
  Friday: 'Fri',
  Saturday: 'Sat',
  Sunday: 'Sun',
};

const DAY_ABBR_MAP: Record<string, DayOfWeek> = {
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  sun: 'Sunday',
};

/**
 * Extracts all days of the week that an event occurs on.
 * Examines scheduleDetails, title, and falls back to nextDate.
 */
export function getEventDaysOfWeek(event: NatureEvent): DayOfWeek[] {
  if (event.recurrence === 'One-time' && event.nextDate) {
    const parts = event.nextDate.split('-');
    if (parts.length === 3) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      const d = parseInt(parts[2], 10);
      const dt = new Date(y, m, d);
      const mapJsDay: Record<number, DayOfWeek> = {
        0: 'Sunday',
        1: 'Monday',
        2: 'Tuesday',
        3: 'Wednesday',
        4: 'Thursday',
        5: 'Friday',
        6: 'Saturday',
      };
      const foundDay = mapJsDay[dt.getDay()];
      if (foundDay) {
        return [foundDay];
      }
    }
  }

  const details = `${event.scheduleDetails || ''} ${event.title || ''}`.toLowerCase();
  const matchedDays = new Set<DayOfWeek>();

  // Check for day ranges e.g. "Mon - Fri" or "Monday–Thursday" or "Sat - Sun"
  const rangeMatch = details.match(
    /\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*\s*(?:-|–|—|to|through)\s*(mon|tue|wed|thu|fri|sat|sun)[a-z]*/i
  );
  if (rangeMatch) {
    const startKey = rangeMatch[1].toLowerCase().slice(0, 3);
    const endKey = rangeMatch[2].toLowerCase().slice(0, 3);
    const startDay = DAY_ABBR_MAP[startKey];
    const endDay = DAY_ABBR_MAP[endKey];
    if (startDay && endDay) {
      const idx1 = ALL_DAYS_OF_WEEK.indexOf(startDay);
      const idx2 = ALL_DAYS_OF_WEEK.indexOf(endDay);
      if (idx1 <= idx2) {
        for (let i = idx1; i <= idx2; i++) {
          matchedDays.add(ALL_DAYS_OF_WEEK[i]);
        }
      } else {
        for (let i = idx1; i < ALL_DAYS_OF_WEEK.length; i++) {
          matchedDays.add(ALL_DAYS_OF_WEEK[i]);
        }
        for (let i = 0; i <= idx2; i++) {
          matchedDays.add(ALL_DAYS_OF_WEEK[i]);
        }
      }
    }
  }

  // Check individual day words with word boundaries
  ALL_DAYS_OF_WEEK.forEach((day) => {
    const fullPattern = new RegExp(`\\b${day.toLowerCase()}\\b`, 'i');
    const abbrPattern = new RegExp(`\\b${day.slice(0, 3).toLowerCase()}\\b`, 'i');
    if (fullPattern.test(details) || abbrPattern.test(details)) {
      matchedDays.add(day);
    }
  });

  // Only fall back to generic keywords if no explicit days or ranges were matched
  if (matchedDays.size === 0) {
    if (details.includes('weekday')) {
      ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].forEach((d) =>
        matchedDays.add(d as DayOfWeek)
      );
    }
    if (details.includes('weekend')) {
      matchedDays.add('Saturday');
      matchedDays.add('Sunday');
    }
  }

  // If ongoing or flexible shifts mentioned and no specific day, it occurs throughout the week
  if (
    matchedDays.size === 0 &&
    (details.includes('ongoing') || details.includes('flexible'))
  ) {
    return [...ALL_DAYS_OF_WEEK];
  }

  // Fallback to nextDate ISO string (e.g. "2026-09-26")
  if (matchedDays.size === 0 && event.nextDate) {
    const parts = event.nextDate.split('-');
    if (parts.length === 3) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      const d = parseInt(parts[2], 10);
      const dt = new Date(y, m, d);
      const jsDay = dt.getDay(); // 0 is Sunday
      const mapJsDay: Record<number, DayOfWeek> = {
        0: 'Sunday',
        1: 'Monday',
        2: 'Tuesday',
        3: 'Wednesday',
        4: 'Thursday',
        5: 'Friday',
        6: 'Saturday',
      };
      const foundDay = mapJsDay[jsDay];
      if (foundDay) {
        matchedDays.add(foundDay);
      }
    }
  }

  return matchedDays.size > 0 ? Array.from(matchedDays) : [...ALL_DAYS_OF_WEEK];
}

/**
 * Parses time tokens into minutes from midnight (0 to 1440).
 * Handles "10:00 AM", "1:30 PM", "9am", "12pm", "14:00"
 */
function parseTokenToMinutes(token: string): number | null {
  const clean = token.trim().replace(/\./g, '');
  const match = clean.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (!match) return null;

  let hours = parseInt(match[1], 10);
  const minutes = match[2] ? parseInt(match[2], 10) : 0;
  const period = match[3] ? match[3].toUpperCase() : null;

  if (period === 'PM' && hours < 12) hours += 12;
  if (period === 'AM' && hours === 12) hours = 0;

  return hours * 60 + minutes;
}

/**
 * Extracts start and end minutes from strings like "10:00 AM – 1:00 PM"
 */
export function getEventTimeRange(
  timeStr: string
): { startMinutes: number; endMinutes: number } | null {
  if (!timeStr) return null;

  const parts = timeStr.split(/[–—-]/);
  if (parts.length >= 2) {
    const start = parseTokenToMinutes(parts[0]);
    const end = parseTokenToMinutes(parts[1]);
    if (start !== null && end !== null) {
      let finalEnd = end;
      if (finalEnd <= start) {
        // e.g. overnight or afternoon wrap
        finalEnd += 24 * 60;
      }
      return { startMinutes: start, endMinutes: finalEnd };
    }
  } else if (parts.length === 1) {
    const single = parseTokenToMinutes(parts[0]);
    if (single !== null) {
      return { startMinutes: single, endMinutes: single + 120 };
    }
  }

  return null;
}

/**
 * Formats hour number (0-24) to human-readable format e.g. "9:00 AM", "12:00 PM", "6:00 PM"
 */
export function formatHourDisplay(hour: number): string {
  if (hour === 0 || hour === 24) return '12:00 AM';
  if (hour === 12) return '12:00 PM';
  if (hour < 12) return `${hour}:00 AM`;
  return `${hour - 12}:00 PM`;
}

const MONTH_NAMES = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];

const JS_DAY_TO_NAME: Record<number, DayOfWeek> = {
  0: 'Sunday',
  1: 'Monday',
  2: 'Tuesday',
  3: 'Wednesday',
  4: 'Thursday',
  5: 'Friday',
  6: 'Saturday',
};

/**
 * Determines whether a given date falls within the official NYC Parks GreenThumb open season.
 * The standard GreenThumb open-hours season runs from April 1 through October 31.
 * From November 1 through March 31 (winter recess), municipal water lines are winterized
 * and public recurring open hours are suspended.
 */
export function isGreenThumbSeason(date: Date = new Date()): boolean {
  const month = date.getMonth(); // 0: Jan, 1: Feb, 2: Mar, 3: Apr ... 9: Oct, 10: Nov, 11: Dec
  return month >= 3 && month <= 9;
}

export function formatLocalISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalISODate(iso: string): Date | null {
  if (!iso || typeof iso !== 'string') return null;
  const parts = iso.trim().split('-');
  if (parts.length !== 3) return null;
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  const d = parseInt(parts[2], 10);
  if (isNaN(y) || isNaN(m) || isNaN(d)) return null;
  const dt = new Date(y, m - 1, d, 12, 0, 0);
  if (isNaN(dt.getTime())) return null;
  return dt;
}

function addLocalDays(date: Date, days: number): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0);
  copy.setDate(copy.getDate() + days);
  return copy;
}

export interface WeekendDateRange {
  todayStr: string;
  tomorrowStr: string;
  saturdayStr: string;
  sundayStr: string;
  activeDates: string[];
  isWeekendNow: boolean;
}

/**
 * Returns the active weekend date(s) relative to `now`:
 * - Saturday -> [Today (Sat), Tomorrow (Sun)]
 * - Sunday -> [Today (Sun)]
 * - Mon–Fri -> [Upcoming Saturday, Upcoming Sunday]
 */
export function getCurrentWeekendRange(now: Date = new Date()): WeekendDateRange {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
  const day = today.getDay();
  const todayStr = formatLocalISODate(today);
  const tomorrowStr = formatLocalISODate(addLocalDays(today, 1));

  if (day === 6) {
    const sunday = addLocalDays(today, 1);
    return {
      todayStr,
      tomorrowStr,
      saturdayStr: todayStr,
      sundayStr: formatLocalISODate(sunday),
      activeDates: [todayStr, formatLocalISODate(sunday)],
      isWeekendNow: true,
    };
  }

  if (day === 0) {
    const saturday = addLocalDays(today, -1);
    return {
      todayStr,
      tomorrowStr,
      saturdayStr: formatLocalISODate(saturday),
      sundayStr: todayStr,
      activeDates: [todayStr],
      isWeekendNow: true,
    };
  }

  const daysUntilSat = 6 - day;
  const saturday = addLocalDays(today, daysUntilSat);
  const sunday = addLocalDays(saturday, 1);
  return {
    todayStr,
    tomorrowStr,
    saturdayStr: formatLocalISODate(saturday),
    sundayStr: formatLocalISODate(sunday),
    activeDates: [formatLocalISODate(saturday), formatLocalISODate(sunday)],
    isWeekendNow: false,
  };
}

/**
 * Extracts explicitly named days of the week from scheduleDetails & title
 * without falling back to nextDate or assuming ongoing == every day.
 */
export function getExplicitScheduledDays(event: NatureEvent): DayOfWeek[] {
  const details = `${event.scheduleDetails || ''} ${event.title || ''}`.toLowerCase();
  const matchedDays = new Set<DayOfWeek>();

  if (details.includes('daily') || details.includes('every day')) {
    return [...ALL_DAYS_OF_WEEK];
  }

  const rangeMatch = details.match(
    /\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*\s*(?:-|–|—|to|through)\s*(mon|tue|wed|thu|fri|sat|sun)[a-z]*/i
  );
  if (rangeMatch) {
    const startKey = rangeMatch[1].toLowerCase().slice(0, 3);
    const endKey = rangeMatch[2].toLowerCase().slice(0, 3);
    const startDay = DAY_ABBR_MAP[startKey];
    const endDay = DAY_ABBR_MAP[endKey];
    if (startDay && endDay) {
      const idx1 = ALL_DAYS_OF_WEEK.indexOf(startDay);
      const idx2 = ALL_DAYS_OF_WEEK.indexOf(endDay);
      if (idx1 <= idx2) {
        for (let i = idx1; i <= idx2; i++) {
          matchedDays.add(ALL_DAYS_OF_WEEK[i]);
        }
      } else {
        for (let i = idx1; i < ALL_DAYS_OF_WEEK.length; i++) {
          matchedDays.add(ALL_DAYS_OF_WEEK[i]);
        }
        for (let i = 0; i <= idx2; i++) {
          matchedDays.add(ALL_DAYS_OF_WEEK[i]);
        }
      }
    }
  }

  ALL_DAYS_OF_WEEK.forEach((day) => {
    const fullPattern = new RegExp(`\\b${day.toLowerCase()}(?:s)?\\b`, 'i');
    const abbrPattern = new RegExp(`\\b${day.slice(0, 3).toLowerCase()}\\b`, 'i');
    if (fullPattern.test(details) || abbrPattern.test(details)) {
      matchedDays.add(day);
    }
  });

  if (matchedDays.size === 0) {
    if (details.includes('weekday')) {
      ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].forEach((d) =>
        matchedDays.add(d as DayOfWeek)
      );
    }
    if (details.includes('weekend')) {
      matchedDays.add('Saturday');
      matchedDays.add('Sunday');
    }
  }

  return Array.from(matchedDays);
}

function isMonthInScheduleSeason(scheduleDetails: string, monthIndex: number): boolean {
  const monthRegex = new RegExp(
    `(${MONTH_NAMES.join('|')})\\s*(?:-|–|—|to|through)\\s*(${MONTH_NAMES.join('|')})`,
    'i'
  );
  const match = (scheduleDetails || '').toLowerCase().match(monthRegex);
  if (!match) return true;

  const startIdx = MONTH_NAMES.indexOf(match[1].toLowerCase());
  const endIdx = MONTH_NAMES.indexOf(match[2].toLowerCase());
  if (startIdx === -1 || endIdx === -1) return true;

  if (startIdx <= endIdx) {
    return monthIndex >= startIdx && monthIndex <= endIdx;
  }
  return monthIndex >= startIdx || monthIndex <= endIdx;
}

function matchesMonthlyOrdinalRule(scheduleDetails: string, date: Date): boolean {
  const lower = (scheduleDetails || '').toLowerCase();
  const hasFirst = /\b(first|1st)\b/.test(lower);
  const hasSecond = /\b(second|2nd)\b/.test(lower);
  const hasThird = /\b(third|3rd)\b/.test(lower);
  const hasFourth = /\b(fourth|4th)\b/.test(lower);
  const hasLast = /\blast\b/.test(lower);

  if (!hasFirst && !hasSecond && !hasThird && !hasFourth && !hasLast) {
    return true;
  }

  const nth = Math.ceil(date.getDate() / 7);
  const isLast = addLocalDays(date, 7).getMonth() !== date.getMonth();

  if (hasFirst && nth === 1) return true;
  if (hasSecond && nth === 2) return true;
  if (hasThird && nth === 3) return true;
  if (hasFourth && nth === 4) return true;
  if (hasLast && isLast) return true;
  return false;
}

function getMondayStart(date: Date): Date {
  const offset = (date.getDay() + 6) % 7;
  return addLocalDays(date, -offset);
}

export function isDatedSessionSchedule(scheduleDetails?: string): boolean {
  return Boolean(scheduleDetails && /^\d{4}-\d{2}-\d{2}\b/.test(scheduleDetails.trim()));
}

/**
 * Checks whether an event actually occurs on a specific calendar date (YYYY-MM-DD).
 */
export function doesEventOccurOnDate(event: NatureEvent, targetDateStr: string): boolean {
  const targetDate = parseLocalISODate(targetDateStr);
  if (!targetDate) return false;

  // GreenThumb community gardens standard open hours apply strictly April 1 through October 31.
  // During winter recess (November 1 – March 31), municipal water lines are turned off and gates are closed.
  if (event.dataSourceId === 'greenthumb-opendata' && !isGreenThumbSeason(targetDate)) {
    return false;
  }

  if (event.recurrence === 'One-time' || isDatedSessionSchedule(event.scheduleDetails)) {
    return event.nextDate === targetDateStr;
  }

  const scheduleStr = event.scheduleDetails || '';
  if (!isMonthInScheduleSeason(scheduleStr, targetDate.getMonth())) {
    return false;
  }

  const targetDay = JS_DAY_TO_NAME[targetDate.getDay()];
  const explicitDays = getExplicitScheduledDays(event);

  if (explicitDays.length === 0 || !explicitDays.includes(targetDay)) {
    return false;
  }

  if (event.recurrence === 'Monthly') {
    return matchesMonthlyOrdinalRule(scheduleStr, targetDate);
  }

  if (event.recurrence === 'Bi-weekly') {
    const anchor = parseLocalISODate(event.nextDate);
    if (anchor) {
      const targetWeek = getMondayStart(targetDate);
      const anchorWeek = getMondayStart(anchor);
      const diffWeeks = Math.round(
        (targetWeek.getTime() - anchorWeek.getTime()) / (7 * 24 * 60 * 60 * 1000)
      );
      if (Math.abs(diffWeeks) % 2 !== 0) {
        return false;
      }
    }
  }

  return true;
}

/**
 * Resolves a recurring event's `nextDate` to its actual next upcoming occurrence >= today
 * so stale seed dates (e.g. Sept 2026) never appear for ongoing weekly/monthly events.
 */
export function resolveEventNextDate(event: NatureEvent, now: Date = new Date()): NatureEvent {
  if (event.recurrence === 'One-time' || isDatedSessionSchedule(event.scheduleDetails)) {
    return event;
  }

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
  const todayStr = formatLocalISODate(today);

  // Already has a valid future/current date? If recurring, still ensure it's >= today and matches schedule
  const explicitDays = getExplicitScheduledDays(event);
  if (explicitDays.length > 0) {
    for (let offset = 0; offset <= 365; offset++) {
      const candidateStr = formatLocalISODate(addLocalDays(today, offset));
      if (doesEventOccurOnDate(event, candidateStr)) {
        return event.nextDate === candidateStr ? event : { ...event, nextDate: candidateStr };
      }
    }
  }

  // Fallback for flexible/ongoing events with stale past placeholder dates
  if (!event.nextDate || event.nextDate < todayStr) {
    return { ...event, nextDate: todayStr };
  }

  return event;
}
