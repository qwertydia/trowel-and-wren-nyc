import express from 'express';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  INITIAL_DATA_SOURCES,
  FEED_RUNNERS,
  partitionFeedRunnerWaves,
  deduplicateEventsAgainstPreferred,
  formatDateToFriendly,
} from './src/services/dataSourceManager.ts';
import type { FeedRunnerConfig, FeedPullResult } from './src/services/dataSourceManager.ts';
import type { DataSourceMetadata } from './src/types/dataSources.ts';
import type { NatureEvent } from './src/types/natureEvents.ts';
import {
  checkRefreshCooldown,
  MANUAL_REFRESH_COOLDOWN_MS,
} from './src/services/refreshCooldown.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.join(__dirname, 'data');
const CACHE_FILE_PATH = path.join(DATA_DIR, 'events-cache.json');
const DEFAULT_BATCH_SIZE = 500;

const parsedRefreshHours = Number(process.env.PIPELINE_REFRESH_HOURS);
const REFRESH_INTERVAL_HOURS =
  Number.isFinite(parsedRefreshHours) && parsedRefreshHours >= 1 && parsedRefreshHours <= 168
    ? parsedRefreshHours
    : 6;
const REFRESH_INTERVAL_MS = REFRESH_INTERVAL_HOURS * 60 * 60 * 1000;

interface SharedCacheFile {
  events: NatureEvent[];
  sources: Record<string, DataSourceMetadata>;
  lastSyncedAt: string | null;
  nextScheduledSyncAt: string | null;
  refreshIntervalHours: number;
}

let memoryCache: SharedCacheFile = {
  events: [],
  sources: structuredClone(INITIAL_DATA_SOURCES),
  lastSyncedAt: null,
  nextScheduledSyncAt: null,
  refreshIntervalHours: REFRESH_INTERVAL_HOURS,
};

let inFlightSync: Promise<SharedCacheFile> | null = null;
let lastGlobalSyncAttemptMs: number | null = null;
const lastSourceAttemptMs: Record<string, number> = {};

function formatFriendlyNow(): string {
  return formatDateToFriendly(new Date().toISOString());
}

function clampBatchSize(raw: unknown): number {
  return typeof raw === 'number' && Number.isFinite(raw) && raw >= 1 && raw <= 2000
    ? Math.floor(raw)
    : DEFAULT_BATCH_SIZE;
}

function sanitizeSourceId(raw: unknown): string | undefined {
  return typeof raw === 'string' && Object.prototype.hasOwnProperty.call(INITIAL_DATA_SOURCES, raw)
    ? raw
    : undefined;
}

function isCacheStale(cache: SharedCacheFile): boolean {
  if (!cache.lastSyncedAt || cache.events.length === 0) return true;
  if (
    Object.keys(INITIAL_DATA_SOURCES).some(
      (id) => !cache.sources[id] || (cache.sources[id].status === 'idle' && !cache.sources[id].lastPulledAt)
    )
  ) {
    return true;
  }
  const syncedMs = Date.parse(cache.lastSyncedAt);
  if (Number.isNaN(syncedMs)) return true;
  return Date.now() - syncedMs >= REFRESH_INTERVAL_MS;
}

