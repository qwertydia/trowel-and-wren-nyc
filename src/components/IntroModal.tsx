/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import {
  Sprout,
  Compass,
  Calendar,
  MapPin,
  Bookmark,
  SlidersHorizontal,
  BookOpen,
  X,
} from 'lucide-react';

interface IntroModalProps {
  isOpen: boolean;
  onClose: (rememberChoice: boolean) => void;
}

export const IntroModal: React.FC<IntroModalProps> = ({ isOpen, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="intro-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose(true);
        }
      }}
    >
      <div className="bg-[#FAF8F5] border border-stone-200 rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 bg-white">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-emerald-100 text-emerald-800 rounded-lg shrink-0">
              <Sprout className="w-5 h-5" />
            </div>
            <div>
              <h2 id="intro-modal-title" className="font-serif font-bold text-stone-900 text-lg">
                Welcome to Trowel &amp; Wren NYC
              </h2>
              <p className="text-xs text-stone-500">
                An independent community guide to NYC nature, gardens &amp; stewardship
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onClose(true)}
            className="p-1.5 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-lg transition-colors cursor-pointer"
            aria-label="Close guide"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-xs sm:text-sm text-stone-700 leading-relaxed">
          <div className="bg-emerald-50/80 border border-emerald-200/80 rounded-lg p-4 text-emerald-950 space-y-1.5">
            <p className="font-semibold font-serif text-base">
              No yard? No problem. Find NYC community gardens, birding spots, and outdoor spaces to gather, move and grow.
            </p>
            <p className="text-xs text-emerald-900 leading-relaxed">
              Powered by data from NYC Parks and local conservation groups, Trowel & Wren NYC guides you to urban nature hubs where you can get your hands in the soil, stay active, and learn alongside fellow nature lovers.
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="font-serif font-bold text-stone-900 text-xs uppercase tracking-wider">
              Quick Guide
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-white border border-stone-200/80 rounded-lg p-3.5 space-y-1.5">
                <div className="flex items-center gap-2 text-stone-900 font-semibold text-xs sm:text-sm">
                  <Calendar className="w-4 h-4 text-emerald-800 shrink-0" />
                  <span>Search By Date (Calendar &amp; Cards)</span>
                </div>
                <p className="text-xs bytext-stone-600">
                  Switch between the Month Calendar and Cards Grid to browse upcoming sessions or recurring seasonal garden hours.
                </p>
              </div>

              <div className="bg-white border border-stone-200/80 rounded-lg p-3.5 space-y-1.5">
                <div className="flex items-center gap-2 text-stone-900 font-semibold text-xs sm:text-sm">
                  <MapPin className="w-4 h-4 text-emerald-800 shrink-0" />
                  <span>Search By Map &amp; This Weekend</span>
                </div>
                <p className="text-xs text-stone-600">
                  Explore pins on the interactive map to spot events near you, or jump to <strong>This Weekend</strong> for a ready-to-go Saturday &amp; Sunday lineup.
                </p>
              </div>

              <div className="bg-white border border-stone-200/80 rounded-lg p-3.5 space-y-1.5">
                <div className="flex items-center gap-2 text-stone-900 font-semibold text-xs sm:text-sm">
                  <SlidersHorizontal className="w-4 h-4 text-emerald-800 shrink-0" />
                  <span>Transit &amp; Smart Filters</span>
                </div>
                <p className="text-xs text-stone-600">
                  Pick a NYC transit hub and max travel minutes, or filter by activity type, day, time of day, free vs. paid RSVP, and kid-friendly options.
                </p>
              </div>

              <div className="bg-white border border-stone-200/80 rounded-lg p-3.5 space-y-1.5">
                <div className="flex items-center gap-2 text-stone-900 font-semibold text-xs sm:text-sm">
                  <Bookmark className="w-4 h-4 text-emerald-800 shrink-0" />
                  <span>Save &amp; Explore More</span>
                </div>
                <p className="text-xs text-stone-600">
                  Bookmark favorites to build a shortlist, and check the <BookOpen className="w-3 h-3 inline text-emerald-800 mx-0.5" /><strong>Resources</strong> tab for additional organizations.
                </p>
              </div>
            </div>
          </div>

          <div className="bg-stone-100/80 border border-stone-200 rounded-lg px-3.5 py-2.5 text-[11px] text-stone-600 leading-relaxed flex items-start gap-2">
            <Compass className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5" />
            <span>
              <strong>Before you go:</strong> Schedules, weather cancellations, and registration spots can change between syncs. Click any event card to view details and verify directly on the host organization&rsquo;s site.
            </span>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 bg-white border-t border-stone-200 flex items-center justify-between gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => onClose(false)}
            className="text-xs text-stone-500 hover:text-stone-800 underline cursor-pointer"
          >
            Show again next visit
          </button>
          <button
            type="button"
            onClick={() => onClose(true)}
            className="px-5 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-950 rounded-lg transition-colors shadow-xs cursor-pointer"
          >
            Start Exploring
          </button>
        </div>
      </div>
    </div>
  );
};
