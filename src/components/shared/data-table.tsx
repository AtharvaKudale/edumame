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
    <div className="overflow-hidden rounded-lg border bg-card" aria-busy={isLoading}>
      <Table>
        <TableCaption className="sr-only">{caption}</TableCaption>
        <TableHeader>
          <TableRow>
            {columns.map((column) => (
              <TableHead key={column.id} scope="col" className={alignment(column)}>
                {column.header}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading ? (
            Array.from({ length: LOADING_ROWS }, (_, index) => (
              <TableRow key={index}>
                {columns.map((column) => (
                  <TableCell key={column.id}>
                    <Skeleton
                      className={cn("h-4 w-full max-w-32", column.align === "end" && "ml-auto")}
                    />
                  </TableCell>
                ))}
              </TableRow>
            ))
          ) : rows.length === 0 ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={columns.length}>{emptyState}</TableCell>
            </TableRow>
          ) : (
            rows.map((row) => (
              <TableRow key={getRowKey(row)}>
                {columns.map((column) => (
                  <TableCell key={column.id} className={alignment(column)}>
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
