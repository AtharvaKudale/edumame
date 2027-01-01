import { SaveIcon } from "lucide-react";

import { DetailList, Section } from "@/components/shared/details";
import { StatCard } from "@/components/shared/stat-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { AttentionPanel } from "@/features/dashboard/attention";

const COLORS = [
  ["Brand", "bg-primary text-primary-foreground"],
  ["Brand, pointed at", "bg-primary-hover text-primary-foreground"],
  ["Accent", "bg-accent text-accent-foreground"],
  ["Card", "bg-card text-card-foreground"],
  ["Page", "bg-background text-foreground"],
  ["Muted", "bg-muted text-muted-foreground"],
  ["Good", "bg-success-soft text-success-strong"],
  ["Waiting", "bg-warning-soft text-warning-strong"],
  ["Problem", "bg-error-soft text-error-strong"],
] as const;

/** The colors and the basic parts that every page is made of. */
export function DesignSamples() {
  return (
    <>
      <Section title="Colors">
        <ul className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
          {COLORS.map(([name, classes]) => (
            <li key={name} className={`rounded-lg border p-3 ${classes}`}>
              {name}
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Buttons">
        <div className="flex flex-wrap gap-2">
          <Button>
            <SaveIcon aria-hidden />
            Main
          </Button>
          <Button variant="outline">Other</Button>
          <Button variant="secondary">Quiet</Button>
          <Button variant="ghost">Plain</Button>
          <Button variant="destructive">Delete</Button>
          <Button disabled>Not now</Button>
          <Button size="sm">Small</Button>
        </div>
      </Section>
      <Section title="Fields">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="sample-name">Name</Label>
            <Input id="sample-name" placeholder="Type here" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="sample-wrong">With a mistake</Label>
            <Input id="sample-wrong" aria-invalid aria-describedby="sample-wrong-text" />
            <p id="sample-wrong-text" className="text-sm text-destructive">
              Enter a name.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="sample-choice">Choice</Label>
            <NativeSelect id="sample-choice">
              <NativeSelectOption value="a">First</NativeSelectOption>
              <NativeSelectOption value="b">Second</NativeSelectOption>
            </NativeSelect>
          </div>
          <div className="space-y-2">
            <Label htmlFor="sample-date">Date</Label>
            <Input id="sample-date" type="date" />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="sample-text">Long text</Label>
            <Textarea id="sample-text" />
          </div>
          <div className="flex items-center gap-2">
            <Checkbox id="sample-check" defaultChecked />
            <Label htmlFor="sample-check">Yes</Label>
          </div>
        </div>
      </Section>
      <Section title="States">
        <div className="flex flex-wrap gap-2">
          <StatusBadge status="paid" />
          <StatusBadge status="pending" />
          <StatusBadge status="overdue" />
          <StatusBadge status="draft" />
          <Badge>Badge</Badge>
        </div>
      </Section>
      <AttentionPanel
        items={[
          { key: "late", title: "A late thing", action: "Open", href: "/dashboard", isLate: true },
          { key: "next", title: "A thing to do", action: "Open", href: "/dashboard" },
        ]}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard label="A number" value="1,234" note="A short note" />
        <Section title="Details">
          <DetailList
            items={[
              ["Label", "Value"],
              ["Empty", null],
            ]}
          />
        </Section>
      </div>
    </>
  );
}
