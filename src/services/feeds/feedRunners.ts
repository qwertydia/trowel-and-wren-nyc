/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { DynamicPullOptions } from '../../types/dataSources.ts';
import type { NatureEvent } from '../../types/natureEvents.ts';
import { fetchGreenThumbGardens } from './greenThumbFeed.ts';
import { fetchNYCParksPublicEvents } from './nycParksPublicFeed.ts';
import { fetchNYCParksPermittedEvents } from './nycParksPermitsFeed.ts';
import { fetchHarlemGrownEvents } from './harlemGrownFeed.ts';
import { fetchVanCortlandtEvents } from './vanCortlandtFeed.ts';
import { fetchLesEcologyEvents } from './lesEcologyFeed.ts';
import { fetchCentralParkWinterBirdingEvents } from './centralParkWinterBirdingFeed.ts';
import { fetchNycBirdAllianceEvents } from './nycBirdAllianceFeed.ts';

export interface FeedPullResult {
  events: NatureEvent[];
  lastModifiedHeader: string | null;
  count: number;
}

export interface FeedRunnerConfig {
  id: string;
  fetcher: (
    options: DynamicPullOptions & { existingPublicEvents?: NatureEvent[] }
  ) => Promise<FeedPullResult>;
  deduplicateAgainstPublicParks?: boolean;
}

export const FEED_RUNNERS: FeedRunnerConfig[] = [
  { id: 'greenthumb-opendata', fetcher: fetchGreenThumbGardens },
  { id: 'nycparks-opendata', fetcher: fetchNYCParksPublicEvents },
  {
    id: 'nycparks-permits-opendata',
    fetcher: fetchNYCParksPermittedEvents,
    deduplicateAgainstPublicParks: true,
  },
  { id: 'harlem-grown', fetcher: fetchHarlemGrownEvents },
  {
    id: 'van-cortlandt-alliance',
    fetcher: fetchVanCortlandtEvents,
    deduplicateAgainstPublicParks: true,
  },
  { id: 'les-ecology-center', fetcher: fetchLesEcologyEvents },
  { id: 'central-park-winter-birding', fetcher: fetchCentralParkWinterBirdingEvents },
  { id: 'nyc-bird-alliance', fetcher: fetchNycBirdAllianceEvents },
];
