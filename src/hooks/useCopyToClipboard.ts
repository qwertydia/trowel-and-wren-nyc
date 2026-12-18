/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { copyTextToClipboard } from '../utils/clipboard';

/**
 * Copies text to the clipboard and exposes temporary `copied` confirmation state
 * that automatically resets on timeout, unmount, or when `resetKey` changes.
 */
export function useCopyToClipboard(
  resetKey?: string | null,
  durationMs: number = 2200
): { copied: boolean; copy: (text: string) => Promise<boolean> } {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    setCopied(false);
    clearTimer();
  }, [resetKey, clearTimer]);

  useEffect(() => clearTimer, [clearTimer]);

  const copy = useCallback(
    async (text: string) => {
      const ok = await copyTextToClipboard(text);
      if (ok) {
        setCopied(true);
        clearTimer();
        timerRef.current = window.setTimeout(() => {
          setCopied(false);
          timerRef.current = null;
        }, durationMs);
      }
      return ok;
    },
    [clearTimer, durationMs]
  );

  return { copied, copy };
}
