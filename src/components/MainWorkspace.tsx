"use client";

import type React from "react";
import { useEffect } from "react";
import { usePanelRef } from "react-resizable-panels";
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from "@/components/ui/resizable";
import CardDetailsPanel from "@/components/card-details/CardDetailsPanel";
import { useCardSelection } from "@/context/CardSelectionContext";
import { useSearchDocs } from "@/context/SearchDocsContext";
import { useAiChat } from "@/context/AiChatContext";
import SearchDocsPanel from "@/components/search/SearchDocsPanel";
import AiChatPanel from "@/components/ai/AiChatPanel";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useMounted } from "@/hooks/useMounted";

/**
 * react-resizable-panels v4 makes each panel's inner element `overflow: auto`; this content
 * scrolls inside its own regions (as under v3), so the panel itself must not.
 */
const PANEL_STYLE = { overflow: "hidden" } as const;

/**
 * localStorage key for the card-details column's width (a percentage of the workspace).
 * Before react-resizable-panels v4 it held `[details, content]`; that still reads fine.
 */
const STORAGE_KEY = "layout/main-panels";
const DEFAULT_DETAILS_WIDTH = 20;

/** The remembered details width from whatever is stored, or the default. */
export function storedDetailsWidth(stored: unknown): number {
  const width = Array.isArray(stored) ? stored[0] : stored;
  return typeof width === "number" && width >= 15 && width <= 70 ? width : DEFAULT_DETAILS_WIDTH;
}

/**
 * MainWorkspace Component
 *
 * The two-pane workspace shared by the search and My Cards pages: card details on the
 * left, page content on the right, both in resizable panels whose sizes persist to
 * localStorage. Rendering waits for mount because the panel sizes come from localStorage.
 *
 * @param props - Component props
 * @param props.children - Content to display in the main workspace area
 */
export default function MainWorkspace({ children }: React.PropsWithChildren) {
  const mounted = useMounted();

  return (
    <div className="h-[calc(100vh-120px)] min-h-[600px] w-full">
      {mounted ? (
        <DesktopMainWorkspace>{children}</DesktopMainWorkspace>
      ) : (
        <div className="size-full" />
      )}
    </div>
  );
}

/**
 * DesktopMainWorkspace Component
 *
 * The resizable two-pane layout.
 *
 * Layout:
 * - Left panel: Card details (20% default width, collapsible, min 15%)
 *   - Top: Card image (45% default height)
 *   - Middle: Card locations (20% default height)
 *   - Bottom: Card text (35% default height)
 * - Right panel: Main content area (80% default width, min 30%)
 *   - Displays children (search results, collections, etc.)
 *
 * Features:
 * - Resizable panels with drag handles - user can adjust sizes
 * - Layout sizes are persisted to localStorage
 * - Left panel can be collapsed when not needed
 * - Cards are draggable in desktop mode
 * - All panels have vertical scrolling when content overflows
 *
 * @param props - Component props
 * @param props.children - Content to display in the right panel
 */
function DesktopMainWorkspace({ children }: React.PropsWithChildren) {
  const { selectedCard } = useCardSelection();
  const { open: docsOpen } = useSearchDocs();
  const { open: chatOpen } = useAiChat();
  const [stored, setStored] = useLocalStorage<number | number[]>(
    STORAGE_KEY,
    DEFAULT_DETAILS_WIDTH
  );
  const detailsWidth = storedDetailsWidth(stored);
  const detailsRef = usePanelRef();
  const hasCard = selectedCard !== null;

  // With nothing selected the details column would only hold an empty state, so it starts
  // collapsed and opens (at the remembered width) once a card is selected. Only a change
  // of hasCard acts: collapsing it by hand while a card is shown is respected.
  useEffect(() => {
    const panel = detailsRef.current;
    if (!panel) return;
    if (!hasCard) panel.collapse();
    else if (panel.isCollapsed()) panel.resize(`${detailsWidth}%`);
    // detailsWidth is read, not tracked: resizing must not re-run this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasCard]);

  return (
    <div className="flex size-full gap-2">
      <ResizablePanelGroup
        orientation="horizontal"
        onLayoutChanged={(layout) => {
          // Don't remember the collapsed state as the width to come back to.
          if (layout.details > 0) setStored(layout.details);
        }}
        className="min-w-0 flex-1 rounded-md border"
      >
        {/* Left: Card Details — image on top, tabbed text/copies/prices below (CardDetailsPanel) */}
        <ResizablePanel
          style={PANEL_STYLE}
          id="details"
          panelRef={detailsRef}
          // v4 reads bare numbers as pixels, so sizes are "%" strings.
          defaultSize={hasCard ? `${detailsWidth}%` : "0%"}
          minSize="15%"
          collapsible
          data-testid="card-details-column"
        >
          {selectedCard ? (
            <CardDetailsPanel card={selectedCard} />
          ) : (
            <div className="text-muted-foreground grid size-full place-items-center p-4">
              <div className="space-y-2 text-center">
                <div className="text-lg font-semibold">Card Details</div>
                <div className="text-sm">Select a card to see its art and rules text</div>
              </div>
            </div>
          )}
        </ResizablePanel>

        <ResizableHandle withHandle />

        {/* Right: Page content (search or other) */}
        <ResizablePanel
          style={PANEL_STYLE}
          id="content"
          defaultSize={hasCard ? `${100 - detailsWidth}%` : "100%"}
          minSize="30%"
          className="p-2"
        >
          {children}
        </ResizablePanel>
      </ResizablePanelGroup>

      {/* Docked search-syntax docs panel — reflows the workspace, never overlays it */}
      {docsOpen && <SearchDocsPanel className="w-96 max-w-[90vw] shrink-0" />}

      {/* Docked AI chat panel (only one docked panel opens at a time) */}
      {chatOpen && <AiChatPanel className="w-96 max-w-[90vw] shrink-0" />}
    </div>
  );
}
