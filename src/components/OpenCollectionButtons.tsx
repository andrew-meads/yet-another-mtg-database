"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger
} from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { useOpenEntitiesContext } from "@/context/OpenEntitiesContext";
import { getEntityIcon, entityHref } from "@/lib/collectionUtils";
import { OpenEntitySummary } from "@/types/Deck";
import { FolderNode, buildFolderTree, compareNames } from "@/lib/folders";
import { X, Star, Pin, ChevronDown, CirclePlus, Folder } from "lucide-react";
import { useEntityButtonDropTarget } from "@/hooks/drag-drop/useEntityButtonDropTarget";
import { useDragLayer } from "react-dnd";
import { useLayoutEffect, useRef, useState } from "react";
import { Separator } from "./ui/separator";
import { clsx } from "cn";

/** Gap between the inline buttons (Tailwind `gap-2`), used when fitting them. */
const BUTTON_GAP_PX = 8;

/**
 * How many of `items` (in order) fit, side by side with `gap` between them, in
 * `available` pixels. Pure, so the fitting rule is unit-testable without a layout engine.
 */
export function countFitting(widths: number[], available: number, gap: number): number {
  let used = 0;
  for (let i = 0; i < widths.length; i++) {
    used += widths[i] + (i > 0 ? gap : 0);
    if (used > available) return i;
  }
  return widths.length;
}

/**
 * The app-bar entities: pinned collections/decks render inline as drop targets; every
 * collection and deck — pinned or not — is also listed in a "More" dropdown
 * (navigable, but not drop targets), where pins can be toggled.
 *
 * Pinned buttons that don't fit the bar's width are hidden rather than allowed to slide
 * under the controls to their right; they stay reachable through "More". All of them
 * stay mounted (the overflowed ones absolutely positioned and `invisible`) so every
 * button's natural width can be measured whatever the bar's current width.
 */
export default function OpenCollectionButtons() {
  const { pinnedEntities, unpinnedEntities } = useOpenEntitiesContext();

  // While any card is being dragged, the divs in the inline buttons are made visible and
  // advertise themselves as drop targets (expand + dashed outline).
  // Only NEW_CARD / PHYSICAL_CARD drags exist, so a plain isDragging() is sufficient.
  const isDragging = useDragLayer((monitor) => monitor.isDragging());

  const containerRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  const [visibleCount, setVisibleCount] = useState(Infinity);
  const pinnedKey = pinnedEntities.map((e) => `${e._id}:${e.name}:${e.isActive}`).join("|");

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const fit = () => {
      // No layout (e.g. not yet attached, or jsdom): show everything.
      if (container.clientWidth === 0) {
        setVisibleCount(Infinity);
        return;
      }
      const buttons = Array.from(
        container.querySelectorAll<HTMLElement>("[data-pinned-entity-button]")
      );
      const widths = buttons.map((el) => el.getBoundingClientRect().width);
      // Everything left of the pins (the separator) plus the More menu and its gap.
      const reserved =
        (moreRef.current?.getBoundingClientRect().width ?? 0) +
        BUTTON_GAP_PX +
        (buttons[0]?.offsetLeft ?? 0);
      setVisibleCount(countFitting(widths, container.clientWidth - reserved, BUTTON_GAP_PX));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(container);
    return () => observer.disconnect();
  }, [pinnedKey]);

  if (pinnedEntities.length === 0 && unpinnedEntities.length === 0) return null;

  const overflowedIds = new Set(pinnedEntities.slice(visibleCount).map((e) => e._id));

  return (
    <div ref={containerRef} className="relative flex min-w-0 flex-1 items-center gap-2">
      <Separator orientation="vertical" className="bg-foreground/20 mx-1 h-6! shrink-0" />
      {pinnedEntities.map((entity) => (
        <OpenEntityButton
          key={entity._id}
          entity={entity}
          isDragging={isDragging}
          overflowed={overflowedIds.has(entity._id)}
        />
      ))}
      <div ref={moreRef} className="shrink-0">
        <MoreEntitiesMenu
          entities={[...pinnedEntities, ...unpinnedEntities]}
          overflowedIds={overflowedIds}
        />
      </div>
    </div>
  );
}

