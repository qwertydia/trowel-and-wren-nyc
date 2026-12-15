/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useMemo } from 'react';
import {
  Trees,
  Sprout,
  Calendar,
  LayoutGrid,
} from 'lucide-react';
import {
  FilterState,
  NatureEvent,
} from './types/natureEvents';
import { TRANSIT_HUBS } from './data/transitHubs';
import { Header } from './components/Header';
import { TransitSelector } from './components/TransitSelector';
import { FilterBar } from './components/FilterBar';
import { EventCard } from './components/EventCard';
import { EventModal } from './components/EventModal';
import { InteractiveMap } from './components/InteractiveMap';
import { MonthCalendarView } from './components/MonthCalendarView';
import { ScheduleView } from './components/ScheduleView';
import { SavedEventsModal } from './components/SavedEventsModal';
import { DataSourcesView } from './components/DataSourcesView';
import { ResourcesView } from './components/ResourcesView';
import { DataFreshnessBar } from './components/DataFreshnessBar';
import { getTransitForEvent } from './utils/transitUtils';
import {
  getEventDaysOfWeek,
  getEventTimeRange,
  formatLocalISODate,
  resolveEventNextDate,
  isGreenThumbSeason,
} from './utils/eventTimeFilters';
import {
  INITIAL_DATA_SOURCES,
  fetchSharedEventsCache,
  refreshSharedEventsCache,
} from './services/dataSourceManager';
import { DataSourceMetadata } from './types/dataSources';

const STORAGE_FILTERS_KEY = 'wildnyc_filters_v1';

const DEFAULT_FILTERS: FilterState = {
  searchQuery: '',
  activityTypes: [],
  locationTypes: [],
  recurrence: 'All',
  registrationTypes: [],
  selectedOrg: '',
  transitHubId: 'union_sq',
  maxTransitMinutes: 0,
  daysOfWeek: [], // Default to all days
  startHour: 0,
  endHour: 24,
  allHours: true, // Default to all hours
  nonprofitOnly: false,
  dataSourceFilter: 'all',
};

function loadSavedFilters(): FilterState {
  try {
    const raw = localStorage.getItem(STORAGE_FILTERS_KEY);
    if (!raw) return DEFAULT_FILTERS;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return DEFAULT_FILTERS;

    const validHubIds = new Set(TRANSIT_HUBS.map((h) => h.id));
    const transitHubId =
      typeof parsed.transitHubId === 'string' && validHubIds.has(parsed.transitHubId)
        ? parsed.transitHubId
        : DEFAULT_FILTERS.transitHubId;

    const allowedDataSources = new Set([
      'all',
      'greenthumb-opendata',
      'nycparks-opendata',
      'nycparks-permits-opendata',
    ]);
    const dataSourceFilter =
      typeof parsed.dataSourceFilter === 'string' &&
      allowedDataSources.has(parsed.dataSourceFilter) &&
      !(parsed.dataSourceFilter === 'greenthumb-opendata' && !isGreenThumbSeason())
        ? parsed.dataSourceFilter
        : DEFAULT_FILTERS.dataSourceFilter;

    return {
      ...DEFAULT_FILTERS,
      ...parsed,
      searchQuery: typeof parsed.searchQuery === 'string' ? parsed.searchQuery : '',
      selectedOrg: typeof parsed.selectedOrg === 'string' ? parsed.selectedOrg : '',
      activityTypes: Array.isArray(parsed.activityTypes) ? parsed.activityTypes : [],
      locationTypes: Array.isArray(parsed.locationTypes) ? parsed.locationTypes : [],
      registrationTypes: Array.isArray(parsed.registrationTypes) ? parsed.registrationTypes : [],
      daysOfWeek: Array.isArray(parsed.daysOfWeek) ? parsed.daysOfWeek : [],
      maxTransitMinutes:
        typeof parsed.maxTransitMinutes === 'number' && parsed.maxTransitMinutes >= 0
          ? parsed.maxTransitMinutes
          : DEFAULT_FILTERS.maxTransitMinutes,
      startHour:
        typeof parsed.startHour === 'number' && parsed.startHour >= 0 && parsed.startHour <= 24
          ? parsed.startHour
          : DEFAULT_FILTERS.startHour,
      endHour:
        typeof parsed.endHour === 'number' && parsed.endHour >= 0 && parsed.endHour <= 24
          ? parsed.endHour
          : DEFAULT_FILTERS.endHour,
      allHours: typeof parsed.allHours === 'boolean' ? parsed.allHours : DEFAULT_FILTERS.allHours,
      nonprofitOnly:
        typeof parsed.nonprofitOnly === 'boolean'
          ? parsed.nonprofitOnly
          : DEFAULT_FILTERS.nonprofitOnly,
      transitHubId,
      dataSourceFilter,
    };
  } catch {
    return DEFAULT_FILTERS;
  }
}

