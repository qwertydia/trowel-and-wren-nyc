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
  ActivityType,
  FilterState,
  NatureEvent,
} from './types/natureEvents';
import { TRANSIT_HUBS } from './data/transitHubs';
import { Header } from './components/Header';
import { FilterBar } from './components/FilterBar';
import { EventCard } from './components/EventCard';
import { EventModal } from './components/EventModal';
import { InteractiveMap } from './components/InteractiveMap';
import { MonthCalendarView } from './components/MonthCalendarView';
import { ScheduleView } from './components/ScheduleView';
import { SavedEventsModal } from './components/SavedEventsModal';
import { DataSourcesView } from './components/DataSourcesView';
import { ResourcesView } from './components/ResourcesView';
import { IntroModal } from './components/IntroModal';
import { useFilteredEvents } from './hooks/useFilteredEvents';
import {
  formatLocalISODate,
  resolveEventNextDate,
  isGreenThumbSeason,
  isDatedSessionSchedule,
} from './utils/eventTimeFilters';
import {
  INITIAL_DATA_SOURCES,
  fetchSharedEventsCache,
  refreshSharedEventsCache,
} from './services/dataSourceManager';
import { DataSourceMetadata } from './types/dataSources';
import {
  buildEventShareUrl,
  buildUrlWithoutSharedEvent,
  parseSharedEventId,
  resolveSharedEvent,
} from './utils/eventLinks';
import {
  AppRouteState,
  ByDateSubView,
  DEFAULT_APP_ROUTE,
  MainPageTab,
  ResourceSectionTab,
  WeekendSubView,
  buildAppRouteUrl,
  parseAppRoute,
} from './utils/appRoutes';
import {
  DEFAULT_FILTERS,
  VALID_ACTIVITY_TYPES,
  buildUrlWithFilters,
  isValidDataSourceFilter,
  parseFiltersFromSearch,
} from './utils/filterUrlParams';
import { trackEvent } from './utils/analytics';

