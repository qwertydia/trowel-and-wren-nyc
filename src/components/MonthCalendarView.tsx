import React, { useState, useMemo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Clock,
  Sparkles,
} from 'lucide-react';
import { NatureEvent, LocationType } from '../types/natureEvents';
import {
  doesEventOccurOnDate,
  formatLocalISODate,
  getExplicitScheduledDays,
  isDatedSessionSchedule,
  parseLocalISODate,
} from '../utils/eventTimeFilters';
import { EventCard } from './EventCard';

interface MonthCalendarViewProps {
  events: NatureEvent[];
  transitHubId: string;
  savedEventIds: string[];
  onToggleSave: (id: string) => void;
  onSelectEvent: (event: NatureEvent) => void;
}

const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const LOCATION_DOT_COLORS: Record<LocationType, string> = {
  'Public Park': '#15803d',
  'Community Garden': '#d97706',
  'Urban Farm': '#65a30d',
  'Rooftop Farm': '#16a34a',
  'Hydroponic or Aquaponic Farm': '#0284c7',
  'Wildlife Sanctuary & Nature Center': '#4338ca',
};

function getShortTime(timeStr: string): string {
  if (!timeStr) return '';
  const firstPart = timeStr.split(/[–—-]/)[0]?.trim() || '';
  return firstPart.replace(':00 ', '').replace(' AM', 'a').replace(' PM', 'p');
}

