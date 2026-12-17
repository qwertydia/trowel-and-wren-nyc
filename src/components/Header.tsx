import React from 'react';
import {
  Bookmark,
  Calendar,
  MapPin,
  Compass,
  BookOpen,
  HelpCircle,
  type LucideIcon,
} from 'lucide-react';

type NavTab = 'cards' | 'map' | 'schedule' | 'sources' | 'resources';

interface HeaderProps {
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  savedCount: number;
  onOpenSaved: () => void;
  onOpenGuide: () => void;
  hasLiveData?: boolean;
}

interface NavItem {
  id: 'cards' | 'map' | 'schedule' | 'resources';
  label: string;
  mobileLabel: string;
  Icon: LucideIcon;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'cards', label: 'By Date', mobileLabel: 'By Date', Icon: Calendar },
  { id: 'map', label: 'By Map', mobileLabel: 'By Map', Icon: MapPin },
  { id: 'schedule', label: 'This Weekend', mobileLabel: 'Weekend', Icon: Compass },
  { id: 'resources', label: 'Resources', mobileLabel: 'Resources', Icon: BookOpen },
];

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  savedCount,
  onOpenSaved,
  onOpenGuide,
}) => {
  return (
    <header className="sticky top-0 z-40 bg-[#FAF8F5]/95 backdrop-blur-md border-b border-stone-200">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-2 h-14 sm:h-16">
          {/* Zone 1: Single text element wordmark */}
          <div className="flex items-center gap-3 min-w-0">
            <a
              href="#"
              onClick={(e) => {
                e.preventDefault();
                setActiveTab('cards');
              }}
              className="text-lg sm:text-2xl font-serif font-bold tracking-tight text-stone-900 hover:text-emerald-900 transition-colors truncate"
            >
              Trowel &amp; Wren NYC
            </a>
            <span className="hidden xl:inline-block text-xs uppercase tracking-widest text-stone-500 border-l border-stone-300 pl-3 whitespace-nowrap">
              Volunteer for Urban Gardens &amp; Wild Spaces
            </span>
          </div>

          {/* Zone 2: Desktop Navigation / View switchers (all tabs show icons) */}
          <nav className="hidden md:flex items-center gap-1 lg:gap-1.5" aria-label="Primary navigation">
            {NAV_ITEMS.map(({ id, label, Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`px-3 py-1.5 text-xs lg:text-sm font-medium rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-stone-900 text-white shadow-xs'
                      : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary action buttons */}
          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenGuide}
              className="px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:text-stone-900 hover:bg-stone-100 rounded-md transition-colors border border-stone-200/80 bg-white shadow-2xs flex items-center gap-1.5 cursor-pointer shrink-0"
              title="How to use this app"
              aria-label="Open app guide"
            >
              <HelpCircle className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-emerald-800 shrink-0" />
              <span className="hidden sm:inline">Guide</span>
            </button>
            <button
              type="button"
              onClick={onOpenSaved}
              className="relative p-2 text-stone-700 hover:text-stone-900 hover:bg-stone-100 rounded-md transition-colors cursor-pointer"
              title="Saved activities"
              aria-label="View saved activities"
            >
              <Bookmark className="w-5 h-5" />
              {savedCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 bg-emerald-700 text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center tabular-nums">
                  {savedCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Bar: Icon-first 4-column tabs without horizontal clipping */}
        <nav
          className="md:hidden grid grid-cols-4 gap-1 border-t border-stone-200/80 py-1.5"
          aria-label="Mobile navigation"
        >
          {NAV_ITEMS.map(({ id, mobileLabel, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-md text-[11px] font-medium leading-tight transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-stone-900 text-white shadow-xs'
                    : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate max-w-full">{mobileLabel}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
};
