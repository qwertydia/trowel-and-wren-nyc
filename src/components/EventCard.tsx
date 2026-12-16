import React from 'react';
import {
  Calendar,
  Clock,
  Bookmark,
  Navigation,
  ArrowUpRight,
  HeartHandshake,
  Globe,
  Baby,
} from 'lucide-react';
import { NatureEvent } from '../types/natureEvents';
import { getEventTimeBreakdown } from '../utils/transitUtils';
import { resolveEventDetailsLink } from '../utils/eventLinks';
import { isBestForKids } from '../utils/eventAudienceFilters';

interface EventCardProps {
  event: NatureEvent;
  transitHubId: string;
  isSaved: boolean;
  onToggleSave: (eventId: string) => void;
  onSelectEvent: (event: NatureEvent) => void;
}

export const EventCard: React.FC<EventCardProps> = ({
  event,
  transitHubId,
  isSaved,
  onToggleSave,
  onSelectEvent,
}) => {
  const timeBreakdown = getEventTimeBreakdown(event, transitHubId);
  const { url: eventDetailsUrl, cardLabel, cardTitle } = resolveEventDetailsLink(event);

  return (
    <article className="group bg-white border border-stone-200 rounded-lg overflow-hidden flex flex-col hover:border-stone-400 transition-all duration-200 shadow-xs">
      {/* Card Content Area (Images removed per user request: stock photos not related to actual event) */}
      <div className="p-5 flex-1 flex flex-col justify-between">
        <div>
          {/* Top Metadata Strip & Bookmark Button */}
          <div className="flex items-start justify-between gap-3 mb-2.5">
            <div className="flex items-center gap-1.5 text-xs text-stone-500 flex-wrap">
              {timeBreakdown.isVirtual ? (
                <span className="font-semibold text-emerald-900">Virtual / Online</span>
              ) : (
                <>
                  <span className="font-semibold text-emerald-900">{event.borough}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-stone-700">{event.locationType}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{event.recurrence}</span>
              {event.isNonprofit && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-800 font-medium inline-flex items-center gap-0.5">
                    <HeartHandshake className="w-3 h-3 text-emerald-700" />
                    <span>{event.nonprofitType || '501(c)(3) Nonprofit'}</span>
                  </span>
                </>
              )}
              {isBestForKids(event) && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-900 font-semibold inline-flex items-center gap-1 bg-amber-50 border border-amber-200/90 px-1.5 py-0.5 rounded text-[10px]">
                    <Baby className="w-3 h-3 text-amber-700" />
                    <span>Best for Kids</span>
                  </span>
                </>
              )}
            </div>

            {/* Quick bookmark toggle */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSave(event.id);
              }}
              className={`p-1.5 rounded-md border transition-colors shrink-0 ${
                isSaved
                  ? 'bg-emerald-800 text-white border-emerald-900 shadow-xs'
                  : 'bg-stone-50 text-stone-600 border-stone-200 hover:bg-stone-100 hover:text-stone-900'
              }`}
              aria-label={isSaved ? 'Remove from saved' : 'Save event'}
              title={isSaved ? 'Saved to your itinerary' : 'Save for later'}
            >
              <Bookmark className="w-4 h-4" />
            </button>
          </div>

          {/* Primary Title */}
          <h3
            onClick={() => onSelectEvent(event)}
            className="text-lg font-serif font-semibold text-stone-900 hover:text-emerald-900 cursor-pointer transition-colors leading-snug line-clamp-2 mb-2"
          >
            {event.title}
          </h3>

          {/* Organization & Venue */}
          <div className="text-xs text-stone-600 mb-3 space-y-0.5">
            {event.venueName && event.venueName !== event.orgName && (
              <div className="font-medium text-stone-800 flex items-center gap-1">
                <span>{event.venueName}</span>
              </div>
            )}
            <div className="text-stone-500 truncate flex items-center gap-1.5 flex-wrap">
              <span>Hosted by <span className="text-stone-700 font-medium">{event.orgName}</span></span>
              {event.dataSourceId === 'greenthumb-opendata' && (
                <span className="text-[10px] text-teal-800 bg-teal-50 px-1 py-0.2 border border-teal-200/60 rounded-xs font-semibold flex items-center gap-0.5">
                  <span className="w-1 h-1 rounded-full bg-teal-600" />
                  <span>GreenThumb OpenData</span>
                </span>
              )}
              {event.dataSourceId === 'nycparks-opendata' && (
                <span className="text-[10px] text-teal-800 bg-teal-50 px-1 py-0.2 border border-teal-200/60 rounded-xs font-semibold flex items-center gap-0.5">
                  <span className="w-1 h-1 rounded-full bg-teal-600" />
                  <span>Parks Public OpenData</span>
                </span>
              )}
              {event.dataSourceId === 'nycparks-permits-opendata' && (
                <span className="text-[10px] text-teal-800 bg-teal-50 px-1 py-0.2 border border-teal-200/60 rounded-xs font-semibold flex items-center gap-0.5">
                  <span className="w-1 h-1 rounded-full bg-teal-600" />
                  <span>Parks Permits OpenData</span>
                </span>
              )}
              {event.dataSourceId === 'harlem-grown' && (
                <span className="text-[10px] text-emerald-800 bg-emerald-50 px-1 py-0.2 border border-emerald-200/60 rounded-xs font-semibold flex items-center gap-0.5">
                  <span className="w-1 h-1 rounded-full bg-emerald-600" />
                  <span>Harlem Grown Feed</span>
                </span>
              )}
              {event.dataSourceId === 'van-cortlandt-alliance' && (
                <span className="text-[10px] text-emerald-800 bg-emerald-50 px-1 py-0.2 border border-emerald-200/60 rounded-xs font-semibold flex items-center gap-0.5">
                  <span className="w-1 h-1 rounded-full bg-emerald-600" />
                  <span>Van Cortlandt Feed</span>
                </span>
              )}
              {event.dataSourceId === 'les-ecology-center' && (
                <span className="text-[10px] text-emerald-800 bg-emerald-50 px-1 py-0.2 border border-emerald-200/60 rounded-xs font-semibold flex items-center gap-0.5">
                  <span className="w-1 h-1 rounded-full bg-emerald-600" />
                  <span>LES Ecology Feed</span>
                </span>
              )}
              {event.dataSourceId === 'central-park-winter-birding' && (
                <span className="text-[10px] text-emerald-800 bg-emerald-50 px-1 py-0.2 border border-emerald-200/60 rounded-xs font-semibold flex items-center gap-0.5">
                  <span className="w-1 h-1 rounded-full bg-emerald-600" />
                  <span>Central Park Conservancy Feed</span>
                </span>
              )}
            </div>
          </div>

          {/* Short summary description */}
          {event.shortSummary && (
            <p className="text-xs text-stone-600 line-clamp-2 leading-relaxed mb-3">
              {event.shortSummary}
            </p>
          )}

          {/* Schedule, Dates, Time & Transit Info */}
          <div className="space-y-1.5 pt-2 border-t border-stone-100 mb-3 text-xs">
            <div className="flex items-center justify-between gap-2 text-stone-700">
              <div className="flex items-center gap-1.5 min-w-0">
                <Calendar className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                <span className="font-medium truncate">
                  {event.scheduleDetails || 'Hours not listed (see official page)'}
                </span>
              </div>
              {event.recurrence === 'One-time' && (
                <span className="font-semibold text-emerald-800 bg-emerald-50/80 border border-emerald-200/50 px-2 py-0.5 rounded text-[11px] shrink-0">
                  {event.registrationType}
                </span>
              )}
            </div>

            {event.recurrence !== 'One-time' && (
              <div className="flex items-center justify-between text-stone-600">
                <div className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                  <span>Next: <strong className="font-medium text-stone-800">{event.nextDate}</strong></span>
                </div>
                <span className="font-semibold text-emerald-800 bg-emerald-50/80 border border-emerald-200/50 px-2 py-0.5 rounded text-[11px]">
                  {event.registrationType}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 flex-wrap text-stone-600 pt-0.5">
              <div className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                <span>
                  {timeBreakdown.formattedEventDuration
                    ? `${timeBreakdown.formattedEventDuration} ${timeBreakdown.isVirtual ? 'online' : 'on-site'}`
                    : 'Duration not listed'}
                </span>
              </div>
              {timeBreakdown.isVirtual ? (
                <div className="flex items-center gap-1.5 font-medium text-emerald-900 font-mono tabular-nums text-[11px]">
                  <Globe className="w-3 h-3 text-emerald-700 shrink-0" />
                  <span>
                    No transit (Online)
                    {timeBreakdown.formattedTotalOverall ? (
                      <>
                        {' · '}
                        <strong className="text-emerald-950 font-bold">
                          {timeBreakdown.formattedTotalOverall} total
                        </strong>
                      </>
                    ) : null}
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 font-medium text-emerald-900 font-mono tabular-nums text-[11px]">
                  <Navigation className="w-3 h-3 text-emerald-700 shrink-0" />
                  <span>
                    {timeBreakdown.formattedOneWay} transit
                    {timeBreakdown.formattedTotalOverall ? (
                      <>
                        {' · '}
                        <strong className="text-emerald-950 font-bold">
                          {timeBreakdown.formattedTotalOverall} overall
                        </strong>
                      </>
                    ) : null}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Action Row */}
        <div className="pt-2 border-t border-stone-100 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onSelectEvent(event)}
            className="text-xs font-semibold text-stone-800 hover:text-emerald-800 transition-colors py-1 cursor-pointer"
          >
            {timeBreakdown.isVirtual ? 'Event Details →' : 'Details & Transit Guide →'}
          </button>

          <a
            href={eventDetailsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:text-emerald-950 bg-emerald-50 hover:bg-emerald-100/80 px-2.5 py-1 rounded border border-emerald-200/60 transition-colors"
            title={cardTitle}
          >
            <span>{cardLabel}</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </article>
  );
};