const STORAGE_FILTERS_KEY = 'wildnyc_filters_v1';
const STORAGE_INTRO_SEEN_KEY = 'trowel_wren_seen_intro_v1';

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

    const dataSourceFilter =
      typeof parsed.dataSourceFilter === 'string' && isValidDataSourceFilter(parsed.dataSourceFilter)
        ? parsed.dataSourceFilter
        : DEFAULT_FILTERS.dataSourceFilter;

    return {
      ...DEFAULT_FILTERS,
      ...parsed,
      searchQuery: typeof parsed.searchQuery === 'string' ? parsed.searchQuery : '',
      selectedOrg: typeof parsed.selectedOrg === 'string' ? parsed.selectedOrg : '',
      activityTypes: Array.isArray(parsed.activityTypes)
        ? Array.from(
            new Set(
              parsed.activityTypes.filter(
                (act: unknown): act is ActivityType =>
                  typeof act === 'string' && VALID_ACTIVITY_TYPES.has(act as ActivityType)
              )
            )
          )
        : [],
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
      kidFilter:
        parsed.kidFilter === 'default' ||
        parsed.kidFilter === 'best_for_kids' ||
        parsed.kidFilter === 'exclude_kids'
          ? parsed.kidFilter
          : DEFAULT_FILTERS.kidFilter,
      virtualFilter:
        parsed.virtualFilter === 'all' ||
        parsed.virtualFilter === 'virtual_only' ||
        parsed.virtualFilter === 'in_person_only'
          ? parsed.virtualFilter
          : DEFAULT_FILTERS.virtualFilter,
      durationFilter:
        parsed.durationFilter === 'all' ||
        parsed.durationFilter === 'micro' ||
        parsed.durationFilter === 'medium' ||
        parsed.durationFilter === 'half_day'
          ? parsed.durationFilter
          : DEFAULT_FILTERS.durationFilter,
      volunteerFilter:
        parsed.volunteerFilter === 'all' ||
        parsed.volunteerFilter === 'volunteer_only' ||
        parsed.volunteerFilter === 'non_volunteer_only'
          ? parsed.volunteerFilter
          : DEFAULT_FILTERS.volunteerFilter,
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

  const [{ initialFilters, hasUrlFilters }] = useState(() => {
    try {
      const parsed = parseFiltersFromSearch(window.location.search);
      if (parsed.hasExplicitFilters) {
        return { initialFilters: parsed.filters, hasUrlFilters: true };
      }
    } catch {
      // ignore URL parse errors
    }
    return { initialFilters: loadSavedFilters(), hasUrlFilters: false };
  });
  const [filters, setFilters] = useState<FilterState>(initialFilters);
  const [initialRoute] = useState<AppRouteState>(() => {
    try {
      return parseAppRoute(window.location.search);
    } catch {
      return DEFAULT_APP_ROUTE;
    }
  });
  const [activeTab, setActiveTab] = useState<MainPageTab>(initialRoute.activeTab);
  const [allEventsView, setAllEventsView] = useState<ByDateSubView>(initialRoute.allEventsView);
  const [weekendSubTab, setWeekendSubTab] = useState<WeekendSubView>(initialRoute.weekendSubTab);
  const [resourceTab, setResourceTab] = useState<ResourceSectionTab>(initialRoute.resourceTab);
  const [selectedEvent, setSelectedEvent] = useState<NatureEvent | null>(null);
  const [hasLoadedCache, setHasLoadedCache] = useState(false);
  const [pendingSharedEventId, setPendingSharedEventId] = useState<string | null>(() => {
    try {
      return parseSharedEventId(window.location.search);
    } catch {
      return null;
    }
  });
  const [sharedEventNotice, setSharedEventNotice] = useState<string | null>(null);
  const [savedEventIds, setSavedEventIds] = useState<string[]>(() => {
    const stored = localStorage.getItem('wildnyc_saved_ids');
    return stored ? JSON.parse(stored) : [];
  });
  const [isSavedModalOpen, setIsSavedModalOpen] = useState(false);
  const [isIntroOpen, setIsIntroOpen] = useState<boolean>(() => {
    try {
      if (
        parseSharedEventId(window.location.search) ||
        initialRoute.hasExplicitRoute ||
        hasUrlFilters
      ) {
        return false;
      }
      return localStorage.getItem(STORAGE_INTRO_SEEN_KEY) !== 'true';
    } catch {
      return true;
    }
  });

  const handleCloseIntro = (rememberChoice: boolean) => {
    setIsIntroOpen(false);
    try {
      if (rememberChoice) {
        localStorage.setItem(STORAGE_INTRO_SEEN_KEY, 'true');
      } else {
        localStorage.removeItem(STORAGE_INTRO_SEEN_KEY);
      }
    } catch {
      // ignore storage errors
    }
  };

  // Load shared events & source metadata from the backend file cache on mount
  useEffect(() => {
    let cancelled = false;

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
        setHasLoadedCache(true);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Failed to load shared events cache:', err);
        setHasLoadedCache(true);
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
    const payload = await refreshSharedEventsCache({ batchSize: 500 });
    setSourcesMeta(payload.sources);
    setLiveEvents(payload.events);
    setPipelineMeta({
      lastSyncedAt: payload.lastSyncedAt,
      nextScheduledSyncAt: payload.nextScheduledSyncAt,
      refreshIntervalHours: payload.refreshIntervalHours,
    });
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

    try {
      const nextUrl = buildUrlWithFilters(window.location.href, filters);
      if (nextUrl !== window.location.href) {
        window.history.replaceState(null, '', nextUrl);
      }
    } catch {
      // Ignore history errors
    }
  }, [filters]);

  const handleToggleSave = (id: string) => {
    const isCurrentlySaved = savedEventIds.includes(id);
    const matched =
      events.find((e) => e.id === id) || liveEvents.find((e) => e.id === id);

    setSavedEventIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );

    trackEvent(isCurrentlySaved ? 'event_unsaved' : 'event_saved', {
      event_id: id,
      event_title: matched?.title,
      category: matched?.activityType,
      borough: matched ? (matched.isVirtual ? 'Virtual' : matched.borough) : undefined,
      source_name: matched
        ? matched.dataSourceName || matched.dataSourceId || matched.orgName
        : undefined,
    });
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
      if (
        (item.recurrence === 'One-time' || isDatedSessionSchedule(item.scheduleDetails)) &&
        item.nextDate &&
        item.nextDate < todayStr
      ) {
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

  // Main filter engine (via custom hook)
  const filteredEvents = useFilteredEvents(events, filters);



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

  const navigateRoute = (
    next: Partial<
      Pick<AppRouteState, 'activeTab' | 'allEventsView' | 'weekendSubTab' | 'resourceTab'>
    >
  ) => {
    const nextState = {
      activeTab: next.activeTab ?? activeTab,
      allEventsView: next.allEventsView ?? allEventsView,
      weekendSubTab: next.weekendSubTab ?? weekendSubTab,
      resourceTab: next.resourceTab ?? resourceTab,
    };
    const hasChanged =
      nextState.activeTab !== activeTab ||
      nextState.allEventsView !== allEventsView ||
      nextState.weekendSubTab !== weekendSubTab ||
      nextState.resourceTab !== resourceTab;

    setActiveTab(nextState.activeTab);
    setAllEventsView(nextState.allEventsView);
    setWeekendSubTab(nextState.weekendSubTab);
    setResourceTab(nextState.resourceTab);

    if (hasChanged) {
      const subView =
        nextState.activeTab === 'cards'
          ? nextState.allEventsView
          : nextState.activeTab === 'schedule'
            ? nextState.weekendSubTab
            : nextState.activeTab === 'resources'
              ? nextState.resourceTab
              : undefined;

      trackEvent('view_switched', {
        view: nextState.activeTab,
        sub_view: subView,
      });
    }

    try {
      const nextUrl = buildAppRouteUrl(window.location.href, nextState);
      if (nextUrl !== window.location.href) {
        window.history.pushState(null, '', nextUrl);
      }
    } catch {
      // ignore history errors
    }
  };

  const handleSelectEvent = (evt: NatureEvent) => {
    setSharedEventNotice(null);
    setSelectedEvent(evt);
    trackEvent('event_opened', {
      event_id: evt.id,
      event_title: evt.title,
      category: evt.activityType,
      borough: evt.isVirtual ? 'Virtual' : evt.borough,
      source_name: evt.dataSourceName || evt.dataSourceId || evt.orgName,
    });
    try {
      const nextUrl = buildEventShareUrl(evt.id, window.location.href);
      window.history.replaceState(null, '', nextUrl);
    } catch {
      // ignore history errors
    }
  };

  const handleCloseEventModal = () => {
    setSelectedEvent(null);
    try {
      const cleanUrl = buildUrlWithoutSharedEvent(window.location.href);
      window.history.replaceState(null, '', cleanUrl);
    } catch {
      // ignore history errors
    }
  };

  // Resolve a shared ?event=<id> deep link once cached events finish loading
  useEffect(() => {
    if (!hasLoadedCache || !pendingSharedEventId) return;

    const matched = resolveSharedEvent(events, liveEvents, pendingSharedEventId);
    if (matched) {
      setSelectedEvent(matched);
      setSharedEventNotice(null);
    } else if (liveEvents.length > 0) {
      setSharedEventNotice(
        'That shared event is no longer on the upcoming schedule. Browse active NYC events below.'
      );
      try {
        window.history.replaceState(null, '', buildUrlWithoutSharedEvent(window.location.href));
      } catch {
        // ignore history errors
      }
    }
    setPendingSharedEventId(null);
  }, [hasLoadedCache, pendingSharedEventId, events, liveEvents]);

  // Keep active page, sub-tab, filters, and event modal in sync with browser back/forward history changes
  useEffect(() => {
    const handlePopState = () => {
      const parsedRoute = parseAppRoute(window.location.search);
      setActiveTab(parsedRoute.activeTab);
      setAllEventsView(parsedRoute.allEventsView);
      setWeekendSubTab(parsedRoute.weekendSubTab);
      setResourceTab(parsedRoute.resourceTab);

      const parsedFilters = parseFiltersFromSearch(window.location.search);
      setFilters(parsedFilters.filters);

      const urlEventId = parseSharedEventId(window.location.search);
      if (!urlEventId) {
        setSelectedEvent(null);
        return;
      }
      const matched = resolveSharedEvent(events, liveEvents, urlEventId);
      if (matched) {
        setSelectedEvent(matched);
      } else {
        setPendingSharedEventId(urlEventId);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [events, liveEvents]);

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-stone-900 flex flex-col font-sans">
      {/* Top Bar following Top Bar Contract */}
      <Header
        activeTab={activeTab}
        setActiveTab={(tab) => navigateRoute({ activeTab: tab })}
        savedCount={savedEventsList.length}
        onOpenSaved={() => setIsSavedModalOpen(true)}
        onOpenGuide={() => setIsIntroOpen(true)}
        hasLiveData={liveEvents.length > 0}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {sharedEventNotice && (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-lg px-4 py-3 text-xs flex items-center justify-between gap-3">
            <span>{sharedEventNotice}</span>
            <button
              type="button"
              onClick={() => setSharedEventNotice(null)}
              className="font-semibold text-amber-900 hover:underline shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}


        {/* Dedicated Data Sources & Provenance / Resources Pages */}
        {activeTab === 'sources' ? (
          <DataSourcesView
            sources={sourcesMeta}
            onDynamicPull={handleDynamicPull}
            onPullAllFreshData={handlePullAllFreshData}
            lastSyncedAt={pipelineMeta.lastSyncedAt}
            nextScheduledSyncAt={pipelineMeta.nextScheduledSyncAt}
            refreshIntervalHours={pipelineMeta.refreshIntervalHours}
          />
        ) : activeTab === 'resources' ? (
          <ResourcesView
            activeTab={resourceTab}
            onTabChange={(tab) => navigateRoute({ activeTab: 'resources', resourceTab: tab })}
            onOpenDataSourcesTab={() => navigateRoute({ activeTab: 'sources' })}
          />
        ) : (
          <>
            {activeTab !== 'schedule' && (
              <>
                {/* Comprehensive Filter Engine */}
                <section aria-labelledby="filter-heading">
                  <FilterBar
                    filters={filters}
                    onFilterChange={setFilters}
                    onResetFilters={() => setFilters(DEFAULT_FILTERS)}
                    availableOrgs={availableOrgs}
                    totalResultsCount={filteredEvents.length}
                    currentHubName={currentHub.name}
                    events={events}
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
                        : `Try resetting your audience or activity filters, widening your transit duration (currently ${filters.maxTransitMinutes > 0 ? `≤ ${filters.maxTransitMinutes} min from ${currentHub.name}` : 'any'}), or clearing search criteria.`}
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
                          onClick={() => navigateRoute({ activeTab: 'cards', allEventsView: 'calendar' })}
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
                          onClick={() => navigateRoute({ activeTab: 'cards', allEventsView: 'grid' })}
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
                        onSelectEvent={handleSelectEvent}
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
                            onSelectEvent={handleSelectEvent}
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
                  onSelectEvent={handleSelectEvent}
                  showBoroughChips={false}
                />
              </section>
            )}

            {activeTab === 'schedule' && (
              <section>
                <ScheduleView
                  events={events}
                  transitHubId={filters.transitHubId}
                  onSelectEvent={handleSelectEvent}
                  activeView={weekendSubTab}
                  onViewChange={(view) => navigateRoute({ activeTab: 'schedule', weekendSubTab: view })}
                />
              </section>
            )}
          </>
        )}
      </main>

      {/* Editorial Footer */}
      <footer className="mt-16 border-t border-stone-200 bg-white py-10 text-xs text-stone-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <span className="font-serif font-bold text-base text-stone-900 block">
                Trowel & Wren NYC
              </span>
              <p className="text-xs text-stone-500 mt-0.5">
                An independent community guide for volunteering and exploring New York City nature and garden spaces.
              </p>
            </div>
            <div className="text-xs text-stone-600 shrink-0">
              <span>Contact / Corrections: </span>
              <a
                href="mailto:trowel.and.wren.nyc@gmail.com"
                className="font-medium text-emerald-800 hover:text-emerald-950 hover:underline"
              >
                trowel.and.wren.nyc@gmail.com
              </a>
            </div>
          </div>

          <div className="border-t border-stone-100 pt-4 text-[11px] text-stone-500 leading-relaxed space-y-1.5">
            <p>
              <strong className="text-stone-700 font-semibold">Disclaimer:</strong> Trowel &amp; Wren NYC is an independent community directory and is not affiliated with, sponsored by, or endorsed by NYC Parks or any listed organization. Event schedules, ticket availability, fees, age suitability, and transit estimates are aggregated from public external feeds and provided &ldquo;as-is&rdquo; for informational purposes only without warranty of accuracy or completeness.
            </p>
            <p>
              Schedules and capacities may change between syncs. Always confirm times, registration rules, waivers, accessibility, and weather cancellations directly on the host organization&rsquo;s official website before attending. Participation in any listed activity and related travel are solely at your own risk.
            </p>
            <p>
              All event descriptions, organization names, and marks belong to their respective owners. Listed organizations may request updates or prompt removal at any time by emailing{' '}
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
      </footer>

      {/* Modals & Dialogs */}
      <EventModal
        event={selectedEvent}
        onClose={handleCloseEventModal}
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
          handleSelectEvent(evt);
        }}
      />

      <IntroModal
        isOpen={isIntroOpen}
        onClose={handleCloseIntro}
      />
    </div>
  );
}
