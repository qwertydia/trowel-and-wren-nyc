/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type MainPageTab = 'cards' | 'map' | 'schedule' | 'sources' | 'resources';
export type ByDateSubView = 'calendar' | 'grid';
export type WeekendSubView = 'map' | 'list';
export type ResourceSectionTab = 'portals' | 'organizations' | 'feeds';

export interface AppRouteState {
  activeTab: MainPageTab;
  allEventsView: ByDateSubView;
  weekendSubTab: WeekendSubView;
  resourceTab: ResourceSectionTab;
  hasExplicitRoute: boolean;
}

export const DEFAULT_APP_ROUTE: AppRouteState = {
  activeTab: 'cards',
  allEventsView: 'calendar',
  weekendSubTab: 'map',
  resourceTab: 'portals',
  hasExplicitRoute: false,
};

function normalizeResourceTab(rawTab: string | null): ResourceSectionTab | null {
  switch ((rawTab || '').trim().toLowerCase()) {
    case 'portals':
    case 'city-portals':
      return 'portals';
    case 'organizations':
    case 'other-organizations':
    case 'other-orgs':
    case 'orgs':
      return 'organizations';
    case 'feeds':
    case 'data-feeds':
    case 'apis':
      return 'feeds';
    default:
      return null;
  }
}

/**
 * Parses ?page=...&tab=... URL query parameters into app page & sub-tab state.
 */
export function parseAppRoute(search: string): AppRouteState {
  const params = new URLSearchParams(search);
  const rawPage = params.get('page')?.trim().toLowerCase() || '';
  const rawTab = params.get('tab')?.trim().toLowerCase() || '';

  let activeTab: MainPageTab = 'cards';
  let allEventsView: ByDateSubView = 'calendar';
  let weekendSubTab: WeekendSubView = 'map';
  let resourceTab: ResourceSectionTab = 'portals';
  let hasExplicitRoute = false;

  if (rawPage) {
    if (
      rawPage === 'by-date' ||
      rawPage === 'cards' ||
      rawPage === 'calendar' ||
      rawPage === 'grid'
    ) {
      activeTab = 'cards';
      hasExplicitRoute = true;
      if (rawPage === 'grid' || rawTab === 'grid' || rawTab === 'cards') {
        allEventsView = 'grid';
      }
    } else if (rawPage === 'map' || rawPage === 'by-map') {
      activeTab = 'map';
      hasExplicitRoute = true;
    } else if (
      rawPage === 'weekend' ||
      rawPage === 'this-weekend' ||
      rawPage === 'schedule'
    ) {
      activeTab = 'schedule';
      hasExplicitRoute = true;
      if (rawTab === 'list') {
        weekendSubTab = 'list';
      }
    } else if (rawPage === 'resources') {
      activeTab = 'resources';
      hasExplicitRoute = true;
      resourceTab = normalizeResourceTab(rawTab) || 'portals';
    } else if (rawPage === 'sources' || rawPage === 'data-sources') {
      activeTab = 'sources';
      hasExplicitRoute = true;
    }
  } else if (rawTab) {
    const inferredResourceTab = normalizeResourceTab(rawTab);
    if (inferredResourceTab) {
      activeTab = 'resources';
      resourceTab = inferredResourceTab;
      hasExplicitRoute = true;
    } else if (rawTab === 'grid' || rawTab === 'cards' || rawTab === 'calendar') {
      activeTab = 'cards';
      allEventsView = rawTab === 'calendar' ? 'calendar' : 'grid';
      hasExplicitRoute = true;
    } else if (rawTab === 'list') {
      activeTab = 'schedule';
      weekendSubTab = 'list';
      hasExplicitRoute = true;
    }
  }

  return {
    activeTab,
    allEventsView,
    weekendSubTab,
    resourceTab,
    hasExplicitRoute,
  };
}

/**
 * Builds a clean shareable URL reflecting the active page and sub-tab,
 * preserving unrelated query parameters (such as ?event=...).
 */
export function buildAppRouteUrl(
  baseUrl: string,
  route: Pick<AppRouteState, 'activeTab' | 'allEventsView' | 'weekendSubTab' | 'resourceTab'>
): string {
  const url = new URL(baseUrl);
  url.hash = '';
  url.searchParams.delete('page');
  url.searchParams.delete('tab');

  if (route.activeTab === 'cards') {
    if (route.allEventsView === 'grid') {
      url.searchParams.set('page', 'by-date');
      url.searchParams.set('tab', 'grid');
    }
  } else if (route.activeTab === 'map') {
    url.searchParams.set('page', 'map');
  } else if (route.activeTab === 'schedule') {
    url.searchParams.set('page', 'weekend');
    if (route.weekendSubTab === 'list') {
      url.searchParams.set('tab', 'list');
    }
  } else if (route.activeTab === 'resources') {
    url.searchParams.set('page', 'resources');
    if (route.resourceTab !== 'portals') {
      url.searchParams.set('tab', route.resourceTab);
    }
  } else if (route.activeTab === 'sources') {
    url.searchParams.set('page', 'sources');
  }

  return url.toString();
}
