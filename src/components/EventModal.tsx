import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Calendar,
  MapPin,
  ExternalLink,
  Bookmark,
  Share2,
  Check,
  HeartHandshake,
  Database,
  Building2,
  Baby,
  HandHeart,
} from 'lucide-react';
import { NatureEvent } from '../types/natureEvents';
import { formatEventLocation, isVirtualEvent } from '../utils/transitUtils';
import { isGreenThumbSeason, isDatedSessionSchedule } from '../utils/eventTimeFilters';
import {
  resolveEventDetailsLink,
  resolveEventDataSourceLink,
  buildEventShareUrl,
} from '../utils/eventLinks';
import { isBestForKids, isVolunteerEvent } from '../utils/eventAudienceFilters';

interface EventModalProps {
  event: NatureEvent | null;
  onClose: () => void;
  isSaved: boolean;
  onToggleSave: (eventId: string) => void;
}

function limitToTwoSentences(text: string): string {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const abbrevRegex =
    /\b(?:St|Ave|Rd|Blvd|Dr|Mr|Mrs|Ms|Mt|Ft|Jr|Sr|vs|etc|e\.g|i\.e|U\.S|N\.Y|a\.m|p\.m)\.$/i;
  const sentences: string[] = [];
  let start = 0;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === '.' || ch === '!' || ch === '?') {
      const next = clean[i + 1];
      if (!next || /\s/.test(next)) {
        const slice = clean.slice(start, i + 1).trim();
        if (ch === '.' && abbrevRegex.test(slice)) {
          continue;
        }
        sentences.push(slice);
        start = i + 1;
        if (sentences.length >= 2) break;
      }
    }
  }

  if (sentences.length < 2 && start < clean.length) {
    const rem = clean.slice(start).trim();
    if (rem) sentences.push(rem);
  }

  return sentences.slice(0, 2).join(' ');
}

