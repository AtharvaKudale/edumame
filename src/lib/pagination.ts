type PageInput = { page: number; pageSize: number; total: number };

/** One-based record range shown on a page, for "21–40 of 135". */
export function getPageRange({ page, pageSize, total }: PageInput) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), pageCount);
  return {
    pageCount,
    first: total === 0 ? 0 : (current - 1) * pageSize + 1,
    last: Math.min(current * pageSize, total),
  };
}
