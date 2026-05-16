"use client";

import { useMemo } from "react";
import { ResponsiveLine } from "@nivo/line";
import { ResponsiveBar } from "@nivo/bar";
import { ResponsiveScatterPlot } from "@nivo/scatterplot";
import type { RaceResult } from "@/lib/iracing";

interface Props {
  rows: RaceResult[];
}

const CHART_THEME = {
  background: "transparent",
  text: { fill: "#9CA3AF", fontSize: 11 },
  axis: {
    domain: { line: { stroke: "#2A2A2A" } },
    ticks: { line: { stroke: "#2A2A2A" }, text: { fill: "#6B7280", fontSize: 10 } },
    legend: { text: { fill: "#9CA3AF", fontSize: 11 } },
  },
  grid: { line: { stroke: "#1F1F1F", strokeDasharray: "3 3" } },
  tooltip: {
    container: {
      background: "#111",
      color: "#F5F5F5",
      fontSize: 12,
      borderRadius: 8,
      border: "1px solid #333",
      boxShadow: "0 4px 16px rgba(0,0,0,0.5)",
    },
  },
  crosshair: { line: { stroke: "#444" } },
};

function ChartCard({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="bg-[#111] rounded-xl p-4 border border-white/5">
      <div className="mb-1 text-[13px] font-semibold text-[#F5F5F5]">{title}</div>
      {subtitle && <div className="mb-4 text-[11px] text-[#6B7280]">{subtitle}</div>}
      {!subtitle && <div className="mb-4" />}
      {children}
    </div>
  );
}

function hasIRatingDelta(race: RaceResult): boolean {
  return race.iRatingBefore > 0 || race.iRatingAfter > 0 || race.iRatingChange !== 0;
}

function formatDelta(value: number): string {
  return value > 0 ? `+${value.toLocaleString()}` : value.toLocaleString();
}