export const EventModal: React.FC<EventModalProps> = ({
  event,
  onClose,
  isSaved,
  onToggleSave,
}) => {
  const [copiedLink, setCopiedLink] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setCopiedLink(false);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
  }, [event?.id]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!event) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [event, onClose]);

  if (!event) return null;

  const virtualEvent = isVirtualEvent(event);
  const { url: eventDetailsUrl, modalLabel: eventDetailsLabel } = resolveEventDetailsLink(event);
  const googleMapsAddressUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    formatEventLocation(event)
  )}`;
  const {
    url: dataSourceUrl,
    label: dataSourceLabel,
    linkText: dataSourceLinkText,
  } = resolveEventDataSourceLink(event);

  const isGardenWinterRecess =
    (event.dataSourceId === 'greenthumb-opendata' ||
      event.locationType === 'Community Garden') &&
    !isGreenThumbSeason();

  const markCopied = () => {
    setCopiedLink(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedLink(false);
      copyTimerRef.current = null;
    }, 2200);
  };

  const copyShareUrl = async (shareUrl: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        markCopied();
        return;
      }
    } catch {
      // Fall through to legacy textarea copy fallback
    }

    try {
      const textarea = document.createElement('textarea');
      textarea.value = shareUrl;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      if (ok) {
        markCopied();
      }
    } catch {
      // Ignore copy errors if blocked by browser permissions
    }
  };

  const handleShare = async () => {
    const shareUrl = buildEventShareUrl(event.id, window.location.href);
    if (navigator.share) {
      try {
        await navigator.share({
          title: event.title,
          text: event.venueName ? `${event.title} at ${event.venueName}` : event.title,
          url: shareUrl,
        });
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          return;
        }
        // Fall back to clipboard copy if Web Share API is blocked (e.g. inside iframe/desktop)
      }
    }
    await copyShareUrl(shareUrl);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-xs overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white border border-stone-200 rounded-xl max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl relative my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Compact Modal Header */}
        <div className="bg-stone-900 text-stone-100 px-5 py-4 sm:px-6 sm:py-5 rounded-t-xl relative border-b border-stone-800">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 text-xs font-medium text-stone-400 flex-wrap">
                {virtualEvent ? (
                  <span className="text-emerald-400 font-semibold">Virtual / Online</span>
                ) : (
                  <>
                    <span className="text-emerald-400 font-semibold">{event.borough}</span>
                    <span aria-hidden="true">·</span>
                    <span>{event.locationType}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>{event.activityType}</span>
                {event.isNonprofit && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-300 font-medium inline-flex items-center gap-1">
                      <HeartHandshake className="w-3.5 h-3.5" />
                      <span>{event.nonprofitType || '501(c)(3) Nonprofit'}</span>
                    </span>
                  </>
                )}
                {isVolunteerEvent(event) && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-teal-100 font-semibold inline-flex items-center gap-1 bg-teal-950/80 border border-teal-500/60 px-2 py-0.5 rounded text-[11px]">
                      <HandHeart className="w-3 h-3 text-teal-300" />
                      <span>Volunteer Opportunity</span>
                    </span>
                  </>
                )}
                {isBestForKids(event) && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-200 font-semibold inline-flex items-center gap-1 bg-amber-950/60 border border-amber-500/50 px-2 py-0.5 rounded text-[11px]">
                      <Baby className="w-3 h-3 text-amber-400" />
                      <span>Best for Kids &amp; Families</span>
                    </span>
                  </>
                )}
              </div>

              <h2 className="text-lg sm:text-2xl font-serif font-bold text-white leading-snug">
                {event.title}
              </h2>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onToggleSave(event.id)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isSaved
                    ? 'bg-emerald-700 border-emerald-600 text-white'
                    : 'bg-stone-800 border-stone-700 text-stone-200 hover:bg-stone-700'
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>{isSaved ? 'Saved' : 'Save'}</span>
              </button>

              <button
                type="button"
                onClick={handleShare}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  copiedLink
                    ? 'bg-emerald-700 border-emerald-600 text-white'
                    : 'bg-stone-800 border-stone-700 text-stone-200 hover:text-white hover:bg-stone-700'
                }`}
                title="Copy direct link to this event"
                aria-label={copiedLink ? 'Direct event link copied' : 'Share direct event link'}
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-full bg-stone-800/80 text-stone-300 hover:text-white hover:bg-stone-700 transition-colors cursor-pointer ml-1"
                aria-label="Close dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Modal Body: Top Details Box + Bottom Provenance Box */}
        <div className="p-4 sm:p-5 space-y-4">
          {/* Top Box: Date & Time, Location, Address, About This Activity (with RSVP chip), Link to Event */}
          <div className="bg-white border border-stone-200 rounded-lg p-4 space-y-3.5">
            <div className="space-y-2 text-xs min-w-0">
              {/* 1. Date and Time */}
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="text-stone-500 font-semibold uppercase tracking-wider text-[10px] w-24 shrink-0 inline-flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-emerald-800 shrink-0" />
                  <span>Date & Time</span>
                </span>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="font-semibold text-stone-900">
                    {event.scheduleDetails || event.nextDate || 'Hours not listed in feed'}
                  </div>
                  {event.recurrence !== 'One-time' &&
                    !isDatedSessionSchedule(event.scheduleDetails) &&
                    event.nextDate && (
                      <div className="text-stone-600">
                        Next: <strong className="text-stone-800">{event.nextDate}</strong>
                        {event.timeString ? ` (${event.timeString})` : ''}
                      </div>
                    )}
                  {isGardenWinterRecess && (
                    <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200/80 rounded px-2 py-1 mt-1">
                      Winter Recess: GreenThumb community gardens operate public open hours from April 1 to October 31.
                    </p>
                  )}
                </div>
              </div>

              {/* 2. Location */}
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="text-stone-500 font-semibold uppercase tracking-wider text-[10px] w-24 shrink-0 inline-flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-emerald-800 shrink-0" />
                  <span>Location</span>
                </span>
                <span className="font-semibold text-stone-900">
                  {event.venueName || 'Not specified in feed'}
                </span>
              </div>

              {/* 3. Address */}
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="text-stone-500 font-semibold uppercase tracking-wider text-[10px] w-24 shrink-0 pl-4">
                  {virtualEvent ? 'Format' : 'Address'}
                </span>
                {virtualEvent ? (
                  <span className="text-stone-700 font-medium">
                    Online — no physical address or transit required
                  </span>
                ) : (
                  <a
                    href={googleMapsAddressUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-emerald-800 hover:text-emerald-950 inline-flex items-center gap-1 font-medium hover:underline"
                    title="Open address in Google Maps"
                  >
                    <span>{event.address}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                )}
              </div>
            </div>

            {/* 4. About This Activity (with RSVP chip) */}
            <div className="pt-3 border-t border-stone-100 space-y-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h4 className="text-[11px] uppercase tracking-wider font-semibold text-stone-600">
                  {event.description ? 'About This Activity' : 'Registration'}
                </h4>
                <span className="font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200/60 px-2 py-0.5 rounded text-[11px] whitespace-nowrap">
                  {event.registrationType}
                </span>
              </div>
              {event.description && (
                <p className="text-xs sm:text-sm text-stone-700 leading-relaxed font-sans">
                  {limitToTwoSentences(event.description)}
                </p>
              )}
            </div>

            {/* 5. Link to Event for Full Details */}
            <div className="pt-1">
              <a
                href={eventDetailsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1B3C2C] hover:bg-[#12281D] rounded-md transition-colors shadow-2xs"
              >
                <span>{eventDetailsLabel}</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </a>
            </div>
          </div>

          {/* Bottom Box: Presented by & Data Source */}
          <div className="bg-stone-50 border border-stone-200 rounded-lg p-3.5 space-y-1.5 text-xs min-w-0">
            {/* 1. Presented by */}
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-stone-500 font-semibold uppercase tracking-wider text-[10px] w-24 shrink-0 inline-flex items-center gap-1">
                <Building2 className="w-3 h-3 text-emerald-800 shrink-0" />
                <span>Presented by</span>
              </span>
              <span className="font-semibold text-stone-900">{event.orgName}</span>
              {event.orgWebsite && (
                <a
                  href={event.orgWebsite}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-800 hover:text-emerald-950 inline-flex items-center gap-1 font-medium hover:underline"
                >
                  <span>{event.orgWebsite.replace(/^https?:\/\//, '')}</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              )}
            </div>

            {/* 2. Data Source */}
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-stone-500 font-semibold uppercase tracking-wider text-[10px] w-24 shrink-0 inline-flex items-center gap-1">
                <Database className="w-3 h-3 text-emerald-800 shrink-0" />
                <span>Data Source</span>
              </span>
              <span className="font-medium text-stone-800">{dataSourceLabel}</span>
              {event.sourceRecordId && (
                <span className="text-[10px] font-mono bg-stone-200/70 text-stone-600 px-1.5 py-0.5 rounded">
                  ID: {event.sourceRecordId}
                </span>
              )}
              <a
                href={dataSourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-800 hover:text-emerald-950 inline-flex items-center gap-1 font-medium hover:underline"
              >
                <span>{dataSourceLinkText}</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
              {event.lastFetchedAt && (
                <span className="text-[11px] text-stone-400 tabular-nums">
                  · Synced {new Date(event.lastFetchedAt).toLocaleDateString()}
                </span>
              )}
            </div>
          </div>

          <p className="text-[11px] text-stone-500 leading-relaxed px-1">
            <strong className="text-stone-700 font-semibold">Disclaimer:</strong> Trowel &amp; Wren NYC is an independent directory not affiliated with {event.orgName}. Schedules, ticket prices, availability, and age suitability are pulled from external feeds &ldquo;as-is&rdquo; and may lag behind live updates—please verify all details directly on the host&rsquo;s official page before attending. Attendance and travel are at your own risk. Organizations may request edits or removal at{' '}
            <a
              href="mailto:trowel.and.wren.nyc@gmail.com"
              className="text-emerald-800 hover:underline font-medium"
            >
              trowel.and.wren.nyc@gmail.com
            </a>
            .
          </p>
        </div>
      </div>
    </div>
  );
};
