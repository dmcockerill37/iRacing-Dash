"use client";

import type { RecentRace } from "@/lib/iracing";

interface Props {
  data: RecentRace[] | null;
  error?: string;
}

function fmt(n: number, prefix = ""): string {
  return `${prefix}${n > 0 ? "+" : ""}${n}`;
}

function iRatingColor(change: number): string {
  if (change > 0) return "#22C55E";
  if (change < 0) return "#EF4444";
  return "#6B7280";
}

function incidentColor(n: number): string {
  if (n === 0) return "#22C55E";
  if (n > 4) return "#EF4444";
  return "#F5F5F5";
}

function positionLabel(pos: number): string {
  if (pos === 1) return "🏆";
  return `P${pos}`;
}

export default function RecentRacesTable({ data, error }: Props) {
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
          <div key={i} className="bg-[#1A1A1A] rounded-xl p-4 border border-white/5 animate-pulse">
            <div className="h-4 bg-white/5 rounded w-2/3 mb-2" />
            <div className="h-3 bg-white/5 rounded w-1/2 mb-4" />
            <div className="grid grid-cols-4 gap-3">
              {Array.from({ length: 4 }).map((_, j) => (
                <div key={j} className="h-8 bg-white/5 rounded" />
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="bg-[#1A1A1A] rounded-xl p-6 border border-white/5">
        <p className="text-[#9CA3AF] m-0">No recent races found.</p>
      </div>
    );
  }

  return (
    <div>
      <h2 className="m-0 mb-3.5 text-lg font-extrabold text-[#F5F5F5]">Last Races</h2>
      <div className="space-y-3">
        {data.map((race) => {
          const irColor = iRatingColor(race.iRatingChange);
          const irLabel =
            race.iRatingChange === 0
              ? "—"
              : `${race.iRatingChange > 0 ? "+" : ""}${race.iRatingChange}`;

          return (
            <div
              key={race.id}
              className="bg-[#1A1A1A] rounded-xl border border-white/5 overflow-hidden"
            >
              {/* Header row */}
              <div className="flex items-start justify-between gap-3 px-4 pt-4 pb-3">
                <div className="min-w-0">
                  <div className="text-[#F5F5F5] font-bold text-[15px] leading-snug">
                    {race.series}
                  </div>
                  <div className="text-[#9CA3AF] text-[13px] mt-0.5 truncate">
                    {race.track}
                  </div>
                </div>
                {/* Finish position badge */}
                <div className="flex-shrink-0 bg-[#111] border border-white/10 rounded-lg px-3 py-1.5 text-center min-w-[52px]">
                  <div
                    className="text-[20px] font-extrabold leading-tight"
                    style={{ color: race.finishPos === 1 ? "#DF4601" : "#F5F5F5" }}
                  >
                    {race.finishPos === 1 ? "1" : race.finishPos}
                  </div>
                  {race.finishPos === 1 && (
                    <div className="text-[10px] text-[#DF4601] font-bold leading-none mt-0.5">WIN</div>
                  )}
                  {race.finishPos > 1 && (
                    <div className="text-[10px] text-[#6B7280] leading-none mt-0.5">finish</div>
                  )}
                </div>
              </div>

              {/* Divider */}
              <div className="mx-4 border-t border-white/5" />

              {/* Stats grid */}
              <div className="grid grid-cols-4 divide-x divide-white/5 px-0">
                <StatCell label="Start Pos" value={`P${race.startPos}`} />
                <StatCell
                  label="Incidents"
                  value={`${race.incidents}x`}
                  color={incidentColor(race.incidents)}
                />
                <StatCell
                  label="iRating"
                  value={irLabel}
                  color={irColor}
                />
                <StatCell
                  label="After"
                  value={race.iRatingAfter > 0 ? race.iRatingAfter.toLocaleString() : "—"}
                  muted
                />
              </div>

              {/* Second stats row */}
              <div className="grid grid-cols-3 divide-x divide-white/5 border-t border-white/5">
                <StatCell label="Category" value={race.category || "—"} muted />
                <StatCell label="Date" value={race.date} muted />
                <StatCell
                  label="Car"
                  value={race.car || "—"}
                  muted
                  small
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function StatCell({
  label,
  value,
  color,
  muted,
  small,
}: {
  label: string;
  value: string;
  color?: string;
  muted?: boolean;
  small?: boolean;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-3 px-2">
      <div
        className={`font-bold leading-tight truncate max-w-full text-center ${small ? "text-[12px]" : "text-[15px]"}`}
        style={{ color: color ?? (muted ? "#9CA3AF" : "#F5F5F5") }}
      >
        {value}
      </div>
      <div className="text-[10px] text-[#6B7280] uppercase tracking-wider mt-0.5">{label}</div>
    </div>
  );
}
