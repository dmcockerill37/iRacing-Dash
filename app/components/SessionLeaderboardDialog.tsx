"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Trophy, Users, Gauge, Timer, Ban, ArrowUpDown,
  ArrowUpFromLine, CircleDot, ExternalLink, CloudSun, Thermometer,
  Wind, AlertTriangle, Flag, Swords, Zap,
} from "lucide-react";
import type {
  SubsessionData,
  SubsessionDriverResult,
  SubsessionSimsessionResult,
  RecentRace,
} from "@/lib/iracing";

// The customer ID is the same fallback used server-side in lib/iracing.ts
const CUST_ID = 783425;

// ── helpers ───────────────────────────────────────────────────────────────────

const CATEGORY_COLORS: Record<string, string> = {
  Oval: "#DF4601",
  Road: "#3B82F6",
  "Sports Car": "#22C55E",
  "Formula Car": "#A855F7",
  "Dirt Oval": "#F59E0B",
  "Dirt Road": "#EC4899",
};

function fmtMs(ms: number): string {
  if (ms <= 0) return "—";
  const totalSec = ms / 1000;
  const min = Math.floor(totalSec / 60);
  const sec = (totalSec % 60).toFixed(3);
  return min > 0 ? `${min}:${sec.padStart(6, "0")}` : `0:${sec.padStart(6, "0")}`;
}

function fmtInterval(ms: number, isLapped: boolean): string {
  if (ms <= 0) return "Leader";
  if (isLapped) return "-1 Lap";
  const totalSec = ms / 1000;
  if (totalSec < 60) return `+${totalSec.toFixed(1)}s`;
  const min = Math.floor(totalSec / 60);
  const sec = Math.floor(totalSec % 60);
  return `+${min}:${sec.toString().padStart(2, "0")}`;
}

function posColor(pos: number): string {
  if (pos === 1) return "#DF4601";
  if (pos <= 3) return "#94A3B8";
  if (pos <= 5) return "#22C55E";
  if (pos <= 10) return "#3B82F6";
  return "#EF4444";
}

function Droplet({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <svg className={className} style={style} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 2.69l5.66 5.66a8 8 0 11-11.32 0z" />
    </svg>
  );
}

// ── stat display helpers ──────────────────────────────────────────────────────

function StatPill({ icon: Icon, label, value, color }: {
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  label: string; value: string; color?: string;
}) {
  return (
    <div className="flex items-center gap-2 bg-[#111] rounded-lg px-3 py-2 border border-white/5">
      <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: color ?? "#9CA3AF" }} />
      <div className="min-w-0">
        <div className="text-[10px] text-[#6B7280] uppercase tracking-wider">{label}</div>
        <div className="text-[13px] font-semibold text-[#F5F5F5] truncate">{value}</div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-[11px] font-bold text-[#DF4601] uppercase tracking-[0.2em] mb-3">{title}</div>
      {children}
    </div>
  );
}

function irSessionUrl(subsessionId: number): string {
  return `https://members.iracing.com/membersite/member/EventResult.do?&subsessionid=${subsessionId}`;
}

// ── main component ────────────────────────────────────────────────────────────

interface Props {
  race: RecentRace;
  children: React.ReactNode;
}

