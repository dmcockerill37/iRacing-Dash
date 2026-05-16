"use client";

import { useMemo, useState, useRef } from "react";
import { motion } from "framer-motion";
import type { RaceResult } from "@/lib/iracing";

// ── constants ─────────────────────────────────────────────────────────────────

const CELL = 13;   // px
const GAP  = 3;    // px
const STEP = CELL + GAP;

const DAY_LABELS = ["", "Mon", "", "Wed", "", "Fri", ""];

// ── types ─────────────────────────────────────────────────────────────────────

interface HeatmapDay {
  date: string;          // "YYYY-MM-DD" or "" for filler cells
  count: number;         // -1 = future/filler
  wins: number;
  bestFinish: number | null;
}

interface TooltipState {
  day: HeatmapDay;
  top: number;
  left: number;
}

// ── helpers ───────────────────────────────────────────────────────────────────

function cellColor(count: number): string {
  if (count === 0) return "rgba(255,255,255,0.05)";
  if (count === 1) return "#7B2300";
  if (count === 2) return "#B33200";
  return "#DF4601";
}

function buildGrid(races: RaceResult[]): HeatmapDay[][] {
  // Group races by calendar date
  const byDate = new Map<string, RaceResult[]>();
  for (const r of races) {
    if (!r.date) continue;
    const arr = byDate.get(r.date) ?? [];
    arr.push(r);
    byDate.set(r.date, arr);
  }

  const today = new Date();
  // Start 52 weeks ago, snapped back to Sunday
  const start = new Date(today);
  start.setDate(start.getDate() - 52 * 7);
  start.setDate(start.getDate() - start.getDay());

  const weeks: HeatmapDay[][] = [];
  const cur = new Date(start);

  while (cur <= today) {
    const week: HeatmapDay[] = [];
    for (let d = 0; d < 7; d++) {
      const day = new Date(cur);
      day.setDate(cur.getDate() + d);
      if (day > today) {
        week.push({ date: "", count: -1, wins: 0, bestFinish: null });
      } else {
        const dateStr = day.toISOString().slice(0, 10);
        const dayRaces = byDate.get(dateStr) ?? [];
        week.push({
          date: dateStr,
          count: dayRaces.length,
          wins: dayRaces.filter((r) => r.won).length,
          bestFinish: dayRaces.length > 0 ? Math.min(...dayRaces.map((r) => r.finishPos)) : null,
        });
      }
    }
    weeks.push(week);
    cur.setDate(cur.getDate() + 7);
  }

  return weeks;
}

function getMonthLabels(weeks: HeatmapDay[][]): { label: string; weekIdx: number }[] {
  const labels: { label: string; weekIdx: number }[] = [];
  let lastMonth = -1;
  for (let wi = 0; wi < weeks.length; wi++) {
    const firstDay = weeks[wi][0];
    if (!firstDay?.date) continue;
    const d = new Date(firstDay.date + "T12:00:00");
    const month = d.getMonth();
    if (month !== lastMonth) {
      labels.push({ label: d.toLocaleDateString("en-US", { month: "short" }), weekIdx: wi });
      lastMonth = month;
    }
  }
  return labels;
}

function fmtDate(dateStr: string): string {
  const d = new Date(dateStr + "T12:00:00");
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
}

// ── component ─────────────────────────────────────────────────────────────────

