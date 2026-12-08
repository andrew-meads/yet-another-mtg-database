"use client";

import { useStoredState } from "./useStoredState";

/**
 * A hook that works like useState but persists the value to localStorage.
 *
 * If a value exists in localStorage for the given key, it will be used as the initial value.
 * Whenever the setter is called, the value is automatically saved to localStorage.
 *
 * @param key - The localStorage key to use
 * @param initialValue - The initial value to use if no value exists in localStorage
 * @returns A tuple of [value, setValue] similar to useState
 */
export function useLocalStorage<T>(
  key: string,
  initialValue: T
): [T, (value: T | ((prev: T) => T)) => void] {
  return useStoredState("localStorage", key, initialValue);
}
