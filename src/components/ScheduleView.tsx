import React, { useState, useMemo, useEffect } from 'react';
import { Clock, Navigation, MapPin, HeartHandshake, Compass } from 'lucide-react';
import { NatureEvent, Borough } from '../types/natureEvents';
import { InteractiveMap } from './InteractiveMap';
import {
  getCurrentWeekendRange,
  doesEventOccurOnDate,
  parseLocalISODate,
} from '../utils/eventTimeFilters';

interface ScheduleViewProps {
  events: NatureEvent[];
  transitHubId: string;
  onSelectEvent: (event: NatureEvent) => void;
  activeView?: 'map' | 'list';
  onViewChange?: (view: 'map' | 'list') => void;
}

export const ScheduleView: React.FC<ScheduleViewProps> = ({
  events,
  transitHubId,
  onSelectEvent,
  activeView,
  onViewChange,
}) => {
  const [internalWeekendSubTab, setInternalWeekendSubTab] = useState<'map' | 'list'>('map');
  const weekendSubTab = activeView ?? internalWeekendSubTab;
  const setWeekendSubTab = (view: 'map' | 'list') => {
    if (onViewChange) {
      onViewChange(view);
    } else {
      setInternalWeekendSubTab(view);
    }
  };
  const [mapBorough, setMapBorough] = useState<Borough | 'All'>('All');

  const weekendRange = useMemo(() => getCurrentWeekendRange(), []);

  // Strictly include ONLY events occurring on this weekend's active dates (today & tomorrow on Saturday)
  const displayEvents = useMemo(() => {
    return events.filter((evt) =>
      weekendRange.activeDates.some((dateStr) => doesEventOccurOnDate(evt, dateStr))
    );
  }, [events, weekendRange]);

  const [mapBoundsEvents, setMapBoundsEvents] = useState<NatureEvent[]>(displayEvents);

  useEffect(() => {
    setMapBoundsEvents(displayEvents);
  }, [displayEvents]);

  // Group map-filtered weekend events across the active weekend dates
  const grouped = useMemo(() => {
    const map: Record<string, NatureEvent[]> = {};
    weekendRange.activeDates.forEach((dateStr) => {
      const matching = mapBoundsEvents.filter((evt) => doesEventOccurOnDate(evt, dateStr));
      if (matching.length > 0) {
        map[dateStr] = matching;
      }
    });
    return map;
  }, [mapBoundsEvents, weekendRange]);

  const formatDateHeader = (dateStr: string) => {
    const d = parseLocalISODate(dateStr);
    if (!d) return dateStr;
    const formatted = d.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    if (dateStr === weekendRange.todayStr) return `Today — ${formatted}`;
    if (dateStr === weekendRange.tomorrowStr) return `Tomorrow — ${formatted}`;
    return formatted;
  };

  const formatShortDate = (dateStr: string) => {
    const d = parseLocalISODate(dateStr);
    if (!d) return dateStr;
    return d.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
  };

  const weekendWindowLabel = useMemo(() => {
    if (weekendRange.activeDates.length === 2) {
      const [first, second] = weekendRange.activeDates;
      const firstPrefix = first === weekendRange.todayStr ? 'Today (' : '';
      const firstSuffix = first === weekendRange.todayStr ? ')' : '';
      const secondPrefix = second === weekendRange.tomorrowStr ? 'Tomorrow (' : '';
      const secondSuffix = second === weekendRange.tomorrowStr ? ')' : '';
      return `${firstPrefix}${formatShortDate(first)}${firstSuffix} & ${secondPrefix}${formatShortDate(second)}${secondSuffix}`;
    }
    const only = weekendRange.activeDates[0];
    return only === weekendRange.todayStr
      ? `Today (${formatShortDate(only)})`
      : formatShortDate(only);
  }, [weekendRange]);

  return (
    <div className="space-y-6">
      {/* Sub-header toggle between Map Box view and List view */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white border border-stone-200 rounded-xl p-4 shadow-xs">
        <div>
          <h2 className="text-lg font-serif font-bold text-stone-900 flex items-center gap-2">
            <Compass className="w-5 h-5 text-emerald-800" />
            <span>This Weekend in NYC Nature & Parks</span>
          </h2>
          <p className="text-xs text-stone-500 mt-0.5 tabular-nums">
            {weekendWindowLabel} · Showing {mapBoundsEvents.length} of {displayEvents.length} events in the current map area.
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-stone-100 p-1 rounded-lg border border-stone-200/80">
          <button
            type="button"
            onClick={() => setWeekendSubTab('map')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              weekendSubTab === 'map'
                ? 'bg-stone-900 text-white shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Weekend Map Box View
          </button>
          <button
            type="button"
            onClick={() => setWeekendSubTab('list')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              weekendSubTab === 'list'
                ? 'bg-stone-900 text-white shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Schedule List View
          </button>
        </div>
      </div>

      {weekendSubTab === 'map' ? (
        <div className="space-y-4">
          <InteractiveMap
            events={displayEvents}
            transitHubId={transitHubId}
            onSelectEvent={onSelectEvent}
            selectedBorough={mapBorough}
            onSelectBorough={setMapBorough}
            onBoundsEventsChange={setMapBoundsEvents}
            areaListTitle="Weekend Events in Map Box"
          />
        </div>
      ) : (
        <div className="space-y-8">
          {mapBoundsEvents.length < displayEvents.length && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-stone-50 border border-stone-200 rounded-lg px-4 py-3 text-xs text-stone-600">
              <span className="tabular-nums">
                Filtered to {mapBoundsEvents.length} weekend events from your last map box (out of {displayEvents.length} citywide).
              </span>
              <button
                type="button"
                onClick={() => {
                  setMapBorough('All');
                  setMapBoundsEvents(displayEvents);
                }}
                className="font-semibold text-emerald-900 hover:underline whitespace-nowrap shrink-0 cursor-pointer text-left sm:text-right"
              >
                Show all {displayEvents.length} weekend events
              </button>
            </div>
          )}

          {Object.entries(grouped).length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-lg p-10 text-center space-y-3">
              <MapPin className="w-8 h-8 text-stone-300 mx-auto" />
              <p className="text-sm font-serif font-semibold text-stone-800">
                No weekend events in the selected map square
              </p>
              <button
                type="button"
                onClick={() => {
                  setMapBorough('All');
                  setMapBoundsEvents(displayEvents);
                  setWeekendSubTab('map');
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#1B3C2C] hover:bg-[#12281D] rounded-md transition-colors cursor-pointer"
              >
                Reset Map to All NYC
              </button>
            </div>
          ) : (
            Object.entries(grouped).map(([dateStr, dateEvents]) => (
              <section key={dateStr} className="space-y-3">
                <div className="flex items-center gap-3 border-b border-stone-200 pb-2">
                  <h3 className="text-base sm:text-lg font-serif font-bold text-stone-900">
                    {formatDateHeader(dateStr)}
                  </h3>
                  <span className="text-xs text-stone-500 tabular-nums">
                    {dateEvents.length} {dateEvents.length === 1 ? 'activity' : 'activities'} scheduled
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {dateEvents.map((evt) => (
                    <div
                      key={`${dateStr}-${evt.id}`}
                      onClick={() => onSelectEvent(evt)}
                      className="bg-white border border-stone-200 hover:border-stone-400 rounded-lg p-4 transition-all cursor-pointer shadow-xs flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center gap-1.5 text-xs text-stone-500 mb-1.5 flex-wrap">
                          <span className="font-semibold text-emerald-900">{evt.borough}</span>
                          <span aria-hidden="true">·</span>
                          <span>{evt.locationType}</span>
                          <span aria-hidden="true">·</span>
                          <span>{evt.registrationType}</span>
                          {evt.isNonprofit && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-emerald-800 font-medium inline-flex items-center gap-0.5">
                                <HeartHandshake className="w-3 h-3 text-emerald-700" />
                                <span>Nonprofit</span>
                              </span>
                            </>
                          )}
                        </div>

                        <h4 className="text-base font-serif font-semibold text-stone-900 hover:text-emerald-900 transition-colors leading-snug">
                          {evt.title}
                        </h4>

                        <div className="text-xs text-stone-600 mt-1 flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                          <span className="truncate">{evt.venueName}</span>
                        </div>

                        {evt.shortSummary && (
                          <p className="text-xs text-stone-500 line-clamp-2 mt-2 leading-relaxed">
                            {evt.shortSummary}
                          </p>
                        )}
                      </div>

                      <div className="pt-3 mt-3 border-t border-stone-100 flex items-center justify-between text-xs flex-wrap gap-2">
                        <div className="flex items-center gap-1 text-stone-600">
                          <Clock className="w-3.5 h-3.5 text-stone-400" />
                          <span>{evt.timeString || 'Hours not listed'}</span>
                        </div>

                        <div className="flex items-center gap-1.5 font-medium text-emerald-900 font-mono tabular-nums">
                          <Navigation className="w-3 h-3 text-emerald-700" />
                          <span>View details & transit →</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))
          )}
        </div>
      )}
    </div>
  );
};
