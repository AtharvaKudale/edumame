"use client";

import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatMoney } from "@/lib/format";

type TrendChartProps = {
  /** Says what is plotted, so a single series needs no legend. */
  title: string;
  kind: "bar" | "line";
  data: readonly { label: string; value: number }[];
  unit?: "percent" | { currency: string };
};

const compact = new Intl.NumberFormat("en-IN", { notation: "compact" });

/** One series over time. The page shows the same numbers in a table. */
export function TrendChart({ title, kind, data, unit }: TrendChartProps) {
  if (data.length === 0) return null;
  const config = { value: { label: title, color: "var(--chart-1)" } } satisfies ChartConfig;
  const format = (value: number) =>
    unit === "percent"
      ? `${value}%`
      : unit
        ? formatMoney(value, unit.currency)
        : value.toLocaleString("en-IN");
  const parts = (
    <>
      <CartesianGrid vertical={false} />
      <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={24} />
      <YAxis
        width={48}
        tickLine={false}
        axisLine={false}
        allowDecimals={false}
        domain={unit === "percent" ? [0, 100] : undefined}
        tickFormatter={(value: number) =>
          unit === "percent" ? `${value}%` : compact.format(value)
        }
      />
      <ChartTooltip
        content={
          <ChartTooltipContent
            formatter={(value) => (
              <span className="font-medium tabular-nums">{format(Number(value))}</span>
            )}
          />
        }
      />
    </>
  );
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          <h2>{title}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ChartContainer config={config} className="aspect-auto h-56 w-full">
          {kind === "bar" ? (
            <BarChart data={[...data]} accessibilityLayer>
              {parts}
              <Bar
                dataKey="value"
                fill="var(--color-value)"
                maxBarSize={24}
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          ) : (
            <LineChart data={[...data]} accessibilityLayer>
              {parts}
              <Line
                dataKey="value"
                stroke="var(--color-value)"
                strokeWidth={2}
                dot={data.length < 15 ? { r: 4, fill: "var(--color-value)" } : false}
                activeDot={{ r: 5 }}
              />
            </LineChart>
          )}
        </ChartContainer>
      </CardContent>
    </Card>
  );
}
