import React, { useState } from 'react';
import { Database, RefreshCw, Clock, ArrowRight, CheckCircle2 } from 'lucide-react';
import { DataSourceMetadata } from '../types/dataSources';

interface DataFreshnessBarProps {
  sources: Record<string, DataSourceMetadata>;
  onPullFreshData: () => Promise<void>;
  onOpenDataSourcesTab: () => void;
  liveEventsCount: number;
  syncStatus?: { type: 'success' | 'error' | 'loading'; message: string } | null;
  lastSyncedAt?: string | null;
  refreshIntervalHours?: number;
}

export const DataFreshnessBar: React.FC<DataFreshnessBarProps> = ({
  sources,
  onPullFreshData,
  onOpenDataSourcesTab,
  liveEventsCount,
  syncStatus,
  lastSyncedAt,
  refreshIntervalHours = 6,
}) => {
  const [isSyncing, setIsSyncing] = useState(false);

  const gtSource = sources['greenthumb-opendata'];
  const parksSource = sources['nycparks-opendata'];
  const permitsSource = sources['nycparks-permits-opendata'];
  const formattedServerSync = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    : parksSource?.lastPulledAt || permitsSource?.lastPulledAt || gtSource?.lastPulledAt || 'Syncing...';

  const handlePullFresh = async () => {
    try {
      setIsSyncing(true);
      await onPullFreshData();
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <div className="bg-[#FAF8F5] border border-stone-200/90 rounded-lg p-3 sm:px-4 sm:py-2.5 mb-6 flex flex-col gap-2.5 text-xs shadow-2xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Left Side: Status Indicators */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-900 border border-emerald-300/70">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
            <span>Shared Server Pipeline</span>
          </span>

          <div className="flex items-center gap-1.5 text-stone-700">
            <Clock className="w-3.5 h-3.5 text-stone-400 shrink-0" />
            <span>
              Last synced:{' '}
              <strong className="text-stone-900 font-semibold">{formattedServerSync}</strong>
            </span>
          </div>

          <span className="hidden md:inline text-stone-300">•</span>

          <span className="hidden md:inline text-stone-500">
            Auto-refreshes every <span className="text-stone-700 font-medium">{refreshIntervalHours}h</span> for all users
          </span>

          {liveEventsCount > 0 ? (
            <span className="inline-flex items-center gap-1 text-emerald-800 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{liveEventsCount} shared records</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
              <span>Loading shared dataset...</span>
            </span>
          )}
        </div>

        {/* Right Side: Primary Actions */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={handlePullFresh}
            disabled={isSyncing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1B3C2C] hover:bg-[#12281D] active:scale-98 rounded-md transition-all shadow-2xs disabled:opacity-50 cursor-pointer"
            title="Trigger an immediate backend sync from NYC Open Data into the shared file cache"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Syncing Server...' : 'Refresh Shared Data'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenDataSourcesTab}
            className="inline-flex items-center gap-1 text-xs font-medium text-stone-600 hover:text-stone-900 px-2 py-1.5 rounded hover:bg-stone-200/60 transition-colors cursor-pointer"
          >
            <Database className="w-3 h-3 text-stone-500" />
            <span>Sources</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Sync Status Banner Notification if present */}
      {syncStatus && (
        <div
          className={`px-3 py-1.5 rounded-md text-[11px] flex items-center justify-between font-medium border ${
            syncStatus.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : syncStatus.type === 'error'
              ? 'bg-rose-50 text-rose-900 border-rose-200'
              : 'bg-amber-50 text-amber-900 border-amber-200'
          }`}
        >
          <span>{syncStatus.message}</span>
        </div>
      )}
    </div>
  );
};
