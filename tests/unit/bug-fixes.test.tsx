import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FormField } from "@/components/forms/fields";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { TablePagination } from "@/components/shared/table-pagination";
import { MarkedPaper } from "@/features/marking/marked-paper";
import type { PenMark } from "@/features/marking/values";
import { unwrap } from "@/lib/errors";

vi.mock("@/features/marking/actions", () => ({ savePenMarks: vi.fn() }));
vi.mock("@/lib/pdf", () => ({
  renderPages: async function* () {
    const canvas = {
      width: 100,
      height: 100,
      toBlob: (done: (blob: Blob) => void) => done(new Blob()),
    };
    yield { canvas, count: 1 };
  },
}));
afterEach(() => vi.unstubAllGlobals());

describe("a list page past the end", () => {
  it("is empty instead of an error, and leads back", () => {
    const error = { code: "PGRST103", message: "Requested range not satisfiable" };
    expect(unwrap<string[] | null>({ data: null, error })).toEqual([]);
    render(
      <TablePagination
        page={99}
        pageSize={20}
        total={0}
        getHref={(page) => `/fees?page=${page}` as never}
      />,
    );
    expect(screen.getByRole("link", { name: "First page" })).toHaveAttribute(
      "href",
      "/fees?page=1",
    );
  });
});

describe("forms", () => {
  const options = [{ value: "a", label: "Maths" }];

  it("keeps a saved choice that is no longer offered", () => {
    render(
      <FormField
        field={{ type: "select", name: "x", label: "Course", options, defaultValue: "old" }}
      />,
    );
    expect(screen.getByRole("combobox")).toHaveValue("old");
    render(
      <FormField
        field={{
          type: "checkboxes",
          name: "y",
          label: "Subjects",
          options,
          defaultValues: ["old"],
        }}
      />,
    );
    expect(screen.getByRole("checkbox", { name: /no longer offered/ })).toBeChecked();
  });

  it("adds nothing when the choice is offered or empty", () => {
    render(
      <FormField
        field={{ type: "select", name: "x", label: "Course", options, defaultValue: "a" }}
      />,
    );
    expect(screen.getAllByRole("option")).toHaveLength(2);
  });

  it("can require a choice in a toolbar", () => {
    render(
      <ListToolbar
        action={"/x" as never}
        filters={[{ type: "select", name: "class", label: "Class", options, required: true }]}
      />,
    );
    expect(screen.getByRole("combobox", { name: "Class" })).toBeRequired();
  });
});

describe("marking with the pen", () => {
  it("brings an erased mark back, and leaves older marks alone", async () => {
    vi.stubGlobal("fetch", async () => new Response("x"));
    vi.stubGlobal(
      "URL",
      Object.assign(URL, { createObjectURL: () => "blob:1", revokeObjectURL: () => {} }),
    );
    const tick = (x: number): PenMark => ({ tool: "tick", color: "red", points: [x, 0.5] });
    render(
      <MarkedPaper
        fileUrl="/f"
        submissionId="s"
        answerId={null}
        canWrite
        initial={{ 1: [tick(0.1), tick(0.2)] }}
      />,
    );
    const marks = await screen.findByRole("img", { name: "Marks on page 1: 2" });
    const undo = screen.getByRole("button", { name: "Undo" });
    expect(undo).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Eraser" }));
    fireEvent.pointerDown(marks.querySelector("g")!);
    expect(marks).toHaveAccessibleName("Marks on page 1: 1");
    fireEvent.click(undo);
    expect(marks).toHaveAccessibleName("Marks on page 1: 2");
    expect(undo).toBeDisabled();
  });
});
