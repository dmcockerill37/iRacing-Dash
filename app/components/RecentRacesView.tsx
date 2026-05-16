"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ResponsiveBar } from "@nivo/bar";
import { ResponsiveLine } from "@nivo/line";
import type { RecentRace } from "@/lib/iracing";
import SessionLeaderboardDialog from "@/app/components/SessionLeaderboardDialog";

const EASE = [0.25, 0.1, 0.25, 1] as [number, number, number, number];

const KPI_STAGGER = {
  container: { animate: { transition: { staggerChildren: 0.08 } } },
  item: {
    initial: { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0, transition: { duration: 0.3, ease: EASE } },
  },
};

interface Props {
  data: RecentRace[] | null;
  error?: string;
}

// ── chart theme ──────────────────────────────────────────────────────────────

const THEME = {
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

// ── helpers ───────────────────────────────────────────────────────────────────

const CATEGORY_COLORS: Record<string, string> = {
  "Oval": "#DF4601",
  "Road": "#3B82F6",
  "Sports Car": "#22C55E",
  "Formula Car": "#A855F7",
  "Dirt Oval": "#F59E0B",
  "Dirt Road": "#EC4899",
};

function catColor(cat: string): string {
  return CATEGORY_COLORS[cat] ?? "#9CA3AF";
}

function posColor(pos: number): string {
  if (pos === 1) return "#F59E0B";
  if (pos <= 3)  return "#94A3B8";
  if (pos <= 5)  return "#22C55E";
  if (pos <= 10) return "#3B82F6";
  return "#EF4444";
}

function incColor(n: number): string {
  if (n === 0) return "#22C55E";
  if (n > 4)   return "#EF4444";
  return "#F59E0B";
}

function fmtIR(n: number): string {
  return `${n > 0 ? "+" : ""}${n.toLocaleString()}`;
}

// ── sub-components ────────────────────────────────────────────────────────────

function KPICard({ label, value, sub, color }: { label: string; value: string; sub?: string; color?: string }) {
  return (
    <div className="dashboard-card rounded-xl p-4 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#DF4601]/25">
      <div className="text-[#6B7280] text-[10px] uppercase tracking-widest mb-1">{label}</div>
      <div className="font-mono text-[22px] font-black leading-tight" style={{ color: color ?? "#F5F5F5" }}>{value}</div>
      {sub && <div className="text-[#6B7280] text-[11px] mt-0.5">{sub}</div>}
    </div>
  );
}

function ChartCard({ title, subtitle, height = 200, children }: { title: string; subtitle?: string; height?: number; children: React.ReactNode }) {
  return (
    <div className="dashboard-card rounded-xl p-4">
      <div className="text-[13px] font-semibold text-[#F5F5F5] mb-0.5">{title}</div>
      {subtitle && <div className="text-[11px] text-[#6B7280] mb-3">{subtitle}</div>}
      {!subtitle && <div className="mb-3" />}
      <div style={{ height }}>{children}</div>
    </div>
  );
}

function RaceCard({ race }: { race: RecentRace }) {
  const delta = race.startPos - race.finishPos;
  const deltaColor = delta > 0 ? "#22C55E" : delta < 0 ? "#EF4444" : "#6B7280";
  const irColor = race.iRatingChange > 0 ? "#22C55E" : race.iRatingChange < 0 ? "#EF4444" : "#6B7280";

  return (
    <div className="group dashboard-card rounded-xl overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:border-[#DF4601]/30">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 px-4 pt-4 pb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <span
              className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0"
              style={{ backgroundColor: catColor(race.category) + "22", color: catColor(race.category), border: `1px solid ${catColor(race.category)}55` }}
            >
              {race.category}
            </span>
          </div>
          <div className="text-[#F5F5F5] font-bold text-[14px] leading-snug truncate">{race.series}</div>
          <div className="text-[#9CA3AF] text-[12px] mt-0.5 truncate">{race.track}</div>
          {race.car && <div className="text-[#6B7280] text-[11px] mt-0.5 truncate">{race.car}</div>}
        </div>
        <div className="flex-shrink-0 text-center bg-[#111] border border-white/10 rounded-lg px-3 py-1.5 min-w-[52px] transition-transform group-hover:scale-105">
          <div className="text-[20px] font-extrabold leading-tight" style={{ color: race.finishPos === 1 ? "#DF4601" : "#F5F5F5" }}>
            {race.finishPos}
          </div>
          <div className="text-[10px] leading-none mt-0.5" style={{ color: race.finishPos === 1 ? "#DF4601" : "#6B7280" }}>
            {race.finishPos === 1 ? "WIN" : "finish"}
          </div>
        </div>
      </div>

      <div className="mx-4 border-t border-white/5" />

      {/* Stats row */}
      <div className="grid grid-cols-4 divide-x divide-white/5">
        <StatCell label="Start" value={`P${race.startPos}`} />
        <StatCell label="±Pos" value={delta === 0 ? "—" : `${delta > 0 ? "+" : ""}${delta}`} color={deltaColor} />
        <StatCell label="iRating" value={fmtIR(race.iRatingChange)} color={irColor} />
        <StatCell label="Inc" value={`${race.incidents}x`} color={incColor(race.incidents)} />
      </div>

      <div className="border-t border-white/5" />

      {/* Footer */}
      <div className="grid grid-cols-2 divide-x divide-white/5">
        <StatCell label="Date" value={race.date} muted />
        <StatCell label="iR after" value={race.iRatingAfter > 0 ? race.iRatingAfter.toLocaleString() : "—"} muted />
      </div>
    </div>
  );
}

function StatCell({ label, value, color, muted }: { label: string; value: string; color?: string; muted?: boolean }) {
  return (
    <div className="flex flex-col items-center justify-center py-2.5 px-2">
      <div className="font-bold text-[14px] leading-tight" style={{ color: color ?? (muted ? "#9CA3AF" : "#F5F5F5") }}>
        {value}
      </div>
      <div className="text-[10px] text-[#6B7280] uppercase tracking-wider mt-0.5">{label}</div>
    </div>
  );
}

// ── main component ────────────────────────────────────────────────────────────

export default function RecentRacesView({ data, error }: Props) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const races = useMemo(
    () => (data ? [...data].sort((a, b) => a.date.localeCompare(b.date)) : []),
    [data]
  );

  // Finish position bar data — invert so P1 = tallest bar
  const maxFinish = useMemo(() => Math.max(...races.map((r) => r.finishPos), 10), [races]);
  const finishBars = useMemo(() =>
    races.map((r, i) => ({
      race: i + 1,
      label: `${r.series} (${r.date})`,
      pos: maxFinish - r.finishPos + 1,
      rawPos: r.finishPos,
      color: posColor(r.finishPos),
    })), [races, maxFinish]);

  // Positions gained bar data
  const gainedBars = useMemo(() =>
    races.map((r, i) => {
      const delta = r.startPos - r.finishPos;
      return {
        race: i + 1,
        label: `${r.series} (${r.date})`,
        gained: delta,
        color: delta > 0 ? "#22C55E" : delta < 0 ? "#EF4444" : "#6B7280",
      };
    }), [races]);

  // Incidents line data + 3-race rolling average
  const incLines = useMemo(() => {
    const actual = races.map((r, i) => ({ x: i + 1, y: r.incidents }));
    const rolling = races.map((r, i) => {
      const window = races.slice(Math.max(0, i - 2), i + 1);
      return { x: i + 1, y: parseFloat((window.reduce((s, w) => s + w.incidents, 0) / window.length).toFixed(2)) };
    });
    return [
      { id: "Incidents", color: "#F59E0B", data: actual },
      { id: "3-race avg", color: "#6B7280", data: rolling },
    ];
  }, [races]);

  // KPIs
  const kpis = useMemo(() => {
    if (!races.length) return null;
    const n = races.length;
    const netIR = races.reduce((s, r) => s + r.iRatingChange, 0);
    const avgFinish = races.reduce((s, r) => s + r.finishPos, 0) / n;
    const avgInc = races.reduce((s, r) => s + r.incidents, 0) / n;
    const podiums = races.filter((r) => r.finishPos <= 3).length;
    const wins = races.filter((r) => r.finishPos === 1).length;
    const gained = races.filter((r) => r.startPos > r.finishPos).length;
    return { netIR, avgFinish, avgInc, podiums, wins, n, gained };
  }, [races]);

  if (error) {
    return (
      <div className="bg-[#1A1A1A] rounded-xl p-6 border border-white/5">
        <p className="text-[#EF4444] m-0">Failed to load race results: {error}</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="bg-[#1A1A1A] rounded-xl h-32 border border-white/5 animate-pulse" />
        ))}
      </div>
    );
  }

  if (!races.length || !kpis) {
    return (
      <div
        className="rounded-xl border border-white/10 bg-[#1A1A1A] px-4 py-6 text-[13px] text-[#D1D5DB]"
        role="status"
      >
        <p className="m-0 font-semibold text-[#F5F5F5]">No recent sessions in this list</p>
        <p className="mt-2 mb-0 text-[#9CA3AF] leading-relaxed max-w-md">
          iRacing has not returned any official finishes here yet, or the member recent-races feed is empty. Try the{" "}
          <span className="text-[#D1D5DB]">Search &amp; filters</span> tab for your full history, or refresh after your
          next race.
        </p>
      </div>
    );
  }

  const iRatingColor = kpis.netIR > 0 ? "#22C55E" : kpis.netIR < 0 ? "#EF4444" : "#9CA3AF";

  return (
    <div className="space-y-6">
      {/* Section title */}
      <div>
        <h2 className="m-0 text-lg font-extrabold text-[#F5F5F5]">Last {kpis.n} sessions</h2>
        <p className="mt-0.5 text-[#9CA3AF] text-[13px] m-0">Most recent official results from iRacing</p>
      </div>

      {/* KPI row */}
      <motion.div
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
        variants={KPI_STAGGER.container}
        initial="initial"
        animate="animate"
      >
        <motion.div variants={KPI_STAGGER.item}>
          <KPICard label="Net iRating" value={fmtIR(kpis.netIR)} sub={`across ${kpis.n} races`} color={iRatingColor} />
        </motion.div>
        <motion.div variants={KPI_STAGGER.item}>
          <KPICard label="Avg Finish" value={`P${kpis.avgFinish.toFixed(1)}`} color="#DF4601" />
        </motion.div>
        <motion.div variants={KPI_STAGGER.item}>
          <KPICard label="Podiums" value={String(kpis.podiums)} sub={`${kpis.wins} win${kpis.wins !== 1 ? "s" : ""} · ${((kpis.podiums / kpis.n) * 100).toFixed(0)}% rate`} color="#94A3B8" />
        </motion.div>
        <motion.div variants={KPI_STAGGER.item}>
          <KPICard label="Positions Gained" value={`${kpis.gained}/${kpis.n}`} sub={`${((kpis.gained / kpis.n) * 100).toFixed(0)}% of races`} color="#22C55E" />
        </motion.div>
        <motion.div variants={KPI_STAGGER.item}>
          <KPICard label="Avg Incidents" value={kpis.avgInc.toFixed(2)} sub="per race" color={kpis.avgInc === 0 ? "#22C55E" : kpis.avgInc > 4 ? "#EF4444" : "#F59E0B"} />
        </motion.div>
      </motion.div>

      {/* Form strip */}
      <div className="bg-[#111] rounded-xl p-4 border border-white/5">
        <div className="text-[13px] font-semibold text-[#F5F5F5] mb-3">Form Strip</div>
        <div className="flex gap-2 flex-wrap">
          {races.map((r, i) => {
            const isHov = hoveredIdx === i;
            return (
              <SessionLeaderboardDialog key={r.id} race={r}>
                <div
                  onMouseEnter={() => setHoveredIdx(i)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="flex flex-col items-center justify-center w-12 h-12 rounded-lg cursor-pointer transition-transform duration-100 select-none"
                  style={{
                    backgroundColor: posColor(r.finishPos) + "22",
                    border: `2px solid ${isHov ? "#F5F5F5" : posColor(r.finishPos)}`,
                    transform: isHov ? "translateY(-3px)" : undefined,
                  }}
                >
                  <span className="text-[12px] font-bold leading-none" style={{ color: posColor(r.finishPos) }}>
                    P{r.finishPos}
                  </span>
                  <span
                    className="w-2 h-2 rounded-full mt-1"
                    style={{ backgroundColor: catColor(r.category) }}
                  />
                </div>
              </SessionLeaderboardDialog>
            );
          })}
        </div>
        {hoveredIdx !== null && (
          <div className="mt-3 px-3 py-2.5 bg-[#1A1A1A] rounded-lg border border-white/5 text-[12px] flex flex-wrap gap-x-4 gap-y-1">
            <span className="font-semibold" style={{ color: catColor(races[hoveredIdx].category) }}>{races[hoveredIdx].category}</span>
            <span className="text-[#9CA3AF]">{races[hoveredIdx].date}</span>
            <span className="text-[#F5F5F5] font-semibold">{races[hoveredIdx].series}</span>
            <span className="text-[#9CA3AF]">{races[hoveredIdx].track}</span>
            <span className="text-[#F5F5F5]">
              P{races[hoveredIdx].startPos} → <strong style={{ color: posColor(races[hoveredIdx].finishPos) }}>P{races[hoveredIdx].finishPos}</strong>
            </span>
            <span className="text-[#9CA3AF]">{races[hoveredIdx].incidents}x inc</span>
            {races[hoveredIdx].iRatingAfter > 0 && (
              <span style={{ color: races[hoveredIdx].iRatingChange > 0 ? "#22C55E" : races[hoveredIdx].iRatingChange < 0 ? "#EF4444" : "#9CA3AF" }} className="font-semibold">
                {fmtIR(races[hoveredIdx].iRatingChange)} iR
              </span>
            )}
          </div>
        )}
      </div>

      {/* Finish position + positions gained */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard title="Finish Positions" subtitle="Taller = better finish · P1 is full height" height={180}>
          <ResponsiveBar
            data={finishBars}
            theme={THEME}
            keys={["pos"]}
            indexBy="race"
            margin={{ top: 10, right: 10, bottom: 30, left: 10 }}
            padding={0.3}
            colors={({ data }) => (data as { color: string }).color}
            axisLeft={null}
            axisBottom={{
              tickSize: 0,
              tickPadding: 8,
              legend: "Race (oldest → newest)",
              legendOffset: 26,
              legendPosition: "middle",
            }}
            enableLabel
            label={({ data }) => `P${(data as { rawPos: number }).rawPos}`}
            labelTextColor="#fff"
            labelSkipHeight={18}
            tooltip={({ data }) => {
              const d = data as { race: number; rawPos: number; label: string };
              return (
                <div className="bg-[#111] border border-white/10 rounded-lg px-3 py-2 text-xs">
                  <div className="text-[#9CA3AF] mb-0.5 max-w-[200px] truncate">{d.label}</div>
                  <div className="text-[#F5F5F5] font-semibold">P{d.rawPos}</div>
                </div>
              );
            }}
          />
        </ChartCard>

        <ChartCard title="Positions Gained / Lost" subtitle="Positive = moved forward from starting position" height={180}>
          <ResponsiveBar
            data={gainedBars}
            theme={THEME}
            keys={["gained"]}
            indexBy="race"
            margin={{ top: 10, right: 10, bottom: 30, left: 40 }}
            padding={0.3}
            colors={({ data }) => (data as { color: string }).color}
            valueFormat={(v) => (v > 0 ? `+${v}` : String(v))}
            axisLeft={{
              tickSize: 0,
              tickPadding: 8,
              tickValues: 4,
            }}
            axisBottom={{
              tickSize: 0,
              tickPadding: 8,
              legend: "Race (oldest → newest)",
              legendOffset: 26,
              legendPosition: "middle",
            }}
            enableLabel={false}
            markers={[{ axis: "y", value: 0, lineStyle: { stroke: "#444", strokeWidth: 1 } }]}
            tooltip={({ data }) => {
              const d = data as { race: number; gained: number; label: string };
              return (
                <div className="bg-[#111] border border-white/10 rounded-lg px-3 py-2 text-xs">
                  <div className="text-[#9CA3AF] mb-0.5 max-w-[200px] truncate">{d.label}</div>
                  <div className="font-semibold" style={{ color: d.gained > 0 ? "#22C55E" : d.gained < 0 ? "#EF4444" : "#6B7280" }}>
                    {d.gained > 0 ? `+${d.gained} gained` : d.gained < 0 ? `${d.gained} lost` : "held position"}
                  </div>
                </div>
              );
            }}
          />
        </ChartCard>
      </div>

      {/* Incidents trend */}
      <ChartCard title="Incident Trend" subtitle="Amber = actual · Grey dashed = 3-race rolling avg" height={180}>
        <ResponsiveLine
          data={incLines}
          theme={THEME}
          margin={{ top: 10, right: 20, bottom: 30, left: 40 }}
          xScale={{ type: "linear", min: 1, max: races.length }}
          yScale={{ type: "linear", min: 0, max: "auto" }}
          curve="monotoneX"
          colors={({ color }) => color as string}
          lineWidth={2}
          pointSize={8}
          pointColor={{ from: "color" }}
          pointBorderWidth={2}
          pointBorderColor="#0D0D0D"
          enableGridX={false}
          gridYValues={4}
          axisLeft={{ tickSize: 0, tickPadding: 8, tickValues: 4 }}
          axisBottom={{
            tickSize: 0,
            tickPadding: 8,
            legend: "Race (oldest → newest)",
            legendOffset: 26,
            legendPosition: "middle",
            tickValues: races.length,
            format: (v) => `R${v}`,
          }}
          defs={[{ id: "dashed", type: "patternLines", background: "inherit", color: "inherit", rotation: -45, lineWidth: 2, spacing: 6 }]}
          fill={[{ match: { id: "3-race avg" }, id: "dashed" }]}
          tooltip={({ point }) => {
            const i = (point.data.x as number) - 1;
            const r = races[i];
            return (
              <div className="bg-[#111] border border-white/10 rounded-lg px-3 py-2 text-xs">
                {r && <div className="text-[#9CA3AF] mb-0.5 truncate max-w-[200px]">{r.date} · {r.series}</div>}
                <div className="font-semibold" style={{ color: point.seriesColor as string }}>
                  {point.seriesId === "Incidents" ? `${point.data.y}x incidents` : `${point.data.y} avg`}
                </div>
              </div>
            );
          }}
          useMesh
          enableSlices={false}
        />
      </ChartCard>

      {/* Race cards */}
      <div>
        <div className="text-[13px] font-semibold text-[#F5F5F5] mb-3">Race Log</div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[...races].reverse().map((race) => (
            <SessionLeaderboardDialog key={race.id} race={race}>
              <div className="cursor-pointer">
                <RaceCard race={race} />
              </div>
            </SessionLeaderboardDialog>
          ))}
        </div>
      </div>
    </div>
  );
}
