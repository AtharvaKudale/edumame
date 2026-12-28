import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type SectionProps = { title: string; actions?: React.ReactNode; children: React.ReactNode };

export function Section({ title, actions, children }: SectionProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
        {actions && <CardAction className="flex flex-wrap justify-end gap-2">{actions}</CardAction>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export function DetailList({
  items,
}: {
  items: readonly [label: string, value: React.ReactNode][];
}) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="text-sm break-words">{value || "–"}</dd>
        </div>
      ))}
    </dl>
  );
}