export default function TrackAnalytics({ rows }: Props) {
  const sorted = useMemo(() => [...rows].sort((a, b) => a.date.localeCompare(b.date)), [rows]);

  // Finish position over time
  const finishLineData = useMemo(() => [{
    id: "Finish",
    color: "#DF4601",
    data: sorted.map((r, i) => ({ x: i + 1, y: r.finishPos, race: r })),
  }], [sorted]);

  // Start vs Finish scatter
  const scatterData = useMemo(() => {
    const gained = sorted.filter(r => r.startPos > r.finishPos).map(r => ({ x: r.startPos, y: r.finishPos, race: r }));
    const lost = sorted.filter(r => r.startPos < r.finishPos).map(r => ({ x: r.startPos, y: r.finishPos, race: r }));
    const held = sorted.filter(r => r.startPos === r.finishPos).map(r => ({ x: r.startPos, y: r.finishPos, race: r }));
    return [
      { id: "Gained", color: "#22C55E", data: gained },
      { id: "Lost", color: "#EF4444", data: lost },
      { id: "Held", color: "#6B7280", data: held },
    ].filter(s => s.data.length > 0);
  }, [sorted]);

  // Incidents bar chart
  const incidentsData = useMemo(() =>
    sorted.map((r, i) => ({
      race: i + 1,
      label: r.date,
      incidents: r.incidents,
      color: r.incidents > 4 ? "#EF4444" : r.incidents === 0 ? "#22C55E" : "#F59E0B",
    })),
    [sorted]
  );

  const ratedRaces = useMemo(() =>
    sorted
      .map((race, index) => ({ race, raceNumber: index + 1 }))
      .filter(({ race }) => hasIRatingDelta(race)),
    [sorted]
  );

  const irLineData = useMemo(() => {
    let runningTotal = 0;
    return [{
      id: "Net iR",
      color: "#DF4601",
      data: ratedRaces.map(({ race, raceNumber }) => {
        runningTotal += race.iRatingChange;
        return { x: raceNumber, y: runningTotal, race, runningTotal };
      }),
    }];
  }, [ratedRaces]);

  const irBarData = useMemo(() =>
    ratedRaces.map(({ race, raceNumber }) => ({
      race: raceNumber,
      label: race.date,
      change: race.iRatingChange,
      before: race.iRatingBefore,
      after: race.iRatingAfter,
      color: race.iRatingChange > 0 ? "#22C55E" : race.iRatingChange < 0 ? "#EF4444" : "#6B7280",
    })),
    [ratedRaces]
  );

  const cumulativeIRValues = useMemo(
    () => irLineData[0]?.data.map((point) => point.y) ?? [],
    [irLineData]
  );
  const maxPos = useMemo(() => Math.max(...sorted.map(r => Math.max(r.startPos, r.finishPos)), 10), [sorted]);
  const avgFinish = sorted.length ? Math.round(sorted.reduce((s, r) => s + r.finishPos, 0) / sorted.length) : "—";
  const avgInc = sorted.length ? (sorted.reduce((s, r) => s + r.incidents, 0) / sorted.length).toFixed(2) : "—";
  const gained = sorted.filter(r => r.startPos > r.finishPos).length;
  const pctGained = sorted.length ? ((gained / sorted.length) * 100).toFixed(0) : "—";
  const netIR = ratedRaces.reduce((sum, { race }) => sum + race.iRatingChange, 0);
  const avgIR = ratedRaces.length ? Math.round(netIR / ratedRaces.length) : 0;
  const irMin = cumulativeIRValues.length ? Math.min(0, ...cumulativeIRValues) : 0;
  const irMax = cumulativeIRValues.length ? Math.max(0, ...cumulativeIRValues) : 0;
  const irPadding = Math.max(10, Math.ceil((irMax - irMin) * 0.12));

  if (sorted.length < 2) {
    return (
      <div className="py-12 text-center text-[#6B7280] text-sm">
        Need at least 2 races to show analytics.
      </div>
    );
  }

  return (
    <div className="space-y-4 p-5">
      {/* Summary row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-2">
        {[
          { label: "Avg Finish", value: `P${avgFinish}` },
          { label: "Positions Gained", value: `${pctGained}% of races` },
          { label: "Net iR", value: ratedRaces.length ? `${formatDelta(netIR)} (${formatDelta(avgIR)} avg)` : "—" },
          { label: "Avg Incidents", value: avgInc },
        ].map(({ label, value }) => (
          <div key={label} className="bg-[#111] rounded-lg p-3 border border-white/5 text-center">
            <div className="text-[#6B7280] text-[10px] uppercase tracking-wider mb-1">{label}</div>
            <div className="text-[#DF4601] text-[16px] font-bold">{value}</div>
          </div>
        ))}
      </div>

      {/* Finish position over time */}
      <ChartCard
        title="Finish Position Over Time"
        subtitle="P1 at top — lower is better. Each point is one race in chronological order."
      >
        <div style={{ height: 220 }}>
          <ResponsiveLine
            data={finishLineData}
            theme={CHART_THEME}
            margin={{ top: 10, right: 20, bottom: 30, left: 40 }}
            xScale={{ type: "linear", min: 1, max: sorted.length }}
            yScale={{ type: "linear", min: 1, max: maxPos, reverse: true }}
            curve="monotoneX"
            colors={["#DF4601"]}
            lineWidth={2}
            pointSize={sorted.length > 20 ? 4 : 7}
            pointColor="#DF4601"
            pointBorderWidth={2}
            pointBorderColor="#0D0D0D"
            enableArea
            areaOpacity={0.12}
            enableGridX={false}
            gridYValues={5}
            axisLeft={{
              tickSize: 0,
              tickPadding: 8,
              tickValues: 5,
              format: (v) => `P${v}`,
            }}
            axisBottom={{
              tickSize: 0,
              tickPadding: 8,
              legend: "Race #",
              legendOffset: 26,
              legendPosition: "middle",
              tickValues: Math.min(sorted.length, 8),
            }}
            tooltip={({ point }) => {
              const r = (point.data as { race: RaceResult }).race;
              return (
                <div className="bg-[#111] border border-white/10 rounded-lg px-3 py-2 text-xs">
                  <div className="text-[#9CA3AF] mb-0.5">{r.date}</div>
                  <div className="text-[#F5F5F5] font-semibold">P{r.finishPos} <span className="text-[#9CA3AF] font-normal">from P{r.startPos}</span></div>
                  <div className="text-[#9CA3AF]">{r.incidents}x inc</div>
                </div>
              );
            }}
            useMesh
          />
        </div>
      </ChartCard>

      {/* iRating gain/loss */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <ChartCard
          title="Net iR Trend"
          subtitle="Cumulative iRating gain/loss for rated races in this selection."
        >
          {ratedRaces.length > 0 ? (
            <div style={{ height: 220 }}>
              <ResponsiveLine
                data={irLineData}
                theme={CHART_THEME}
                margin={{ top: 10, right: 20, bottom: 30, left: 48 }}
                xScale={{ type: "linear", min: 1, max: sorted.length }}
                yScale={{ type: "linear", min: irMin - irPadding, max: irMax + irPadding }}
                curve="monotoneX"
                colors={["#DF4601"]}
                lineWidth={2}
                pointSize={ratedRaces.length > 20 ? 4 : 7}
                pointColor="#DF4601"
                pointBorderWidth={2}
                pointBorderColor="#0D0D0D"
                enableArea
                areaBaselineValue={0}
                areaOpacity={0.1}
                enableGridX={false}
                axisLeft={{
                  tickSize: 0,
                  tickPadding: 8,
                  tickValues: 5,
                  format: (v) => formatDelta(Number(v)),
                }}
                axisBottom={{
                  tickSize: 0,
                  tickPadding: 8,
                  legend: "Race #",
                  legendOffset: 26,
                  legendPosition: "middle",
                  tickValues: Math.min(sorted.length, 8),
                }}
                tooltip={({ point }) => {
                  const data = point.data as { race: RaceResult; runningTotal: number };
                  return (
                    <div className="bg-[#111] border border-white/10 rounded-lg px-3 py-2 text-xs">
                      <div className="text-[#9CA3AF] mb-0.5">{data.race.date}</div>
                      <div className="text-[#F5F5F5] font-semibold">{formatDelta(data.race.iRatingChange)} iR this race</div>
                      <div className="text-[#9CA3AF]">{formatDelta(data.runningTotal)} iR net</div>
                    </div>
                  );
                }}
                useMesh
              />
            </div>
          ) : (
            <div className="h-[220px] flex items-center justify-center text-sm text-[#6B7280]">
              No iRating gain/loss data for these races yet.
            </div>
          )}
        </ChartCard>

        <ChartCard
          title="iR Gain/Loss Per Race"
          subtitle="Green = gained iRating · Red = lost iRating · Chronological order."
        >
          {ratedRaces.length > 0 ? (
            <div style={{ height: 220 }}>
              <ResponsiveBar
                data={irBarData}
                theme={CHART_THEME}
                keys={["change"]}
                indexBy="race"
                margin={{ top: 10, right: 20, bottom: 30, left: 48 }}
                padding={0.3}
                colors={({ data }) => (data as { color: string }).color}
                axisLeft={{
                  tickSize: 0,
                  tickPadding: 8,
                  tickValues: 5,
                  format: (v) => formatDelta(Number(v)),
                }}
                axisBottom={{
                  tickSize: 0,
                  tickPadding: 8,
                  legend: "Race # (oldest → newest)",
                  legendOffset: 26,
                  legendPosition: "middle",
                  tickValues: Math.min(irBarData.length, 8),
                }}
                enableLabel={false}
                tooltip={({ data }) => {
                  const d = data as { label: string; change: number; before: number; after: number };
                  return (
                    <div className="bg-[#111] border border-white/10 rounded-lg px-3 py-2 text-xs">
                      <div className="text-[#9CA3AF] mb-0.5">{d.label}</div>
                      <div className="text-[#F5F5F5] font-semibold">{formatDelta(d.change)} iR</div>
                      {d.before > 0 && d.after > 0 && (
                        <div className="text-[#9CA3AF]">{d.before.toLocaleString()} → {d.after.toLocaleString()}</div>
                      )}
                    </div>
                  );
                }}
              />
            </div>
          ) : (
            <div className="h-[220px] flex items-center justify-center text-sm text-[#6B7280]">
              No iRating gain/loss data for these races yet.
            </div>
          )}
        </ChartCard>
      </div>

      {/* Start vs Finish scatter */}
      <ChartCard
        title="Start vs Finish Position"
        subtitle="Green = gained positions · Red = lost positions · Points below diagonal = good race"
      >
        <div style={{ height: 240 }}>
          <ResponsiveScatterPlot
            data={scatterData}
            theme={CHART_THEME}
            margin={{ top: 10, right: 20, bottom: 40, left: 40 }}
            xScale={{ type: "linear", min: 1, max: maxPos }}
            yScale={{ type: "linear", min: 1, max: maxPos, reverse: true }}
            colors={(d) => {
              const series = scatterData.find(s => s.id === d.serieId);
              return series?.color ?? "#6B7280";
            }}
            nodeSize={sorted.length > 30 ? 6 : 9}
            axisLeft={{
              tickSize: 0,
              tickPadding: 8,
              legend: "Finish",
              legendOffset: -32,
              legendPosition: "middle",
              format: (v) => `P${v}`,
              tickValues: 5,
            }}
            axisBottom={{
              tickSize: 0,
              tickPadding: 8,
              legend: "Start",
              legendOffset: 32,
              legendPosition: "middle",
              format: (v) => `P${v}`,
              tickValues: 5,
            }}
            tooltip={({ node }) => {
              const r = (node.data as { race: RaceResult }).race;
              const delta = r.startPos - r.finishPos;
              return (
                <div className="bg-[#111] border border-white/10 rounded-lg px-3 py-2 text-xs">
                  <div className="text-[#9CA3AF] mb-0.5">{r.date}</div>
                  <div className="text-[#F5F5F5] font-semibold">P{r.startPos} → P{r.finishPos}</div>
                  <div style={{ color: delta > 0 ? "#22C55E" : delta < 0 ? "#EF4444" : "#6B7280" }}>
                    {delta > 0 ? `+${delta} gained` : delta < 0 ? `${delta} lost` : "held"}
                  </div>
                </div>
              );
            }}
            layers={["grid", "axes", "nodes", "markers", "mesh", "legends",
              ({ xScale, yScale }) => {
                const x1 = (xScale as (v: number) => number)(1);
                const y1 = (yScale as (v: number) => number)(1);
                const xM = (xScale as (v: number) => number)(maxPos);
                const yM = (yScale as (v: number) => number)(maxPos);
                return (
                  <line x1={x1} y1={y1} x2={xM} y2={yM} stroke="#333" strokeDasharray="4 3" strokeWidth={1} />
                );
              },
            ]}
          />
        </div>
        <div className="flex gap-4 mt-2 justify-center">
          {[["#22C55E", "Gained positions"], ["#EF4444", "Lost positions"], ["#6B7280", "Held"]].map(([color, label]) => (
            <div key={label} className="flex items-center gap-1.5 text-[11px] text-[#9CA3AF]">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
              {label}
            </div>
          ))}
        </div>
      </ChartCard>

      {/* Incidents bar chart */}
      <ChartCard
        title="Incidents Per Race"
        subtitle="Chronological order · Green = clean · Amber = moderate · Red = messy (>4x)"
      >
        <div style={{ height: 180 }}>
          <ResponsiveBar
            data={incidentsData}
            theme={CHART_THEME}
            keys={["incidents"]}
            indexBy="race"
            margin={{ top: 10, right: 20, bottom: 30, left: 40 }}
            padding={0.3}
            colors={({ data }) => (data as { color: string }).color}
            axisLeft={{
              tickSize: 0,
              tickPadding: 8,
              tickValues: 4,
            }}
            axisBottom={{
              tickSize: 0,
              tickPadding: 8,
              legend: "Race # (oldest → newest)",
              legendOffset: 26,
              legendPosition: "middle",
              tickValues: Math.min(incidentsData.length, 8),
            }}
            enableLabel={false}
            tooltip={({ data }) => {
              const d = data as { label: string; incidents: number };
              return (
                <div className="bg-[#111] border border-white/10 rounded-lg px-3 py-2 text-xs">
                  <div className="text-[#9CA3AF] mb-0.5">{d.label}</div>
                  <div className="text-[#F5F5F5] font-semibold">{d.incidents}x incidents</div>
                </div>
              );
            }}
          />
        </div>
      </ChartCard>
    </div>
  );
}
