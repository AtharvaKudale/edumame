import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { DataTable, type DataTableColumn } from "@/components/shared/data-table";

type Row = { id: string; name: string };
const columns: DataTableColumn<Row>[] = [{ id: "name", header: "Name", cell: (row) => row.name }];
const props = {
  caption: "People",
  columns,
  getRowKey: (row: Row) => row.id,
  emptyState: "Nobody yet",
};

describe("DataTable", () => {
  it("renders rows in a labelled table", () => {
    render(<DataTable {...props} rows={[{ id: "1", name: "Asha" }]} />);
    expect(screen.getByRole("table", { name: "People" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Asha" })).toBeInTheDocument();
    expect(screen.queryByText("Nobody yet")).not.toBeInTheDocument();
  });

  it("shows the empty state only when loading has finished", () => {
    const { rerender } = render(<DataTable {...props} rows={[]} isLoading />);
    expect(screen.queryByText("Nobody yet")).not.toBeInTheDocument();
    rerender(<DataTable {...props} rows={[]} />);
    expect(screen.getByText("Nobody yet")).toBeInTheDocument();
  });
});
