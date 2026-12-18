export type Borough = 'Manhattan' | 'Brooklyn' | 'Queens' | 'Bronx' | 'Staten Island';

export type ActivityType = 
  | 'Park Care & Cleanups' 
  | 'Tree Care & Forestry' 
  | 'Nature Walks'
  | 'Birding & Wildlife'
  | 'Workshops & Education' 
  | 'Coastal & Wetland Restoration' 
  | 'Garden Open Hours & Harvest' 
  | 'Family & Youth Nature';

export type LocationType = 
  | 'Public Park' 
  | 'Community Garden' 
  | 'Urban Farm'
  | 'Rooftop Farm'
  | 'Hydroponic or Aquaponic Farm' 
  | 'Wildlife Sanctuary & Nature Center';

export type RecurrenceType = 
  | 'One-time' 
  | 'Weekly' 
  | 'Bi-weekly' 
  | 'Monthly' 
  | 'Seasonal Ongoing';

export type RegistrationType = 
  | 'Drop-in (No RSVP)' 
  | 'Free RSVP Required' 
  | 'Paid / Ticketed';

export interface TransitEstimate {
  hubId: string;
  durationMinutes: number;
  routes: string[]; // e.g. ['4', '5'] or ['Q'] or ['L', 'G']
  description: string; // e.g. "Take 4 express to 59th St, transfer to N/W, walk 3 min"
}

export interface NatureEvent {
  id: string;
  title: string;
  orgName: string;
  orgWebsite: string;
  isNonprofit?: boolean;
  nonprofitType?: string; // e.g. "501(c)(3) Nonprofit", "Park Conservancy Alliance", "Land Trust"
  isVolunteer?: boolean;
  borough: Borough;
  neighborhood: string;
  venueName: string;
  address: string;
  isVirtual?: boolean;
  coordinates: {
    lat: number;
    lng: number;
  };
  locationType: LocationType;
  activityType: ActivityType;
  recurrence: RecurrenceType;
  scheduleDetails: string; // e.g. "Every Saturday, 10:00 AM - 1:00 PM"
  nextDate: string; // ISO date string e.g. "2026-09-26"
  timeString: string; // e.g. "10:00 AM - 1:00 PM"
  durationMinutes?: number; // event on-site duration in minutes (e.g. 180 = 3 hrs)
  registrationType: RegistrationType;
  signUpUrl: string;
  description: string;
  shortSummary: string;
  nearestSubway: string;
  transitEstimates: Record<string, TransitEstimate>;
  dataSourceId?: 'greenthumb-opendata' | 'nycparks-opendata' | 'nycparks-permits-opendata' | 'harlem-grown' | 'van-cortlandt-alliance' | 'les-ecology-center' | 'central-park-winter-birding' | 'nyc-bird-alliance' | string;
  dataSourceName?: string;
  dataSourceUrl?: string;
  parkUrl?: string;
  sourceRecordId?: string;
  lastFetchedAt?: string;
  scheduleVerification?: 'confirmed' | 'needs_confirmation';
  verificationNote?: string;
}

export interface TransitHub {
  id: string;
  name: string;
  borough: Borough;
  lines: string[];
  coordinates: {
    lat: number;
    lng: number;
  };
}

export type DayOfWeek =
  | 'Monday'
  | 'Tuesday'
  | 'Wednesday'
  | 'Thursday'
  | 'Friday'
  | 'Saturday'
  | 'Sunday';

export type KidFilterMode = 'default' | 'best_for_kids' | 'exclude_kids';

export type VirtualFilterMode = 'all' | 'virtual_only' | 'in_person_only';

export type DurationFilterMode = 'all' | 'micro' | 'medium' | 'half_day';

export type VolunteerFilterMode = 'all' | 'volunteer_only' | 'non_volunteer_only';

export interface FilterState {
  searchQuery: string;
  activityTypes: ActivityType[];
  locationTypes: LocationType[];
  recurrence: RecurrenceType | 'All';
  registrationTypes: RegistrationType[];
  selectedOrg: string;
  transitHubId: string;
  maxTransitMinutes: number; // 0 means any; >0 means max travel time in 1 direction (minutes)
  daysOfWeek: DayOfWeek[]; // Empty array means All Days (default)
  startHour: number; // 0 to 24 (default 0, e.g. 12:00 AM)
  endHour: number; // 0 to 24 (default 24, e.g. 11:59 PM)
  allHours: boolean; // default true (meaning all hours of day)
  nonprofitOnly: boolean;
  dataSourceFilter: string; // 'all' | 'greenthumb-opendata' | 'nycparks-opendata' | 'nycparks-permits-opendata' | 'harlem-grown' | 'van-cortlandt-alliance' | 'les-ecology-center' | 'central-park-winter-birding' | 'nyc-bird-alliance'
  kidFilter: KidFilterMode; // 'default' | 'best_for_kids' | 'exclude_kids'
  virtualFilter: VirtualFilterMode; // 'all' | 'virtual_only' | 'in_person_only'
  durationFilter: DurationFilterMode; // 'all' | 'micro' (1-2 hrs) | 'medium' (2-3 hrs) | 'half_day' (3+ hrs)
  volunteerFilter: VolunteerFilterMode; // 'all' | 'volunteer_only' | 'non_volunteer_only'
}