export default function SessionLeaderboardDialog({ race, children }: Props) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<SubsessionData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<keyof SubsessionDriverResult>("finishPosition");
  const [sortAsc, setSortAsc] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setData(null);
    try {
      const res = await fetch(`/api/subsession?id=${race.id}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as { error?: string }).error ?? `HTTP ${res.status}`);
      }
      const json: SubsessionData = await res.json();
      setData(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [race.id]);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  const raceSession = useMemo<SubsessionSimsessionResult | null>(() => {
    if (!data) return null;
    return data.sessionResults.find((sr) => sr.simsessionName.toUpperCase().includes("RACE") && sr.results.length > 0)
      ?? data.sessionResults.filter((sr) => sr.results.length > 0).sort((a, b) => b.results.length - a.results.length)[0]
      ?? null;
  }, [data]);

  const allDrivers = useMemo(() => raceSession?.results ?? [], [raceSession]);

  const sortedDrivers = useMemo(() => {
    const sorted = [...allDrivers].sort((a, b) => {
      const aVal = a[sortKey] ?? 0;
      const bVal = b[sortKey] ?? 0;
      if (typeof aVal === "string" && typeof bVal === "string") {
        return sortAsc ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
      }
      return sortAsc ? (aVal as number) - (bVal as number) : (bVal as number) - (aVal as number);
    });
    return sorted;
  }, [allDrivers, sortKey, sortAsc]);

  const toggleSort = (key: keyof SubsessionDriverResult) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(key === "finishPosition");
    }
  };

  const totalDrivers = allDrivers.length;
  const raceSummary = data?.raceSummary;
  const weather = data?.weather;
  const maxRaceLaps = useMemo(
    () => Math.max(0, ...allDrivers.map((driver) => driver.lapsComplete)),
    [allDrivers]
  );
  const winner = useMemo(
    () => [...allDrivers].sort((a, b) => a.finishPosition - b.finishPosition)[0],
    [allDrivers]
  );
  const fastestDriver = useMemo(
    () => allDrivers
      .filter((driver) => driver.bestLapTime > 0)
      .sort((a, b) => a.bestLapTime - b.bestLapTime)[0],
    [allDrivers]
  );
  const averageLap = raceSummary?.averageLap || winner?.averageLap || 0;
  const bestLap = raceSummary?.bestLap || fastestDriver?.bestLapTime || 0;
  const bestLapBy = raceSummary?.bestLapByDisplayName || fastestDriver?.displayName || "";
  const winnerName = raceSummary?.winnerName || winner?.displayName || "";

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <div onClick={() => setOpen(true)} className="cursor-pointer">
        {children}
      </div>

      <DialogContent
        className="!max-w-[95vw] sm:!max-w-[900px] lg:!max-w-[1200px] max-h-[90vh] overflow-y-auto bg-[#0D0D0D] border border-white/10 p-0 rounded-2xl shadow-2xl"
        showCloseButton={false}
      >
        <div className="p-5 sm:p-6 space-y-6">
          {/* Header */}
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <span
                  className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full"
                  style={{
                    backgroundColor: `${CATEGORY_COLORS[race.category] ?? "#9CA3AF"}22`,
                    color: CATEGORY_COLORS[race.category] ?? "#9CA3AF",
                    border: `1px solid ${CATEGORY_COLORS[race.category] ?? "#9CA3AF"}55`,
                  }}
                >
                  {race.category}
                </span>
                {data && data.eventStrengthOfField > 0 && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#A855F7]/10 text-[#A855F7] border border-[#A855F7]/40">
                    SOF {data.eventStrengthOfField.toLocaleString()}
                  </span>
                )}
              </div>
              <DialogTitle className="text-[20px] font-extrabold text-[#F5F5F5] m-0 leading-snug">
                {race.series}
              </DialogTitle>
              <p className="text-[#9CA3AF] text-[13px] mt-1 m-0">
                {race.track} &middot; {race.date}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <a
                href={irSessionUrl(race.id)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 text-[11px] text-[#9CA3AF] hover:text-[#F5F5F5] border border-white/10 hover:border-white/30 px-2.5 py-1.5 rounded-lg transition-colors"
              >
                <ExternalLink className="h-3 w-3" />
                iRacing
              </a>
              <button
                onClick={() => setOpen(false)}
                className="text-[#6B7280] hover:text-[#F5F5F5] transition-colors p-1"
                aria-label="Close"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>

          {/* Loading */}
          {loading && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-16 bg-white/5 rounded-xl" />
                ))}
              </div>
              <Skeleton className="h-64 bg-white/5 rounded-xl" />
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="bg-[#1A1A1A] border border-[#EF4444]/30 rounded-xl p-5 text-center">
              <AlertTriangle className="h-8 w-8 text-[#EF4444] mx-auto mb-2" />
              <p className="text-[#EF4444] font-semibold mb-1">Could not load leaderboard</p>
              <p className="text-[#9CA3AF] text-[13px] mb-4">{error}</p>
              <button
                onClick={load}
                className="bg-[#DF4601] hover:bg-[#C23D00] text-white font-bold px-5 py-2 rounded-lg text-sm transition-colors"
              >
                Retry
              </button>
            </div>
          )}

          {/* Data loaded */}
          {data && !loading && !error && (
            <>
              {/* Session info */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                <StatPill icon={Users} label="Drivers" value={String(totalDrivers)} color="#3B82F6" />
                {raceSummary && (
                  <>
                    <StatPill icon={Trophy} label="Winner" value={winnerName || "—"} color="#DF4601" />
                    <StatPill icon={Flag} label="Laps" value={String(raceSummary.laps || maxRaceLaps || "—")} color="#F59E0B" />
                    <StatPill icon={Swords} label="Splits" value={data.numSplits > 0 ? String(data.numSplits) : "—"} color="#A855F7" />
                  </>
                )}
                <StatPill icon={Gauge} label="SOF" value={data.eventStrengthOfField > 0 ? data.eventStrengthOfField.toLocaleString() : "—"} color="#A855F7" />
              </div>

              {/* Race summary details */}
              {raceSummary && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                  <StatPill icon={Timer} label="Avg Lap" value={averageLap > 0 ? fmtMs(averageLap) : "—"} />
                  <StatPill icon={Zap} label="Best Lap" value={bestLap > 0 ? fmtMs(bestLap) : "—"} />
                  <StatPill icon={Ban} label="Cautions" value={`${raceSummary.numCautions} (${raceSummary.numCautionLaps} laps)`} color="#F59E0B" />
                  <StatPill icon={ArrowUpDown} label="Lead Changes" value={String(raceSummary.numLeadChanges)} />
                  <StatPill icon={ArrowUpFromLine} label="Leaders" value={String(raceSummary.numLeaders)} />
                  <StatPill icon={CircleDot} label="Best Lap By" value={bestLapBy || "—"} color="#22C55E" />
                </div>
              )}

              {/* Weather */}
              {weather && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <StatPill icon={CloudSun} label="Sky" value={weather.sky || "—"} />
                  <StatPill icon={Thermometer} label="Temp" value={weather.tempValue > 0 ? `${weather.tempValue}°${weather.tempUnits === 0 ? "C" : "F"}` : "—"} />
                  <StatPill icon={Wind} label="Wind" value={weather.windValue > 0 ? `${weather.windValue} ${weather.windSpeedUnits === 0 ? "m/s" : "mph"} ${["N", "NE", "E", "SE", "S", "SW", "W", "NW"][weather.windDir] ?? ""}` : "—"} />
                  <StatPill icon={Droplet} label="Humidity" value={weather.relHumidity > 0 ? `${weather.relHumidity}%` : "—"} />
                </div>
              )}

              {/* Car classes */}
              {data.carClasses.length > 0 && (
                <Section title="Car Classes">
                  <div className="flex flex-wrap gap-2">
                    {data.carClasses.map((cc) => (
                      <div
                        key={cc.carClassId}
                        className="bg-[#111] border border-white/5 rounded-lg px-3 py-2"
                      >
                        <div className="text-[13px] font-semibold text-[#F5F5F5]">{cc.name}</div>
                        <div className="text-[11px] text-[#9CA3AF] mt-0.5">
                          SOF {cc.strengthOfField.toLocaleString()} &middot; {cc.carsInClass.length} cars
                        </div>
                      </div>
                    ))}
                  </div>
                </Section>
              )}

              {/* Full leaderboard */}
              <Section title={`${raceSession?.simsessionName || "Race"} Leaderboard (${totalDrivers} drivers)`}>
                {/* Sorting controls */}
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {[
                    { key: "finishPosition" as const, label: "Finish" },
                    { key: "startingPosition" as const, label: "Start" },
                    { key: "newiRating" as const, label: "iRating" },
                    { key: "iRatingChange" as const, label: "iR ±" },
                    { key: "incidents" as const, label: "Inc" },
                    { key: "interval" as const, label: "Gap" },
                    { key: "bestLapTime" as const, label: "Best Lap" },
                    { key: "averageLap" as const, label: "Avg Lap" },
                    { key: "lapsComplete" as const, label: "Laps" },
                    { key: "lapsLead" as const, label: "Led" },
                    { key: "qualLapTime" as const, label: "Qual" },
                    { key: "displayName" as const, label: "Name" },
                    { key: "division" as const, label: "Div" },
                  ].map(({ key, label }) => (
                    <button
                      key={key}
                      onClick={() => toggleSort(key)}
                      className={`text-[11px] px-2.5 py-1 rounded-full border transition-colors ${
                        sortKey === key
                          ? "bg-[#DF4601]/15 border-[#DF4601]/50 text-[#DF4601]"
                          : "bg-transparent border-white/10 text-[#9CA3AF] hover:text-[#F5F5F5] hover:border-white/20"
                      }`}
                    >
                      {label}
                      {sortKey === key && (
                        <span className="ml-1">{sortAsc ? "↑" : "↓"}</span>
                      )}
                    </button>
                  ))}
                </div>

                {/* Leaderboard table */}
                <div className="overflow-x-auto rounded-xl border border-white/5">
                  <table className="w-full text-[12px] border-collapse">
                    <thead>
                      <tr className="bg-[#111] text-[#9CA3AF] text-[10px] uppercase tracking-wider">
                        <th className="px-3 py-2.5 text-left font-semibold">Pos</th>
                        <th className="px-3 py-2.5 text-left font-semibold">Driver</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Start</th>
                        <th className="px-3 py-2.5 text-right font-semibold">±Pos</th>
                        <th className="px-3 py-2.5 text-right font-semibold">iRating</th>
                        <th className="px-3 py-2.5 text-right font-semibold">iR ±</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Gap</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Inc</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Laps</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Led</th>
                        <th className="px-3 py-2.5 text-right font-semibold" title="Best Lap Time">Best</th>
                        <th className="px-3 py-2.5 text-right font-semibold" title="Average Lap Time">Avg</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Qual</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Div</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Pts</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Reason Out</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedDrivers.map((driver, idx) => {
                        const delta = driver.startingPosition - driver.finishPosition;
                        const deltaColor = delta > 0 ? "#22C55E" : delta < 0 ? "#EF4444" : "#6B7280";
                        const isLapped = maxRaceLaps > 0 && driver.lapsComplete < maxRaceLaps;
                        const isCurrentUser = driver.custId === CUST_ID;
                        return (
                          <tr
                            key={`${driver.custId}-${driver.carClassId}-${driver.finishPositionInClass}`}
                            className={`border-t border-white/[0.03] transition-colors ${
                              isCurrentUser
                                ? "bg-[#DF4601]/8 hover:bg-[#DF4601]/12"
                                : idx % 2 === 0 ? "bg-transparent hover:bg-white/[0.02]" : "bg-white/[0.015] hover:bg-white/[0.03]"
                            }`}
                          >
                            {/* Position */}
                            <td className="px-3 py-2">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="inline-flex items-center justify-center w-6 h-6 rounded-md text-[11px] font-bold"
                                  style={{
                                    backgroundColor: driver.finishPosition === 1
                                      ? "#DF4601"
                                      : `${posColor(driver.finishPosition)}22`,
                                    color: driver.finishPosition === 1 ? "#fff" : posColor(driver.finishPosition),
                                  }}
                                >
                                  {driver.finishPosition}
                                </span>
                                {driver.finishPosition === 1 && (
                                  <Trophy className="h-3 w-3 text-[#DF4601]" />
                                )}
                              </div>
                            </td>

                            {/* Driver name */}
                            <td className="px-3 py-2">
                              <div className="flex items-center gap-2">
                                <span className={`font-semibold truncate max-w-[150px] ${isCurrentUser ? "text-[#DF4601]" : "text-[#F5F5F5]"}`}>
                                  {driver.displayName}
                                </span>
                                <span className="text-[9px] text-[#6B7280] font-mono">
                                  {driver.countryCode}
                                </span>
                                {driver.friend && (
                                  <span className="text-[9px] text-[#3B82F6] bg-[#3B82F6]/10 px-1 rounded">★</span>
                                )}
                              </div>
                            </td>

                            {/* Start */}
                            <td className="px-3 py-2 text-right text-[#9CA3AF]">{driver.startingPosition}</td>

                            {/* ±Pos */}
                            <td className="px-3 py-2 text-right font-semibold" style={{ color: deltaColor }}>
                              {delta === 0 ? <span className="text-[#555]">—</span> : delta > 0 ? `+${delta}` : String(delta)}
                            </td>

                            {/* iRating */}
                            <td className="px-3 py-2 text-right font-mono text-[#F5F5F5]">
                              {driver.newiRating > 0 ? driver.newiRating.toLocaleString() : "—"}
                            </td>

                            {/* iR ± */}
                            <td
                              className="px-3 py-2 text-right font-mono font-semibold"
                              style={{ color: driver.iRatingChange > 0 ? "#22C55E" : driver.iRatingChange < 0 ? "#EF4444" : "#6B7280" }}
                            >
                              {driver.iRatingChange > 0 ? `+${driver.iRatingChange}` : driver.iRatingChange === 0 ? "—" : String(driver.iRatingChange)}
                            </td>

                            {/* Gap */}
                            <td className="px-3 py-2 text-right font-mono text-[#9CA3AF]">
                              {fmtInterval(driver.interval, isLapped)}
                            </td>

                            {/* Incidents */}
                            <td
                              className="px-3 py-2 text-right font-mono"
                              style={{ color: driver.incidents === 0 ? "#22C55E" : driver.incidents > 4 ? "#EF4444" : "#F59E0B" }}
                            >
                              {driver.incidents}x
                            </td>

                            {/* Laps */}
                            <td className="px-3 py-2 text-right text-[#9CA3AF]">{driver.lapsComplete}</td>

                            {/* Led */}
                            <td className="px-3 py-2 text-right" style={{ color: driver.lapsLead > 0 ? "#DF4601" : "#555" }}>
                              {driver.lapsLead > 0 ? driver.lapsLead : "—"}
                            </td>

                            {/* Best Lap */}
                            <td className="px-3 py-2 text-right font-mono text-[#22C55E]">
                              {driver.bestLapTime > 0 ? fmtMs(driver.bestLapTime) : "—"}
                            </td>

                            {/* Avg Lap */}
                            <td className="px-3 py-2 text-right font-mono text-[#9CA3AF]">
                              {driver.averageLap > 0 ? fmtMs(driver.averageLap) : "—"}
                            </td>

                            {/* Qual */}
                            <td className="px-3 py-2 text-right font-mono text-[#A855F7]">
                              {driver.qualLapTime > 0 ? fmtMs(driver.qualLapTime) : "—"}
                            </td>

                            {/* Division */}
                            <td className="px-3 py-2 text-right text-[#9CA3AF]">
                              {driver.division >= 0 ? `R${driver.division + 1}` : "—"}
                            </td>

                            {/* Points */}
                            <td className="px-3 py-2 text-right text-[#F59E0B] font-mono">
                              {driver.champPoints > 0 ? driver.champPoints : "—"}
                            </td>

                            {/* Reason Out */}
                            <td className="px-3 py-2 text-right text-[#6B7280] text-[11px] max-w-[120px] truncate" title={driver.reasonOut}>
                              {driver.reasonOut || "Finished"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <p className="text-[11px] text-[#6B7280] mt-2 flex items-center gap-1.5">
                  <ArrowUpDown className="h-3 w-3" />
                  Click any column header sort button to reorder. Your row is highlighted in orange.
                </p>
              </Section>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
