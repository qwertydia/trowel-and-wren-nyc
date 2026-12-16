import express from 'express';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  INITIAL_DATA_SOURCES,
  fetchGreenThumbGardens,
  fetchNYCParksPublicEvents,
  fetchNYCParksPermittedEvents,
  fetchHarlemGrownEvents,
  fetchVanCortlandtEvents,
  fetchLesEcologyEvents,
  fetchCentralParkWinterBirdingEvents,
  deduplicatePermittedAgainstPublic,
  formatDateToFriendly,
} from './src/services/dataSourceManager.ts';
import type { DataSourceMetadata } from './src/types/dataSources.ts';
import type { NatureEvent } from './src/types/natureEvents.ts';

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

function formatFriendlyNow(): string {
  return formatDateToFriendly(new Date().toISOString());
}

function clampBatchSize(raw: unknown): number {
  return typeof raw === 'number' && Number.isFinite(raw) && raw >= 1 && raw <= 2000
    ? Math.floor(raw)
    : DEFAULT_BATCH_SIZE;
}

function sanitizeSourceId(raw: unknown): string | undefined {
  return raw === 'greenthumb-opendata' ||
    raw === 'nycparks-opendata' ||
    raw === 'nycparks-permits-opendata' ||
    raw === 'harlem-grown' ||
    raw === 'van-cortlandt-alliance' ||
    raw === 'les-ecology-center' ||
    raw === 'central-park-winter-birding'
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

    // Re-tag any legacy permitted events stored under nycparks-opendata
    const migratedEvents: NatureEvent[] = parsed.events.map((evt) => {
      if (
        evt.dataSourceId === 'nycparks-opendata' &&
        (evt.dataSourceName === 'NYC Parks Permitted Events (OpenData)' ||
          evt.id?.startsWith('opendata-park-'))
      ) {
        return {
          ...evt,
          dataSourceId: 'nycparks-permits-opendata',
          dataSourceUrl:
            'https://data.cityofnewyork.us/City-Government/NYC-Permitted-Event-Information/tvpp-9vvx',
        };
      }
      return evt;
    });

    const parsedSources = parsed.sources || {};
    const mergedSources: Record<string, DataSourceMetadata> = {};
    for (const [id, baseDef] of Object.entries(INITIAL_DATA_SOURCES)) {
      const saved = parsedSources[id];
      const countForSource = migratedEvents.filter((e) => e.dataSourceId === id).length;
      const inheritedParksSaved =
        id === 'nycparks-permits-opendata' && !saved ? parsedSources['nycparks-opendata'] : undefined;
      const dynamicMeta = saved || inheritedParksSaved;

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
      events: migratedEvents,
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

    const pullGreenThumb = !targetSourceId || targetSourceId === 'greenthumb-opendata';
    const pullPublicParks = !targetSourceId || targetSourceId === 'nycparks-opendata';
    const pullPermittedParks = !targetSourceId || targetSourceId === 'nycparks-permits-opendata';
    const pullHarlemGrown = !targetSourceId || targetSourceId === 'harlem-grown';
    const pullVanCortlandt = !targetSourceId || targetSourceId === 'van-cortlandt-alliance';
    const pullLesEcology = !targetSourceId || targetSourceId === 'les-ecology-center';
    const pullCentralParkBirding = !targetSourceId || targetSourceId === 'central-park-winter-birding';

    // Pull GreenThumb, Public 14-day Events, Harlem Grown, Van Cortlandt, LES Ecology Center, and Central Park Birding in parallel first
    const [
      gtResult,
      publicParksResult,
      harlemGrownResult,
      vanCortlandtResult,
      lesEcologyResult,
      centralParkBirdingResult,
    ] = await Promise.allSettled([
      pullGreenThumb ? fetchGreenThumbGardens({ batchSize }) : Promise.resolve(null),
      pullPublicParks ? fetchNYCParksPublicEvents({ batchSize }) : Promise.resolve(null),
      pullHarlemGrown ? fetchHarlemGrownEvents() : Promise.resolve(null),
      pullVanCortlandt ? fetchVanCortlandtEvents({ batchSize }) : Promise.resolve(null),
      pullLesEcology ? fetchLesEcologyEvents({ batchSize }) : Promise.resolve(null),
      pullCentralParkBirding ? fetchCentralParkWinterBirdingEvents({ batchSize }) : Promise.resolve(null),
    ]);

    if (pullGreenThumb) {
      const baseMeta = updatedSources['greenthumb-opendata'];
      if (gtResult.status === 'fulfilled' && gtResult.value) {
        nextEvents = [
          ...nextEvents.filter((e) => e.dataSourceId !== 'greenthumb-opendata'),
          ...gtResult.value.events,
        ];
        updatedSources['greenthumb-opendata'] = {
          ...baseMeta,
          status: 'synced',
          lastPulledAt: nowFriendly,
          recordCount: gtResult.value.events.length,
          statusMessage: `Shared server cache: ${gtResult.value.events.length} community gardens`,
          sourceLastUpdated: gtResult.value.lastModifiedHeader
            ? formatDateToFriendly(gtResult.value.lastModifiedHeader)
            : baseMeta.sourceLastUpdated,
        };
      } else if (gtResult.status === 'rejected') {
        updatedSources['greenthumb-opendata'] = {
          ...baseMeta,
          status: 'error',
          statusMessage: gtResult.reason?.message || 'Failed to sync GreenThumb OpenData',
        };
      }
    }

    if (pullPublicParks) {
      const baseMeta = updatedSources['nycparks-opendata'];
      if (publicParksResult.status === 'fulfilled' && publicParksResult.value) {
        nextEvents = [
          ...nextEvents.filter((e) => e.dataSourceId !== 'nycparks-opendata'),
          ...publicParksResult.value.events,
        ];
        updatedSources['nycparks-opendata'] = {
          ...baseMeta,
          status: 'synced',
          lastPulledAt: nowFriendly,
          recordCount: publicParksResult.value.events.length,
          statusMessage: `Shared server cache: ${publicParksResult.value.events.length} public events`,
          sourceLastUpdated: publicParksResult.value.lastModifiedHeader
            ? formatDateToFriendly(publicParksResult.value.lastModifiedHeader)
            : baseMeta.sourceLastUpdated,
        };
      } else if (publicParksResult.status === 'rejected') {
        updatedSources['nycparks-opendata'] = {
          ...baseMeta,
          status: 'error',
          statusMessage: publicParksResult.reason?.message || 'Failed to sync NYC Parks Public Events',
        };
      }
    }

    const currentPublicEvents = nextEvents.filter((e) => e.dataSourceId === 'nycparks-opendata');

    let permitsFailed = false;
    if (pullPermittedParks) {
      const baseMeta = updatedSources['nycparks-permits-opendata'];
      try {
        const permitsRes = await fetchNYCParksPermittedEvents({
          batchSize,
          existingPublicEvents: currentPublicEvents,
        });
        nextEvents = [
          ...nextEvents.filter((e) => e.dataSourceId !== 'nycparks-permits-opendata'),
          ...permitsRes.events,
        ];
        updatedSources['nycparks-permits-opendata'] = {
          ...baseMeta,
          status: 'synced',
          lastPulledAt: nowFriendly,
          recordCount: permitsRes.events.length,
          statusMessage: `Shared server cache: ${permitsRes.events.length} permitted events (deduplicated against public calendar)`,
          sourceLastUpdated: permitsRes.lastModifiedHeader
            ? formatDateToFriendly(permitsRes.lastModifiedHeader)
            : baseMeta.sourceLastUpdated,
        };
      } catch (err: unknown) {
        permitsFailed = true;
        const message = err instanceof Error ? err.message : 'Failed to sync NYC Parks Permitted Events';
        updatedSources['nycparks-permits-opendata'] = {
          ...baseMeta,
          status: 'error',
          statusMessage: message,
        };
      }
    } else if (pullPublicParks) {
      // Ensure existing permitted events do not duplicate newly fetched public events
      const existingPermits = nextEvents.filter((e) => e.dataSourceId === 'nycparks-permits-opendata');
      const dedupedPermits = deduplicatePermittedAgainstPublic(currentPublicEvents, existingPermits);
      nextEvents = [
        ...nextEvents.filter((e) => e.dataSourceId !== 'nycparks-permits-opendata'),
        ...dedupedPermits,
      ];
      updatedSources['nycparks-permits-opendata'] = {
        ...updatedSources['nycparks-permits-opendata'],
        recordCount: dedupedPermits.length,
      };
    }

    if (pullHarlemGrown) {
      const baseMeta = updatedSources['harlem-grown'];
      if (harlemGrownResult.status === 'fulfilled' && harlemGrownResult.value) {
        nextEvents = [
          ...nextEvents.filter((e) => e.dataSourceId !== 'harlem-grown'),
          ...harlemGrownResult.value.events,
        ];
        updatedSources['harlem-grown'] = {
          ...baseMeta,
          status: 'synced',
          lastPulledAt: nowFriendly,
          recordCount: harlemGrownResult.value.events.length,
          statusMessage: `Shared server cache: ${harlemGrownResult.value.events.length} Harlem Grown shifts & events`,
          sourceLastUpdated: harlemGrownResult.value.lastModifiedHeader
            ? formatDateToFriendly(harlemGrownResult.value.lastModifiedHeader)
            : baseMeta.sourceLastUpdated,
        };
      } else if (harlemGrownResult.status === 'rejected') {
        updatedSources['harlem-grown'] = {
          ...baseMeta,
          status: 'error',
          statusMessage: harlemGrownResult.reason?.message || 'Failed to sync Harlem Grown events',
        };
      }
    }

    if (pullVanCortlandt) {
      const baseMeta = updatedSources['van-cortlandt-alliance'];
      if (vanCortlandtResult.status === 'fulfilled' && vanCortlandtResult.value) {
        const dedupedVcpa = deduplicatePermittedAgainstPublic(
          currentPublicEvents,
          vanCortlandtResult.value.events
        );
        nextEvents = [
          ...nextEvents.filter((e) => e.dataSourceId !== 'van-cortlandt-alliance'),
          ...dedupedVcpa,
        ];
        updatedSources['van-cortlandt-alliance'] = {
          ...baseMeta,
          status: 'synced',
          lastPulledAt: nowFriendly,
          recordCount: dedupedVcpa.length,
          statusMessage: `Shared server cache: ${dedupedVcpa.length} Van Cortlandt events (deduplicated against Parks feed)`,
          sourceLastUpdated: vanCortlandtResult.value.lastModifiedHeader
            ? formatDateToFriendly(vanCortlandtResult.value.lastModifiedHeader)
            : baseMeta.sourceLastUpdated,
        };
      } else if (vanCortlandtResult.status === 'rejected') {
        updatedSources['van-cortlandt-alliance'] = {
          ...baseMeta,
          status: 'error',
          statusMessage: vanCortlandtResult.reason?.message || 'Failed to sync Van Cortlandt Park Alliance events',
        };
      }
    } else if (pullPublicParks) {
      const existingVcpa = nextEvents.filter((e) => e.dataSourceId === 'van-cortlandt-alliance');
      if (existingVcpa.length > 0) {
        const dedupedVcpa = deduplicatePermittedAgainstPublic(currentPublicEvents, existingVcpa);
        nextEvents = [
          ...nextEvents.filter((e) => e.dataSourceId !== 'van-cortlandt-alliance'),
          ...dedupedVcpa,
        ];
        updatedSources['van-cortlandt-alliance'] = {
          ...updatedSources['van-cortlandt-alliance'],
          recordCount: dedupedVcpa.length,
        };
      }
    }

    if (pullLesEcology) {
      const baseMeta = updatedSources['les-ecology-center'];
      if (lesEcologyResult.status === 'fulfilled' && lesEcologyResult.value) {
        nextEvents = [
          ...nextEvents.filter((e) => e.dataSourceId !== 'les-ecology-center'),
          ...lesEcologyResult.value.events,
        ];
        updatedSources['les-ecology-center'] = {
          ...baseMeta,
          status: 'synced',
          lastPulledAt: nowFriendly,
          recordCount: lesEcologyResult.value.events.length,
          statusMessage: `Shared server cache: ${lesEcologyResult.value.events.length} LES Ecology Center events`,
          sourceLastUpdated: lesEcologyResult.value.lastModifiedHeader
            ? formatDateToFriendly(lesEcologyResult.value.lastModifiedHeader)
            : baseMeta.sourceLastUpdated,
        };
      } else if (lesEcologyResult.status === 'rejected') {
        updatedSources['les-ecology-center'] = {
          ...baseMeta,
          status: 'error',
          statusMessage:
            lesEcologyResult.reason?.message || 'Failed to sync LES Ecology Center events',
        };
      }
    }

    if (pullCentralParkBirding) {
      const baseMeta = updatedSources['central-park-winter-birding'];
      if (centralParkBirdingResult.status === 'fulfilled' && centralParkBirdingResult.value) {
        nextEvents = [
          ...nextEvents.filter((e) => e.dataSourceId !== 'central-park-winter-birding'),
          ...centralParkBirdingResult.value.events,
        ];
        updatedSources['central-park-winter-birding'] = {
          ...baseMeta,
          status: 'synced',
          lastPulledAt: nowFriendly,
          recordCount: centralParkBirdingResult.value.events.length,
          statusMessage: `Shared server cache: ${centralParkBirdingResult.value.events.length} Central Park Winter Birding sessions`,
          sourceLastUpdated: centralParkBirdingResult.value.lastModifiedHeader
            ? formatDateToFriendly(centralParkBirdingResult.value.lastModifiedHeader)
            : baseMeta.sourceLastUpdated,
        };
      } else if (centralParkBirdingResult.status === 'rejected') {
        updatedSources['central-park-winter-birding'] = {
          ...baseMeta,
          status: 'error',
          statusMessage:
            centralParkBirdingResult.reason?.message ||
            'Failed to sync Central Park Winter Birding sessions',
        };
      }
    }

    const gtFailed = pullGreenThumb && gtResult.status === 'rejected';
    const publicFailed = pullPublicParks && publicParksResult.status === 'rejected';
    const hgFailed = pullHarlemGrown && harlemGrownResult.status === 'rejected';
    const vcpaFailed = pullVanCortlandt && vanCortlandtResult.status === 'rejected';
    const lesFailed = pullLesEcology && lesEcologyResult.status === 'rejected';
    const cpcFailed = pullCentralParkBirding && centralParkBirdingResult.status === 'rejected';
    if (
      (pullGreenThumb ? gtFailed : true) &&
      (pullPublicParks ? publicFailed : true) &&
      (pullPermittedParks ? permitsFailed : true) &&
      (pullHarlemGrown ? hgFailed : true) &&
      (pullVanCortlandt ? vcpaFailed : true) &&
      (pullLesEcology ? lesFailed : true) &&
      (pullCentralParkBirding ? cpcFailed : true)
    ) {
      if (memoryCache.events.length === 0) {
        throw new Error('Failed to pull live data from NYC OpenData and nonprofit endpoints.');
      }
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
      const sourceId = sanitizeSourceId(req.body?.sourceId);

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
