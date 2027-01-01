import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

export type DataTableColumn<Row> = {
  id: string;
  header: string;
  cell: (row: Row) => React.ReactNode;
  /** Use "end" for amounts and counts. */
  align?: "start" | "end";
};

type DataTableProps<Row> = {
  /** Read by screen readers to identify the table. */
  caption: string;
  columns: readonly DataTableColumn<Row>[];
  rows: readonly Row[];
  getRowKey: (row: Row) => string;
  emptyState: React.ReactNode;
  isLoading?: boolean;
};

const LOADING_ROWS = 5;

/** Presents one page of rows. Filtering, sorting and paging run in the database. */
export function DataTable<Row>({
  caption,
  columns,
  rows,
  getRowKey,
  emptyState,
  isLoading = false,
}: DataTableProps<Row>) {
  const alignment = (column: DataTableColumn<Row>) =>
    cn(column.align === "end" && "text-right tabular-nums");

  return (
    <div className="stacked-table overflow-hidden rounded-xl border bg-card" aria-busy={isLoading}>
      {/* The roles stay when a phone shows each row as a card. */}
      <Table role="table">
        <TableCaption className="sr-only">{caption}</TableCaption>
        <TableHeader role="rowgroup">
          <TableRow role="row">
            {columns.map((column) => (
              <TableHead
                key={column.id}
                role="columnheader"
                scope="col"
                className={alignment(column)}
              >
                {column.header}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody role="rowgroup">
          {isLoading ? (
            Array.from({ length: LOADING_ROWS }, (_, index) => (
              <TableRow role="row" key={index}>
                {columns.map((column) => (
                  <TableCell key={column.id} role="cell" data-label={column.header}>
                    <Skeleton
                      className={cn("h-4 w-full max-w-32", column.align === "end" && "ml-auto")}
                    />
                  </TableCell>
                ))}
              </TableRow>
            ))
          ) : rows.length === 0 ? (
            <TableRow role="row" className="hover:bg-transparent">
              <TableCell role="cell" colSpan={columns.length}>
                {emptyState}
              </TableCell>
            </TableRow>
          ) : (
            rows.map((row) => (
              <TableRow role="row" key={getRowKey(row)}>
                {columns.map((column) => (
                  <TableCell
                    key={column.id}
                    role="cell"
                    data-label={column.header}
                    className={alignment(column)}
                  >
                    {column.cell(row)}
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}