async function loadCacheFromDisk(): Promise<SharedCacheFile | null> {
  try {
    const raw = await fs.readFile(CACHE_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<SharedCacheFile>;
    if (!parsed || !Array.isArray(parsed.events)) return null;

    const events = parsed.events as NatureEvent[];
    const parsedSources = parsed.sources || {};
    const mergedSources: Record<string, DataSourceMetadata> = {};
    for (const [id, baseDef] of Object.entries(INITIAL_DATA_SOURCES)) {
      const dynamicMeta = parsedSources[id];
      const countForSource = events.filter((e) => e.dataSourceId === id).length;

      mergedSources[id] = {
        ...structuredClone(baseDef),
        sourceLastUpdated: dynamicMeta?.sourceLastUpdated || baseDef.sourceLastUpdated,
        lastPulledAt: dynamicMeta?.lastPulledAt || null,
        recordCount: countForSource,
        status: dynamicMeta?.status === 'synced' || countForSource > 0 ? 'synced' : baseDef.status,
        statusMessage:
          countForSource > 0
            ? `Shared server cache: ${countForSource} records`
            : dynamicMeta?.statusMessage || baseDef.statusMessage,
      };
    }

    return {
      events,
      sources: mergedSources,
      lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
      nextScheduledSyncAt:
        typeof parsed.nextScheduledSyncAt === 'string' ? parsed.nextScheduledSyncAt : null,
      refreshIntervalHours: REFRESH_INTERVAL_HOURS,
    };
  } catch {
    return null;
  }
}

async function writeCacheToDisk(data: SharedCacheFile): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tempPath = `${CACHE_FILE_PATH}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tempPath, JSON.stringify(data), 'utf8');
  await fs.rename(tempPath, CACHE_FILE_PATH);
}

async function runBackendPipeline(options?: {
  batchSize?: number;
  sourceId?: string;
}): Promise<SharedCacheFile> {
  if (inFlightSync) {
    return inFlightSync;
  }

  const batchSize = clampBatchSize(options?.batchSize);
  const targetSourceId = sanitizeSourceId(options?.sourceId);

  inFlightSync = (async () => {
    const nowIso = new Date().toISOString();
    const nextIso = new Date(Date.now() + REFRESH_INTERVAL_MS).toISOString();
    const nowFriendly = formatFriendlyNow();

    const updatedSources: Record<string, DataSourceMetadata> = {};
    for (const [id, baseDef] of Object.entries(INITIAL_DATA_SOURCES)) {
      const existingMeta = memoryCache.sources[id];
      updatedSources[id] = {
        ...structuredClone(baseDef),
        sourceLastUpdated: existingMeta?.sourceLastUpdated || baseDef.sourceLastUpdated,
        lastPulledAt: existingMeta?.lastPulledAt || null,
        recordCount: existingMeta?.recordCount || 0,
        status: existingMeta?.status || baseDef.status,
        statusMessage: existingMeta?.statusMessage || baseDef.statusMessage,
      };
    }

    let nextEvents = [...memoryCache.events];

    const targetedRunners = FEED_RUNNERS.filter(
      (runner) => !targetSourceId || runner.id === targetSourceId
    );
    const attemptStartMs = Date.now();
    if (!targetSourceId) {
      lastGlobalSyncAttemptMs = attemptStartMs;
    }
    for (const runner of targetedRunners) {
      lastSourceAttemptMs[runner.id] = attemptStartMs;
    }
    const targetedSet = new Set(targetedRunners.map((r) => r.id));
    const targetedWaves = partitionFeedRunnerWaves(targetedRunners);
    const changedSourceIds = new Set<string>();

    let failedCount = 0;

    const getPreferredEventsForRunner = (runner: FeedRunnerConfig): NatureEvent[] => {
      const depIds = runner.deduplicateAgainstSourceIds;
      if (!depIds || depIds.length === 0) return [];
      const depSet = new Set(depIds);
      return nextEvents.filter((e) => Boolean(e.dataSourceId && depSet.has(e.dataSourceId)));
    };

    for (const wave of targetedWaves) {
      const settled = await Promise.allSettled(
        wave.map((runner) =>
          runner.fetcher({
            batchSize,
            existingPublicEvents: runner.deduplicateAgainstSourceIds?.length
              ? getPreferredEventsForRunner(runner)
              : undefined,
          })
        )
      );

      wave.forEach((runner, idx) => {
        const result = settled[idx];
        const baseMeta = updatedSources[runner.id];
        if (!baseMeta) return;

        if (result.status === 'fulfilled') {
          const preferredEvents = getPreferredEventsForRunner(runner);
          const events =
            preferredEvents.length > 0
              ? deduplicateEventsAgainstPreferred(preferredEvents, result.value.events)
              : result.value.events;

          nextEvents = [...nextEvents.filter((e) => e.dataSourceId !== runner.id), ...events];
          changedSourceIds.add(runner.id);
          updatedSources[runner.id] = {
            ...baseMeta,
            status: 'synced',
            lastPulledAt: nowFriendly,
            recordCount: events.length,
            statusMessage: `Shared server cache: ${events.length} records`,
            sourceLastUpdated: result.value.lastModifiedHeader
              ? formatDateToFriendly(result.value.lastModifiedHeader)
              : baseMeta.sourceLastUpdated,
          };
        } else {
          failedCount += 1;
          updatedSources[runner.id] = {
            ...baseMeta,
            status: 'error',
            statusMessage:
              result.reason instanceof Error
                ? result.reason.message
                : `Failed to sync ${baseMeta.shortName || runner.id}`,
          };
        }
      });
    }

    // Re-deduplicate cached dependent feeds when any higher-priority source refreshed
    for (const wave of partitionFeedRunnerWaves(FEED_RUNNERS)) {
      for (const runner of wave) {
        if (targetedSet.has(runner.id)) continue;
        const depIds = runner.deduplicateAgainstSourceIds;
        if (!depIds || depIds.length === 0) continue;
        if (!depIds.some((depId) => changedSourceIds.has(depId))) continue;

        const existingForFeed = nextEvents.filter((e) => e.dataSourceId === runner.id);
        if (existingForFeed.length === 0) continue;

        const preferredEvents = getPreferredEventsForRunner(runner);
        const deduped = deduplicateEventsAgainstPreferred(preferredEvents, existingForFeed);
        nextEvents = [...nextEvents.filter((e) => e.dataSourceId !== runner.id), ...deduped];
        changedSourceIds.add(runner.id);
        updatedSources[runner.id] = {
          ...updatedSources[runner.id],
          recordCount: deduped.length,
          statusMessage: `Shared server cache: ${deduped.length} records`,
        };
      }
    }

    if (failedCount === targetedRunners.length && memoryCache.events.length === 0) {
      throw new Error('Failed to pull live data from NYC OpenData and nonprofit endpoints.');
    }

    const updatedCache: SharedCacheFile = {
      events: nextEvents,
      sources: updatedSources,
      lastSyncedAt: nowIso,
      nextScheduledSyncAt: nextIso,
      refreshIntervalHours: REFRESH_INTERVAL_HOURS,
    };

    memoryCache = updatedCache;
    await writeCacheToDisk(updatedCache);
    console.log(
      `[pipeline] Synced ${updatedCache.events.length} events to ${CACHE_FILE_PATH} at ${nowIso}`
    );
    return updatedCache;
  })().finally(() => {
    inFlightSync = null;
  });

  return inFlightSync;
}

async function startServer(): Promise<void> {
  const diskCache = await loadCacheFromDisk();
  if (diskCache) {
    memoryCache = diskCache;
    if (diskCache.lastSyncedAt) {
      const parsedMs = Date.parse(diskCache.lastSyncedAt);
      if (!Number.isNaN(parsedMs)) {
        lastGlobalSyncAttemptMs = parsedMs;
        for (const [id, meta] of Object.entries(diskCache.sources)) {
          if (meta.status === 'synced' || meta.lastPulledAt) {
            lastSourceAttemptMs[id] = parsedMs;
          }
        }
      }
    }
    console.log(
      `[pipeline] Loaded ${diskCache.events.length} shared events from ${CACHE_FILE_PATH}`
    );
  }

  // Run initial sync if cache is missing/empty/stale, without blocking port binding
  if (isCacheStale(memoryCache)) {
    void runBackendPipeline().catch((err) => {
      console.error('[pipeline] Initial background sync failed:', err);
    });
  }

  // Schedule regular periodic pipeline updates across all users
  const timer = setInterval(() => {
    void runBackendPipeline().catch((err) => {
      console.error('[pipeline] Scheduled sync failed:', err);
    });
  }, REFRESH_INTERVAL_MS);
  timer.unref();

  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      cachedEvents: memoryCache.events.length,
      lastSyncedAt: memoryCache.lastSyncedAt,
      nextScheduledSyncAt: memoryCache.nextScheduledSyncAt,
      syncing: Boolean(inFlightSync),
    });
  });

  app.get('/api/events', async (_req, res) => {
    try {
      if (memoryCache.events.length === 0) {
        await runBackendPipeline();
      } else if (isCacheStale(memoryCache) && !inFlightSync) {
        void runBackendPipeline().catch((err) => {
          console.error('[pipeline] Background stale refresh failed:', err);
        });
      }

      res.json({
        ...memoryCache,
        syncing: Boolean(inFlightSync),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to load shared events cache';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/events/refresh', async (req, res) => {
    try {
      const batchSize = clampBatchSize(req.body?.batchSize);
      const rawSourceId = req.body?.sourceId;
      const sourceId = sanitizeSourceId(rawSourceId);

      if (typeof rawSourceId === 'string' && rawSourceId.trim() !== '' && !sourceId) {
        return res.status(400).json({ error: 'Unknown data source ID.' });
      }

      const cooldown = checkRefreshCooldown({
        sourceId,
        lastGlobalSyncMs: lastGlobalSyncAttemptMs,
        lastSourceSyncMs: sourceId ? lastSourceAttemptMs[sourceId] ?? null : null,
        cooldownMs: MANUAL_REFRESH_COOLDOWN_MS,
      });

      if (!cooldown.allowed) {
        res.setHeader('Retry-After', String(cooldown.retryAfterSeconds));
        return res.status(429).json({
          error: cooldown.message,
          retryAfterSeconds: cooldown.retryAfterSeconds,
          nextAllowedRefreshAt: cooldown.nextAllowedRefreshAt,
        });
      }

      const updated = await runBackendPipeline({ batchSize, sourceId });
      res.json({
        ...updated,
        syncing: false,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to refresh shared events cache';
      res.status(502).json({ error: message });
    }
  });

  const distPath = path.join(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fsSync.existsSync(distPath);

  if (isProd) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.get('*', async (req, res, next) => {
      if (req.originalUrl.startsWith('/api/')) {
        return next();
      }
      try {
        const templatePath = path.join(__dirname, 'index.html');
        let template = await fs.readFile(templatePath, 'utf8');
        template = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[server] Trowel & Wren NYC running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
