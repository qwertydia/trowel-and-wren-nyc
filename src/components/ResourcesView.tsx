import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Database,
  Building2,
  Map as MapIcon,
  Code2,
  ExternalLink,
  Search,
  Sprout,
} from 'lucide-react';
import { NatureEvent } from '../types/natureEvents';

interface ResourcesViewProps {
  events: NatureEvent[];
  onOpenDataSourcesTab?: () => void;
}

type ResourceCategory =
  | 'all'
  | 'opendata'
  | 'partners'
  | 'maps'
  | 'opensource';

interface ResourceItem {
  name: string;
  description: string;
  url: string;
  secondaryUrl?: string;
  secondaryLabel?: string;
  categoryLabel?: string;
}

const OPEN_DATA_RESOURCES: ResourceItem[] = [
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
  {
    name: 'NYC Open Data Portal',
    description:
      'Official public open data catalog published by the City of New York.',
    url: 'https://opendata.cityofnewyork.us',
    categoryLabel: 'Municipal Portal',
  },
  {
    name: 'NYC Parks GreenThumb Community Gardens',
    description:
      'Official NYC Parks GreenThumb directory, garden map, seasonal open-hours guidance (April 1 – October 31), and gardener resources.',
    url: 'https://www.nycgovparks.org/greenthumb/community-gardens',
    categoryLabel: 'Municipal Portal',
  },
  {
    name: 'NYC Parks Community Garden Events',
    description:
      'Official NYC Parks calendar featuring community garden workshops, volunteer workdays, and citywide GreenThumb gatherings.',
    url: 'https://www.nycgovparks.org/events/community-gardens',
    categoryLabel: 'Municipal Portal',
  },
  {
    name: 'NYC Department of Parks & Recreation',
    description:
      'Official portal for NYC public parks, stewardship volunteering, Urban Park Rangers programs, and park calendars.',
    url: 'https://www.nycgovparks.org/opportunities/volunteer',
    secondaryUrl: 'https://www.nycgovparks.org',
    secondaryLabel: 'Main Site',
    categoryLabel: 'Municipal Agency',
  },
  {
    name: 'NYC Service',
    description:
      'Mayoral initiative connecting New Yorkers with civic and environmental volunteer opportunities across partner nonprofits.',
    url: 'https://www.nycservice.org',
    categoryLabel: 'Municipal Agency',
  },
];

