import type { Route } from "next";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { getPageRange } from "@/lib/pagination";

type TablePaginationProps = {
  page: number;
  pageSize: number;
  total: number;
  getHref: (page: number) => Route;
};

export function TablePagination({ page, pageSize, total, getHref }: TablePaginationProps) {
  const { first, last, pageCount } = getPageRange({ page, pageSize, total });

  const step = (label: string, target: number) => {
    const isAvailable = target >= 1 && target <= pageCount;
    return isAvailable ? (
      <Button asChild variant="outline" size="sm">
        <Link href={getHref(target)}>{label}</Link>
      </Button>
    ) : (
      <Button variant="outline" size="sm" disabled>
        {label}
      </Button>
    );
  };

  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-4">
      <p className="text-sm text-muted-foreground tabular-nums">
        {page > pageCount
          ? "Nothing on this page"
          : total === 0
            ? "No records"
            : `${first}–${last} of ${total}`}
      </p>
      <div className="flex gap-2">
        {page > pageCount ? (
          step("First page", 1)
        ) : (
          <>
            {step("Previous", page - 1)}
            {step("Next", page + 1)}
          </>
        )}
      </div>
    </nav>
  );
}
