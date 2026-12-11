"use client";

import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import TagInput from "@/components/TagInput";
import CardAttributePickers from "@/components/CardAttributePickers";
import { useSearchAddMeta } from "@/context/SearchAddMetaContext";
import { useRetrieveTags } from "@/hooks/react-query/useRetrieveTags";
import { FINISH_LABELS } from "@/lib/cardAttributes";
import { ChevronDown, PackagePlus } from "lucide-react";

/**
 * The notes, tags, finish and condition given to every copy added from the search page.
 * Laid out as one column for the `SearchAddMetaButton` popover.
 */
export default function SearchAddMetaInput() {
  const { notes, tags, finish, condition, setNotes, setTags, setFinish, setCondition } =
    useSearchAddMeta();
  const { data: predefinedTags = [] } = useRetrieveTags();

  return (
    <FieldGroup className="flex flex-col gap-4">
      <Field>
        <FieldLabel>Finish &amp; condition</FieldLabel>
        <FieldContent>
          <CardAttributePickers
            finish={finish}
            condition={condition}
            onFinishChange={setFinish}
            onConditionChange={setCondition}
            size="sm"
          />
        </FieldContent>
      </Field>
      <Field>
        <FieldLabel htmlFor="search-add-notes">Notes</FieldLabel>
        <FieldContent>
          <Input
            id="search-add-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. signed, altered..."
          />
        </FieldContent>
      </Field>
      <Field>
        <FieldLabel htmlFor="search-add-tags">Tags</FieldLabel>
        <FieldContent>
          <TagInput
            id="search-add-tags"
            value={tags}
            predefinedTags={predefinedTags}
            onChange={setTags}
          />
        </FieldContent>
      </Field>
    </FieldGroup>
  );
}

/**
 * Toolbar button summarising what new copies get ("Adding as Foil · LP · 2 tags"),
 * opening `SearchAddMetaInput` in a popover. These are defaults for adding cards, not
 * search filters, so they stay out of the way until wanted.
 */
export function SearchAddMetaButton() {
  const { notes, tags, finish, condition } = useSearchAddMeta();
  const extras = [
    notes.trim() && "notes",
    tags.length > 0 && `${tags.length} ${tags.length === 1 ? "tag" : "tags"}`
  ].filter(Boolean);
  const summary = [FINISH_LABELS[finish], condition, ...extras].join(" · ");

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" data-testid="search-add-meta-button">
          <PackagePlus aria-hidden />
          <span className="text-muted-foreground font-normal">Adding as</span>
          {summary}
          <ChevronDown className="size-3.5 opacity-60" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80">
        <div className="mb-4 space-y-1">
          <h2 className="text-sm font-semibold">New copies</h2>
          <FieldDescription>Applied to every card you add from search.</FieldDescription>
        </div>
        <SearchAddMetaInput />
      </PopoverContent>
    </Popover>
  );
}
