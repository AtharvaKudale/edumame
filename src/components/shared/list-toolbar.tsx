import Form from "next/form";
import type { Route } from "next";
import { SearchIcon } from "lucide-react";

import type { Option } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

export type Filter =
  | {
      type: "select";
      name: string;
      label: string;
      value?: string;
      options: readonly Option[];
      /** Leaves out "all". */ required?: boolean;
    }
  | { type: "date"; name: string; label: string; value?: string };

type ListToolbarProps = {
  action: Route;
  /** Set to show a search box. */
  search?: { value: string; label: string };
  filters?: readonly Filter[];
  hidden?: Record<string, string>;
};

/** Search and filters live in the address, so a view can be shared and reloaded. */
export function ListToolbar({ action, search, filters = [], hidden = {} }: ListToolbarProps) {
  return (
    <Form action={action} className="flex flex-wrap items-end gap-2">
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {search && (
        <Input
          type="search"
          name="q"
          defaultValue={search.value}
          aria-label={search.label}
          placeholder={search.label}
          className="w-full sm:w-64"
        />
      )}
      {filters.map((filter) =>
        filter.type === "select" ? (
          <NativeSelect
            key={filter.name}
            name={filter.name}
            aria-label={filter.label}
            required={filter.required}
            defaultValue={filter.value ?? ""}
          >
            <NativeSelectOption value="" disabled={filter.required}>
              {filter.required ? `Choose: ${filter.label}` : `${filter.label}: all`}
            </NativeSelectOption>
            {filter.options.map((option) => (
              <NativeSelectOption key={option.value} value={option.value}>
                {option.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        ) : (
          <label key={filter.name} className="text-xs text-muted-foreground">
            {filter.label}
            <Input
              type="date"
              name={filter.name}
              defaultValue={filter.value}
              className="text-foreground"
            />
          </label>
        ),
      )}
      <Button type="submit" variant="outline">
        <SearchIcon aria-hidden />
        Apply
      </Button>
    </Form>
  );
}
