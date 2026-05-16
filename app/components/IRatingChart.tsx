"use client";

import Link from "next/link";
import { useState, useMemo } from "react";
import { ResponsiveLine } from "@nivo/line";
import type { IRatingHistory } from "@/lib/iracing";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { CHART_KEY_TO_EXPLORER_CATEGORY, dashboardHref } from "@/lib/dashboard-url";

interface Props {
  data: IRatingHistory | null;
  error?: string;
}

const SERIES_CONFIG = [
  { key: "oval",      label: "Oval",        color: "#DF4601" },
  { key: "road",      label: "Sports Car",  color: "#22C55E" },
  { key: "sportsCar", label: "Formula Car", color: "#A855F7" },
] as const;

const CHART_THEME = {
  background: "transparent",
  text: { fill: "#9CA3AF", fontSize: 11 },
  axis: {
    domain: { line: { stroke: "#2A2A2A" } },
    ticks: { line: { stroke: "transparent" }, text: { fill: "#6B7280", fontSize: 10 } },
    legend: { text: { fill: "#9CA3AF", fontSize: 11 } },
  },
  grid: { line: { stroke: "#1F1F1F", strokeDasharray: "4 4" } },
  crosshair: { line: { stroke: "#444", strokeWidth: 1, strokeDasharray: "4 4" } },
};

function formatDate(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00");
  return d.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
}

