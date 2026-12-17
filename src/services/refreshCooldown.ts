/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const MANUAL_REFRESH_COOLDOWN_MS = 60 * 60 * 1000; // 1 hour

export interface RefreshCooldownCheck {
  allowed: boolean;
  retryAfterSeconds: number;
  remainingMinutes: number;
  nextAllowedRefreshAt: string | null;
  message?: string;
}

export function checkRefreshCooldown(params: {
  sourceId?: string;
  lastGlobalSyncMs: number | null;
  lastSourceSyncMs?: number | null;
  nowMs?: number;
  cooldownMs?: number;
}): RefreshCooldownCheck {
  const cooldownMs =
    typeof params.cooldownMs === 'number' && params.cooldownMs > 0
      ? params.cooldownMs
      : MANUAL_REFRESH_COOLDOWN_MS;
  const nowMs = typeof params.nowMs === 'number' ? params.nowMs : Date.now();

  const relevantLastMs = params.sourceId
    ? params.lastSourceSyncMs ?? params.lastGlobalSyncMs
    : params.lastGlobalSyncMs;

  if (relevantLastMs !== null && relevantLastMs !== undefined && Number.isFinite(relevantLastMs)) {
    const elapsedMs = nowMs - relevantLastMs;
    if (elapsedMs >= 0 && elapsedMs < cooldownMs) {
      const remainingMs = cooldownMs - elapsedMs;
      const retryAfterSeconds = Math.max(1, Math.ceil(remainingMs / 1000));
      const remainingMinutes = Math.max(1, Math.ceil(remainingMs / 60000));
      const nextAllowedRefreshAt = new Date(relevantLastMs + cooldownMs).toISOString();
      const targetLabel = params.sourceId ? `this feed` : `all feeds`;

      return {
        allowed: false,
        retryAfterSeconds,
        remainingMinutes,
        nextAllowedRefreshAt,
        message: `Manual refresh for ${targetLabel} is limited to once per hour. Please wait ${remainingMinutes} minute${
          remainingMinutes === 1 ? '' : 's'
        } before refreshing again.`,
      };
    }
  }

  return {
    allowed: true,
    retryAfterSeconds: 0,
    remainingMinutes: 0,
    nextAllowedRefreshAt: null,
  };
}
