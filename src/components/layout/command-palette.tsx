"use client";

import { SearchIcon, UserIcon, type LucideIcon } from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useId, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { getMenu } from "@/config/navigation";
import type { Role } from "@/config/roles";
import { WORKFLOWS } from "@/config/workflows";
import { searchRecords, type Found } from "@/features/search/actions";
import { cn } from "@/lib/utils";

type Entry = { key: string; title: string; note: string; href: Route; icon?: LucideIcon };

const PAUSE_MS = 250;

/** Opens any page, person or record by name. Also with Ctrl+K. */
export function CommandPalette({ roles }: { roles: readonly Role[] }) {
  const router = useRouter();
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [records, setRecords] = useState<{ query: string; found: Found[]; hasFailed?: boolean }>({
    query: "",
    found: [],
  });
  const [chosen, setChosen] = useState(0);

  const toggle = useEffectEvent(() => change(!isOpen));
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.ctrlKey || event.metaKey)) return;
      event.preventDefault();
      toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const text = query.trim().toLowerCase();
  useEffect(() => {
    if (text.length < 2) return;
    let isCurrent = true;
    const timer = setTimeout(() => {
      searchRecords(text).then(
        (found) => isCurrent && setRecords({ query: text, found }),
        () => isCurrent && setRecords({ query: text, found: [], hasFailed: true }),
      );
    }, PAUSE_MS);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [text]);

  function change(open: boolean) {
    setIsOpen(open);
    setQuery("");
    setChosen(0);
  }

  const { daily, more } = getMenu(roles);
  const pages = [...daily, ...more.flatMap((group) => group.items)];
  const matches = (...words: string[]) =>
    text.split(/\s+/).every((part) => words.join(" ").toLowerCase().includes(part));
  const isSearching = text.length >= 2 && records.query !== text;
  const entries: Entry[] =
    text === ""
      ? daily.map((page) => ({ ...page, key: page.href, note: page.about }))
      : [
          ...pages
            .filter((page) => matches(page.title, page.about))
            // A page with the word in its name comes before one that only mentions it.
            .sort((a, b) => Number(matches(b.title)) - Number(matches(a.title)))
            .map((page) => ({ ...page, key: page.href, note: page.about })),
          ...roles
            .flatMap((role) => WORKFLOWS[role].flatMap((flow) => flow.steps))
            .filter((step) => matches(step.text))
            .map((step) => ({ ...step, key: step.text, title: step.text, note: "Task" })),
          ...(records.query === text ? records.found : []).map((row) => ({
            ...row,
            icon: UserIcon,
          })),
        ];
  const current = Math.min(chosen, entries.length - 1);

  function open(entry: Entry | undefined) {
    if (!entry) return;
    change(false);
    router.push(entry.href);
  }

  return (
    <Dialog open={isOpen} onOpenChange={change}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          className="justify-start font-normal text-muted-foreground max-lg:w-10 max-lg:justify-center max-lg:border-transparent max-lg:px-0 lg:w-56"
        >
          <SearchIcon aria-hidden />
          <span className="flex-1 text-left max-lg:sr-only">Search</span>
          <kbd aria-hidden className="rounded border bg-muted px-1.5 text-xs max-lg:hidden">
            Ctrl K
          </kbd>
        </Button>
      </DialogTrigger>
      <DialogContent
        className="top-4 translate-y-0 gap-0 p-0 sm:top-[12vh] sm:max-w-xl"
        showCloseButton={false}
      >
        <DialogTitle className="sr-only">Search</DialogTitle>
        <DialogDescription className="sr-only">
          Type a name or a number. Use the arrow keys and Enter to open a result.
        </DialogDescription>
        <div className="flex items-center gap-3 border-b px-4">
          <SearchIcon aria-hidden className="size-4 text-muted-foreground" />
          <input
            role="combobox"
            aria-expanded
            aria-controls={`${id}-list`}
            aria-activedescendant={entries.length > 0 ? `${id}-${current}` : undefined}
            aria-label="Search pages, people and records"
            placeholder="What do you want to do?"
            autoComplete="off"
            maxLength={100}
            className="h-14 w-full bg-transparent text-base outline-none placeholder:text-muted-foreground"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setChosen(0);
            }}
            onKeyDown={(event) => {
              const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
              if (step && entries.length > 0) {
                event.preventDefault();
                const next = (current + step + entries.length) % entries.length;
                setChosen(next);
                document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: "nearest" });
              } else if (event.key === "Enter") {
                event.preventDefault();
                open(entries[current]);
              }
            }}
          />
        </div>
        <ul
          id={`${id}-list`}
          role="listbox"
          aria-label="Results"
          className="max-h-[60vh] overflow-y-auto p-2"
        >
          {entries.map((entry, index) => {
            const Icon = entry.icon ?? SearchIcon;
            return (
              <li
                key={entry.key}
                id={`${id}-${index}`}
                role="option"
                aria-selected={index === current}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-lg p-3 text-sm",
                  index === current && "bg-accent text-accent-foreground",
                )}
                onMouseMove={() => setChosen(index)}
                onClick={() => open(entry)}
              >
                <Icon aria-hidden className="size-4 shrink-0" />
                <span className="min-w-0">
                  <span className="block font-medium">{entry.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">{entry.note}</span>
                </span>
              </li>
            );
          })}
        </ul>
        <p role="status" className="px-4 pb-3 text-sm text-muted-foreground empty:hidden">
          {isSearching
            ? "Searching…"
            : text.length >= 2 && records.hasFailed
              ? "People and records cannot be searched now. Check your connection."
              : text !== "" && entries.length === 0 && "Nothing found. Try another word."}
        </p>
      </DialogContent>
    </Dialog>
  );
}
