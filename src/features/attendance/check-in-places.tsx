import type { Field } from "@/components/forms/fields";
import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { Section } from "@/components/shared/details";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { savePlace } from "@/features/attendance/check-in-actions";
import { unwrap } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

export async function CheckInPlaces() {
  const supabase = await createClient();
  const rows = unwrap(
    await supabase
      .from("check_in_places")
      .select("id, name, latitude, longitude, radius_m, archived_at")
      .order("name"),
  );
  const fields = (row?: (typeof rows)[number]): Field[] => [
    ...(row ? [{ type: "hidden", name: "id", value: row.id } as const] : []),
    { type: "text", name: "name", label: "Name", required: true, defaultValue: row?.name },
    {
      type: "number",
      name: "radius_m",
      label: "Distance allowed (meters)",
      required: true,
      min: 50,
      max: 2000,
      defaultValue: row?.radius_m ?? 150,
    },
    {
      type: "text",
      name: "location",
      label: "Location",
      required: true,
      wide: true,
      placeholder: "18.520430, 73.856743",
      hint: "In Google Maps, right-click your building and press the two numbers to copy them.",
      defaultValue: row && `${row.latitude}, ${row.longitude}`,
    },
    ...(row
      ? [
          {
            type: "checkbox",
            name: "is_closed",
            label: "Not in use",
            defaultChecked: row.archived_at !== null,
          } as const,
        ]
      : []),
  ];
  return (
    <Section title="Student check-in">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-prose text-sm text-muted-foreground">
            Students near one of these places can check in with their phone. The teacher sees it on
            the attendance sheet and still decides, because a phone can report a false location.
          </p>
          <FormDialog
            trigger="Add place"
            title="Add a place"
            action={savePlace}
            fields={fields()}
          />
        </div>
        <DataTable
          caption="Check-in places"
          rows={rows}
          getRowKey={(row) => row.id}
          emptyState={
            <EmptyState title="Check-in is off" description="Add a place to turn it on." />
          }
          columns={[
            { id: "name", header: "Name", cell: (row) => row.name },
            {
              id: "location",
              header: "Location",
              cell: (row) => `${row.latitude}, ${row.longitude}`,
            },
            { id: "radius", header: "Distance", cell: (row) => `${row.radius_m} m` },
            {
              id: "status",
              header: "Status",
              cell: (row) => <StatusBadge status={row.archived_at ? "closed" : "active"} />,
            },
            {
              id: "actions",
              header: "Actions",
              align: "end",
              cell: (row) => (
                <FormDialog
                  trigger="Edit"
                  size="sm"
                  variant="outline"
                  title="Edit place"
                  action={savePlace}
                  fields={fields(row)}
                />
              ),
            },
          ]}
        />
      </div>
    </Section>
  );
}
