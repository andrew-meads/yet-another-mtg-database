"use client";

import { useStoredState } from "./useStoredState";

/**
 * Like useState, but persisted to sessionStorage: the value survives client-side
 * navigation and reloads, but each browser tab starts fresh. Used for "where was I"
 * view state (current results page, toggles) that shouldn't follow the user across tabs.
 *
 * SSR'd UI whose first frame reads this must guard with `useMounted()`.
 */
export function useSessionStorage<T>(
  key: string,
  initialValue: T
): [T, (value: T | ((prev: T) => T)) => void] {
  return useStoredState("sessionStorage", key, initialValue);
}
