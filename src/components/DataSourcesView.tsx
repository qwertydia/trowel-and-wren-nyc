/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Database,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Layers,
  Info,
} from 'lucide-react';
import type { DataSourceMetadata } from '../types/dataSources.ts';
import { isGreenThumbSeason } from '../utils/eventTimeFilters.ts';

interface DataSourcesViewProps {
  sources: Record<string, DataSourceMetadata>;
  onDynamicPull: (sourceId: string, batchSize?: number, offset?: number) => Promise<any>;
  onPullAllFreshData: () => Promise<any>;
  lastSyncedAt: string | null;
  nextScheduledSyncAt: string | null;
  refreshIntervalHours: number;
}

export const DataSourcesView: React.FC<DataSourcesViewProps> = ({
  sources,
  onDynamicPull,
  onPullAllFreshData,
  lastSyncedAt,
  nextScheduledSyncAt,
  refreshIntervalHours,
}) => {
  const [pullingSourceId, setPullingSourceId] = useState<string | null>(null);
  const [isPullingAll, setIsPullingAll] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const sourcesList = Object.values(sources);
  const liveCount = sourcesList.filter((s) => s.type === 'live_api').length;

  const handlePullIndividual = async (sourceId: string) => {
    setPullingSourceId(sourceId);
    setStatusMessage(null);
    try {
      const res = await onDynamicPull(sourceId, 500, 0);
      if (res && res.success === false) {
        setStatusMessage({ type: 'error', text: res.message || 'Sync failed.' });
      } else {
        setStatusMessage({ type: 'success', text: res?.message || 'Dataset synced successfully.' });
      }
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err?.message || 'Failed to pull dataset records.' });
    } finally {
      setPullingSourceId(null);
    }
  };

  const handlePullAll = async () => {
    setIsPullingAll(true);
    setStatusMessage(null);
    try {
      const res = await onPullAllFreshData();
      if (res && res.success === false) {
        setStatusMessage({ type: 'error', text: res.message || 'Sync failed.' });
      } else {
        setStatusMessage({ type: 'success', text: res?.message || 'All data sources refreshed successfully.' });
      }
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err?.message || 'Failed to sync data sources.' });
    } finally {
      setIsPullingAll(false);
    }
  };

  return (
    <div className="space-y-7 pb-12">
      {/* Page Header */}
      <div className="border-b border-stone-200 pb-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-emerald-800 text-xs font-semibold tracking-wider uppercase mb-1">
              <Database className="w-4 h-4" />
              <span>Live Municipal Integration & Pipeline</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-900 tracking-tight">
              Data Sources & Shared Pipeline
            </h1>
            <p className="text-sm text-stone-600 max-w-3xl mt-1.5 leading-relaxed">
              Trowel &amp; Wren NYC automatically syncs live garden and event schedules from official NYC municipal open data sources and nonprofit calendars. Partner organizations or feed maintainers can email{' '}
              <a
                href="mailto:trowel.and.wren.nyc@gmail.com"
                className="text-emerald-800 hover:underline font-medium"
              >
                trowel.and.wren.nyc@gmail.com
              </a>{' '}
              for feed updates, corrections, or removal requests.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap shrink-0">
            <button
              type="button"
              onClick={handlePullAll}
              disabled={isPullingAll || pullingSourceId !== null}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1B3C2C] hover:bg-[#12281D] disabled:opacity-50 rounded-md transition-all shadow-xs cursor-pointer"
              title="Trigger an immediate backend sync across all NYC OpenData feeds"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isPullingAll ? 'animate-spin' : ''}`} />
              <span>{isPullingAll ? 'Syncing Shared Data...' : 'Refresh Shared Data'}</span>
            </button>
          </div>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`p-3.5 rounded-md flex items-start gap-2.5 text-xs ${
            statusMessage.type === 'success'
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border border-rose-200 text-rose-900'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Shared Pipeline & Data Freshness Architecture (Top-Down Flow) */}
      <div className="bg-stone-50 border border-stone-200 rounded-lg p-6 space-y-4">
        <h3 className="font-serif font-bold text-stone-900 text-base flex items-center gap-2">
          <Info className="w-4 h-4 text-emerald-800" />
          <span>How the Data Pipeline Works</span>
        </h3>
        <div className="space-y-3.5 divide-y divide-stone-200/80 text-xs text-stone-600">
          <div className="pt-1 first:pt-0 space-y-1">
            <h4 className="font-semibold text-stone-800 text-sm">1. Official City Open Data Feeds</h4>
            <p className="leading-relaxed">
              We connect directly to official NYC Open Data portals and partner feeds, verifying the latest update timestamps published by NYC Parks.
            </p>
          </div>
          <div className="pt-3 space-y-1">
            <h4 className="font-semibold text-stone-800 text-sm">2. Automatic Shared Caching</h4>
            <p className="leading-relaxed">
              The backend automatically syncs every {refreshIntervalHours} hours and stores the schedule in a shared cache, ensuring the entire website loads instantly for all visitors without waiting on external city servers.
            </p>
          </div>
          <div className="pt-3 space-y-1">
            <h4 className="font-semibold text-stone-800 text-sm">3. Smart Transit & Travel Estimator</h4>
            <p className="leading-relaxed">
              Our transit estimator calculates travel times from 11 major NYC subway and commuter hubs to each park or garden based on geographic coordinates and public transit routes.
            </p>
          </div>
          <div className="pt-3 space-y-1">
            <h4 className="font-semibold text-stone-800 text-sm">4. Direct Volunteer Link Resolution</h4>
            <p className="leading-relaxed">
              Municipal databases often store internal park IDs rather than direct website links. Trowel & Wren NYC automatically connects each entry to its official NYC Parks volunteer page and independent garden website.
            </p>
          </div>
        </div>
      </div>

      {/* Top Level Summary Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white p-4 rounded-lg border border-stone-200/90 shadow-2xs">
          <span className="text-xs text-stone-500 font-medium block">Live API Data Sources</span>
          <span className="text-2xl font-bold font-serif text-emerald-900 tabular-nums">
            {liveCount} Active Feeds
          </span>
          <span className="text-[11px] text-stone-500 mt-0.5 block">
            NYC Parks, GreenThumb &amp; Nonprofits
          </span>
        </div>

        <div className="bg-white p-4 rounded-lg border border-stone-200/90 shadow-2xs">
          <span className="text-xs text-stone-500 font-medium block">Last Shared Server Sync</span>
          <span className="text-sm font-bold text-stone-800 mt-1 block truncate">
            {lastSyncedAt
              ? new Date(lastSyncedAt).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                })
              : sources['greenthumb-opendata']?.lastPulledAt || 'Syncing...'}
          </span>
          <span className="text-[11px] text-emerald-700 font-medium mt-0.5 block truncate">
            {nextScheduledSyncAt
              ? `Next auto-sync: ${new Date(nextScheduledSyncAt).toLocaleTimeString('en-US', {
                  hour: 'numeric',
                  minute: '2-digit',
                })}`
              : 'Persisted in data/events-cache.json'}
          </span>
        </div>
      </div>

      {/* Dataset Sources Cards */}
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-serif font-bold text-stone-900 flex items-center gap-2">
            <Layers className="w-5 h-5 text-emerald-800" />
            <span>Connected Dataset Sources</span>
          </h2>
          <span className="text-xs text-stone-500">
            Click &ldquo;Refresh Feed&rdquo; to update an individual dataset immediately
          </span>
        </div>

        <div className="grid grid-cols-1 gap-6">
          {sourcesList.map((source) => {
            const isLive = source.type === 'live_api';
            const isSyncing = pullingSourceId === source.id;

            return (
              <div
                key={source.id}
                className="bg-white rounded-lg border border-stone-200 overflow-hidden shadow-2xs transition-shadow hover:shadow-xs"
              >
                {/* Header bar of dataset card */}
                <div className="p-5 border-b border-stone-100 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-stone-50/60">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="font-serif font-bold text-stone-900 text-base">
                        {source.name}
                      </span>

                      {isLive && (
                        <span className="text-[11px] font-semibold text-emerald-900 bg-emerald-100/80 px-2 py-0.5 rounded border border-emerald-300/60 flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                          <span>
                            {source.datasetId
                              ? 'Live NYC OpenData (SODA 2.0)'
                              : 'Live Nonprofit Feed (JSON)'}
                          </span>
                        </span>
                      )}

                      {source.datasetId && (
                        <span className="text-[10px] font-mono text-stone-500 bg-stone-100 px-1.5 py-0.5 rounded border border-stone-200">
                          ID: {source.datasetId}
                        </span>
                      )}

                      {source.id === 'greenthumb-opendata' && !isGreenThumbSeason() && (
                        <span className="text-[10px] font-semibold text-amber-900 bg-amber-100/90 px-1.5 py-0.5 rounded border border-amber-300/70">
                          Winter Recess (Open Apr 1 – Oct 31)
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-stone-500 flex items-center gap-2">
                      <span>Publisher: <strong className="text-stone-700">{source.publisher}</strong></span>
                      <span>•</span>
                      <span>Agency: <strong className="text-stone-700">{source.agency}</strong></span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
                    <a
                      href={source.portalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-stone-700 bg-white hover:bg-stone-100 border border-stone-300 rounded-md transition-colors"
                      title="View official dataset portal"
                    >
                      <span>Dataset Portal</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>

                    {isLive && source.endpointUrl && (
                      <a
                        href={source.endpointUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-stone-700 bg-white hover:bg-stone-100 border border-stone-300 rounded-md transition-colors"
                        title="View raw JSON API endpoint"
                      >
                        <Database className="w-3 h-3 text-emerald-800" />
                        <span>API Feed</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}

                    {isLive && (
                      <button
                        type="button"
                        onClick={() => handlePullIndividual(source.id)}
                        disabled={isSyncing || isPullingAll}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 rounded-md transition-colors shadow-2xs cursor-pointer"
                      >
                        <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
                        <span>{isSyncing ? 'Refreshing...' : 'Refresh Feed'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Card Body */}
                <div className="p-5 space-y-4">
                  <p className="text-xs text-stone-700 leading-relaxed">
                    {source.description}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-stone-100 text-xs">
                    <div>
                      <span className="text-stone-400 font-medium block">Update Frequency</span>
                      <span className="text-stone-800 font-medium">{source.updateFrequency}</span>
                    </div>
                    <div>
                      <span className="text-stone-400 font-medium block">Source Last Modified</span>
                      <span className="text-stone-800 font-medium">{source.sourceLastUpdated}</span>
                    </div>
                    <div>
                      <span className="text-stone-400 font-medium block">Records Cached</span>
                      <span className="text-stone-800 font-medium tabular-nums">
                        {source.recordCount > 0 ? `${source.recordCount} records loaded` : '0 records (Cached)'}
                      </span>
                    </div>
                  </div>

                  {source.fieldsUsed && source.fieldsUsed.length > 0 && (
                    <div className="pt-2 border-t border-stone-100 space-y-1.5">
                      <span className="text-[11px] text-stone-500 font-medium block">
                        Payload Fields Utilized:
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {source.fieldsUsed.map((field) => (
                          <span
                            key={field}
                            className="text-[10px] font-mono bg-stone-100 text-stone-700 px-1.5 py-0.5 rounded border border-stone-200"
                          >
                            {field}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