export default function IRatingChart({ data, error }: Props) {
  const [hidden, setHidden] = useState<Set<string>>(new Set());

  const toggle = (key: string) =>
    setHidden((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });

  const nivoData = useMemo(() => {
    if (!data) return [];
    return SERIES_CONFIG
      .map(({ key, label, color }) => {
        const pts = data.series
          .filter((d) => d[key] !== undefined && d[key] !== null)
          .map((d) => ({ x: d.date, y: d[key] as number }));
        return { seriesKey: key, id: label, color, data: pts };
      })
      .filter((s) => s.data.length > 0 && !hidden.has(s.seriesKey))
      // Nivo spreads each series into child props; `key` must not appear on that object (React 19).
      .map(({ id, color, data: pts }) => ({ id, color, data: pts }));
  }, [data, hidden]);

  const present = useMemo(() => {
    if (!data) return new Set<string>();
    return new Set(
      SERIES_CONFIG
        .filter(({ key }) => data.series.some((d) => d[key] !== undefined))
        .map(({ key }) => key)
    );
  }, [data]);

  const chartSummary = useMemo(() => {
    if (!data || data.series.length === 0) return "No iRating history data points loaded.";
    const last = data.series[data.series.length - 1];
    const parts = SERIES_CONFIG.filter(({ key }) => present.has(key)).map(({ key, label }) => {
      const v = last[key];
      if (v == null) return `${label}: no recent value`;
      return `${label} ${Number(v).toLocaleString()} iRating at last date`;
    });
    return `iRating over time: ${parts.join(", ")}. Use the line chart for exact dates or open Search and filters to see races by discipline.`;
  }, [data, present]);

  if (error) {
    return (
      <Card className="bg-[#1A1A1A] border-white/5">
        <CardContent className="p-6">
          <p className="text-[#EF4444] m-0">Failed to load iRating history: {error}</p>
        </CardContent>
      </Card>
    );
  }

  if (!data) {
    return (
      <Card className="bg-[#1A1A1A] border-white/5">
        <CardContent className="p-6">
          <Skeleton className="h-5 w-36 mb-5 bg-white/5" />
          <Skeleton className="h-[280px] w-full bg-white/5 rounded-lg" />
        </CardContent>
      </Card>
    );
  }

  if (present.size === 0) {
    return (
      <Card className="bg-[#1A1A1A] border-white/5">
        <CardContent className="p-6">
          <CardTitle className="text-[#F5F5F5] text-[17px] font-bold mb-2">iRating History</CardTitle>
          <p className="text-[#9CA3AF] text-[13px] m-0 leading-relaxed">
            No iRating samples were returned for this account yet. After your next official races, this chart will
            update automatically.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="bg-[#1A1A1A] border-white/5">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <CardTitle id="irating-chart-title" className="text-[#F5F5F5] text-[17px] font-bold">
            iRating History
          </CardTitle>

          {/* Category toggles */}
          <div className="flex gap-2 flex-wrap">
            {SERIES_CONFIG.filter(({ key }) => present.has(key)).map(({ key, label, color }) => {
              const isHidden = hidden.has(key);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => toggle(key)}
                  className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-all border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4601]/90 focus-visible:ring-offset-2 focus-visible:ring-offset-[#1A1A1A]"
                  style={{
                    backgroundColor: isHidden ? "transparent" : `${color}18`,
                    borderColor: isHidden ? "#333" : `${color}60`,
                    color: isHidden ? "#555" : color,
                  }}
                >
                  <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: isHidden ? "#444" : color }} />
                  {label}
                </button>
              );
            })}
          </div>
        </div>
        <p className="text-[11px] text-[#6B7280] m-0 mt-2">
          Open in Search &amp; filters:{" "}
          {SERIES_CONFIG.filter(({ key }) => present.has(key)).map(({ key, label }, i, arr) => {
            const cat = CHART_KEY_TO_EXPLORER_CATEGORY[key];
            return (
              <span key={key}>
                <Link
                  href={dashboardHref("explorer", { categories: [cat] })}
                  className="text-[#DF4601] hover:underline font-medium"
                >
                  {label}
                </Link>
                {i < arr.length - 1 ? " · " : ""}
              </span>
            );
          })}
        </p>
      </CardHeader>

      <CardContent className="pt-0 pb-4 px-2">
        <p id="irating-chart-summary" className="sr-only">
          {chartSummary}
        </p>
        <div
          style={{ height: 300 }}
          role="img"
          aria-labelledby="irating-chart-title irating-chart-summary"
        >
          {nivoData.length === 0 ? (
            <div
              className="h-full flex flex-col items-center justify-center text-[#9CA3AF] text-sm text-center px-4"
              role="status"
            >
              All series are hidden — turn a category back on above, or open Search &amp; filters for race-level data.
            </div>
          ) : (
            <ResponsiveLine
              data={nivoData}
              theme={CHART_THEME}
              margin={{ top: 12, right: 24, bottom: 48, left: 58 }}
              xScale={{ type: "time", format: "%Y-%m-%d", precision: "day" }}
              xFormat="time:%Y-%m-%d"
              yScale={{ type: "linear", min: "auto", max: "auto", stacked: false }}
              curve="monotoneX"
              colors={(d) => {
                const cfg = SERIES_CONFIG.find((s) => s.label === d.id);
                return cfg?.color ?? "#9CA3AF";
              }}
              lineWidth={2}
              enablePoints={false}
              enableArea
              areaOpacity={0.08}
              enableGridX={false}
              gridYValues={5}
              axisLeft={{
                tickSize: 0,
                tickPadding: 10,
                tickValues: 5,
                format: (v: number) => v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v),
              }}
              axisBottom={{
                tickSize: 0,
                tickPadding: 10,
                tickValues: 6,
                format: (v: Date) => formatDate(v.toISOString().slice(0, 10)),
              }}
              useMesh
              tooltip={({ point }) => {
                const date = String(point.data.xFormatted);
                const val = point.data.y as number;
                const color = point.seriesColor;
                return (
                  <div className="bg-[#111] border border-white/10 rounded-lg px-3 py-2 text-xs shadow-xl">
                    <div className="text-[#9CA3AF] mb-1">{formatDate(date)}</div>
                    <div className="flex items-center gap-2 font-semibold">
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
                      <span className="text-[#F5F5F5]">{point.seriesId}</span>
                      <span style={{ color }}>{val.toLocaleString()}</span>
                    </div>
                  </div>
                );
              }}
              legends={[
                {
                  anchor: "bottom",
                  direction: "row",
                  justify: false,
                  translateY: 44,
                  itemWidth: 110,
                  itemHeight: 16,
                  itemTextColor: "#9CA3AF",
                  symbolSize: 8,
                  symbolShape: "circle",
                },
              ]}
            />
          )}
        </div>
      </CardContent>
    </Card>
  );
}
