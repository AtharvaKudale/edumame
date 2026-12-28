import type { Route } from "next";
import Link from "next/link";

import { Card, CardContent } from "@/components/ui/card";

type StatCardProps = { label: string; value: string | number; href?: Route; note?: string };

export function StatCard({ label, value, href, note }: StatCardProps) {
  return (
    <Card className="relative">
      <CardContent className="space-y-1">
        <p className="text-sm text-muted-foreground">
          {href ? (
            <Link href={href} className="after:absolute after:inset-0 hover:underline">
              {label}
            </Link>
          ) : (
            label
          )}
        </p>
        <p className="text-2xl font-semibold tabular-nums">{value}</p>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
      </CardContent>
    </Card>
  );
}
