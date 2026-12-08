"use client";

import { RefObject, useEffect, useLayoutEffect, useRef } from "react";

export interface PersistentScrollOptions {
  /**
   * sessionStorage key to save the scroll position under. Omit to skip saving and
   * restoring (`resetKey` still scrolls to the top).
   */
  storageKey?: string;
  /**
   * True once the scroll element holds its real content. The saved position is
   * restored the first time this is true — restoring into a still-empty list would
   * just clamp to 0.
   */
  ready: boolean;
  /**
   * Identifies what the container is showing (e.g. the search + results page). When
   * it changes the container scrolls back to the top, and a saved position is only
   * restored for the same key — so a remount onto a different page also starts at
   * the top.
   */
  resetKey?: string;
}

interface SavedScroll {
  key: string | null;
  top: number;
}

function readSaved(storageKey: string): SavedScroll | null {
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedScroll>;
    const top = Number(parsed.top);
    if (!Number.isFinite(top)) return null;
    return { key: typeof parsed.key === "string" ? parsed.key : null, top };
  } catch {
    return null;
  }
}

function writeSaved(storageKey: string, saved: SavedScroll) {
  try {
    window.sessionStorage.setItem(
      storageKey,
      JSON.stringify({ key: saved.key, top: Math.round(saved.top) })
    );
  } catch {
    // Storage unavailable: the position just isn't remembered.
  }
}

/**
 * Remembers a scroll container's vertical position in sessionStorage, so leaving a
 * view and coming back (client navigation or a reload) lands where the user was,
 * and scrolls to the top when `resetKey` changes.
 */
export function usePersistentScroll(
  ref: RefObject<HTMLElement | null>,
  { storageKey, ready, resetKey }: PersistentScrollOptions
) {
  // Nothing is saved until the restore has happened (or been superseded by a reset):
  // the browser clamps scrollTop while content is still loading, and those scroll
  // events must not overwrite the position about to be restored.
  const settledRef = useRef(false);
  const prevResetKey = useRef(resetKey);
  const keyRef = useRef<string | null>(resetKey ?? null);

  // Reset first, so a resetKey change in the same commit as `ready` wins.
  useLayoutEffect(() => {
    keyRef.current = resetKey ?? null;
    if (prevResetKey.current === resetKey) return;
    prevResetKey.current = resetKey;
    settledRef.current = true;
    if (ref.current) ref.current.scrollTop = 0;
    if (storageKey) writeSaved(storageKey, { key: resetKey ?? null, top: 0 });
  }, [ref, resetKey, storageKey]);

  useLayoutEffect(() => {
    if (!ready || settledRef.current) return;
    const el = ref.current;
    if (!el) return;
    settledRef.current = true;
    if (!storageKey) return;
    const saved = readSaved(storageKey);
    if (saved && saved.key === (resetKey ?? null) && saved.top > 0) {
      el.scrollTop = saved.top;
    } else if (el.scrollTop !== 0) {
      el.scrollTop = 0;
    }
  }, [ref, ready, storageKey, resetKey]);

  useEffect(() => {
    const el = ref.current;
    if (!el || !storageKey) return;
    const onScroll = () => {
      if (settledRef.current) writeSaved(storageKey, { key: keyRef.current, top: el.scrollTop });
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
    // `ready` re-attaches in case the element only mounted once content arrived.
  }, [ref, storageKey, ready]);
}
