import { describe, it, expect } from "vitest";
import { cameraErrorMessage } from "@/lib/cameraErrorMessage";

const named = (name: string) => Object.assign(new Error("x"), { name });

describe("cameraErrorMessage", () => {
  it("points a blocked permission at the browser's site settings", () => {
    expect(cameraErrorMessage(named("NotAllowedError"))).toMatch(/blocked/);
    expect(cameraErrorMessage(named("SecurityError"))).toMatch(/blocked/);
  });

  it("says there is no camera when none exists or the request can't be met", () => {
    for (const name of ["NotFoundError", "OverconstrainedError", "NotSupportedError"]) {
      expect(cameraErrorMessage(named(name))).toBe("No camera is available on this device.");
    }
  });

  it("explains a busy camera", () => {
    expect(cameraErrorMessage(named("NotReadableError"))).toMatch(/in use/);
  });

  it("falls back to a generic message for anything else", () => {
    expect(cameraErrorMessage("boom")).toBe("The camera couldn't be started.");
  });
});
