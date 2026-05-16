"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { RecentRace } from "@/lib/iracing";
import SessionLeaderboardDialog from "@/app/components/SessionLeaderboardDialog";

interface Props {
  data: RecentRace[] | null;
}

const LEGEND = [
  { label: "Win",    color: "#F59E0B" },
  { label: "Podium", color: "#94A3B8" },
  { label: "Top 5",  color: "#22C55E" },
  { label: "Top 10", color: "#3B82F6" },
  { label: "P11+",   color: "#374151" },
] as const;

function posColor(pos: number): { bg: string; text: string; border: string } {
  if (pos === 1) return { bg: "#78350F", text: "#FCD34D", border: "#F59E0B" };
  if (pos === 2) return { bg: "#1E293B", text: "#CBD5E1", border: "#94A3B8" };
  if (pos === 3) return { bg: "#431407", text: "#FDA4AF", border: "#F87171" };
  if (pos <= 5)  return { bg: "#14532D", text: "#86EFAC", border: "#22C55E" };
  if (pos <= 10) return { bg: "#1A1A2E", text: "#93C5FD", border: "#3B82F6" };
  return               { bg: "#1A1A1A", text: "#6B7280",  border: "#374151" };
}

export default function RecentForm({ data }: Props) {
  const [hovered, setHovered] = useState<number | null>(null);

  if (!data || data.length === 0) return null;

  const races = [...data].sort((a, b) => a.date.localeCompare(b.date));
  const total = races.length;

  const wins    = races.filter((r) => r.finishPos === 1).length;
  const podiums = races.filter((r) => r.finishPos <= 3).length;
  const top5s   = races.filter((r) => r.finishPos <= 5).length;
  const netIR   = races.reduce((s, r) => s + r.iRatingChange, 0);

  const reversed = [...races].reverse();
  let winStreak = 0;
  for (const r of reversed) { if (r.finishPos === 1) winStreak++; else break; }
  let podiumStreak = 0;
  for (const r of reversed) { if (r.finishPos <= 3) podiumStreak++; else break; }
  let top5Streak = 0;
  for (const r of reversed) { if (r.finishPos <= 5) top5Streak++; else break; }

  let racesSincePodium = 0;
  if (podiumStreak === 0) {
    for (const r of reversed) { if (r.finishPos <= 3) break; racesSincePodium++; }
  }

  const hoveredRace = hovered !== null ? races[hovered] : null;
  const hc = hoveredRace ? posColor(hoveredRace.finishPos) : null;

  return (
    <Card className="bg-[#1A1A1A] border-white/5">
      <CardHeader className="pb-3">
        <CardTitle className="text-[18px] font-extrabold text-[#F5F5F5]">
          Recent Form
        </CardTitle>
        <p className="text-[#9CA3AF] text-[13px] mt-0.5">Last {total} races</p>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Form strip — scrolls horizontally on mobile */}
        <div className="overflow-x-auto -mx-1 px-1 pb-1">
          <div className="flex gap-1.5 items-center min-w-max">
            {races.map((race, i) => {
              const c = posColor(race.finishPos);
              const isHovered = hovered === i;
              return (
                <SessionLeaderboardDialog key={race.id} race={race}>
                  <div
                    onMouseEnter={() => setHovered(i)}
                    onMouseLeave={() => setHovered(null)}
                    className="flex flex-col items-center justify-center w-11 h-11 rounded-lg shrink-0 cursor-pointer transition-transform duration-100"
                    style={{
                      backgroundColor: c.bg,
                      border: `2px solid ${isHovered ? "#F5F5F5" : c.border}`,
                      transform: isHovered ? "translateY(-3px)" : undefined,
                    }}
                  >
                    <span className="text-[12px] font-bold leading-none" style={{ color: c.text }}>
                      P{race.finishPos}
                    </span>
                    {race.iRatingChange !== 0 && (
                      <span
                        className="text-[9px] font-semibold leading-none mt-0.5"
                        style={{ color: race.iRatingChange > 0 ? "#22C55E" : "#EF4444" }}
                      >
                        {race.iRatingChange > 0 ? "+" : ""}{race.iRatingChange}
                      </span>
                    )}
                  </div>
                </SessionLeaderboardDialog>
              );
            })}
          </div>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          {LEGEND.map(({ label, color }) => (
            <div key={label} className="flex items-center gap-1.5">
              <div className="w-2 h-2 rounded-[2px]" style={{ backgroundColor: color }} />
              <span className="text-[#6B7280] text-[10px]">{label}</span>
            </div>
          ))}
        </div>

        {/* Hover tooltip */}
        {hoveredRace && hc && (
          <div className="bg-[#111111] border border-[#2A2A2A] rounded-lg px-3.5 py-2.5 flex flex-wrap gap-x-5 gap-y-1 text-[13px]">
            <span className="text-[#9CA3AF]">{hoveredRace.date}</span>
            <span className="text-[#F5F5F5] font-semibold">{hoveredRace.series}</span>
            <span className="text-[#9CA3AF]">{hoveredRace.track}</span>
            <span className="text-[#F5F5F5]">
              P{hoveredRace.startPos} →{" "}
              <strong style={{ color: hc.text }}>P{hoveredRace.finishPos}</strong>
            </span>
            <span className="text-[#9CA3AF]">{hoveredRace.incidents}x inc</span>
            {hoveredRace.iRatingBefore > 0 && (
              <span
                className="font-semibold"
                style={{
                  color: hoveredRace.iRatingChange > 0 ? "#22C55E"
                       : hoveredRace.iRatingChange < 0 ? "#EF4444"
                       : "#9CA3AF",
                }}
              >
                {hoveredRace.iRatingBefore.toLocaleString()} → {hoveredRace.iRatingAfter.toLocaleString()}
                {" "}({hoveredRace.iRatingChange > 0 ? "+" : ""}{hoveredRace.iRatingChange} iR)
              </span>
            )}
          </div>
        )}

        {/* Stat blocks */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
          <StatBlock
            label="Wins"
            value={String(wins)}
            sub={`${((wins / total) * 100).toFixed(0)}% win rate`}
            accent="#F59E0B"
          />
          <StatBlock
            label="Podiums"
            value={String(podiums)}
            sub={`${((podiums / total) * 100).toFixed(0)}% podium rate`}
            accent="#94A3B8"
          />
          <StatBlock
            label="Top 5"
            value={String(top5s)}
            sub={`${((top5s / total) * 100).toFixed(0)}% of races`}
            accent="#22C55E"
          />

          {winStreak >= 2 ? (
            <StatBlock label="Win Streak 🏆" value={`${winStreak} in a row`} sub="active" accent="#F59E0B" highlight />
          ) : podiumStreak >= 2 ? (
            <StatBlock label="Podium Streak 🔥" value={`${podiumStreak} in a row`} sub="active" accent="#F87171" highlight />
          ) : top5Streak >= 3 ? (
            <StatBlock label="Top 5 Streak" value={`${top5Streak} in a row`} sub="active" accent="#22C55E" highlight />
          ) : podiumStreak === 1 ? (
            <StatBlock label="Last Race" value="Podium" sub="keep it going" accent="#94A3B8" />
          ) : racesSincePodium > 0 ? (
            <StatBlock
              label="Since Last Podium"
              value={`${racesSincePodium} race${racesSincePodium !== 1 ? "s" : ""}`}
              sub="keep pushing"
              accent="#6B7280"
            />
          ) : null}

          <StatBlock
            label="Net iR Change"
            value={`${netIR > 0 ? "+" : ""}${netIR.toLocaleString()}`}
            sub={`across ${total} races`}
            accent={netIR > 0 ? "#22C55E" : netIR < 0 ? "#EF4444" : "#9CA3AF"}
          />
        </div>
      </CardContent>
    </Card>
  );
}

function StatBlock({
  label, value, sub, accent, highlight,
}: {
  label: string;
  value: string;
  sub?: string;
  accent: string;
  highlight?: boolean;
}) {
  return (
    <div
      className="rounded-xl px-4 py-3"
      style={{
        backgroundColor: highlight ? `${accent}18` : "#111111",
        border: `1px solid ${highlight ? accent : "#2A2A2A"}`,
      }}
    >
      <div className="text-[#6B7280] text-[11px] uppercase tracking-widest mb-1">{label}</div>
      <div className="text-[20px] font-extrabold leading-tight" style={{ color: accent }}>{value}</div>
      {sub && <div className="text-[#6B7280] text-[12px] mt-0.5">{sub}</div>}
    </div>
  );
}