export default function ActivityHeatmap({
  races,
  error,
}: {
  races: RaceResult[] | null;
  error?: string;
}) {
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const weeks = useMemo(() => (races ? buildGrid(races) : []), [races]);
  const monthLabels = useMemo(() => getMonthLabels(weeks), [weeks]);

  const { totalRaces, activeDays } = useMemo(() => ({
    totalRaces: weeks.flat().reduce((s, d) => s + Math.max(0, d.count), 0),
    activeDays: weeks.flat().filter((d) => d.count > 0).length,
  }), [weeks]);

  if (error) {
    return (
      <div
        className="bg-[#1A1A1A] rounded-xl border border-white/5 p-5"
        role="status"
      >
        <div className="text-[#F5F5F5] text-[15px] font-bold leading-snug">Race Activity</div>
        <p className="text-[#EF4444] text-[13px] mt-2 mb-0 leading-relaxed">
          Could not load activity for the heatmap: {error}
        </p>
      </div>
    );
  }

  if (!races) {
    return (
      <div className="bg-[#1A1A1A] rounded-xl border border-white/5 p-5">
        <div className="h-4 w-40 bg-white/5 rounded animate-pulse mb-4" />
        <div className="h-[120px] bg-white/5 rounded animate-pulse" />
      </div>
    );
  }

  if (races.length === 0) {
    return (
      <div
        className="bg-[#1A1A1A] rounded-xl border border-white/5 p-6"
        role="status"
      >
        <div className="text-[#F5F5F5] text-[15px] font-bold leading-snug">Race Activity</div>
        <p className="text-[#9CA3AF] text-[13px] mt-2 mb-0 leading-relaxed max-w-md">
          No race days found in your history for the last 52 weeks. After you complete official sessions, this calendar
          will show how often you race.
        </p>
      </div>
    );
  }

  if (totalRaces === 0) {
    return (
      <div
        className="bg-[#1A1A1A] rounded-xl border border-white/5 p-6"
        role="status"
      >
        <div className="text-[#F5F5F5] text-[15px] font-bold leading-snug">Race Activity</div>
        <p className="text-[#9CA3AF] text-[13px] mt-2 mb-0 leading-relaxed max-w-md">
          No races in the last 52 weeks. Older activity is not shown on this grid — use{" "}
          <span className="text-[#D1D5DB]">Search &amp; filters</span> for your full log.
        </p>
      </div>
    );
  }

  const DAY_LABEL_W = 32;
  const gridW = weeks.length * STEP - GAP;
  const totalW = DAY_LABEL_W + 4 + gridW;

  function handleMouseEnter(e: React.MouseEvent<HTMLDivElement>, day: HeatmapDay) {
    if (day.count < 0) return;
    const cellRect = e.currentTarget.getBoundingClientRect();
    const contRect = containerRef.current?.getBoundingClientRect();
    if (!contRect) return;
    setTooltip({
      day,
      // Position relative to the card container
      top: cellRect.top - contRect.top,
      left: cellRect.left - contRect.left + CELL / 2,
    });
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: "easeOut" }}
      className="bg-[#1A1A1A] rounded-xl border border-white/5 p-5 relative"
      ref={containerRef}
    >
      {/* Header row */}
      <div className="flex items-start justify-between mb-4 gap-4 flex-wrap">
        <div>
          <div className="text-[#F5F5F5] text-[15px] font-bold leading-snug">Race Activity</div>
          <div className="text-[#9CA3AF] text-[12px] mt-0.5">
            {totalRaces.toLocaleString()} races across {activeDays} active days · last 52 weeks
          </div>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-1.5 text-[11px] text-[#6B7280] flex-shrink-0">
          <span>Less</span>
          {[0, 1, 2, 3].map((n) => (
            <div
              key={n}
              style={{
                width: CELL,
                height: CELL,
                backgroundColor: cellColor(n),
                borderRadius: 3,
                flexShrink: 0,
              }}
            />
          ))}
          <span>More</span>
          <span className="ml-3 flex items-center gap-1">
            <div style={{ width: CELL, height: CELL, borderRadius: 3, backgroundColor: cellColor(3), outline: "2px solid #F59E0B", outlineOffset: -1 }} />
            Win
          </span>
        </div>
      </div>

      {/* Scrollable grid */}
      <div className="overflow-x-auto">
        <div style={{ width: totalW, minWidth: totalW }}>

          {/* Month labels */}
          <div style={{ marginLeft: DAY_LABEL_W + 4, height: 18, marginBottom: 4, position: "relative" }}>
            {monthLabels.map(({ label, weekIdx }) => (
              <div
                key={`${label}-${weekIdx}`}
                style={{
                  position: "absolute",
                  left: weekIdx * STEP,
                  fontSize: 11,
                  color: "#6B7280",
                  whiteSpace: "nowrap",
                  lineHeight: "18px",
                }}
              >
                {label}
              </div>
            ))}
          </div>

          {/* Day-of-week labels + week columns */}
          <div style={{ display: "flex", gap: 4 }}>

            {/* Day labels */}
            <div style={{ display: "flex", flexDirection: "column", gap: GAP, width: DAY_LABEL_W, flexShrink: 0 }}>
              {DAY_LABELS.map((lbl, i) => (
                <div
                  key={i}
                  style={{
                    height: CELL,
                    fontSize: 10,
                    color: "#4B5563",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "flex-end",
                    paddingRight: 4,
                  }}
                >
                  {lbl}
                </div>
              ))}
            </div>

            {/* Week columns */}
            <div style={{ display: "flex", gap: GAP }}>
              {weeks.map((week, wi) => (
                <motion.div
                  key={wi}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: wi * 0.006, duration: 0.25 }}
                  style={{ display: "flex", flexDirection: "column", gap: GAP }}
                >
                  {week.map((day, di) => (
                    <div
                      key={di}
                      onMouseEnter={(e) => handleMouseEnter(e, day)}
                      onMouseLeave={() => setTooltip(null)}
                      style={{
                        width: CELL,
                        height: CELL,
                        borderRadius: 3,
                        backgroundColor: day.count < 0 ? "transparent" : cellColor(day.count),
                        outline: day.wins > 0 ? "2px solid #F59E0B" : undefined,
                        outlineOffset: -1,
                        cursor: day.count > 0 ? "default" : undefined,
                        flexShrink: 0,
                      }}
                    />
                  ))}
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Floating tooltip */}
      {tooltip && tooltip.day.count >= 0 && (
        <div
          className="pointer-events-none absolute z-50 bg-[#111] border border-white/10 rounded-lg px-3 py-2 text-xs shadow-xl"
          style={{
            top: tooltip.top - 8,
            left: tooltip.left,
            transform: "translate(-50%, -100%)",
            whiteSpace: "nowrap",
          }}
        >
          <div className="text-[#9CA3AF] mb-1">{fmtDate(tooltip.day.date)}</div>
          {tooltip.day.count === 0 ? (
            <div className="text-[#555]">No races</div>
          ) : (
            <>
              <div className="text-[#F5F5F5] font-semibold">
                {tooltip.day.count} race{tooltip.day.count !== 1 ? "s" : ""}
              </div>
              {tooltip.day.wins > 0 && (
                <div style={{ color: "#F59E0B" }}>
                  🏆 {tooltip.day.wins} win{tooltip.day.wins !== 1 ? "s" : ""}
                </div>
              )}
              {tooltip.day.bestFinish !== null && (
                <div className="text-[#9CA3AF]">Best finish: P{tooltip.day.bestFinish}</div>
              )}
            </>
          )}
        </div>
      )}
    </motion.div>
  );
}
