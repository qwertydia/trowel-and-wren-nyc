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
  /**
   * Source IDs that take precedence over this feed when an event represents the same session.
   * Any matching event from this feed is dropped in favor of the listed higher-priority sources.
   */
  deduplicateAgainstSourceIds?: readonly string[];
}

export const NONPROFIT_PARTNER_EVENT_SOURCE_IDS = [
  'harlem-grown',
  'van-cortlandt-alliance',
  'les-ecology-center',
  'central-park-winter-birding',
  'nyc-bird-alliance',
] as const;

export const FEED_RUNNERS: FeedRunnerConfig[] = [
  { id: 'greenthumb-opendata', fetcher: fetchGreenThumbGardens },
  { id: 'harlem-grown', fetcher: fetchHarlemGrownEvents },
  { id: 'van-cortlandt-alliance', fetcher: fetchVanCortlandtEvents },
  { id: 'les-ecology-center', fetcher: fetchLesEcologyEvents },
  { id: 'central-park-winter-birding', fetcher: fetchCentralParkWinterBirdingEvents },
  { id: 'nyc-bird-alliance', fetcher: fetchNycBirdAllianceEvents },
  {
    id: 'nycparks-opendata',
    fetcher: fetchNYCParksPublicEvents,
    deduplicateAgainstSourceIds: NONPROFIT_PARTNER_EVENT_SOURCE_IDS,
  },
  {
    id: 'nycparks-permits-opendata',
    fetcher: fetchNYCParksPermittedEvents,
    deduplicateAgainstSourceIds: [...NONPROFIT_PARTNER_EVENT_SOURCE_IDS, 'nycparks-opendata'],
  },
];

/**
 * Groups feed runners into dependency waves so higher-priority feeds complete
 * before dependent municipal feeds are deduplicated against them.
 */
export function partitionFeedRunnerWaves(
  runners: readonly FeedRunnerConfig[]
): FeedRunnerConfig[][] {
  const remaining = [...runners];
  const runnerIds = new Set(runners.map((r) => r.id));
  const resolvedIds = new Set<string>();
  const waves: FeedRunnerConfig[][] = [];

  while (remaining.length > 0) {
    const wave = remaining.filter((runner) => {
      const deps = runner.deduplicateAgainstSourceIds || [];
      return deps.every((depId) => !runnerIds.has(depId) || resolvedIds.has(depId));
    });

    if (wave.length === 0) {
      waves.push(remaining.splice(0, remaining.length));
      break;
    }

    waves.push(wave);
    for (const runner of wave) {
      resolvedIds.add(runner.id);
      const idx = remaining.indexOf(runner);
      if (idx !== -1) remaining.splice(idx, 1);
    }
  }

  return waves;
}
