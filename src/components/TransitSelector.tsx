/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Clock, Navigation } from 'lucide-react';
import { TRANSIT_HUBS } from '../data/transitHubs';

interface TransitSelectorProps {
  selectedHubId: string;
  onSelectHub: (hubId: string) => void;
  maxTransitMinutes: number;
  onChangeMaxTransit: (minutes: number) => void;
}

export const TransitSelector: React.FC<TransitSelectorProps> = ({
  selectedHubId,
  onSelectHub,
  maxTransitMinutes,
  onChangeMaxTransit,
}) => {
  const currentHub = TRANSIT_HUBS.find((h) => h.id === selectedHubId) || TRANSIT_HUBS[0];

  const timeLimits = [
    { label: 'Any', value: 0 },
    { label: '≤ 20m', value: 20 },
    { label: '≤ 30m', value: 30 },
    { label: '≤ 45m', value: 45 },
    { label: '≤ 60m', value: 60 },
    { label: '≤ 75m', value: 75 },
  ];

  return (
    <div className="bg-stone-50/80 border border-stone-200/90 rounded-lg px-4 py-3 shadow-2xs">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Left: Origin Transit Hub Picker */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 shrink-0 text-stone-700">
            <Navigation className="w-3.5 h-3.5 text-emerald-800" />
            <label
              htmlFor="transit-hub-select"
              className="text-xs font-semibold uppercase tracking-wider text-stone-700"
            >
              From:
            </label>
          </div>

          <select
            id="transit-hub-select"
            value={selectedHubId}
            onChange={(e) => onSelectHub(e.target.value)}
            className="bg-stone-50 border border-stone-300 text-stone-900 text-xs rounded-md px-2.5 py-1.5 focus:ring-2 focus:ring-emerald-700 focus:outline-hidden font-medium cursor-pointer"
          >
            {TRANSIT_HUBS.map((hub) => (
              <option key={hub.id} value={hub.id}>
                {hub.name} ({hub.borough})
              </option>
            ))}
          </select>

          {/* Subway line chips */}
          <div className="flex items-center gap-1 flex-wrap text-xs">
            {currentHub.lines.map((line) => (
              <span
                key={line}
                className="inline-flex items-center justify-center font-bold px-1.5 py-0.5 text-[10px] rounded-xs bg-stone-100 text-stone-700 border border-stone-200 tabular-nums"
              >
                {line}
              </span>
            ))}
          </div>
        </div>

        {/* Right: Max Travel Time Filter */}
        <div className="flex items-center gap-2 flex-wrap lg:border-l lg:border-stone-200 lg:pl-4 shrink-0">
          <div className="flex items-center gap-1.5 shrink-0 text-stone-700">
            <Clock className="w-3.5 h-3.5 text-emerald-800" />
            <span className="text-xs font-semibold uppercase tracking-wider text-stone-700">
              Max Travel:
            </span>
          </div>

          <div className="flex items-center gap-1 flex-wrap">
            {timeLimits.map((t) => (
              <button
                key={t.value}
                type="button"
                onClick={() => onChangeMaxTransit(t.value)}
                className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  maxTransitMinutes === t.value
                    ? 'bg-[#1B3C2C] text-white shadow-2xs font-semibold'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200/80'
                }`}
              >
                {t.label}
              </button>
            ))}

            {/* Custom minute input */}
            <div className="flex items-center gap-1 pl-0.5">
              <input
                type="number"
                min="5"
                max="180"
                step="5"
                value={maxTransitMinutes > 0 ? maxTransitMinutes : ''}
                onChange={(e) => {
                  const val = e.target.value.trim();
                  if (!val) {
                    onChangeMaxTransit(0);
                  } else {
                    const parsed = parseInt(val, 10);
                    if (!isNaN(parsed) && parsed >= 0) {
                      onChangeMaxTransit(Math.min(180, Math.max(0, parsed)));
                    }
                  }
                }}
                placeholder="Custom"
                className="w-14 px-1.5 py-1 text-xs bg-stone-50 border border-stone-300 rounded-md text-stone-900 focus:bg-white focus:ring-1 focus:ring-emerald-800 focus:outline-hidden tabular-nums text-center"
                title="Input custom travel time in minutes"
              />
              <span className="text-[11px] text-stone-500">m</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
