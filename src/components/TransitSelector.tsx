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
    { label: 'Any Time', value: 0 },
    { label: '≤ 20 min', value: 20 },
    { label: '≤ 30 min', value: 30 },
    { label: '≤ 45 min', value: 45 },
    { label: '≤ 60 min', value: 60 },
    { label: '≤ 75 min', value: 75 },
  ];

  return (
    <div className="bg-white border border-stone-200 rounded-lg p-4 sm:p-5 shadow-xs">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Left: Origin designated location picker */}
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1.5">
            <Navigation className="w-4 h-4 text-emerald-800" />
            <label
              htmlFor="transit-hub-select"
              className="text-xs uppercase tracking-wider font-semibold text-stone-700"
            >
              Public Transit Starting Location
            </label>
            <span className="text-xs text-stone-400">· Real-time Subway & Ferry travel estimates</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              id="transit-hub-select"
              value={selectedHubId}
              onChange={(e) => onSelectHub(e.target.value)}
              className="bg-stone-50 border border-stone-300 text-stone-900 text-sm rounded-md px-3 py-1.5 focus:ring-2 focus:ring-emerald-700 focus:outline-hidden font-medium"
            >
              {TRANSIT_HUBS.map((hub) => (
                <option key={hub.id} value={hub.id}>
                  {hub.name} ({hub.borough})
                </option>
              ))}
            </select>

            {/* Subway line chips for current hub */}
            <div className="flex items-center gap-1 flex-wrap text-xs">
              <span className="text-stone-500 mr-1 text-xs">Connecting lines:</span>
              {currentHub.lines.map((line) => (
                <span
                  key={line}
                  className="inline-flex items-center justify-center font-bold px-1.5 py-0.5 text-[11px] rounded-xs bg-stone-100 text-stone-800 border border-stone-200 tabular-nums"
                >
                  {line}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Max travel time in 1 direction filter */}
        <div className="lg:border-l lg:border-stone-200 lg:pl-6 shrink-0">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-emerald-800" />
              <span className="text-xs uppercase tracking-wider font-semibold text-stone-700">
                Max Travel Time in 1 Direction
              </span>
            </div>
            <span className="text-[11px] text-stone-400 hidden sm:inline">
              One-way from {currentHub.name}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {timeLimits.map((t) => (
              <button
                key={t.value}
                type="button"
                onClick={() => onChangeMaxTransit(t.value)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  maxTransitMinutes === t.value
                    ? 'bg-[#1B3C2C] text-white shadow-xs'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }`}
              >
                {t.label}
              </button>
            ))}

            {/* Direct custom minute input */}
            <div className="flex items-center gap-1 pl-1">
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
                className="w-16 px-2 py-1 text-xs bg-stone-50 border border-stone-300 rounded-md text-stone-900 focus:bg-white focus:ring-1 focus:ring-emerald-800 focus:outline-hidden tabular-nums text-center"
                title="Input custom max travel time in minutes"
              />
              <span className="text-xs text-stone-500">min</span>
            </div>
          </div>
        </div>
      </div>
      <div className="mt-3 pt-3 border-t border-stone-100 flex items-center gap-1.5 text-[11px] text-stone-500">
        <span className="font-medium text-stone-600">Transit Info:</span>
        <span>Public transit calculations based on MTA Subway, Select Bus, and Staten Island Ferry schedules.</span>
      </div>
    </div>
  );
};
