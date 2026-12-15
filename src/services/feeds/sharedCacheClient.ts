/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { DataSourceMetadata } from '../../types/dataSources.ts';
import type { NatureEvent } from '../../types/natureEvents.ts';

export interface SharedEventsPayload {
  events: NatureEvent[];
  sources: Record<string, DataSourceMetadata>;
  lastSyncedAt: string | null;
  nextScheduledSyncAt: string | null;
  refreshIntervalHours: number;
  syncing: boolean;
}

export async function fetchSharedEventsCache(): Promise<SharedEventsPayload> {
  const response = await fetch('/api/events', {
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error(`Shared events API responded with status ${response.status}`);
  }
  return response.json();
}

export async function refreshSharedEventsCache(options?: {
  batchSize?: number;
  sourceId?: string;
}): Promise<SharedEventsPayload> {
  const response = await fetch('/api/events/refresh', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(options || {}),
  });
  if (!response.ok) {
    const errBody = await response.json().catch(() => ({}));
    throw new Error(errBody?.error || `Refresh API responded with status ${response.status}`);
  }
  return response.json();
}
