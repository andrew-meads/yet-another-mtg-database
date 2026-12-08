import { describe, it, expect } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useSessionStorage } from "@/hooks/useSessionStorage";

describe("useSessionStorage", () => {
  it("falls back to the initial value when nothing is stored", () => {
    const { result } = renderHook(() => useSessionStorage("page", 1));
    expect(result.current[0]).toBe(1);
  });

  it("persists writes to sessionStorage (not localStorage)", () => {
    const { result } = renderHook(() => useSessionStorage<number>("page", 1));
    act(() => result.current[1](4));
    expect(result.current[0]).toBe(4);
    expect(window.sessionStorage.getItem("page")).toBe("4");
    expect(window.localStorage.getItem("page")).toBeNull();
  });

  it("hydrates from the stored value on the next mount", () => {
    const first = renderHook(() => useSessionStorage<boolean>("flag", false));
    act(() => first.result.current[1]((v) => !v));
    first.unmount();

    const { result } = renderHook(() => useSessionStorage<boolean>("flag", false));
    expect(result.current[0]).toBe(true);
  });
});
