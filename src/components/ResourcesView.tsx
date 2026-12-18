/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Database,
  Building2,
  Compass,
  ExternalLink,
  Search,
  Sprout,
  MapPin,
  Globe,
  RefreshCw,
  Link2,
  Check,
} from 'lucide-react';
import { ResourceSectionTab, buildAppRouteUrl } from '../utils/appRoutes';
import { useCopyToClipboard } from '../hooks/useCopyToClipboard';

interface ResourcesViewProps {
  onOpenDataSourcesTab?: () => void;
  activeTab?: ResourceSectionTab;
  onTabChange?: (tab: ResourceSectionTab) => void;
}

interface ResourceItem {
  name: string;
  description: string;
  url: string;
  secondaryUrl?: string;
  secondaryLabel?: string;
  categoryLabel?: string;
}

interface BoroughOrgGroup {
  borough: string;
  icon: React.ReactNode;
  subtitle: string;
  organizations: {
    name: string;
    description: string;
    url: string;
  }[];
}

const NYC_OPEN_DATA_RESOURCES: ResourceItem[] = [
  {
    name: 'NYC Parks GreenThumb Garden Info (p78i-pat6)',
    description:
      'Citywide registry of over 500 active GreenThumb community gardens with street addresses, coordinates, boroughs, and seasonal open hours.',
    url: 'https://data.cityofnewyork.us/Environment/GreenThumb-Garden-Info/p78i-pat6',
    secondaryUrl: 'https://data.cityofnewyork.us/resource/p78i-pat6.json',
    secondaryLabel: 'SODA JSON Feed',
    categoryLabel: 'Live OpenData API',
  },
  {
    name: 'NYC Parks Volunteer Group Directory (cjw9-h5zw)',
    description:
      'Official volunteer group registry matching community gardens and park partners by park ID to their dedicated NYC Parks pages, external websites, descriptions, and hours.',
    url: 'https://data.cityofnewyork.us/dataset/NYC-Parks-Volunteer-Group-Directory/cjw9-h5zw',
    secondaryUrl: 'https://data.cityofnewyork.us/resource/cjw9-h5zw.json',
    secondaryLabel: 'SODA JSON Feed',
    categoryLabel: 'Live OpenData API',
  },
  {
    name: 'NYC Parks Public Events — Upcoming 14 Days (w3wp-dpdi)',
    description:
      'Real-time schedule of upcoming NYC Parks public programs, Urban Park Rangers tours, birding walks, waterfront outings, gardening events, and stewardship days. Combined with tvpp-9vvx for a 30-day lookahead.',
    url: 'https://data.cityofnewyork.us/City-Government/NYC-Parks-Public-Events-Upcoming-14-Days/w3wp-dpdi',
    secondaryUrl: 'https://data.cityofnewyork.us/resource/w3wp-dpdi.json',
    secondaryLabel: 'SODA JSON Feed',
    categoryLabel: 'Live OpenData API',
  },
  {
    name: 'NYC Permitted Event Information (tvpp-9vvx)',
    description:
      'NYC Parks permitted special events queried alongside w3wp-dpdi and filtered for nature, hikes, birding, forestry, and stewardship to extend coverage to a full 30-day lookahead.',
    url: 'https://data.cityofnewyork.us/City-Government/NYC-Permitted-Event-Information/tvpp-9vvx',
    secondaryUrl: 'https://data.cityofnewyork.us/resource/tvpp-9vvx.json',
    secondaryLabel: 'SODA JSON Feed',
    categoryLabel: 'Live OpenData API',
  },
];