export const MonthCalendarView: React.FC<MonthCalendarViewProps> = ({
  events,
  transitHubId,
  savedEventIds,
  onToggleSave,
  onSelectEvent,
}) => {
  const now = useMemo(() => new Date(), []);
  const todayStr = useMemo(() => formatLocalISODate(now), [now]);

  const [viewYear, setViewYear] = useState<number>(() => now.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(() => now.getMonth()); // 0-based
  const [selectedDateStr, setSelectedDateStr] = useState<string>(() => todayStr);

  const monthLabel = useMemo(() => {
    const dt = new Date(viewYear, viewMonth, 1, 12, 0, 0);
    return dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }, [viewYear, viewMonth]);

  // Separate events into calendar-scheduled vs ongoing/flexible without fixed weekdays
  const { scheduledEvents, ongoingEvents } = useMemo(() => {
    const scheduled: NatureEvent[] = [];
    const ongoing: NatureEvent[] = [];
    events.forEach((evt) => {
      if (
        evt.recurrence === 'One-time' ||
        isDatedSessionSchedule(evt.scheduleDetails) ||
        getExplicitScheduledDays(evt).length > 0
      ) {
        scheduled.push(evt);
      } else {
        ongoing.push(evt);
      }
    });
    return { scheduledEvents: scheduled, ongoingEvents: ongoing };
  }, [events]);

  // Build calendar cells (leading blanks + days of month + trailing blanks)
  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1, 12, 0, 0);
    const startWeekday = firstDayOfMonth.getDay(); // 0 = Sun
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0, 12, 0, 0).getDate();

    const cells: Array<{
      dateStr: string | null;
      dayNum: number | null;
      dayEvents: NatureEvent[];
    }> = [];

    for (let i = 0; i < startWeekday; i++) {
      cells.push({ dateStr: null, dayNum: null, dayEvents: [] });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dateObj = new Date(viewYear, viewMonth, d, 12, 0, 0);
      const dateStr = formatLocalISODate(dateObj);
      const dayEvents = scheduledEvents.filter((evt) =>
        doesEventOccurOnDate(evt, dateStr)
      );
      cells.push({ dateStr, dayNum: d, dayEvents });
    }

    while (cells.length % 7 !== 0) {
      cells.push({ dateStr: null, dayNum: null, dayEvents: [] });
    }

    return cells;
  }, [viewYear, viewMonth, scheduledEvents]);

  const totalMonthInstances = useMemo(() => {
    return calendarCells.reduce((sum, cell) => sum + cell.dayEvents.length, 0);
  }, [calendarCells]);

  const selectedDayEvents = useMemo(() => {
    return scheduledEvents.filter((evt) => doesEventOccurOnDate(evt, selectedDateStr));
  }, [scheduledEvents, selectedDateStr]);

  const selectedDateFormatted = useMemo(() => {
    const parsed = parseLocalISODate(selectedDateStr);
    if (!parsed) return selectedDateStr;
    return parsed.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  }, [selectedDateStr]);

  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const nextMonthDate = useMemo(
    () => new Date(currentYear, currentMonth + 1, 1, 12, 0, 0),
    [currentYear, currentMonth]
  );
  const maxYear = nextMonthDate.getFullYear();
  const maxMonth = nextMonthDate.getMonth();

  const isViewingCurrentMonth = viewYear === currentYear && viewMonth === currentMonth;
  const isViewingMaxMonth = viewYear === maxYear && viewMonth === maxMonth;

  const handlePrevMonth = () => {
    if (isViewingCurrentMonth) return;
    setViewYear(currentYear);
    setViewMonth(currentMonth);
    setSelectedDateStr(todayStr);
  };

  const handleNextMonth = () => {
    if (isViewingMaxMonth) return;
    setViewYear(maxYear);
    setViewMonth(maxMonth);
    setSelectedDateStr(formatLocalISODate(new Date(maxYear, maxMonth, 1, 12, 0, 0)));
  };

  const handleGoToday = () => {
    setViewYear(currentYear);
    setViewMonth(currentMonth);
    setSelectedDateStr(todayStr);
  };

  return (
    <div className="space-y-6">
      {/* Monthly Calendar Card */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden shadow-xs">
        {/* Calendar Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-stone-200 bg-[#FAF8F5] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-serif font-bold text-stone-900 flex items-center gap-2">
              <CalendarIcon className="w-5 h-5 text-emerald-800 shrink-0" />
              <span>{monthLabel}</span>
            </h2>
            <p className="text-xs text-stone-500 mt-0.5 tabular-nums">
              {totalMonthInstances} scheduled sessions across {monthLabel} · Click any event to open details or select a day below
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrevMonth}
              disabled={isViewingCurrentMonth}
              className="p-2 text-stone-700 bg-white hover:bg-stone-100 disabled:opacity-40 disabled:hover:bg-white disabled:cursor-not-allowed border border-stone-200 rounded-md transition-colors cursor-pointer"
              aria-label="Previous month"
              title={isViewingCurrentMonth ? 'Showing current month' : 'Back to current month'}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleGoToday}
              disabled={isViewingCurrentMonth && selectedDateStr === todayStr}
              className="px-3 py-1.5 text-xs font-semibold text-stone-800 bg-white hover:bg-stone-100 disabled:opacity-50 disabled:hover:bg-white disabled:cursor-not-allowed border border-stone-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Today
            </button>

            <button
              type="button"
              onClick={handleNextMonth}
              disabled={isViewingMaxMonth}
              className="p-2 text-stone-700 bg-white hover:bg-stone-100 disabled:opacity-40 disabled:hover:bg-white disabled:cursor-not-allowed border border-stone-200 rounded-md transition-colors cursor-pointer"
              aria-label="Next month"
              title={isViewingMaxMonth ? 'Events are shown up to next month' : 'View next month'}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Dot Color Key */}
        <div
          aria-label="Location type color key"
          className="px-4 sm:px-6 py-2 border-b border-stone-200 bg-stone-50/70 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-stone-600"
        >
          <span className="font-semibold uppercase tracking-wider text-[10px] text-stone-500">
            Key:
          </span>
          {(Object.entries(LOCATION_DOT_COLORS) as [LocationType, string][]).map(
            ([label, color]) => (
              <span key={label} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: color }}
                  aria-hidden="true"
                />
                <span>{label}</span>
              </span>
            )
          )}
        </div>

        {/* 7-Column Weekday Headers */}
        <div className="grid grid-cols-7 border-b border-stone-200 bg-stone-50 text-[11px] font-semibold uppercase tracking-wider text-stone-500">
          {WEEKDAY_HEADERS.map((day) => (
            <div key={day} className="py-2 px-2 text-center border-r last:border-r-0 border-stone-200/70">
              {day}
            </div>
          ))}
        </div>

        {/* Calendar Grid */}
        <div className="grid grid-cols-7 divide-x divide-y divide-stone-200 border-b border-stone-200">
          {calendarCells.map((cell, idx) => {
            if (!cell.dateStr || cell.dayNum === null) {
              return (
                <div
                  key={`empty-${idx}`}
                  className="min-h-[64px] md:min-h-[124px] bg-stone-50/70"
                />
              );
            }

            const isToday = cell.dateStr === todayStr;
            const isSelected = cell.dateStr === selectedDateStr;
            const isPast = cell.dateStr < todayStr;
            const visibleEvents = cell.dayEvents.slice(0, 3);
            const overflowCount = cell.dayEvents.length - visibleEvents.length;

            return (
              <div
                key={cell.dateStr}
                onClick={() => setSelectedDateStr(cell.dateStr!)}
                className={`min-h-[64px] md:min-h-[124px] p-1.5 md:p-2 flex flex-col justify-between transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-emerald-50/60 ring-2 ring-inset ring-[#1B3C2C]'
                    : isPast
                    ? 'bg-stone-50/60 hover:bg-stone-100/70'
                    : 'bg-white hover:bg-stone-50/80'
                }`}
              >
                {/* Day Number Header */}
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span
                    className={`inline-flex items-center justify-center text-xs font-mono tabular-nums rounded-full ${
                      isToday
                        ? 'bg-[#1B3C2C] text-white font-bold w-6 h-6'
                        : isPast
                        ? 'text-stone-400 font-medium px-1'
                        : 'text-stone-800 font-semibold px-1'
                    }`}
                  >
                    {cell.dayNum}
                  </span>

                  {isToday && (
                    <span className="hidden lg:inline text-[10px] font-semibold text-emerald-900 uppercase tracking-wide">
                      Today
                    </span>
                  )}

                  {cell.dayEvents.length > 0 && (
                    <span className="md:hidden text-[10px] font-mono font-bold text-emerald-900 tabular-nums">
                      {cell.dayEvents.length}
                    </span>
                  )}
                </div>

                {/* Mobile Compact Dots */}
                {cell.dayEvents.length > 0 && (
                  <div className="flex md:hidden flex-wrap gap-1 mt-auto pt-1">
                    {cell.dayEvents.slice(0, 4).map((evt) => (
                      <span
                        key={evt.id}
                        className="w-1.5 h-1.5 rounded-full"
                        style={{
                          backgroundColor:
                            LOCATION_DOT_COLORS[evt.locationType] || '#15803d',
                        }}
                      />
                    ))}
                  </div>
                )}

                {/* Desktop / Tablet Event Items inside Day Cell */}
                <div className="hidden md:flex flex-col gap-1 flex-1 min-w-0">
                  {visibleEvents.map((evt) => {
                    const dotColor =
                      LOCATION_DOT_COLORS[evt.locationType] || '#15803d';
                    const shortTime = getShortTime(evt.timeString);

                    return (
                      <button
                        key={evt.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedDateStr(cell.dateStr!);
                          onSelectEvent(evt);
                        }}
                        className={`w-full text-left px-1.5 py-1 rounded border text-[11px] leading-tight transition-colors flex items-center gap-1.5 min-w-0 cursor-pointer ${
                          isPast
                            ? 'bg-stone-100/80 border-stone-200/70 text-stone-500 hover:bg-stone-200/70'
                            : 'bg-[#FAF8F5] border-stone-200/90 text-stone-800 hover:border-emerald-700 hover:bg-emerald-50/70'
                        }`}
                        title={`${evt.title} (${evt.timeString}) — ${evt.venueName}`}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: dotColor }}
                        />
                        {shortTime && (
                          <span className="font-mono text-[10px] text-stone-500 shrink-0 tabular-nums">
                            {shortTime}
                          </span>
                        )}
                        <span className="truncate font-medium">{evt.title}</span>
                      </button>
                    );
                  })}

                  {overflowCount > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedDateStr(cell.dateStr!);
                      }}
                      className="text-left px-1.5 py-0.5 text-[10px] font-semibold text-emerald-900 hover:underline tabular-nums cursor-pointer"
                    >
                      +{overflowCount} more
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Selected Day Agenda Section */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-200 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-serif font-bold text-stone-900">
                {selectedDateFormatted}
              </h3>
              {selectedDateStr === todayStr && (
                <span className="text-xs font-semibold text-emerald-900">
                  · Today
                </span>
              )}
            </div>
            <p className="text-xs text-stone-500 tabular-nums">
              {selectedDayEvents.length}{' '}
              {selectedDayEvents.length === 1 ? 'event' : 'events'} scheduled on this date
            </p>
          </div>
        </div>

        {selectedDayEvents.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-lg p-8 text-center space-y-2">
            <Clock className="w-7 h-7 text-stone-300 mx-auto" />
            <p className="text-sm font-serif font-semibold text-stone-800">
              No dated events scheduled on {selectedDateFormatted}
            </p>
            <p className="text-xs text-stone-500">
              Select another highlighted date on the {monthLabel} calendar above to inspect its events.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {selectedDayEvents.map((evt) => (
              <EventCard
                key={`${selectedDateStr}-${evt.id}`}
                event={evt}
                transitHubId={transitHubId}
                isSaved={savedEventIds.includes(evt.id)}
                onToggleSave={onToggleSave}
                onSelectEvent={onSelectEvent}
              />
            ))}
          </div>
        )}
      </section>

      {/* Ongoing & Flexible Schedule Events (without fixed weekday hours) */}
      {ongoingEvents.length > 0 && (
        <section className="space-y-4 pt-4 border-t border-stone-200">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-serif font-bold text-stone-900 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-emerald-800" />
                <span>Ongoing & Flexible-Schedule Opportunities</span>
              </h3>
              <p className="text-xs text-stone-500 tabular-nums">
                {ongoingEvents.length} community gardens and volunteer projects with flexible or seasonal hours
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {ongoingEvents.map((evt) => (
              <EventCard
                key={evt.id}
                event={evt}
                transitHubId={transitHubId}
                isSaved={savedEventIds.includes(evt.id)}
                onToggleSave={onToggleSave}
                onSelectEvent={onSelectEvent}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
