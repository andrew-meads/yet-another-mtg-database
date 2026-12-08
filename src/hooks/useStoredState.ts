"use client";

import { useState } from "react";

/** Which Web Storage area a {@link useStoredState} value lives in. */
export type StorageArea = "localStorage" | "sessionStorage";

/**
 * Like useState, but persisted as JSON under `key` in the given Web Storage area.
 * The stored value (if any) seeds the initial state; every set writes it back.
 * Storage errors (unavailable, quota, bad JSON) fall back to in-memory state.
 *
 * Prefer the {@link useLocalStorage} / {@link useSessionStorage} wrappers.
 */
export function useStoredState<T>(
  area: StorageArea,
  key: string,
  initialValue: T
): [T, (value: T | ((prev: T) => T)) => void] {
  const [storedValue, setStoredValue] = useState<T>(() => {
    if (typeof window === "undefined") return initialValue;
    try {
      const item = window[area].getItem(key);
      return item ? JSON.parse(item) : initialValue;
    } catch (error) {
      console.warn(`Error reading ${area} key "${key}":`, error);
      return initialValue;
    }
  });

  const setValue = (value: T | ((prev: T) => T)) => {
    try {
      const valueToStore = value instanceof Function ? value(storedValue) : value;
      setStoredValue(valueToStore);
      if (typeof window !== "undefined") {
        window[area].setItem(key, JSON.stringify(valueToStore));
      }
    } catch (error) {
      console.warn(`Error setting ${area} key "${key}":`, error);
    }
  };

  return [storedValue, setValue];
}