export default function App() {
  const [sourcesMeta, setSourcesMeta] = useState<Record<string, DataSourceMetadata>>(() => ({
    ...INITIAL_DATA_SOURCES,
  }));
  const [liveEvents, setLiveEvents] = useState<NatureEvent[]>([]);
  const [pipelineMeta, setPipelineMeta] = useState<{
    lastSyncedAt: string | null;
    nextScheduledSyncAt: string | null;
    refreshIntervalHours: number;
  }>({
    lastSyncedAt: null,
    nextScheduledSyncAt: null,
    refreshIntervalHours: 6,
  });

  const [filters, setFilters] = useState<FilterState>(() => loadSavedFilters());
  const [activeTab, setActiveTab] = useState<'cards' | 'map' | 'schedule' | 'sources' | 'resources'>('cards');
  const [allEventsView, setAllEventsView] = useState<'calendar' | 'grid'>('calendar');
  const [selectedEvent, setSelectedEvent] = useState<NatureEvent | null>(null);
  const [savedEventIds, setSavedEventIds] = useState<string[]>(() => {
    const stored = localStorage.getItem('wildnyc_saved_ids');
    return stored ? JSON.parse(stored) : [];
  });
  const [isSavedModalOpen, setIsSavedModalOpen] = useState(false);

  const [freshDataStatus, setFreshDataStatus] = useState<{
    type: 'success' | 'error' | 'loading';
    message: string;
  } | null>(null);

  // Load shared events & source metadata from the backend file cache on mount
  useEffect(() => {
    let cancelled = false;
    setFreshDataStatus({
      type: 'loading',
      message: 'Loading shared NYC OpenData directory from server cache...',
    });

    fetchSharedEventsCache()
      .then((payload) => {
        if (cancelled) return;
        setSourcesMeta(payload.sources);
        setLiveEvents(payload.events);
        setPipelineMeta({
          lastSyncedAt: payload.lastSyncedAt,
          nextScheduledSyncAt: payload.nextScheduledSyncAt,
          refreshIntervalHours: payload.refreshIntervalHours,
        });
        setFreshDataStatus(null);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Failed to load shared events cache:', err);
        setFreshDataStatus({
          type: 'error',
          message: 'Could not load shared events from server. Click "Refresh Shared Data" to retry.',
        });
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleDynamicPull = async (sourceId: string, batchSize: number = 500) => {
    const payload = await refreshSharedEventsCache({ sourceId, batchSize });
    setSourcesMeta(payload.sources);
    setLiveEvents(payload.events);
    setPipelineMeta({
      lastSyncedAt: payload.lastSyncedAt,
      nextScheduledSyncAt: payload.nextScheduledSyncAt,
      refreshIntervalHours: payload.refreshIntervalHours,
    });
  };

  const handlePullAllFreshData = async () => {
    setFreshDataStatus({
      type: 'loading',
      message: 'Refreshing shared server cache from NYC Open Data (GreenThumb & Parks)...',
    });
    try {
      const payload = await refreshSharedEventsCache({ batchSize: 500 });
      setSourcesMeta(payload.sources);
      setLiveEvents(payload.events);
      setPipelineMeta({
        lastSyncedAt: payload.lastSyncedAt,
        nextScheduledSyncAt: payload.nextScheduledSyncAt,
        refreshIntervalHours: payload.refreshIntervalHours,
      });
      setFreshDataStatus({
        type: 'success',
        message: `Shared server cache updated: ${payload.events.length} live OpenData records available for all users.`,
      });
      setTimeout(() => {
        setFreshDataStatus((prev) => (prev?.type === 'success' ? null : prev));
      }, 5000);
    } catch (err: any) {
      console.error('Failed to refresh shared server cache:', err);
      setFreshDataStatus({
        type: 'error',
        message: 'Could not reach NYC Open Data. Using existing shared server file cache.',
      });
      setTimeout(() => {
        setFreshDataStatus((prev) => (prev?.type === 'error' ? null : prev));
      }, 5000);
    }
  };

  // Sync saved IDs and selected filters with localStorage
  useEffect(() => {
    localStorage.setItem('wildnyc_saved_ids', JSON.stringify(savedEventIds));
  }, [savedEventIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_FILTERS_KEY, JSON.stringify(filters));
    } catch {
      // Ignore storage write errors
    }
  }, [filters]);

  const handleToggleSave = (id: string) => {
    setSavedEventIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  // Unified all events from live NYC OpenData sources
  // Filters out expired one-time events, excludes winter recess GreenThumb recurring open hours,
  // and resolves recurring dates relative to today.
  const events = useMemo(() => {
    const now = new Date();
    const todayStr = formatLocalISODate(now);
    const inSeason = isGreenThumbSeason(now);
    const seenIds = new Set<string>();
    const seenContentKeys = new Map<string, number>();
    const list: NatureEvent[] = [];

    liveEvents.forEach((item) => {
      if (seenIds.has(item.id)) return;
      seenIds.add(item.id);
      if (item.recurrence === 'One-time' && item.nextDate && item.nextDate < todayStr) {
        return;
      }
      // If during winter recess (Nov 1 – Mar 31), assume no recurring open hours for GreenThumb gardens
      if (!inSeason && item.dataSourceId === 'greenthumb-opendata') {
        return;
      }

      const resolved = resolveEventNextDate(item, now);
      const contentKey = [
        resolved.dataSourceId || '',
        resolved.title,
        resolved.nextDate,
        resolved.timeString,
        resolved.venueName,
        resolved.address,
      ]
        .map((part) => (part || '').toLowerCase().replace(/\s+/g, ' ').trim())
        .join('|');

      const existingIdx = seenContentKeys.get(contentKey);
      if (existingIdx === undefined) {
        seenContentKeys.set(contentKey, list.length);
        list.push(resolved);
      } else {
        const existing = list[existingIdx];
        const existingScore =
          (existing.description?.length || 0) +
          (existing.registrationType === 'Free RSVP Required' ? 50 : 0);
        const candidateScore =
          (resolved.description?.length || 0) +
          (resolved.registrationType === 'Free RSVP Required' ? 50 : 0);
        if (candidateScore > existingScore) {
          list[existingIdx] = resolved;
        }
      }
    });
    return list;
  }, [liveEvents]);

  // Extract all unique organization names for filtering
  const availableOrgs = useMemo(() => {
    const orgs = new Set<string>();
    events.forEach((e) => orgs.add(e.orgName));
    return Array.from(orgs).sort();
  }, [events]);

  // Main filter engine
  const filteredEvents = useMemo(() => {
    return events.filter((evt) => {
      // 1. Search Query
      if (filters.searchQuery.trim()) {
        const q = filters.searchQuery.toLowerCase().trim();
        const matchTitle = evt.title.toLowerCase().includes(q);
        const matchDesc = evt.description.toLowerCase().includes(q);
        const matchVenue = evt.venueName.toLowerCase().includes(q);
        const matchOrg = evt.orgName.toLowerCase().includes(q);
        const matchNeighborhood = evt.neighborhood.toLowerCase().includes(q);
        const matchSubway = evt.nearestSubway.toLowerCase().includes(q);
        if (!matchTitle && !matchDesc && !matchVenue && !matchOrg && !matchNeighborhood && !matchSubway) {
          return false;
        }
      }

      // 3. Activity Type
      if (
        filters.activityTypes.length > 0 &&
        !filters.activityTypes.includes(evt.activityType)
      ) {
        return false;
      }

      // 4. Location Type
      if (
        filters.locationTypes.length > 0 &&
        !filters.locationTypes.includes(evt.locationType)
      ) {
        return false;
      }

      // 5. Recurrence
      if (filters.recurrence !== 'All' && evt.recurrence !== filters.recurrence) {
        return false;
      }

      // 6. Registration Type
      if (
        filters.registrationTypes.length > 0 &&
        !filters.registrationTypes.includes(evt.registrationType)
      ) {
        return false;
      }

      // 7. Organization Name
      if (filters.selectedOrg && evt.orgName !== filters.selectedOrg) {
        return false;
      }

      // 8. Transit Travel Time in 1 Direction from Designated Location
      if (filters.maxTransitMinutes > 0) {
        const tr = getTransitForEvent(evt, filters.transitHubId);
        if (tr.durationMinutes > filters.maxTransitMinutes) {
          return false;
        }
      }

      // 9. Day of Week Filter (Default: all days)
      if (filters.daysOfWeek && filters.daysOfWeek.length > 0 && filters.daysOfWeek.length < 7) {
        const eventDays = getEventDaysOfWeek(evt);
        const matchesDay = eventDays.some((d) => filters.daysOfWeek.includes(d));
        if (!matchesDay) {
          return false;
        }
      }

      // 10. Activity Hours of Day Filter (Default: all hours)
      if (!filters.allHours && (filters.startHour > 0 || filters.endHour < 24)) {
        const timeRange = getEventTimeRange(evt.timeString || evt.scheduleDetails);
        if (timeRange) {
          const userStartMinutes = filters.startHour * 60;
          const userEndMinutes = filters.endHour * 60;
          const overlaps = timeRange.startMinutes < userEndMinutes && timeRange.endMinutes > userStartMinutes;
          if (!overlaps) {
            return false;
          }
        }
      }

      // 10. Nonprofit Organizations Only
      if (filters.nonprofitOnly && !evt.isNonprofit) {
        return false;
      }

      // 11. Data Source Filter
      if (filters.dataSourceFilter && filters.dataSourceFilter !== 'all') {
        if (
          filters.dataSourceFilter === 'greenthumb-opendata' ||
          filters.dataSourceFilter === 'nycparks-opendata' ||
          filters.dataSourceFilter === 'nycparks-permits-opendata'
        ) {
          if (evt.dataSourceId !== filters.dataSourceFilter) {
            return false;
          }
        }
      }

      return true;
    });
  }, [events, filters]);



  // Reconcile savedEventIds when events or liveEvents change so ghost/orphaned IDs from older sessions are pruned
  useEffect(() => {
    if (liveEvents.length === 0 && events.length === 0) return;
    const allKnownIds = new Set<string>();
    events.forEach((e) => allKnownIds.add(e.id));
    liveEvents.forEach((e) => allKnownIds.add(e.id));

    setSavedEventIds((prev) => {
      const valid = prev.filter((id) => allKnownIds.has(id));
      if (valid.length !== prev.length) {
        return valid;
      }
      return prev;
    });
  }, [events, liveEvents]);

  // Find all saved events by checking both active events and raw liveEvents
  // (so bookmarked one-time activities from yesterday remain visible and removable rather than vanishing)
  const savedEventsList = useMemo(() => {
    const allEventsMap = new Map<string, NatureEvent>();
    events.forEach((e) => allEventsMap.set(e.id, e));
    liveEvents.forEach((e) => {
      if (!allEventsMap.has(e.id)) {
        allEventsMap.set(e.id, e);
      }
    });

    return savedEventIds
      .map((id) => allEventsMap.get(id))
      .filter((e): e is NatureEvent => Boolean(e));
  }, [events, liveEvents, savedEventIds]);

  const currentHub =
    TRANSIT_HUBS.find((h) => h.id === filters.transitHubId) || TRANSIT_HUBS[0];

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-stone-900 flex flex-col font-sans">
      {/* Top Bar following Top Bar Contract */}
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        savedCount={savedEventsList.length}
        onOpenSaved={() => setIsSavedModalOpen(true)}
        hasLiveData={liveEvents.length > 0}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Curatorial Editorial Hero Banner */}
        <section className="bg-stone-900 text-stone-100 rounded-xl overflow-hidden relative shadow-md">
          <div className="absolute inset-0 z-0 opacity-35 mix-blend-luminosity pointer-events-none">
            <img
              src="/src/assets/images/nyc_community_garden_1790198983903.jpg"
              alt="NYC nature canopy"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="absolute inset-0 bg-gradient-to-r from-stone-950 via-stone-900/90 to-transparent z-0" />

          <div className="relative z-10 p-6 sm:p-10 max-w-3xl space-y-4">
            <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-emerald-400 font-semibold">
              <Sprout className="w-4 h-4" />
              <span>Public Parks · Community Sanctuaries</span>
            </div>

            <p className="text-sm sm:text-base text-stone-300 leading-relaxed max-w-2xl font-sans">
              Discover and and nurture NYC though community garden workdays, native forest restoration
              and guided ecology tours. Filter by travel time on public transit,
              recurrence, registration, and host organization.
            </p>
          </div>
        </section>

        {/* Dedicated Data Sources & Provenance / Resources Pages */}
        {activeTab === 'sources' ? (
          <DataSourcesView
            sources={sourcesMeta}
            onDynamicPull={handleDynamicPull}
            onPullAllFreshData={handlePullAllFreshData}
            totalEventsCount={events.length}
            lastSyncedAt={pipelineMeta.lastSyncedAt}
            nextScheduledSyncAt={pipelineMeta.nextScheduledSyncAt}
            refreshIntervalHours={pipelineMeta.refreshIntervalHours}
          />
        ) : activeTab === 'resources' ? (
          <ResourcesView
            events={events}
            onOpenDataSourcesTab={() => setActiveTab('sources')}
          />
        ) : (
          <>
            {/* Shared Backend Pipeline Freshness Bar */}
            <DataFreshnessBar
              sources={sourcesMeta}
              onPullFreshData={handlePullAllFreshData}
              onOpenDataSourcesTab={() => setActiveTab('sources')}
              liveEventsCount={liveEvents.length}
              syncStatus={freshDataStatus}
              lastSyncedAt={pipelineMeta.lastSyncedAt}
              refreshIntervalHours={pipelineMeta.refreshIntervalHours}
            />

            {activeTab !== 'schedule' && (
              <>
                {/* 1. Public Transit Travel Time Hub Selector */}
                <section aria-labelledby="transit-hub-heading">
                  <TransitSelector
                    selectedHubId={filters.transitHubId}
                    onSelectHub={(hubId) => setFilters({ ...filters, transitHubId: hubId })}
                    maxTransitMinutes={filters.maxTransitMinutes}
                    onChangeMaxTransit={(mins) =>
                      setFilters({ ...filters, maxTransitMinutes: mins })
                    }
                  />
                </section>

                {/* 2. Comprehensive Filter Engine */}
                <section aria-labelledby="filter-heading">
                  <FilterBar
                    filters={filters}
                    onFilterChange={setFilters}
                    onResetFilters={() => setFilters(DEFAULT_FILTERS)}
                    availableOrgs={availableOrgs}
                    totalResultsCount={filteredEvents.length}
                    currentHubName={currentHub.name}
                  />
                </section>
              </>
            )}

            {/* Main Content Area based on View Mode */}
            {activeTab === 'cards' && (
              <section className="space-y-4">
                {filteredEvents.length === 0 ? (
                  <div className="bg-white border border-stone-200 rounded-lg p-12 text-center space-y-3">
                    <Trees className="w-10 h-10 text-stone-400 mx-auto" />
                    <h3 className="text-lg font-serif font-bold text-stone-800">
                      {filters.dataSourceFilter === 'greenthumb-opendata' && !isGreenThumbSeason()
                        ? 'GreenThumb Gardens are in Winter Recess'
                        : 'No green events match your active filters'}
                    </h3>
                    <p className="text-xs text-stone-500 max-w-md mx-auto">
                      {filters.dataSourceFilter === 'greenthumb-opendata' && !isGreenThumbSeason()
                        ? 'NYC Parks GreenThumb community gardens operate standard open hours exclusively between April 1 and October 31. During winter, garden water systems are shut off and gates are closed. Standard open hours will resume April 1. In the meantime, explore live events from NYC Parks.'
                        : `Try widening your transit duration (currently ${filters.maxTransitMinutes > 0 ? `≤ ${filters.maxTransitMinutes} min from ${currentHub.name}` : 'any'}), selecting "All Boroughs", or resetting search criteria.`}
                    </p>
                    <button
                      type="button"
                      onClick={() => setFilters(DEFAULT_FILTERS)}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#1B3C2C] hover:bg-[#12281D] rounded-md transition-colors shadow-xs"
                    >
                      Reset All Filters
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-end gap-3">
                      <div className="inline-flex items-center gap-1 bg-stone-100 p-1 rounded-lg border border-stone-200/80">
                        <button
                          type="button"
                          onClick={() => setAllEventsView('calendar')}
                          className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            allEventsView === 'calendar'
                              ? 'bg-stone-900 text-white shadow-xs'
                              : 'text-stone-600 hover:text-stone-900'
                          }`}
                        >
                          <Calendar className="w-3.5 h-3.5" />
                          <span>Month Calendar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setAllEventsView('grid')}
                          className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            allEventsView === 'grid'
                              ? 'bg-stone-900 text-white shadow-xs'
                              : 'text-stone-600 hover:text-stone-900'
                          }`}
                        >
                          <LayoutGrid className="w-3.5 h-3.5" />
                          <span>Cards Grid</span>
                        </button>
                      </div>
                    </div>

                    {allEventsView === 'calendar' ? (
                      <MonthCalendarView
                        events={filteredEvents}
                        transitHubId={filters.transitHubId}
                        savedEventIds={savedEventIds}
                        onToggleSave={handleToggleSave}
                        onSelectEvent={setSelectedEvent}
                      />
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {filteredEvents.map((evt) => (
                          <EventCard
                            key={evt.id}
                            event={evt}
                            transitHubId={filters.transitHubId}
                            isSaved={savedEventIds.includes(evt.id)}
                            onToggleSave={handleToggleSave}
                            onSelectEvent={setSelectedEvent}
                          />
                        ))}
                      </div>
                    )}
                  </>
                )}
              </section>
            )}

            {activeTab === 'map' && (
              <section>
                <InteractiveMap
                  events={filteredEvents}
                  transitHubId={filters.transitHubId}
                  onSelectEvent={setSelectedEvent}
                  showBoroughChips={false}
                />
              </section>
            )}

            {activeTab === 'schedule' && (
              <section>
                <ScheduleView
                  events={events}
                  transitHubId={filters.transitHubId}
                  onSelectEvent={setSelectedEvent}
                />
              </section>
            )}
          </>
        )}
      </main>

      {/* Editorial Footer */}
      <footer className="mt-16 border-t border-stone-200 bg-white py-12 text-xs text-stone-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <span className="font-serif font-bold text-base text-stone-900 block">
                Trowel & Wren NYC
              </span>
              <p className="text-xs text-stone-500 mt-0.5">
                An independent community guide for volunteering and exploring New York City nature and garden spaces.
              </p>
            </div>
          </div>
        </div>
      </footer>

      {/* Modals & Dialogs */}
      <EventModal
        event={selectedEvent}
        onClose={() => setSelectedEvent(null)}
        isSaved={selectedEvent ? savedEventIds.includes(selectedEvent.id) : false}
        onToggleSave={handleToggleSave}
      />

      <SavedEventsModal
        isOpen={isSavedModalOpen}
        onClose={() => setIsSavedModalOpen(false)}
        savedEvents={savedEventsList}
        transitHubId={filters.transitHubId}
        onRemoveSaved={handleToggleSave}
        onClearAllSaved={() => setSavedEventIds([])}
        onSelectEvent={(evt) => {
          setIsSavedModalOpen(false);
          setSelectedEvent(evt);
        }}
      />
    </div>
  );
}
