import React from 'react';
import {
  X,
  Bookmark,
  Calendar,
  Clock,
  Trash2,
  Navigation,
  HeartHandshake,
  AlertTriangle,
  Globe,
  HandHeart,
} from 'lucide-react';
import { NatureEvent } from '../types/natureEvents';
import { getEventTimeBreakdown } from '../utils/transitUtils';
import { formatLocalISODate, isGreenThumbSeason } from '../utils/eventTimeFilters';
import { isVolunteerEvent } from '../utils/eventAudienceFilters';

interface SavedEventsModalProps {
  isOpen: boolean;
  onClose: () => void;
  savedEvents: NatureEvent[];
  transitHubId: string;
  onRemoveSaved: (id: string) => void;
  onClearAllSaved?: () => void;
  onSelectEvent: (event: NatureEvent) => void;
}

export const SavedEventsModal: React.FC<SavedEventsModalProps> = ({
  isOpen,
  onClose,
  savedEvents,
  transitHubId,
  onRemoveSaved,
  onClearAllSaved,
  onSelectEvent,
}) => {
  if (!isOpen) return null;

  const todayStr = formatLocalISODate(new Date());

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-xs overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white border border-stone-200 rounded-xl max-w-2xl w-full max-h-[85vh] overflow-y-auto shadow-2xl relative my-auto p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-4 border-b border-stone-200">
          <div className="flex items-center gap-2">
            <Bookmark className="w-5 h-5 text-emerald-800" />
            <h2 className="text-xl font-serif font-bold text-stone-900">
              My Saved Nature Itinerary
            </h2>
            <span className="text-xs bg-stone-100 text-stone-700 px-2 py-0.5 rounded-full font-bold tabular-nums">
              {savedEvents.length}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {savedEvents.length > 0 && onClearAllSaved && (
              <button
                type="button"
                onClick={onClearAllSaved}
                className="text-xs text-stone-500 hover:text-red-700 font-medium transition-colors cursor-pointer mr-1"
                title="Clear all saved events"
              >
                Clear All
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-stone-400 hover:text-stone-700 rounded-md cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {savedEvents.length === 0 ? (
          <div className="py-16 text-center text-stone-500 space-y-2">
            <p className="text-sm">You haven't bookmarked any events yet.</p>
            <p className="text-xs text-stone-400">
              Click the bookmark icon on any garden workday or nature walk card to plan your green weekend!
            </p>
          </div>
        ) : (
          <div className="divide-y divide-stone-100 my-4 space-y-3">
            {savedEvents.map((evt) => {
              const tb = getEventTimeBreakdown(evt, transitHubId);
              const isWinterRecess =
                evt.dataSourceId === 'greenthumb-opendata' && !isGreenThumbSeason(new Date());
              return (
                <div
                  key={evt.id}
                  className="pt-3 first:pt-0 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
                >
                  <div className="flex-1 cursor-pointer" onClick={() => onSelectEvent(evt)}>
                    <div className="flex items-center gap-1.5 text-xs text-stone-500 mb-0.5 flex-wrap">
                      {tb.isVirtual ? (
                        <span className="font-semibold text-emerald-900">Virtual / Online</span>
                      ) : (
                        <>
                          <span className="font-semibold text-emerald-900">{evt.borough}</span>
                          <span aria-hidden="true">·</span>
                          <span>{evt.venueName}</span>
                        </>
                      )}
                      {evt.isNonprofit && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-800 font-medium inline-flex items-center gap-0.5">
                            <HeartHandshake className="w-3 h-3 text-emerald-700" />
                            <span>Nonprofit</span>
                          </span>
                        </>
                      )}
                      {isVolunteerEvent(evt) && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-teal-900 bg-teal-50 border border-teal-300/90 px-1.5 py-0.5 rounded text-[10px] font-semibold inline-flex items-center gap-1">
                            <HandHeart className="w-3 h-3 text-teal-800" />
                            <span>Volunteer</span>
                          </span>
                        </>
                      )}
                      {Boolean(evt.nextDate && evt.nextDate < todayStr) && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-stone-500 bg-stone-100 border border-stone-200 px-1.5 py-0.5 rounded text-[10px] font-medium">
                            Past Activity
                          </span>
                        </>
                      )}
                      {isWinterRecess && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-800 bg-amber-50 border border-amber-200/80 px-1.5 py-0.5 rounded text-[10px] font-medium inline-flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3 text-amber-600" />
                            <span>Winter Recess (Resumes Apr 1)</span>
                          </span>
                        </>
                      )}
                    </div>

                    <h4 className="text-sm font-serif font-semibold text-stone-900 hover:text-emerald-900 transition-colors">
                      {evt.title}
                    </h4>

                    <div className="flex items-center gap-3 text-xs text-stone-600 mt-1 flex-wrap">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-stone-400" />
                        {evt.nextDate}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3 text-stone-400" />
                        {evt.timeString
                          ? `${evt.timeString}${tb.formattedEventDuration ? ` (${tb.formattedEventDuration})` : ''}`
                          : 'Hours not listed'}
                      </span>
                      {tb.isVirtual ? (
                        <span className="flex items-center gap-1 font-mono text-emerald-800 tabular-nums">
                          <Globe className="w-3 h-3" />
                          No transit (Online)
                          {tb.formattedTotalOverall ? (
                            <>
                              {' · '}
                              <strong className="text-emerald-950 font-bold">
                                {tb.formattedTotalOverall} total
                              </strong>
                            </>
                          ) : null}
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 font-mono text-emerald-800 tabular-nums">
                          <Navigation className="w-3 h-3" />
                          {tb.formattedOneWay} transit
                          {tb.formattedTotalOverall ? (
                            <>
                              {' · '}
                              <strong className="text-emerald-950 font-bold">
                                {tb.formattedTotalOverall} overall
                              </strong>
                            </>
                          ) : null}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isWinterRecess && (
                      <button
                        type="button"
                        onClick={() => onSelectEvent(evt)}
                        className="px-2 py-1 text-[11px] font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        title="Garden on winter recess until April 1. View official details."
                      >
                        Winter Recess
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onRemoveSaved(evt.id)}
                      className="p-1.5 text-stone-400 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors"
                      title="Remove from saved"
                      aria-label="Remove from saved"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="pt-4 border-t border-stone-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-stone-700 hover:text-stone-900"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
