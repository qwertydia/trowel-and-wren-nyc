/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type AnalyticsPropertyValue = string | number | boolean;
export type AnalyticsEventProps = Record<string, AnalyticsPropertyValue | undefined>;

interface UmamiTracker {
  track: (
    eventName: string,
    eventData?: Record<string, AnalyticsPropertyValue>
  ) => void;
}

declare global {
  interface Window {
    umami?: UmamiTracker;
  }
}

const VALID_EVENT_NAME_REGEX = /^[a-z][a-z0-9_]{0,39}$/;
const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '::1', '0.0.0.0']);

/**
 * Validates that an event or property name uses portable snake_case
 * compatible with Umami, PostHog, and GA4 (<= 40 chars).
 */
export function isValidEventName(name: string): boolean {
  return VALID_EVENT_NAME_REGEX.test(name);
}

/**
 * Strips undefined values and non-finite numbers so event payloads remain
 * flat, clean, and portable across analytics providers.
 */
export function sanitizeEventProps(
  props?: AnalyticsEventProps
): Record<string, AnalyticsPropertyValue> {
  if (!props) {
    return {};
  }

  const sanitized: Record<string, AnalyticsPropertyValue> = {};
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined) continue;
    if (typeof value === 'number' && !Number.isFinite(value)) continue;
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

/**
 * Returns false in SSR, on local hostnames, or when the user has opted out
 * via Umami's standard `localStorage.setItem('umami.disabled', '1')` flag.
 */
export function isAnalyticsEnabled(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }

  if (LOCAL_HOSTNAMES.has(window.location.hostname)) {
    return false;
  }

  try {
    if (window.localStorage.getItem('umami.disabled') === '1') {
      return false;
    }
  } catch {
    // Ignore storage access errors in restricted browsing contexts.
  }

  return typeof window.umami?.track === 'function';
}

/**
 * Sends a custom analytics event through the configured provider (currently Umami Cloud).
 * Swapping to PostHog or GA4 later only requires changing the provider call below.
 */
export function trackEvent(eventName: string, props?: AnalyticsEventProps): void {
  if (!isValidEventName(eventName)) {
    if (typeof console !== 'undefined' && typeof console.warn === 'function') {
      console.warn(
        `[analytics] Skipped invalid event name "${eventName}". Use snake_case (max 40 chars).`
      );
    }
    return;
  }

  if (!isAnalyticsEnabled()) {
    return;
  }

  const sanitized = sanitizeEventProps(props);
  try {
    if (Object.keys(sanitized).length > 0) {
      window.umami?.track(eventName, sanitized);
    } else {
      window.umami?.track(eventName);
    }
  } catch {
    // Never let analytics errors interrupt user flows.
  }
}
