"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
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
import { FolderNode, buildFolderTree, compareNames, formatFolderPath } from "@/lib/folders";
import { X, Star, Pin, PinOff, ChevronDown, CirclePlus, Folder } from "lucide-react";
import { useEntityButtonDropTarget } from "@/hooks/drag-drop/useEntityButtonDropTarget";
import { useDragLayer } from "react-dnd";
import clsx from "clsx";
import { Separator } from "./ui/separator";

/**
 * Mobile drawer version of the app-bar entities: the pinned collections and
 * decks, then everything else, each row with make-active and pin/unpin buttons
 * and, for an entity in a folder, its folder path beneath the name.
 */
export function OpenCollectionsList() {
  const { pinnedEntities, unpinnedEntities } = useOpenEntitiesContext();

  if (pinnedEntities.length === 0 && unpinnedEntities.length === 0) return null;

  return (
    <div className="w-full space-y-1">
      {pinnedEntities.map((entity) => (
        <MobileEntityRow key={entity._id} entity={entity} />
      ))}
      {unpinnedEntities.length > 0 && (
        <>
          {pinnedEntities.length > 0 && <Separator className="my-2" />}
          <p className="text-muted-foreground px-2 text-xs font-medium">Not pinned</p>
          {unpinnedEntities.map((entity) => (
            <MobileEntityRow key={entity._id} entity={entity} />
          ))}
        </>
      )}
    </div>
  );
}

function MobileEntityRow({ entity }: { entity: OpenEntitySummary }) {
  const router = useRouter();
  const pathname = usePathname();
  const { setActiveEntity, isPinned, pinEntity, unpinEntity } = useOpenEntitiesContext();
  const href = entityHref(entity);
  const isActiveEntity = entity.isActive === true;
  const pinned = isPinned(entity._id);

  return (
    <div
      data-testid={`mobile-entity-${entity._id}`}
      className={clsx(
        "hover:bg-accent flex cursor-pointer items-center justify-between gap-2 rounded-md p-2 transition-colors",
        pathname === href && "bg-accent"
      )}
      onClick={() => router.push(href)}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span>{getEntityIcon(entity.kind)}</span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate">{entity.name}</span>
          {entity.folder && entity.folder.length > 0 && (
            <span
              className="text-muted-foreground flex min-w-0 items-center gap-1 text-xs"
              data-testid={`mobile-folder-${entity._id}`}
            >
              <Folder className="size-3 shrink-0" />
              <span className="truncate">{formatFolderPath(entity.folder)}</span>
            </span>
          )}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {isActiveEntity ? (
          <div className="rounded-sm p-1">
            <Star className="size-3 fill-current" />
          </div>
        ) : (
          <button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setActiveEntity(entity);
            }}
            className="hover:bg-accent rounded-sm p-1 transition-colors"
            aria-label={`Make ${entity.name} active`}
          >
            <Star className="size-3" />
          </button>
        )}
        {/* The active entity is always pinned, so it gets no unpin button. */}
        {!isActiveEntity && (
          <button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (pinned) unpinEntity(entity._id);
              else pinEntity(entity);
            }}
            className="hover:bg-accent rounded-sm p-1 transition-colors"
            aria-label={pinned ? `Unpin ${entity.name}` : `Pin ${entity.name}`}
          >
            {pinned ? <PinOff className="size-3" /> : <Pin className="size-3" />}
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Desktop version: pinned collections/decks render inline as drop targets; every
 * collection and deck — pinned or not — is also listed in a "More" dropdown
 * (navigable, but not drop targets), where pins can be toggled.
 */
export default function OpenCollectionButtons() {
  const { pinnedEntities, unpinnedEntities } = useOpenEntitiesContext();

  // While any card is being dragged, the divs in the inline buttons are made visible and
  // advertise themselves as drop targets (expand + dashed outline).
  // Only NEW_CARD / PHYSICAL_CARD drags exist, so a plain isDragging() is sufficient.
  const isDragging = useDragLayer((monitor) => monitor.isDragging());

  if (pinnedEntities.length === 0 && unpinnedEntities.length === 0) return null;

  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <Separator orientation="vertical" className="bg-foreground/20 mx-1 h-6! shrink-0" />
      <div className="flex min-w-0 items-center gap-2 transition-all">
        {pinnedEntities.map((entity) => (
          <OpenEntityButton key={entity._id} entity={entity} isDragging={isDragging} />
        ))}
      </div>
      <MoreEntitiesMenu entities={[...pinnedEntities, ...unpinnedEntities]} />
    </div>
  );
}

interface OpenEntityButtonProps {
  entity: OpenEntitySummary;
  isDragging: boolean;
}

function OpenEntityButton({ entity, isDragging }: OpenEntityButtonProps) {
  const pathname = usePathname();
  const { setActiveEntity, unpinEntity } = useOpenEntitiesContext();
  const href = entityHref(entity);

  const { isOver, dropRef } = useEntityButtonDropTarget(entity);
  // The active entity is always pinned, so it has no unpin affordances.
  const isActiveEntity = entity.isActive === true;

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div data-testid={`open-entity-${entity._id}`} className="relative shrink-0 transition-all">
          <Button
            variant={pathname === href ? "default" : "outline"}
            size="sm"
            className={clsx("gap-1.5 pr-2 transition-all", isDragging && "rounded-b-none")}
            asChild
          >
            <Link href={href}>
              <span>{getEntityIcon(entity.kind)}</span>
              <span>{entity.name}</span>
              {isActiveEntity ? (
                <Star className="size-3 fill-current" />
              ) : (
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    unpinEntity(entity._id);
                  }}
                  className="ml-1 rounded-sm opacity-70 transition-opacity hover:opacity-100"
                  aria-label={`Unpin ${entity.name}`}
                >
                  <X className="size-3" />
                </button>
              )}
            </Link>
          </Button>

          {/* Drop zone — absolutely positioned below the button. Invisible and
              non-interactive until a drag starts, then becomes a labelled target. */}
          <div
            ref={dropRef}
            data-testid={`drop-zone-${entity._id}`}
            data-drag-active={isDragging ? "" : undefined}
            className={clsx(
              "absolute top-full left-0 h-20 w-full rounded-b-md border-x border-b",
              !isDragging && "pointer-events-none invisible",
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
}

/**
 * Dropdown holding every collection and deck, pinned or not, arranged by
 * folder: each folder is a submenu (subfolders nest further). Each level lists
 * folders, then collections, then decks, each alphabetically. Rows navigate on
 * click and offer an inline pin toggle (a filled pin when already pinned).
 * Rows here are intentionally not drop targets — pin an entity to make it a
 * droppable inline button.
 */
function MoreEntitiesMenu({ entities }: MoreEntitiesMenuProps) {
  const pathname = usePathname();
  const { isPinned } = useOpenEntitiesContext();
  const tree = buildFolderTree(entities);
  // Highlight the trigger when the current page belongs to an entity that isn't
  // inline (a pinned one's own button is highlighted instead).
  const containsCurrentPage = entities.some((e) => !isPinned(e._id) && pathname === entityHref(e));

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