const CURATED_PARTNER_RESOURCES: ResourceItem[] = [
  {
    name: 'Friends of Van Cortlandt Park',
    description: 'Forest restoration, trail stewardship, urban farming, and ecology education in the Bronx.',
    url: 'https://vancortlandt.org/volunteer/',
    categoryLabel: 'Park Conservancy',
  },
  {
    name: 'Hudson River Park',
    description: 'Riverfront park volunteering, estuary science, native plantings, and pier stewardship in Manhattan.',
    url: 'https://hudsonriverpark.org/volunteer/',
    categoryLabel: 'Park Trust',
  },
  {
    name: 'New York Botanical Garden',
    description: 'Botanical collections, horticulture volunteering, native forest programs, and seasonal classes in the Bronx.',
    url: 'https://www.nybg.org/about/work-with-us/volunteer/',
    categoryLabel: 'Botanical Garden',
  },
  {
    name: 'Trees New York',
    description: 'Citizen Pruner courses, street tree care workshops, and urban forestry stewardship across NYC.',
    url: 'https://treesny.org/volunteer/',
    categoryLabel: 'Urban Forestry',
  },
  {
    name: 'Solar One / Stuyvesant Cove Park',
    description: 'East River native plant shoreline park stewardship and environmental education in Manhattan.',
    url: 'https://stuyvesantcove.org',
    categoryLabel: 'Environmental Partner',
  },
  {
    name: 'The Battery Conservancy',
    description: 'Perennial gardens, coastal meadows, urban farm beds, and volunteer horticulture in Lower Manhattan.',
    url: 'https://thebattery.org/volunteer/',
    categoryLabel: 'Park Conservancy',
  },
  {
    name: 'Trust for Governors Island',
    description: 'Island-wide horticulture, urban agriculture, coastal ecology, and volunteer stewardship.',
    url: 'https://www.govisland.com/volunteer',
    categoryLabel: 'Park Trust',
  },
  {
    name: 'GrowNYC',
    description: 'Citywide greenmarkets, community garden building, food scrap composting, and sustainability education.',
    url: 'https://www.grownyc.org/volunteer',
    categoryLabel: 'Environmental Nonprofit',
  },
  {
    name: 'New York Cares',
    description: 'Citywide civic volunteering spanning park cleanups, school gardens, and neighborhood beautification.',
    url: 'https://www.newyorkcares.org/volunteer',
    categoryLabel: 'Civic Volunteer Partner',
  },
  {
    name: 'Wildlife Conservation Society (WCS)',
    description: 'Urban wildlife conservation, Bronx Zoo & NY Aquarium education, and coastal stewardship.',
    url: 'https://www.wcs.org/volunteer',
    categoryLabel: 'Conservation Partner',
  },
  {
    name: 'Earth Day Initiative',
    description: 'Annual climate action events, sustainable city workshops, and environmental advocacy in NYC.',
    url: 'https://earthdayinitiative.org',
    categoryLabel: 'Environmental Nonprofit',
  },
  {
    name: 'Earth Celebrations',
    description: 'Ecological arts and Lower East Side community garden cultural stewardship.',
    url: 'https://earthcelebrations.com',
    categoryLabel: 'Community Arts & Gardens',
  },
  {
    name: 'PortSide NewYork',
    description: 'Red Hook maritime heritage, waterfront resiliency, and community harbor stewardship in Brooklyn.',
    url: 'https://portsidenewyork.org/volunteer',
    categoryLabel: 'Waterfront Partner',
  },
  {
    name: 'Transportation Alternatives',
    description: 'Open streets advocacy, greenway bike tours, and civic public-space volunteering.',
    url: 'https://transalt.org/volunteer',
    categoryLabel: 'Civic Partner',
  },
  {
    name: 'Artichoke Dance Company',
    description: 'Eco-arts water advocacy and shoreline cleanup performances along NYC waterways.',
    url: 'https://www.artichokedance.org/water-advocacy',
    categoryLabel: 'Waterfront Partner',
  },
  {
    name: "Albert's Garden",
    description: 'Historic Lower East Side community garden in Manhattan with open hours and volunteer stewardship.',
    url: 'https://albertsgarden.org',
    categoryLabel: 'Community Garden',
  },
  {
    name: '6BC Botanical Garden',
    description: 'East Village botanical community garden featuring diverse plant beds, pond habitat, and open hours.',
    url: 'https://www.6bcgarden.org/',
    categoryLabel: 'Community Garden',
  },
  {
    name: "All People's Garden",
    description: 'East Village community garden hosting open hours, gardening days, and neighborhood gatherings.',
    url: 'https://www.allpeoplesgarden.org',
    categoryLabel: 'Community Garden',
  },
  {
    name: 'Liz Christy Community Garden',
    description: 'Founded in 1973 on the Lower East Side as the birthplace of NYC’s modern community garden movement.',
    url: 'https://www.lizchristygarden.us/volunteer',
    categoryLabel: 'Community Garden',
  },
  {
    name: 'Campos Community Garden',
    description: 'East Village community garden space tended by local volunteers with seasonal open hours.',
    url: 'https://www.camposcommunitygarden.org',
    categoryLabel: 'Community Garden',
  },
  {
    name: 'La Plaza Cultural de Armando Perez',
    description: 'Lower East Side green oasis, outdoor amphitheater, and community compost garden.',
    url: 'https://laplazacultural.com',
    categoryLabel: 'Community Garden',
  },
  {
    name: 'El Sol Brillante Community Garden',
    description: 'East Village community-managed organic garden cultivating vegetables, herbs, and native flora.',
    url: 'https://elsolbrillante.org',
    categoryLabel: 'Community Garden',
  },
  {
    name: '6th & B Garden',
    description: 'Neighborhood community garden in Alphabet City open for seasonal volunteer hours.',
    url: 'https://www.6bgarden.org/',
    categoryLabel: 'Community Garden',
  },
  {
    name: 'East New York Farms!',
    description: 'Urban agriculture, youth internships, and neighborhood farmers markets in East New York, Brooklyn.',
    url: 'https://www.eastnewyorkfarms.org',
    categoryLabel: 'Urban Farm & Garden',
  },
];

