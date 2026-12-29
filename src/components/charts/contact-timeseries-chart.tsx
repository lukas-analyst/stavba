"use client";

import { useMemo, useState } from "react";
import { useTranslations, useLocale } from "next-intl";
import {
  Bar,
  Brush,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Clock, CalendarDays, CalendarRange, Calendar } from "lucide-react";
import { SegmentedButton } from "@/components/ui/segmented-button";
import { formatCurrency, formatNumber, toBcp47 } from "@/lib/format";
import {
  bucketContactTimeseries,
  type ContactTimeseriesGranularity,
} from "@/lib/contact-timeseries";
import type { ContactTimeseriesData } from "@/lib/api";
import type { Locale } from "@/i18n/config";

// =====================================================================
// ContactTimeseriesChart — dynamický graf Čas × Finance v detailu kontaktu
// ---------------------------------------------------------------------
// Nahrazuje statické dlaždice „Souhrn času a financí".
//
//   - Levá osa (fialová): vykázaný čas — hodiny NEBO dny (přepínač).
//     Hodiny = čisté hodiny na osobu (workerCount ignorován),
//     dny = součet rozsahů položek (překryvy se sčítají).
//   - Pravá osa (amber): zaplacená částka (amountConverted, projektová měna).
//   - Osa X: datum — dny / měsíce (default) / roky.
//   - Brush: posuvník času pod grafem (zúžení + posun okna).
//
// Bucketing běží na klientovi (src/lib/contact-timeseries.ts) — přepínání
// granularity/jednotky je okamžité bez refetche.
//
// Detailní pravidla: docs/TESTS/contact-timeseries-chart.md
// Unit testy: tests/unit/contact-timeseries.test.ts
// =====================================================================

// Barvy konzistentní se SpendingTrendChart (hodiny/violet, finance/amber).
const COLOR_TIME = "#8b5cf6";
const COLOR_PAID = "#f59e0b";

type TimeUnit = "hours" | "days";

