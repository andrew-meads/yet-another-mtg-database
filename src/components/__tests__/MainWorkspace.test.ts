import { describe, it, expect } from "vitest";
import { storedDetailsWidth } from "@/components/MainWorkspace";

describe("storedDetailsWidth", () => {
  it("reads the saved percentage", () => {
    expect(storedDetailsWidth(32)).toBe(32);
  });

  it("reads the pre-v4 [details, content] array", () => {
    expect(storedDetailsWidth([25, 75])).toBe(25);
  });

  it("falls back to 20% for missing, collapsed or out-of-range values", () => {
    for (const bad of [undefined, null, "30", 0, 5, 95, [0, 100], []]) {
      expect(storedDetailsWidth(bad)).toBe(20);
    }
  });
});