const MAP_TRANSIT_RESOURCES: ResourceItem[] = [
  {
    name: 'MTA Subway, Bus & Commuter Maps',
    description:
      'Official Metropolitan Transportation Authority route maps and service guidance supporting Trowel & Wren NYC hub transit links.',
    url: 'https://new.mta.info/maps',
    categoryLabel: 'Public Transit',
  },
  {
    name: 'Esri ArcGIS World Topo & Street Map Tiles',
    description:
      'Cartographic basemap tile services powering the Parks & Topo and Street Detail layers on the interactive NYC map.',
    url: 'https://www.esri.com/en-us/arcgis/products/arcgis-online/overview',
    categoryLabel: 'Map Tiles',
  },
  {
    name: 'Google Maps',
    description:
      'External address lookup and turn-by-turn public transit directions linked from event cards and details.',
    url: 'https://maps.google.com',
    categoryLabel: 'Directions',
  },
];

const OPEN_SOURCE_RESOURCES: ResourceItem[] = [
  {
    name: 'React',
    description: 'Open-source UI component library powering the Trowel & Wren NYC web application.',
    url: 'https://react.dev',
    categoryLabel: 'UI Framework',
  },
  {
    name: 'Leaflet',
    description: 'Open-source JavaScript library for mobile-friendly interactive maps, custom markers, and bounding-box filtering.',
    url: 'https://leafletjs.com',
    categoryLabel: 'Mapping Library',
  },
  {
    name: 'Tailwind CSS',
    description: 'Utility-first open-source CSS framework used for responsive typography, spacing, and layout.',
    url: 'https://tailwindcss.com',
    categoryLabel: 'Styling',
  },
  {
    name: 'Lucide Icons',
    description: 'Community-maintained open-source SVG icon set used throughout the interface.',
    url: 'https://lucide.dev',
    categoryLabel: 'Iconography',
  },
  {
    name: 'Socrata Open Data API (SODA)',
    description: 'Open REST & SoQL query protocol used to fetch live municipal records directly from NYC OpenData.',
    url: 'https://dev.socrata.com',
    categoryLabel: 'Open Data Standard',
  },
  {
    name: 'Vite & TypeScript',
    description: 'Open-source frontend build tooling and static type system powering the client bundle.',
    url: 'https://vite.dev',
    secondaryUrl: 'https://www.typescriptlang.org',
    secondaryLabel: 'TypeScript',
    categoryLabel: 'Build & Language',
  },
  {
    name: 'Google Fonts (Fraunces, Plus Jakarta Sans, JetBrains Mono)',
    description: 'Open-license editorial serif, geometric sans, and tabular monospace typefaces.',
    url: 'https://fonts.google.com',
    categoryLabel: 'Open Typography',
  },
];

