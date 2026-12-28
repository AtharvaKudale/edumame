import { EmptyState } from "@/components/shared/empty-state";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { WEEKDAYS } from "@/config/weekdays";
import { formatTime } from "@/lib/format";

type WeekEntry = {
  id: string;
  weekday: number;
  startsAt: string;
  endsAt: string;
  title: string;
  details: readonly (string | null | undefined)[];
  action?: React.ReactNode;
};

export function WeekView({ entries }: { entries: readonly WeekEntry[] }) {
  if (entries.length === 0) return <EmptyState title="No classes on the timetable" />;
  const days = WEEKDAYS.map((name, index) => ({
    name,
    entries: entries
      .filter(({ weekday }) => weekday === index + 1)
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
  })).filter((day) => day.entries.length > 0);

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {days.map((day) => (
        <Card key={day.name}>
          <CardHeader>
            <CardTitle>
              <h2>{day.name}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {day.entries.map((entry) => (
                <li key={entry.id} className="flex items-start gap-3 py-2 text-sm">
                  <span className="w-28 shrink-0 text-muted-foreground tabular-nums">
                    {formatTime(entry.startsAt)} to {formatTime(entry.endsAt)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{entry.title}</span>
                    <span className="block text-xs text-muted-foreground">
                      {entry.details.filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  {entry.action}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
