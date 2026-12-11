"use client";

import { useEffect, useState } from "react";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { ArrowDownAZ, ArrowUpAZ } from "lucide-react";
import CardSearchBar from "@/components/search/CardSearchBar";

export type SortField =
  | "name"
  | "cmc"
  | "power"
  | "toughness"
  | "rarity"
  | "set"
  | "color"
  | "identity";

export interface SearchControlsValues {
  q: string;
  order: SortField;
  dir: "asc" | "desc";
  pageLen: number;
  owned: boolean;
  useDefaultFilters: boolean;
}

export interface SearchControlsProps {
  initial?: Partial<SearchControlsValues>;
  onChange?: (values: SearchControlsValues) => void;
  className?: string;
  compact?: boolean;
  /** Extra toolbar items, placed after the sort and page-size controls. */
  children?: React.ReactNode;
}

const ORDER_FIELDS: { value: SortField; label: string }[] = [
  { value: "name", label: "Name" },
  { value: "cmc", label: "Mana Value" },
  { value: "power", label: "Power" },
  { value: "toughness", label: "Toughness" },
  { value: "rarity", label: "Rarity" },
  { value: "set", label: "Set" },
  { value: "color", label: "Colors" },
  { value: "identity", label: "Color Identity" }
];

const PAGE_LENGTHS = [25, 50, 100, 200];

export default function SearchControls({
  initial,
  onChange,
  className,
  compact,
  children
}: SearchControlsProps) {
  const [q, setQ] = useState(initial?.q ?? "");
  const [order, setOrder] = useState<SortField>(initial?.order ?? "name");
  const [dir, setDir] = useState<"asc" | "desc">(initial?.dir ?? "asc");
  const [pageLen, setPageLen] = useState<number>(initial?.pageLen ?? 100);
  const [owned, setOwned] = useState<boolean>(initial?.owned ?? false);
  const [useDefaultFilters, setUseDefaultFilters] = useState<boolean>(
    initial?.useDefaultFilters ?? true
  );

  // Emit changes (`q` is already debounced by CardSearchBar).
  useEffect(() => {
    onChange?.({ q, useDefaultFilters, order, dir, pageLen, owned });
  }, [q, order, dir, pageLen, owned, onChange, useDefaultFilters]);

  return (
    <div className={cn("flex w-full flex-col gap-3", className)}>
      <div>
        <Label htmlFor="search-q" className="sr-only">
          Search
        </Label>
        <CardSearchBar
          initialQuery={initial?.q ?? ""}
          onQueryChange={setQ}
          compact={compact}
          showOwned
          owned={owned}
          onOwnedChange={setOwned}
          showDefaultFilters
          useDefaultFilters={useDefaultFilters}
          onDefaultFiltersChange={setUseDefaultFilters}
        />
      </div>

      {/* One toolbar row: sorting and page size on the left, the caller's extras
          (add defaults, pagination) after them. */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-2">
          <Label htmlFor="search-order" className="text-muted-foreground font-normal">
            Sort by
          </Label>
          <Select value={order} onValueChange={(v) => setOrder(v as SortField)}>
            <SelectTrigger id="search-order" size="sm" className="w-40">
              <SelectValue placeholder="Order" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectLabel>Order by</SelectLabel>
                {ORDER_FIELDS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <Select value={dir} onValueChange={(v) => setDir(v as "asc" | "desc")}>
            <SelectTrigger id="search-dir" size="sm" className="w-28" aria-label="Direction">
              <SelectValue placeholder="Direction" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="asc">
                <ArrowDownAZ className="size-5" />
                Asc
              </SelectItem>
              <SelectItem value="desc">
                <ArrowUpAZ className="size-5" />
                Desc
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-2">
          <Label htmlFor="search-page-length" className="text-muted-foreground font-normal">
            Per page
          </Label>
          <Select value={String(pageLen)} onValueChange={(v) => setPageLen(parseInt(v, 10))}>
            <SelectTrigger id="search-page-length" size="sm" className="w-20">
              <SelectValue placeholder="Page length" />
            </SelectTrigger>
            <SelectContent>
              {PAGE_LENGTHS.map((len) => (
                <SelectItem key={len} value={String(len)}>
                  {len}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {children}
      </div>
    </div>
  );
}