export const ResourcesView: React.FC<ResourcesViewProps> = ({
  events,
  onOpenDataSourcesTab,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ResourceCategory>('all');

  // Merge curated partners/gardens with any live-fetched garden/partner links from OpenData
  const allPartnerResources = useMemo(() => {
    const knownUrls = new Set(
      CURATED_PARTNER_RESOURCES.map((item) => item.url.replace(/\/+$/, '').toLowerCase())
    );
    const dynamicItems: ResourceItem[] = [];
    const seenDynamicKeys = new Set<string>();

    for (const evt of events) {
      const candidateUrl =
        evt.orgWebsite &&
        !evt.orgWebsite.includes('nycgovparks.org/greenthumb/community-gardens') &&
        evt.orgWebsite !== 'https://www.nycgovparks.org'
          ? evt.orgWebsite
          : evt.parkUrl &&
            evt.parkUrl.includes('nycgovparks.org/opportunities/volunteer/group/')
          ? evt.parkUrl
          : '';

      if (!candidateUrl || !/^https?:\/\//i.test(candidateUrl)) continue;
      const normalizedUrl = candidateUrl.replace(/\/+$/, '').toLowerCase();
      if (knownUrls.has(normalizedUrl) || seenDynamicKeys.has(normalizedUrl)) continue;
      seenDynamicKeys.add(normalizedUrl);

      const displayName =
        evt.dataSourceId === 'greenthumb-opendata' ? evt.venueName : evt.orgName;
      if (!displayName) continue;

      dynamicItems.push({
        name: displayName,
        description: `${evt.locationType} in ${evt.borough} (${evt.address}). Discovered live via NYC OpenData.`,
        url: candidateUrl,
        secondaryUrl:
          evt.parkUrl && evt.parkUrl !== candidateUrl && /^https?:\/\//i.test(evt.parkUrl)
            ? evt.parkUrl
            : undefined,
        secondaryLabel: 'NYC Parks Page',
        categoryLabel: evt.locationType,
      });
    }

    dynamicItems.sort((a, b) => a.name.localeCompare(b.name));
    return [...CURATED_PARTNER_RESOURCES, ...dynamicItems];
  }, [events]);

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

  const filteredOpenData = useMemo(
    () => (selectedCategory === 'all' || selectedCategory === 'opendata' ? filterList(OPEN_DATA_RESOURCES) : []),
    [searchQuery, selectedCategory]
  );
  const filteredPartners = useMemo(
    () => (selectedCategory === 'all' || selectedCategory === 'partners' ? filterList(allPartnerResources) : []),
    [allPartnerResources, searchQuery, selectedCategory]
  );
  const filteredMaps = useMemo(
    () => (selectedCategory === 'all' || selectedCategory === 'maps' ? filterList(MAP_TRANSIT_RESOURCES) : []),
    [searchQuery, selectedCategory]
  );
  const filteredOpenSource = useMemo(
    () => (selectedCategory === 'all' || selectedCategory === 'opensource' ? filterList(OPEN_SOURCE_RESOURCES) : []),
    [searchQuery, selectedCategory]
  );

  const totalVisible =
    filteredOpenData.length +
    filteredPartners.length +
    filteredMaps.length +
    filteredOpenSource.length;

  const renderSection = (
    title: string,
    icon: React.ReactNode,
    items: ResourceItem[],
    subtitle?: string
  ) => {
    if (items.length === 0) return null;
    return (
      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            {icon}
            <h2 className="text-lg font-serif font-bold text-stone-900">{title}</h2>
            <span className="text-xs font-mono text-stone-500 tabular-nums">({items.length})</span>
          </div>
          {subtitle && <span className="text-xs text-stone-500">{subtitle}</span>}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {items.map((item) => (
            <div
              key={`${item.name}-${item.url}`}
              className="bg-white border border-stone-200 rounded-lg p-4 flex flex-col justify-between gap-3 hover:border-emerald-700/50 transition-colors shadow-2xs"
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-serif font-bold text-stone-900 hover:text-emerald-800 transition-colors inline-flex items-center gap-1.5 text-base leading-snug group"
                  >
                    <span>{item.name}</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 text-emerald-700 opacity-80 group-hover:opacity-100" />
                  </a>
                  {item.categoryLabel && (
                    <span className="text-[10px] font-medium text-stone-600 bg-stone-100 px-2 py-0.5 rounded border border-stone-200/80 whitespace-nowrap shrink-0">
                      {item.categoryLabel}
                    </span>
                  )}
                </div>
                <p className="text-xs text-stone-600 leading-relaxed">{item.description}</p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100 text-xs flex-wrap">
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-800 hover:text-emerald-950 font-medium inline-flex items-center gap-1 hover:underline truncate max-w-full"
                >
                  <span className="truncate">{item.url.replace(/^https?:\/\//, '')}</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>

                {item.secondaryUrl && (
                  <a
                    href={item.secondaryUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-stone-600 hover:text-stone-900 font-medium inline-flex items-center gap-1 hover:underline whitespace-nowrap shrink-0"
                  >
                    <span>{item.secondaryLabel || 'More info'}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-7 pb-12">
      {/* Page Header */}
      <div className="border-b border-stone-200 pb-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-emerald-800 text-xs font-semibold tracking-wider uppercase mb-1">
              <BookOpen className="w-4 h-4" />
              <span>External Directory & Attribution</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-900 tracking-tight">
              External Resources & Sources
            </h1>
            <p className="text-sm text-stone-600 max-w-2xl mt-1.5 leading-relaxed">
              Direct links to every live NYC OpenData feed, municipal agency, partner nonprofit, community garden portal, transit service, and open-source project behind Trowel & Wren NYC.
            </p>
          </div>

          {onOpenDataSourcesTab && (
            <button
              type="button"
              onClick={onOpenDataSourcesTab}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-stone-700 bg-white hover:bg-stone-100 border border-stone-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Database className="w-3.5 h-3.5 text-emerald-800" />
              <span>Manage Live Sync & Cache</span>
            </button>
          )}
        </div>

        {/* Search & Category Filter Controls */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                { id: 'all', label: 'All Resources' },
                { id: 'opendata', label: 'Live OpenData & Portals' },
                { id: 'partners', label: 'Partners & Gardens' },
                { id: 'maps', label: 'Maps & Transit' },
                { id: 'opensource', label: 'Open Source' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedCategory(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  selectedCategory === tab.id
                    ? 'bg-stone-900 text-white'
                    : 'bg-white border border-stone-200 text-stone-600 hover:text-stone-900 hover:bg-stone-50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative sm:w-64">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search sources or partners..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-stone-300 rounded-md text-stone-800 placeholder:text-stone-400 focus:outline-hidden focus:ring-2 focus:ring-emerald-800"
            />
          </div>
        </div>
      </div>

      {totalVisible === 0 ? (
        <div className="bg-white border border-stone-200 rounded-lg p-10 text-center space-y-2">
          <Sprout className="w-8 h-8 text-stone-400 mx-auto" />
          <p className="text-sm font-medium text-stone-800">No resources match "{searchQuery}"</p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('all');
            }}
            className="text-xs text-emerald-800 font-semibold hover:underline cursor-pointer"
          >
            Reset search
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {renderSection(
            'Live OpenData Feeds & Civic Portals',
            <Database className="w-4 h-4 text-emerald-800" />,
            filteredOpenData,
            'Direct Socrata REST APIs & NYC municipal portals'
          )}

          {renderSection(
            'Partner Organizations & Community Gardens',
            <Building2 className="w-4 h-4 text-emerald-800" />,
            filteredPartners,
            'Verified partner portals & live-discovered garden links'
          )}

          {renderSection(
            'Maps, Transit & Calendar Integrations',
            <MapIcon className="w-4 h-4 text-emerald-800" />,
            filteredMaps
          )}

          {renderSection(
            'Open-Source Software & Typography',
            <Code2 className="w-4 h-4 text-emerald-800" />,
            filteredOpenSource
          )}
        </div>
      )}
    </div>
  );
};
