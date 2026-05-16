"use client";

import type { SeasonRace } from "@/lib/iracing";

interface Props {
  data: SeasonRace[] | null;
  error?: string;
}

function formatDateTime(dateStr: string): string {
  if (!dateStr) return "TBD";
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    });
  } catch {
    return dateStr;
  }
}

function isPast(dateStr: string): boolean {
  if (!dateStr) return false;
  return new Date(dateStr).getTime() < Date.now();
}

export default function SeasonSchedule({ data, error }: Props) {
  if (error) {
    return (
      <div style={{ backgroundColor: "#1A1A1A", borderRadius: 12, padding: 24 }}>
        <p style={{ color: "#EF4444" }}>Failed to load schedule: {error}</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div style={{ backgroundColor: "#1A1A1A", borderRadius: 12, padding: 24 }}>
        <p style={{ color: "#9CA3AF" }}>Loading season schedule…</p>
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div style={{ backgroundColor: "#1A1A1A", borderRadius: 12, padding: 24 }}>
        <h2 style={{ color: "#F5F5F5", fontWeight: 700, fontSize: 18, marginBottom: 12 }}>
          Season Schedule
        </h2>
        <p style={{ color: "#9CA3AF" }}>No schedule data available for the current season.</p>
      </div>
    );
  }

  // Group by series name for display
  const grouped = new Map<string, SeasonRace[]>();
  for (const race of data) {
    const key = race.seriesName || "Unknown Series";
    const arr = grouped.get(key) ?? [];
    arr.push(race);
    grouped.set(key, arr);
  }

  return (
    <div style={{ backgroundColor: "#1A1A1A", borderRadius: 12, padding: 24 }}>
      <h2 style={{ color: "#F5F5F5", fontWeight: 700, fontSize: 18, marginBottom: 20 }}>
        Season Schedule
      </h2>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {data.map((race, i) => {
          const past = isPast(race.startDate);
          return (
            <div
              key={i}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 16,
                padding: "12px 16px",
                backgroundColor: "#0D0D0D",
                borderRadius: 8,
                borderLeft: race.isNext ? "4px solid #DF4601" : "4px solid transparent",
                opacity: past ? 0.45 : 1,
                flexWrap: "wrap",
              }}
            >
              <div style={{ minWidth: 28, color: "#9CA3AF", fontSize: 11, fontWeight: 600 }}>
                W{race.week + 1}
              </div>
              <div style={{ flex: "1 1 200px" }}>
                <div style={{ color: "#F5F5F5", fontWeight: 600, fontSize: 14 }}>
                  {race.seriesName}
                </div>
                <div style={{ color: "#9CA3AF", fontSize: 12, marginTop: 2 }}>
                  {race.track}
                  {race.carClass ? ` · ${race.carClass}` : ""}
                </div>
              </div>
              <div style={{ color: "#9CA3AF", fontSize: 12, whiteSpace: "nowrap" }}>
                {formatDateTime(race.startDate)}
              </div>
              {race.isWithin48h && (
                <span
                  style={{
                    backgroundColor: "#DF4601",
                    color: "#FFF",
                    fontSize: 10,
                    fontWeight: 700,
                    padding: "2px 8px",
                    borderRadius: 4,
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                  }}
                >
                  SOON
                </span>
              )}
              {race.isNext && !race.isWithin48h && (
                <span
                  style={{
                    border: "1px solid #DF4601",
                    color: "#DF4601",
                    fontSize: 10,
                    fontWeight: 700,
                    padding: "2px 8px",
                    borderRadius: 4,
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                  }}
                >
                  NEXT
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