const OTHER_ORGS_FEED_RESOURCES: ResourceItem[] = [
  {
    name: 'Harlem Grown VolunteerHub API Feed',
    description:
      'Live volunteer shift schedule and community farm activities pulled directly from Harlem Grown’s public VolunteerHub endpoint.',
    url: 'https://harlemgrown.volunteerhub.com/vv2/#_',
    secondaryUrl: 'https://harlemgrown.volunteerhub.com/internalapi/volunteerview/view/index',
    secondaryLabel: 'JSON Feed',
    categoryLabel: 'Live API Feed',
  },
  {
    name: 'Van Cortlandt Park Alliance Calendar API Feed',
    description:
      'Live forest restoration, trail stewardship, urban farming, and nature walk calendar pulled directly from the Van Cortlandt Park Alliance events API.',
    url: 'https://vancortlandt.org/calendar-of-events/',
    secondaryUrl: 'https://vancortlandt.org/wp-json/tribe/events/v1/events',
    secondaryLabel: 'JSON Feed',
    categoryLabel: 'Live API Feed',
  },
  {
    name: 'Lower East Side Ecology Center Calendar API Feed',
    description:
      'Live composting workshops, street tree walks, Master Composter info sessions, and environmental education programs pulled from the Lower East Side Ecology Center calendar API.',
    url: 'https://www.lesecologycenter.org/calendar/category/public-events-e-waste/',
    secondaryUrl:
      'https://www.lesecologycenter.org/wp-json/tribe/events/v1/events?categories=public-events-e-waste',
    secondaryLabel: 'JSON Feed',
    categoryLabel: 'Live API Feed',
  },
  {
    name: 'Central Park Conservancy Winter Birding Tours Feed',
    description:
      'Live upcoming winter birding tour schedule starting at Belvedere Castle, pulled directly from Central Park Conservancy event instances and Ticketure ticketing.',
    url: 'https://www.centralparknyc.org/activities/tours/winter-birding',
    secondaryUrl: 'https://www.centralparknyc.org/eventInstances.json?eventId=2172567',
    secondaryLabel: 'JSON Feed',
    categoryLabel: 'Live API Feed',
  },
  {
    name: 'NYC Bird Alliance Programs & Events API Feed',
    description:
      'Live five-borough bird outings, accessible walks, Christmas Bird Counts, nature lectures, and community science events pulled from NYC Bird Alliance.',
    url: 'https://nycbirdalliance.org/events-birding/programs-and-events',
    secondaryUrl: 'https://neon-calendar-widget.vercel.app/api/events?pageSize=200',
    secondaryLabel: 'JSON Feed',
    categoryLabel: 'Live API Feed',
  },
];

const MUNICIPAL_PORTAL_RESOURCES: ResourceItem[] = [
  {
    name: 'NYC Department of Parks & Recreation',
    description: 'Sign up for general park stewardship programs (tree pruning, shoreline cleanups, Urban Park Rangers) outside of community gardens.',
    url: 'https://www.nycgovparks.org/opportunities/volunteer',
    secondaryUrl: 'https://www.nycgovparks.org',
    secondaryLabel: 'Main Site',
    categoryLabel: 'Municipal Agency',
  },
  {
    name: 'NYC Parks GreenThumb',
    description: 'Explore the official NYC Parks GreenThumb program home for community garden grants, workshops, and gardener resources across all five boroughs.',
    url: 'https://www.nycgovparks.org/greenthumb',
    categoryLabel: 'Municipal Agency',
  },
  {
    name: 'NYC Service',
    description: 'Explore broader citywide civic and environmental volunteer opportunities across hundreds of independent NYC nonprofits and mayoral initiatives.',
    url: 'https://www.nycservice.org',
    categoryLabel: 'Municipal Agency',
  },
];

