import { describe, it, expect } from "vitest";
import { renderHook } from "@testing-library/react";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

describe("useDocumentTitle", () => {
  it("sets the suffixed title while mounted and restores the previous one after", () => {
    document.title = "My cards · YAMTG DB";
    const { rerender, unmount } = renderHook(({ t }) => useDocumentTitle(t), {
      initialProps: { t: "Burn" as string | undefined }
    });
    expect(document.title).toBe("Burn · YAMTG DB");

    rerender({ t: "Burn v2" });
    expect(document.title).toBe("Burn v2 · YAMTG DB");

    unmount();
    expect(document.title).toBe("My cards · YAMTG DB");
  });

  it("leaves the title alone while the name is still loading", () => {
    document.title = "My cards · YAMTG DB";
    renderHook(() => useDocumentTitle(undefined));
    expect(document.title).toBe("My cards · YAMTG DB");
  });
});
