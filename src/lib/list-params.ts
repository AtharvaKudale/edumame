import type { Route } from "next";

import { listParamsSchema } from "@/lib/validations/common";

export const PAGE_SIZE = 20;

export type SearchParams = Record<string, string | string[] | undefined>;

/** Reads the page, search and filters of a list page from its address. */
export function readListParams(searchParams: SearchParams) {
  const { page, q } = listParamsSchema.parse(searchParams);
  const from = (page - 1) * PAGE_SIZE;
  const single = (name: string) => {
    const value = searchParams[name];
    return typeof value === "string" && value !== "" ? value : undefined;
  };
  return { page, q, from, to: from + PAGE_SIZE - 1, get: single };
}

/** Accepts a filter only when it is one of the known values. */
export const oneOf = <T extends string>(value: string | undefined, allowed: readonly T[]) =>
  allowed.find((option) => option === value);

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const isUuid = (value: string | undefined): value is string =>
  value !== undefined && UUID.test(value);

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
export function isIsoDate(value: string | undefined): value is string {
  if (value === undefined || !ISO_DATE.test(value)) return false;
  // JavaScript reads 31 February as 3 March, and the database refuses it.
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Search text for a PostgREST ilike filter, without its special characters. */
export const likePattern = (query: string) => `%${query.replace(/[%_\\,()"*:]/g, " ").trim()}%`;

export function pageHref(path: string, searchParams: SearchParams) {
  return (page: number): Route => {
    const params = new URLSearchParams();
    for (const [name, value] of Object.entries(searchParams)) {
      if (typeof value === "string" && value !== "" && name !== "page") params.set(name, value);
    }
    if (page > 1) params.set("page", String(page));
    const query = params.toString();
    return (query ? `${path}?${query}` : path) as Route;
  };
}