const BOROUGH_ORGANIZATION_GROUPS: BoroughOrgGroup[] = [
  {
    borough: 'City-Wide Options',
    subtitle: 'Cross-borough environmental networks and volunteer programs',
    icon: <Globe className="w-4 h-4 text-emerald-800" />,
    organizations: [
      {
        name: 'GrowNYC',
        description: 'Citywide greenmarkets, community garden building, food scrap composting, and sustainability education.',
        url: 'https://www.grownyc.org/volunteer',
      },
      {
        name: 'Trees New York',
        description: 'Citizen Pruner courses, street tree care workshops, and urban forestry stewardship across NYC.',
        url: 'https://treesny.org/citizen-pruners-stewardship/citizen-pruner-course/',
      },
      {
        name: 'Lower East Side Ecology Center — Master Composter',
        description: 'Master Composter certification, soil health training, and neighborhood composting stewardship.',
        url: 'https://www.lesecologycenter.org/education/master-composter/',
      },
      {
        name: 'Big Reuse',
        description: 'Street tree care, community composting sites, and urban forestry volunteer days across NYC.',
        url: 'https://bigreuse.org/pages/volunteer',
      },
      {
        name: 'New York Cares',
        description: 'Citywide civic volunteering spanning park cleanups, school gardens, neighborhood beautification and more.',
        url: 'https://www.newyorkcares.org/volunteers?category%5B%5D=Outdoor+Revitalization',
      },
    ],
  },
  {
    borough: 'Manhattan',
    subtitle: 'Riverfront parks, historic conservancies, composting & waterfront stewardship',
    icon: <MapPin className="w-4 h-4 text-emerald-800" />,
    organizations: [
      {
        name: 'Central Park Conservancy',
        description: 'Parkland stewardship, horticulture, seasonal garden care, and weekend volunteer projects throughout Central Park.',
        url: 'https://www.centralparknyc.org/volunteer',
      },
      {
        name: 'Hudson River Park',
        description: 'Riverfront park volunteering, estuary science, native plantings, and pier stewardship in Manhattan.',
        url: 'https://hudsonriverpark.org/volunteer/',
      },
      {
        name: 'The Battery Conservancy',
        description: 'Perennial gardens, coastal meadows, urban farm beds, and volunteer horticulture in Lower Manhattan.',
        url: 'https://thebattery.org/volunteer/',
      },
      {
        name: 'Trust for Governors Island',
        description: 'Island-wide horticulture, urban agriculture, coastal ecology, and volunteer stewardship.',
        url: 'https://www.govisland.com/volunteer',
      },
      {
        name: "Randall's Island Park Alliance",
        description: 'Wetland and shoreline restoration, urban farm volunteering, nature walks, and community events on Randall’s Island.',
        url: 'https://randallsisland.org/events',
      },
    ],
  },
  {
    borough: 'Bronx',
    subtitle: 'Botanical collections, community garden outreach & horticulture volunteering',
    icon: <MapPin className="w-4 h-4 text-emerald-800" />,
    organizations: [
      {
        name: 'New York Botanical Garden',
        description: 'Botanical collections, horticulture volunteering, native forest programs, and seasonal classes in the Bronx.',
        url: 'https://www.nybg.org/about/work-with-us/volunteer/',
      },
      {
        name: 'NYBG Bronx Green-Up',
        description: 'Community garden workshops, urban agriculture technical assistance, and neighborhood compost outreach across the Bronx.',
        url: 'https://www.nybg.org/gardens/bronx-green-up/events/',
      },
      {
        name: 'Wave Hill',
        description: 'Public garden and cultural center offering public horticulture volunteering and landscape stewardship in the Bronx.',
        url: 'https://www.wavehill.org/volunteer-at-wave-hill',
      },
    ],
  },
  {
    borough: 'Brooklyn',
    subtitle: 'Parkland stewardship, botanical gardens & waterfront resiliency',
    icon: <MapPin className="w-4 h-4 text-emerald-800" />,
    organizations: [
      {
        name: 'Brooklyn Botanic Garden',
        description: 'World-renowned botanic garden offering volunteer horticulture, visitor engagement, and seasonal garden stewardship in Brooklyn.',
        url: 'https://www.bbg.org/support/volunteer',
      },
      {
        name: 'Prospect Park Alliance',
        description: 'Woodland restoration, landscape care, park cleanups, and volunteer corps opportunities in Brooklyn’s Prospect Park.',
        url: 'https://www.prospectpark.org/get-involved/volunteer/',
      },
      {
        name: 'PortSide NewYork',
        description: 'Red Hook maritime heritage, waterfront resiliency, and community harbor stewardship in Brooklyn.',
        url: 'https://portsidenewyork.org/volunteer',
      },
    ],
  },
  {
    borough: 'Queens',
    subtitle: 'Botanical collections, urban composting & horticulture volunteering',
    icon: <MapPin className="w-4 h-4 text-emerald-800" />,
    organizations: [
      {
        name: 'Queens Botanical Garden',
        description: 'Botanical gardens, urban composting, sustainable landscapes, and seasonal horticulture volunteering in Flushing, Queens.',
        url: 'https://queensbotanical.org/volunteer/',
      },
    ],
  },
  {
    borough: 'Staten Island',
    subtitle: 'Historic campus, botanical gardens, wetlands & horticulture stewardship',
    icon: <MapPin className="w-4 h-4 text-emerald-800" />,
    organizations: [
      {
        name: 'Snug Harbor Cultural Center & Botanical Garden',
        description: 'Historic 83-acre campus featuring botanical gardens, wetland trails, urban farm, and horticulture volunteering on Staten Island.',
        url: 'https://snug-harbor.org/support/volunteer/',
      },
    ],
  },
];