interface OpenEntityButtonProps {
  entity: OpenEntitySummary;
  isDragging: boolean;
  /** Doesn't fit the bar: kept mounted for measuring, but hidden and inert. */
  overflowed: boolean;
}

function OpenEntityButton({ entity, isDragging, overflowed }: OpenEntityButtonProps) {
  const pathname = usePathname();
  const { setActiveEntity, unpinEntity } = useOpenEntitiesContext();
  const href = entityHref(entity);
  const variant = pathname === href ? "default" : "outline";

  const { isOver, dropRef } = useEntityButtonDropTarget(entity);
  // The active entity is always pinned, so it has no unpin affordances.
  const isActiveEntity = entity.isActive === true;

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          data-testid={`open-entity-${entity._id}`}
          data-pinned-entity-button=""
          data-overflowed={overflowed ? "" : undefined}
          aria-hidden={overflowed || undefined}
          inert={overflowed}
          className={clsx(
            "flex shrink-0 transition-all",
            overflowed ? "invisible absolute top-0 left-0" : "relative"
          )}
        >
          <Button
            variant={variant}
            size="sm"
            className={clsx(
              "gap-1.5 transition-all",
              !isActiveEntity && "rounded-r-none border-r-0 pr-1.5",
              isDragging && "rounded-b-none"
            )}
            asChild
          >
            <Link href={href}>
              <span>{getEntityIcon(entity.kind)}</span>
              <span>{entity.name}</span>
              {isActiveEntity && (
                <>
                  <Star className="size-3 fill-current" aria-hidden />
                  <span className="sr-only">(active)</span>
                </>
              )}
            </Link>
          </Button>
          {!isActiveEntity && (
            <Button
              variant={variant}
              size="sm"
              onClick={() => unpinEntity(entity._id)}
              className={clsx(
                "w-7 rounded-l-none border-l-0 px-0 opacity-80 hover:opacity-100",
                isDragging && "rounded-b-none"
              )}
              aria-label={`Unpin ${entity.name}`}
              title={`Unpin ${entity.name}`}
            >
              <X className="size-3.5" />
            </Button>
          )}

          {/* Drop zone — absolutely positioned below the button. Invisible and
              non-interactive until a drag starts, then becomes a labelled target. */}
          <div
            ref={dropRef}
            data-testid={`drop-zone-${entity._id}`}
            data-drag-active={isDragging && !overflowed ? "" : undefined}
            className={clsx(
              "absolute top-full left-0 h-20 w-full rounded-b-md border-x border-b",
              (!isDragging || overflowed) && "pointer-events-none invisible",
              isOver
                ? "border-primary bg-primary/50"
                : "border-primary/50 bg-primary/20 border-dashed"
            )}
          >
            <div className="flex h-full items-center justify-center">
              <CirclePlus
                className={clsx(
                  "size-5 transition-colors",
                  isOver ? "text-primary" : "text-primary/50"
                )}
              />
            </div>
          </div>
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent>
        {isActiveEntity ? (
          <ContextMenuItem disabled>Active {entity.kind}s stay pinned</ContextMenuItem>
        ) : (
          <>
            <ContextMenuItem onClick={() => setActiveEntity(entity)}>Make active</ContextMenuItem>
            <ContextMenuItem onClick={() => unpinEntity(entity._id)}>
              Unpin from bar
            </ContextMenuItem>
          </>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
}

interface MoreEntitiesMenuProps {
  entities: OpenEntitySummary[];
  /** Pinned entities whose inline button didn't fit the bar. */
  overflowedIds: Set<string>;
}

/**
 * Dropdown holding every collection and deck, pinned or not, arranged by
 * folder: each folder is a submenu (subfolders nest further). Each level lists
 * folders, then collections, then decks, each alphabetically. Rows navigate on
 * click and offer an inline pin toggle (a filled pin when already pinned).
 * Rows here are intentionally not drop targets — pin an entity to make it a
 * droppable inline button.
 */
function MoreEntitiesMenu({ entities, overflowedIds }: MoreEntitiesMenuProps) {
  const pathname = usePathname();
  const { isPinned } = useOpenEntitiesContext();
  const tree = buildFolderTree(entities);
  // Highlight the trigger when the current page belongs to an entity without a visible
  // inline button (unpinned, or pinned but overflowed); otherwise that button is.
  const containsCurrentPage = entities.some(
    (e) => (!isPinned(e._id) || overflowedIds.has(e._id)) && pathname === entityHref(e)
  );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant={containsCurrentPage ? "default" : "outline"}
          size="sm"
          className="shrink-0 gap-1"
          data-testid="open-entities-more"
        >
          More
          <span className="text-xs opacity-70">({entities.length})</span>
          <ChevronDown className="size-3" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <FolderMenuContents node={tree} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const byName = (a: OpenEntitySummary, b: OpenEntitySummary) => compareNames(a.name, b.name);

/**
 * One level of the More menu: subfolders first, then collections, then decks,
 * each alphabetically (the folder tree already orders its folders).
 */
function FolderMenuContents({ node }: { node: FolderNode<OpenEntitySummary> }) {
  const collections = node.entities.filter((e) => e.kind === "collection").sort(byName);
  const decks = node.entities.filter((e) => e.kind === "deck").sort(byName);

  return (
    <>
      {node.folders.map((folder) => (
        <FolderSubmenu key={folder.name} node={folder} />
      ))}
      {node.folders.length > 0 && node.entities.length > 0 && <DropdownMenuSeparator />}
      <MoreEntitiesGroup label="Collections" entities={collections} />
      {collections.length > 0 && decks.length > 0 && <DropdownMenuSeparator />}
      <MoreEntitiesGroup label="Decks" entities={decks} />
    </>
  );
}

function containsHref(node: FolderNode<OpenEntitySummary>, href: string): boolean {
  return (
    node.entities.some((e) => entityHref(e) === href) ||
    node.folders.some((f) => containsHref(f, href))
  );
}

function FolderSubmenu({ node }: { node: FolderNode<OpenEntitySummary> }) {
  const pathname = usePathname();

  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger
        data-testid={`open-entities-folder-${node.path.join("/")}`}
        className={clsx(containsHref(node, pathname) && "bg-accent")}
      >
        <Folder className="size-4" />
        <span className="min-w-0 flex-1 truncate">{node.name}</span>
        <span className="text-muted-foreground text-xs tabular-nums">{node.totalCount}</span>
      </DropdownMenuSubTrigger>
      {/* Portalled so the submenu isn't clipped by the (transformed) parent menu. */}
      <DropdownMenuPortal>
        <DropdownMenuSubContent className="min-w-56">
          <FolderMenuContents node={node} />
        </DropdownMenuSubContent>
      </DropdownMenuPortal>
    </DropdownMenuSub>
  );
}

function MoreEntitiesGroup({ label, entities }: { label: string; entities: OpenEntitySummary[] }) {
  const pathname = usePathname();
  const { isPinned, pinEntity, unpinEntity } = useOpenEntitiesContext();

  if (entities.length === 0) return null;

  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel className="text-muted-foreground text-xs">{label}</DropdownMenuLabel>
      {entities.map((entity) => {
        const href = entityHref(entity);
        const pinned = isPinned(entity._id);
        // The active entity is always pinned, so its pin can't be toggled off.
        const isActiveEntity = entity.isActive === true;
        const pinLabel = isActiveEntity
          ? `${entity.name} is active and always pinned`
          : pinned
            ? `Unpin ${entity.name}`
            : `Pin ${entity.name}`;
        return (
          <div
            key={entity._id}
            data-testid={`open-entity-menu-${entity._id}`}
            className="flex items-center gap-1 pr-1"
          >
            <DropdownMenuItem
              asChild
              className={clsx("min-w-0 flex-1", pathname === href && "bg-accent")}
            >
              <Link href={href}>
                <span>{getEntityIcon(entity.kind)}</span>
                <span className="truncate">{entity.name}</span>
              </Link>
            </DropdownMenuItem>
            <button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (pinned) unpinEntity(entity._id);
                else pinEntity(entity);
              }}
              disabled={isActiveEntity}
              className="hover:bg-accent rounded-sm p-1.5 transition-colors disabled:pointer-events-none disabled:opacity-50"
              aria-label={pinLabel}
              aria-pressed={pinned}
              title={pinLabel}
              data-testid={`pin-toggle-${entity._id}`}
            >
              <Pin className={clsx("size-3.5", pinned && "fill-current")} />
            </button>
          </div>
        );
      })}
    </DropdownMenuGroup>
  );
}
