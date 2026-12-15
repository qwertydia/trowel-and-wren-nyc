import React, { useState } from 'react';
import {
  Database,
  RefreshCw,
  CheckCircle2,
  Clock,
  Calendar,
  Layers,
  ArrowUpRight,
  Info,
  AlertCircle,
  FileCode2,
} from 'lucide-react';
import { DataSourceMetadata } from '../types/dataSources';
import { isGreenThumbSeason } from '../utils/eventTimeFilters';

interface DataSourcesViewProps {
  sources: Record<string, DataSourceMetadata>;
  onDynamicPull: (sourceId: string, batchSize?: number) => Promise<void>;
  onPullAllFreshData?: () => Promise<void>;
  totalEventsCount: number;
  lastSyncedAt?: string | null;
  nextScheduledSyncAt?: string | null;
  refreshIntervalHours?: number;
}

export const DataSourcesView: React.FC<DataSourcesViewProps> = ({
  sources,
  onDynamicPull,
  onPullAllFreshData,
  totalEventsCount,
  lastSyncedAt,
  nextScheduledSyncAt,
  refreshIntervalHours = 6,
}) => {
  const [pullingSourceId, setPullingSourceId] = useState<string | null>(null);
  const [isPullingAll, setIsPullingAll] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const handlePull = async (sourceId: string, batchSize: number = 500) => {
    try {
      setPullingSourceId(sourceId);
      setStatusMessage(null);
      await onDynamicPull(sourceId, batchSize);
      setStatusMessage({
        type: 'success',
        text: `Successfully pulled fresh records for ${sourceId}.`,
      });
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: `Failed to pull data from ${sourceId}: ${err?.message || 'Network error'}`,
      });
    } finally {
      setPullingSourceId(null);
    }
  };

  const handlePullAll = async () => {
    if (onPullAllFreshData) {
      try {
        setIsPullingAll(true);
        setStatusMessage(null);
        await onPullAllFreshData();
        setStatusMessage({
          type: 'success',
          text: 'Fresh data pulled from NYC Open Data and updated in cache!',
        });
      } catch (err: any) {
        setStatusMessage({
          type: 'error',
          text: `Failed to pull all fresh data: ${err?.message || 'Network error'}`,
        });
      } finally {
        setIsPullingAll(false);
      }
    } else {
      await handlePull('greenthumb-opendata', 500);
    }
  };

  const sourcesList = Object.values(sources);
  const liveCount = sourcesList.filter((s) => s.type === 'live_api').length;

  return (
    <div className="space-y-8 pb-12">
      {/* Page Title & Philosophy */}
      <div className="border-b border-stone-200 pb-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-emerald-800 text-xs font-semibold tracking-wider uppercase mb-1">
              <Database className="w-4 h-4" />
              <span>Data Provenance & Live Integrations</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-900 tracking-tight">
              Datasets & Source Transparency
            </h1>
            <p className="text-sm text-stone-600 max-w-2xl mt-1.5 leading-relaxed">
              Trowel & Wren NYC runs a scheduled backend pipeline pulling directly from official <strong>NYC OpenData (Socrata SODA REST APIs)</strong> into a shared server file cache (<code>data/events-cache.json</code>) served to all users.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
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

      {/* Top Level Summary Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-lg border border-stone-200/90 shadow-2xs">
          <span className="text-xs text-stone-500 font-medium block">Total Active Sites & Workdays</span>
          <span className="text-2xl font-bold font-serif text-stone-900 tabular-nums">
            {totalEventsCount}
          </span>
          <span className="text-[11px] text-emerald-800 font-medium mt-0.5 block">
            Across all 5 NYC boroughs
          </span>
        </div>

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
          <span className="text-xs text-stone-500 font-medium block">Ingestion Mode</span>
          <span className="text-lg font-bold text-stone-800 flex items-center gap-1.5 mt-1">
            <Clock className="w-4 h-4 text-emerald-700" />
            <span>Every {refreshIntervalHours}h Pipeline</span>
          </span>
          <span className="text-[11px] text-stone-500 mt-0.5 block">
            Shared server file cache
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
            Click &ldquo;Pull New Data (500)&rdquo; to refresh an individual feed in the shared server cache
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
                            {source.id === 'harlem-grown'
                              ? 'Live Nonprofit Feed (JSON)'
                              : 'Live NYC OpenData (SODA 2.0)'}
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
                      <span>Agency: <span className="text-stone-700">{source.agency}</span></span>
                    </div>
                  </div>

                  {/* Actions for this dataset */}
                  <div className="flex items-center gap-2">
                    {source.portalUrl && source.portalUrl !== '#' && (
                      <a
                        href={source.portalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-stone-600 hover:text-stone-900 bg-white px-2.5 py-1.5 rounded border border-stone-200 hover:bg-stone-50 transition-colors"
                      >
                        <span>Official Portal</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </a>
                    )}

                    {isLive && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handlePull(source.id, 500)}
                          disabled={isSyncing}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 rounded transition-colors shadow-2xs cursor-pointer"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                          <span>
                            {isSyncing
                              ? 'Pulling Data...'
                              : source.id === 'harlem-grown'
                              ? 'Pull Latest Feed'
                              : 'Pull New Data (500)'}
                          </span>
                        </button>

                        {source.id !== 'harlem-grown' && (
                          <button
                            type="button"
                            onClick={() => handlePull(source.id, 1000)}
                            disabled={isSyncing}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 disabled:opacity-50 rounded transition-colors cursor-pointer"
                            title="Pull larger batch of 1000 records from NYC OpenData"
                          >
                            <span>1000</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Body Details */}
                <div className="p-5 space-y-4">
                  <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                    {source.description}
                  </p>

                  {/* Timestamps & Technical Provenance Strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-stone-50 border border-stone-200/80 rounded-md p-3.5 text-xs">
                    <div>
                      <span className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider block mb-0.5">
                        Source Last Updated (Publisher)
                      </span>
                      <div className="flex items-center gap-1.5 text-stone-800 font-medium">
                        <Calendar className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                        <span className="truncate">{source.sourceLastUpdated || 'Querying header...'}</span>
                      </div>
                      <span className="text-[10px] text-stone-400 mt-0.5 block">
                        {source.id === 'harlem-grown'
                          ? 'Reported by HTTP Last-Modified header'
                          : 'Reported by SODA Last-Modified header'}
                      </span>
                    </div>

                    <div>
                      <span className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider block mb-0.5">
                        Last Date of Data Pull (Server)
                      </span>
                      <div className="flex items-center gap-1.5 text-stone-800 font-medium">
                        <Clock className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                        <span>{source.lastPulledAt || 'Pending initial pipeline sync'}</span>
                      </div>
                      <span className="text-[10px] text-stone-400 mt-0.5 block">
                        Saved in shared server file (data/events-cache.json)
                      </span>
                    </div>

                    <div>
                      <span className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider block mb-0.5">
                        Active Ingested Records
                      </span>
                      <div className="flex items-center gap-1.5 text-emerald-950 font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        <span className="tabular-nums">{source.recordCount} records loaded in dashboard</span>
                      </div>
                      <span className="text-[10px] text-stone-400 mt-0.5 block">
                        Format: {source.format}
                      </span>
                    </div>
                  </div>

                  {/* Schema & Fields Used */}
                  <div className="pt-1">
                    <span className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider block mb-1.5">
                      Extracted Fields & Transformation:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {source.fieldsUsed.map((field) => (
                        <span
                          key={field}
                          className="font-mono text-[10px] bg-stone-100 text-stone-700 px-2 py-0.5 rounded border border-stone-200/80"
                        >
                          {field}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Direct API Endpoint info for live sources */}
                  {source.endpointUrl && (
                    <div className="pt-2 border-t border-stone-100 flex items-center justify-between text-xs text-stone-500">
                      <div className="flex items-center gap-1.5 font-mono text-[11px] text-stone-600 truncate max-w-xl">
                        <FileCode2 className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                        <span className="truncate">{source.endpointUrl}</span>
                      </div>
                      <span className="text-[11px] text-emerald-700 font-medium">
                        {source.updateFrequency}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Methodology Section */}
      <div className="bg-stone-50 border border-stone-200 rounded-lg p-6 space-y-4">
        <h3 className="font-serif font-bold text-stone-900 text-base flex items-center gap-2">
          <Info className="w-4 h-4 text-emerald-800" />
          <span>Shared Pipeline &amp; Data Freshness Architecture</span>
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 text-xs text-stone-600 leading-relaxed">
          <div>
            <h4 className="font-semibold text-stone-800 mb-1">1. Direct Socrata Open Data (SODA)</h4>
            <p>
              Calls are dispatched straight to <code>data.cityofnewyork.us</code> via HTTPS with standard CORS headers. We extract the authoritative <code>X-SODA2-Truth-Last-Modified</code> HTTP response header to accurately display when NYC Parks last updated the underlying dataset.
            </p>
          </div>
          <div>
            <h4 className="font-semibold text-stone-800 mb-1">2. Shared File Pipeline</h4>
            <p>
              The Express backend runs a scheduled sync every {refreshIntervalHours} hours and saves the merged dataset atomically to <code>data/events-cache.json</code> so all users share one consistent, fast dataset without per-device OpenData API calls.
            </p>
          </div>
          <div>
            <h4 className="font-semibold text-stone-800 mb-1">3. Automated Transit Modeling</h4>
            <p>
              When raw records are ingested from NYC OpenData, our mathematical transit modeling engine calculates exact travel times from all 11 major NYC commuter hubs (Union Sq, Atlantic Terminal, Grand Central, etc.) based on coordinates and MTA routes.
            </p>
          </div>
          <div>
            <h4 className="font-semibold text-stone-800 mb-1">4. Canonical Volunteer URL Resolution</h4>
            <p>
              NYC OpenData tables provide internal Parks database keys (e.g. <code>parksid: MGT004</code>) rather than direct web links. Trowel & Wren NYC resolves these IDs to the human-facing <strong>NYC Parks Volunteer Directory</strong> (e.g. <code>nycgovparks.org/opportunities/volunteer/group/albert-s-garden</code>) and official garden sites.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