export const ResourcesView: React.FC<ResourcesViewProps> = ({
  onOpenDataSourcesTab,
  activeTab: controlledActiveTab,
  onTabChange,
}) => {
  const [internalActiveTab, setInternalActiveTab] = useState<ResourceSectionTab>('portals');
  const activeTab = controlledActiveTab ?? internalActiveTab;
  const setActiveTab = (tab: ResourceSectionTab) => {
    if (onTabChange) {
      onTabChange(tab);
    } else {
      setInternalActiveTab(tab);
    }
  };
  const [searchQuery, setSearchQuery] = useState('');
  const { copied: copiedTabLink, copy: copyTabUrl } = useCopyToClipboard(activeTab, 2000);

  const handleCopyTabLink = async () => {
    const shareUrl = buildAppRouteUrl(window.location.href, {
      activeTab: 'resources',
      allEventsView: 'calendar',
      weekendSubTab: 'map',
      resourceTab: activeTab,
    });
    await copyTabUrl(shareUrl);
  };

  const filterList = (items: ResourceItem[]) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.categoryLabel || '').toLowerCase().includes(q) ||
        item.url.toLowerCase().includes(q)
    );
  };

  const filteredOpenData = useMemo(() => filterList(NYC_OPEN_DATA_RESOURCES), [searchQuery]);
  const filteredOtherOrgs = useMemo(() => filterList(OTHER_ORGS_FEED_RESOURCES), [searchQuery]);
  const filteredPortals = useMemo(() => filterList(MUNICIPAL_PORTAL_RESOURCES), [searchQuery]);

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return BOROUGH_ORGANIZATION_GROUPS;

    return BOROUGH_ORGANIZATION_GROUPS.map((group) => {
      const matchingOrgs = group.organizations.filter(
        (org) =>
          org.name.toLowerCase().includes(q) ||
          org.description.toLowerCase().includes(q) ||
          org.url.toLowerCase().includes(q) ||
          group.borough.toLowerCase().includes(q)
      );
      if (matchingOrgs.length === 0) return null;
      return { ...group, organizations: matchingOrgs };
    }).filter(Boolean) as BoroughOrgGroup[];
  }, [searchQuery]);

  const renderSectionCards = (items: ResourceItem[]) => {
    if (items.length === 0) {
      return (
        <div className="bg-white border border-stone-200 rounded-lg p-10 text-center space-y-2">
          <Sprout className="w-8 h-8 text-stone-400 mx-auto" />
          <p className="text-sm font-medium text-stone-800">No resources match "{searchQuery}"</p>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="text-xs text-emerald-800 font-semibold hover:underline cursor-pointer"
          >
            Reset search
          </button>
        </div>
      );
    }

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {items.map((item) => (
          <div
            key={`${item.name}-${item.url}`}
            className="bg-white border border-stone-200 rounded-lg p-4 flex flex-col justify-between gap-3 hover:border-emerald-700/50 transition-colors shadow-2xs"
          >
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-serif font-bold text-stone-900 text-base leading-snug">
                  {item.name}
                </h3>
                {item.categoryLabel && (
                  <span className="text-[10px] font-medium text-stone-600 bg-stone-100 px-2 py-0.5 rounded border border-stone-200/80 whitespace-nowrap shrink-0">
                    {item.categoryLabel}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3 text-xs flex-wrap">
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-800 hover:text-emerald-950 font-semibold inline-flex items-center gap-1 hover:underline"
                >
                  <span>Visit Portal</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
                {item.secondaryUrl && (
                  <a
                    href={item.secondaryUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-stone-600 hover:text-stone-900 font-medium inline-flex items-center gap-1 hover:underline"
                  >
                    <span>{item.secondaryLabel || 'Alternative Link'}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                )}
              </div>

              <p className="text-xs text-stone-600 leading-relaxed pt-1">{item.description}</p>
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-7 pb-12">
      {/* Page Header */}
      <div className="border-b border-stone-200 pb-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-900 tracking-tight">
              External Resources & Sources
            </h1>
            <p className="text-sm text-stone-600 max-w-2xl mt-1.5 leading-relaxed">
              Official data feeds, municipal portals, and external environmental organizations across New York City. To suggest an organization, submit a feed, update a link, or request removal, email{' '}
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

        {/* Search Input */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="text-xs text-stone-500 font-medium">
            Browse external references by selecting folder tabs below:
          </div>

          <div className="relative sm:w-64">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search resources..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-stone-300 rounded-md text-stone-800 placeholder:text-stone-400 focus:outline-hidden focus:ring-2 focus:ring-emerald-800"
            />
          </div>
        </div>
      </div>

      {/* Folder Tabs Navigation */}
      <div className="flex flex-wrap items-end gap-2 border-b border-stone-200 pt-2">
        <button
          type="button"
          onClick={() => setActiveTab('portals')}
          className={`px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-t-lg transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer border-t border-x ${
            activeTab === 'portals'
              ? 'bg-white text-stone-900 border-stone-300 shadow-2xs font-bold relative -mb-px pb-3'
              : 'bg-stone-100 text-stone-600 border-stone-200 hover:bg-stone-200/70 hover:text-stone-900'
          }`}
        >
          <Compass className="w-4 h-4 text-emerald-800" />
          <span>City Portals</span>
          <span className="text-[10px] font-mono bg-stone-200 text-stone-700 px-1.5 py-0.5 rounded-full ml-1">
            {filteredPortals.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('organizations')}
          className={`px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-t-lg transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer border-t border-x ${
            activeTab === 'organizations'
              ? 'bg-white text-stone-900 border-stone-300 shadow-2xs font-bold relative -mb-px pb-3'
              : 'bg-stone-100 text-stone-600 border-stone-200 hover:bg-stone-200/70 hover:text-stone-900'
          }`}
        >
          <Building2 className="w-4 h-4 text-emerald-800" />
          <span>Other Organizations</span>
          <span className="text-[10px] font-mono bg-stone-200 text-stone-700 px-1.5 py-0.5 rounded-full ml-1">
            {filteredGroups.reduce((acc, g) => acc + g.organizations.length, 0)}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('feeds')}
          className={`px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-t-lg transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer border-t border-x ${
            activeTab === 'feeds'
              ? 'bg-white text-stone-900 border-stone-300 shadow-2xs font-bold relative -mb-px pb-3'
              : 'bg-stone-100 text-stone-600 border-stone-200 hover:bg-stone-200/70 hover:text-stone-900'
          }`}
        >
          <Database className="w-4 h-4 text-emerald-800" />
          <span>Data Feeds & Municipal APIs</span>
          <span className="text-[10px] font-mono bg-stone-200 text-stone-700 px-1.5 py-0.5 rounded-full ml-1">
            {filteredOpenData.length + filteredOtherOrgs.length}
          </span>
        </button>

        <button
          type="button"
          onClick={handleCopyTabLink}
          className={`ml-auto mb-1.5 inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            copiedTabLink
              ? 'bg-emerald-700 border-emerald-700 text-white'
              : 'bg-white border-stone-200 text-stone-600 hover:text-stone-900 hover:bg-stone-50'
          }`}
          title="Copy direct link to this Resources tab"
          aria-label={copiedTabLink ? 'Direct tab link copied' : 'Copy direct link to this tab'}
        >
          {copiedTabLink ? (
            <>
              <Check className="w-3.5 h-3.5" />
              <span>Copied link!</span>
            </>
          ) : (
            <>
              <Link2 className="w-3.5 h-3.5 text-emerald-800" />
              <span>Copy link</span>
            </>
          )}
        </button>
      </div>

      {/* Active Tab Content Area */}
      <div className="pt-2">
        {activeTab === 'portals' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs text-stone-500">
              <span>Official city directories & volunteer hubs</span>
            </div>
            {renderSectionCards(filteredPortals)}
          </div>
        )}

        {activeTab === 'organizations' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between text-xs text-stone-500">
              <span>There are a lot more opportunities that we couldn't fit on our calendar! Here is a curated list of park conservancies & environmental organizations grouped by borough.</span>
            </div>

            {/* Borough Anchor Jump Bar */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
              <span className="text-stone-400 font-medium whitespace-nowrap">Jump to borough:</span>
              {BOROUGH_ORGANIZATION_GROUPS.map((group) => {
                const slug = group.borough.toLowerCase().replace(/[^a-z]/g, '-');
                return (
                  <a
                    key={group.borough}
                    href={`#org-${slug}`}
                    onClick={(e) => {
                      e.preventDefault();
                      document
                        .getElementById(`org-${slug}`)
                        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    className="px-2.5 py-1 bg-white hover:bg-stone-100 text-stone-700 font-medium rounded border border-stone-200 whitespace-nowrap shadow-2xs transition-colors"
                  >
                    {group.borough}
                  </a>
                );
              })}
            </div>

            {filteredGroups.length === 0 ? (
              <div className="bg-white border border-stone-200 rounded-lg p-10 text-center space-y-2">
                <Sprout className="w-8 h-8 text-stone-400 mx-auto" />
                <p className="text-sm font-medium text-stone-800">No organizations match "{searchQuery}"</p>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-xs text-emerald-800 font-semibold hover:underline cursor-pointer"
                >
                  Reset search
                </button>
              </div>
            ) : (
              filteredGroups.map((group) => {
                const slug = group.borough.toLowerCase().replace(/[^a-z]/g, '-');
                return (
                  <div
                    key={group.borough}
                    id={`org-${slug}`}
                    className="bg-white border border-stone-200 rounded-lg p-5 space-y-3.5 shadow-2xs scroll-mt-36 md:scroll-mt-28"
                  >
                    <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                      <div className="flex items-center gap-2.5">
                        <div className="p-1.5 bg-emerald-50 rounded-md">{group.icon}</div>
                        <div>
                          <h3 className="text-sm font-serif font-bold text-stone-900">{group.borough}</h3>
                          <p className="text-xs text-stone-500">{group.subtitle}</p>
                        </div>
                      </div>
                      <span className="text-xs font-mono font-medium bg-stone-100 text-stone-600 px-2.5 py-1 rounded-full">
                        {group.organizations.length} {group.organizations.length === 1 ? 'org' : 'orgs'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {group.organizations.map((org) => (
                        <div
                          key={`${org.name}-${org.url}`}
                          className="bg-stone-50/70 border border-stone-200/80 hover:border-emerald-700/40 rounded-md p-3.5 flex flex-col justify-between gap-2 transition-colors"
                        >
                          <div className="space-y-2">
                            <h4 className="font-serif font-bold text-stone-900 text-sm leading-snug">
                              {org.name}
                            </h4>
                            <div className="text-xs">
                              <a
                                href={org.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-emerald-800 hover:text-emerald-950 font-semibold inline-flex items-center gap-1 hover:underline"
                              >
                                <span>Visit Portal</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            </div>
                            <p className="text-xs text-stone-600 leading-relaxed pt-1">{org.description}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {activeTab === 'feeds' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between text-xs text-stone-500 flex-wrap gap-3">
              <span>Data sources that were used to populate this app</span>
              {onOpenDataSourcesTab && (
                <button
                  type="button"
                  onClick={onOpenDataSourcesTab}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-white hover:bg-emerald-50 border border-emerald-300 rounded-md shadow-2xs transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Manage Live Sync & Cache</span>
                </button>
              )}
            </div>

            {/* Section Anchor Jump Bar */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
              <span className="text-stone-400 font-medium whitespace-nowrap">Jump to section:</span>
              {[
                { id: 'feeds-other-orgs', label: 'Data from Other Orgs' },
                { id: 'feeds-nyc-open-data', label: 'NYC Open Data' },
              ].map((sec) => (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    document
                      .getElementById(sec.id)
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="px-2.5 py-1 bg-white hover:bg-stone-100 text-stone-700 font-medium rounded border border-stone-200 whitespace-nowrap shadow-2xs transition-colors"
                >
                  {sec.label}
                </a>
              ))}
            </div>

            <div id="feeds-other-orgs" className="space-y-4 scroll-mt-36 md:scroll-mt-28">
              <h3 className="font-serif font-bold text-stone-900 text-sm border-b border-stone-200 pb-2">
                Data from Other Orgs
              </h3>
              {renderSectionCards(filteredOtherOrgs)}
            </div>

            <div id="feeds-nyc-open-data" className="space-y-4 pt-2 scroll-mt-36 md:scroll-mt-28">
              <h3 className="font-serif font-bold text-stone-900 text-sm border-b border-stone-200 pb-2">
                NYC Open Data
              </h3>
              <p className="text-xs text-stone-600 leading-relaxed">
                Live API feeds and datasets are from the official NYC Open Data portal (<a href="https://www.nyc.gov/opendata" target="_blank" rel="noopener noreferrer" className="text-emerald-800 font-semibold hover:underline">www.nyc.gov/opendata</a>).
              </p>
              {renderSectionCards(filteredOpenData)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