/** Label bucketu pro osu X podle granularity (UTC — bez posunu zónou). */
function bucketLabel(
  startIso: string,
  granularity: ContactTimeseriesGranularity,
  locale: Locale,
): string {
  // startIso je "YYYY-MM-DD" — Date ho parsuje jako UTC půlnoc.
  const dt = new Date(startIso);
  if (granularity === "year") {
    return new Intl.DateTimeFormat(toBcp47(locale), {
      year: "numeric",
      timeZone: "UTC",
    }).format(dt);
  }
  if (granularity === "month") {
    return new Intl.DateTimeFormat(toBcp47(locale), {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(dt);
  }
  return new Intl.DateTimeFormat(toBcp47(locale), {
    day: "numeric",
    month: "numeric",
    timeZone: "UTC",
  }).format(dt);
}

export function ContactTimeseriesChart({
  data,
  projectCurrency = "CZK",
}: {
  data: ContactTimeseriesData;
  /** Projektová měna pro formát částek (labely pravé osy + tooltip). */
  projectCurrency?: string;
}) {
  const t = useTranslations("tabs.contacts.detail.chart");
  const locale = useLocale() as Locale;

  // Výchozí stav (test B2): jednotka hodiny, granularity měsíce.
  const [unit, setUnit] = useState<TimeUnit>("hours");
  const [granularity, setGranularity] = useState<ContactTimeseriesGranularity>("month");

  // Bucketing na klientovi — memoizovaný, přepínání granularity
  // nepůsobí refetch (test C7).
  const buckets = useMemo(
    () => bucketContactTimeseries(data.entries, data.payments, granularity),
    [data, granularity],
  );

  const chartData = useMemo(
    () =>
      buckets.map((b) => ({
        key: b.key,
        label: bucketLabel(b.start, granularity, locale),
        time: unit === "hours" ? b.hours : b.days,
        paid: b.paid,
      })),
    [buckets, granularity, unit, locale],
  );

  const timeSeriesName = unit === "hours" ? t("series.hours") : t("series.days");
  const paidSeriesName = t("series.paid");

  // `key` přemountuje chart při změně granularity/jednotky → Brush se
  // vrátí na celý rozsah (test C6 — žádný rozbitý stav po přepnutí).
  const chartKey = `${granularity}-${unit}`;

  return (
    <div className="space-y-3">
      {/* Toolbar: jednotka času + granularity osy X (na mobilu pod sebou) */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <SegmentedButton
          size="sm"
          value={unit}
          onChange={(v) => setUnit(v as TimeUnit)}
          options={[
            { value: "hours", label: t("unit.hours"), icon: Clock },
            { value: "days", label: t("unit.days"), icon: CalendarDays },
          ]}
        />
        <SegmentedButton
          size="sm"
          value={granularity}
          onChange={(v) => setGranularity(v as ContactTimeseriesGranularity)}
          options={[
            { value: "day", label: t("granularity.day"), icon: CalendarDays },
            { value: "month", label: t("granularity.month"), icon: CalendarRange },
            { value: "year", label: t("granularity.year"), icon: Calendar },
          ]}
        />
      </div>

      {/* Graf + Brush. ResponsiveContainer drží výšku ~260 px + Brush 28 px. */}
      <div className="h-[290px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            key={chartKey}
            data={chartData}
            margin={{ top: 8, right: 4, left: 0, bottom: 0 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="var(--border)"
              vertical={false}
            />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 10 }}
              interval="preserveEnd"
              minTickGap={8}
              axisLine={false}
              tickLine={false}
            />
            {/* Levá osa: vykázaný čas (hodiny/dny) */}
            <YAxis
              yAxisId="time"
              orientation="left"
              tick={{ fontSize: 10, fill: COLOR_TIME }}
              tickFormatter={(v: number) =>
                unit === "hours" ? `${Math.round(v)}` : `${v}`
              }
              axisLine={false}
              tickLine={false}
              width={34}
              allowDecimals={false}
            />
            {/* Pravá osa: zaplaceno (projektová měna, kompaktně) */}
            <YAxis
              yAxisId="paid"
              orientation="right"
              tick={{ fontSize: 10, fill: COLOR_PAID }}
              tickFormatter={(v: number) =>
                Math.abs(v) >= 1000
                  ? `${(v / 1000).toFixed(Math.abs(v) >= 10000 ? 0 : 1)}k`
                  : `${Math.round(v)}`
              }
              axisLine={false}
              tickLine={false}
              width={36}
              allowDecimals={false}
            />
            <Tooltip
              formatter={(v: number, name: string) => {
                if (name === paidSeriesName) {
                  return [formatCurrency(v, projectCurrency, locale), paidSeriesName];
                }
                return [
                  unit === "hours"
                    ? formatNumber(v, " h", locale)
                    : formatNumber(v, "", locale),
                  timeSeriesName,
                ];
              }}
              contentStyle={{
                backgroundColor: "var(--popover)",
                border: "1px solid var(--border)",
                borderRadius: "8px",
                fontSize: "12px",
              }}
              labelStyle={{ fontSize: 11, fontWeight: 600 }}
            />
            {/* Zaplaceno: sloupce (amber) */}
            <Bar
              yAxisId="paid"
              dataKey="paid"
              name={paidSeriesName}
              fill={COLOR_PAID}
              fillOpacity={0.75}
              radius={[3, 3, 0, 0]}
              maxBarSize={28}
            />
            {/* Čas: linka (violet) */}
            <Line
              yAxisId="time"
              type="monotone"
              dataKey="time"
              name={timeSeriesName}
              stroke={COLOR_TIME}
              strokeWidth={2}
              dot={{ r: 2, fill: COLOR_TIME }}
              activeDot={{ r: 4 }}
            />
            {/* Posuvník času — zúžení + posun okna (test C4/C5) */}
            <Brush
              dataKey="label"
              height={28}
              travellerWidth={8}
              stroke={COLOR_TIME}
              fill="var(--popover)"
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
