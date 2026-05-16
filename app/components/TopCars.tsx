"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import type { RaceResult } from "@/lib/iracing";
import type { CarSortBy, FinishBreakdown, TopCarStat } from "@/lib/car-stats";
import { TRACK_STAT_CATEGORIES } from "@/lib/car-stats";
import { ChevronDown, ChevronRight } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import TrackAnalytics from "@/app/components/TrackAnalytics";
import HistoryLeaderboardPanel from "@/app/components/HistoryLeaderboardPanel";

const PILL_OFF = {
  border: "1px solid #2A2A2A",
  backgroundColor: "transparent",
  color: "#9CA3AF",
} as const;

const PILL_ON = {
  border: "1px solid #DF4601",
  backgroundColor: "#DF4601",
  color: "#fff",
} as const;

function carStatsUrl(category: string, sortBy: CarSortBy): string {
  const params = new URLSearchParams();
  if (category) params.set("category", category);
  if (sortBy !== "avgFinish") params.set("sort", sortBy);
  const qs = params.toString();
  return `/api/car-stats${qs ? `?${qs}` : ""}`;
}

function fmtDelta(v: number | null | undefined): string {
  if (v === null || v === undefined) return "—";
  return v > 0 ? `+${v}` : String(v);
}

export default function TopCars() {
  const [category, setCategory] = useState<string>("");
  const [sortBy, setSortBy] = useState<CarSortBy>("avgFinish");
  const [cars, setCars] = useState<TopCarStat[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [drillStat, setDrillStat] = useState<TopCarStat | null>(null);
  const [historyCache, setHistoryCache] = useState<RaceResult[] | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [expandedSubsessionId, setExpandedSubsessionId] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        const res = await fetch(carStatsUrl(category, sortBy));
        const json = await res.json();
        if (cancelled) return;
        if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
        setCars(json.cars as TopCarStat[]);
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : String(e));
        setCars(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [category, sortBy]);

  useEffect(() => {
    if (!drillStat || historyCache) return;
    let cancelled = false;
    setHistoryLoading(true);
    setHistoryError(null);
    (async () => {
      try {
        const res = await fetch("/api/history");
        const json = await res.json();
        if (cancelled) return;
        if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
        setHistoryCache(json as RaceResult[]);
      } catch (e) {
        if (cancelled) return;
        setHistoryError(e instanceof Error ? e.message : String(e));
      } finally {
        if (!cancelled) setHistoryLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [drillStat, historyCache]);

  const updateRaceIRating = useCallback((subsessionId: number, before: number, after: number) => {
    setHistoryCache((current) => current?.map((race) => {
      if (race.subsessionId !== subsessionId) return race;
      const change = after - before;
      if (
        race.iRatingBefore === before &&
        race.iRatingAfter === after &&
        race.iRatingChange === change
      ) {
        return race;
      }
      return {
        ...race,
        iRatingBefore: before,
        iRatingAfter: after,
        iRatingChange: change,
      };
    }) ?? current);
  }, []);

  const modalRows = useMemo(() => {
    if (!drillStat || !historyCache) return [];
    return historyCache
      .filter((r) => {
        if (r.carName !== drillStat.car) return false;
        if (category && r.category !== category) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [drillStat, historyCache, category]);

  const filterLabel = category || "all disciplines";

  if (error) {
    return (
      <div className="bg-[#1A1A1A] rounded-xl p-6">
        <p className="text-[#EF4444] m-0">Failed to load car stats: {error}</p>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-3.5">
        <h2 className="m-0 text-lg font-extrabold text-[#F5F5F5]">Top Cars</h2>
        <p className="mt-0.5 text-[#9CA3AF] text-[13px]">
          Official races only · min. 3 starts · filter by discipline · rank by avg finish, wins, most starts, or iR gain
        </p>
        <p className="mt-1.5 text-[#6B7280] text-[11px]">
          Click a card to see race log and analytics for that car
        </p>
      </div>

      <div className="text-[#9CA3AF] text-xs font-semibold mb-2">Discipline</div>
      <div className="flex flex-wrap gap-2 mb-3.5">
        <FilterPill label="All" active={category === ""} onClick={() => setCategory("")} />
        {TRACK_STAT_CATEGORIES.map((c) => (
          <FilterPill key={c} label={c} active={category === c} onClick={() => setCategory(c)} />
        ))}
      </div>

      <div className="text-[#9CA3AF] text-xs font-semibold mb-2">Rank by</div>
      <div className="flex flex-wrap gap-2 mb-4">
        <FilterPill label="Avg finish" active={sortBy === "avgFinish"} onClick={() => setSortBy("avgFinish")} />
        <FilterPill label="Wins" active={sortBy === "wins"} onClick={() => setSortBy("wins")} />
        <FilterPill label="Most starts" active={sortBy === "starts"} onClick={() => setSortBy("starts")} />
        <FilterPill label="iR gain" active={sortBy === "irGain"} onClick={() => setSortBy("irGain")} />
      </div>

      {loading && cars === null && (
        <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))" }}>
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="bg-[#1A1A1A] rounded-xl p-4 border-l-4 border-[#DF4601]/20">
              <Skeleton className="h-4 w-3/4 mb-3 bg-white/5" />
              <Skeleton className="h-7 w-1/3 mb-2 bg-white/5" />
              <Skeleton className="h-3 w-2/3 mb-4 bg-white/5" />
              <Skeleton className="h-2.5 w-full rounded-full bg-white/5" />
            </div>
          ))}
        </div>
      )}

      {!loading && cars && cars.length === 0 && (
        <div className="bg-[#1A1A1A] rounded-xl p-6">
          <p className="m-0 text-[#9CA3AF] text-[13px] leading-relaxed">
            No cars with at least three official starts in{" "}
            <strong className="text-[#F5F5F5]">{filterLabel}</strong> yet.
          </p>
        </div>
      )}

      {cars && cars.length > 0 && (
        <div className="relative">
          {loading && (
            <div className="absolute inset-0 bg-[#0D0D0D]/50 rounded-xl z-10 flex items-center justify-center text-[#E5E5E5] text-[13px] font-semibold">
              Updating…
            </div>
          )}
          <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))" }}>
            {cars.map((c, i) => (
              <CarCard
                key={`${category}-${sortBy}-${c.car}`}
                rank={i + 1}
                c={c}
                onOpen={() => { setDrillStat(c); setExpandedSubsessionId(null); }}
              />
            ))}
          </div>
        </div>
      )}

      <Dialog
        open={!!drillStat}
        onOpenChange={(open) => { if (!open) { setDrillStat(null); setExpandedSubsessionId(null); } }}
      >
        <DialogContent className="bg-[#1A1A1A] border-[#333] w-[90vw] max-w-[90vw] sm:max-w-[90vw] max-h-[90vh] flex flex-col p-0 gap-0">
          {drillStat && (
            <>
              <DialogHeader className="px-5 pt-5 pb-0 flex-shrink-0">
                <DialogTitle className="text-[#F5F5F5] text-lg font-extrabold">{drillStat.car}</DialogTitle>
                <p className="text-[#9CA3AF] text-[13px] mt-1 mb-0">
                  {category ? `Discipline: ${category}` : `Discipline: ${filterLabel}`}
                  {" · "}{modalRows.length} {modalRows.length === 1 ? "race" : "races"}
                </p>
              </DialogHeader>

              <Tabs defaultValue="log" className="flex flex-col flex-1 min-h-0">
                <TabsList className="bg-transparent gap-1 h-11 px-5 border-b border-white/5 flex-shrink-0 rounded-none justify-start p-0">
                  {[["log", "Race Log"], ["analytics", "Analytics"]].map(([val, label]) => (
                    <TabsTrigger
                      key={val}
                      value={val}
                      className="rounded-none border-b-2 border-transparent data-[state=active]:border-[#DF4601] data-[state=active]:text-[#DF4601] data-[state=active]:bg-transparent text-[#9CA3AF] hover:text-[#F5F5F5] transition-colors px-4 h-full text-sm font-medium"
                    >
                      {label}
                    </TabsTrigger>
                  ))}
                </TabsList>

                <TabsContent value="log" className="overflow-auto flex-1 mt-0 data-[state=inactive]:hidden">
                  <div className="px-5 py-4">
                    <div className="text-[#9CA3AF] text-[11px] uppercase tracking-widest mb-2">Race log</div>
                    {historyLoading && !historyCache && (
                      <div className="space-y-2 py-4">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Skeleton key={i} className="h-9 w-full bg-white/5" />
                        ))}
                      </div>
                    )}
                    {historyError && <p className="text-[#EF4444] m-0">{historyError}</p>}
                    {!historyLoading && !historyError && modalRows.length === 0 && (
                      <p className="text-[#9CA3AF] m-0">No races found for this selection.</p>
                    )}
                    {!historyLoading && !historyError && modalRows.length > 0 && (
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-[13px]">
                          <thead>
                            <tr>
                              {([["Results","left"],["Date","left"],["Series","left"],["Track","left"],["Cat","left"],["St","right"],["Fn","right"],["±Pos","right"],["iR","right"],["Inc","right"],["SOF","right"]] as const).map(([label, align]) => (
                                <th key={label} className="text-[#9CA3AF] text-[11px] uppercase tracking-wider whitespace-nowrap border-b border-white/5"
                                  style={{ textAlign: align, padding: "10px 10px" }}>{label}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {modalRows.map((r, i) => {
                              const posDelta = r.startPos - r.finishPos;
                              const posC = posDelta > 0 ? "#22C55E" : posDelta < 0 ? "#EF4444" : "#6B7280";
                              const irC = r.iRatingChange > 0 ? "#22C55E" : r.iRatingChange < 0 ? "#EF4444" : "#6B7280";
                              const trackDisplay = r.track.includes(" — ") ? r.track : r.track;
                              const isExpanded = expandedSubsessionId === r.subsessionId;
                              return (
                                <Fragment key={r.subsessionId}>
                                  <tr
                                    className="cursor-pointer"
                                    style={{ backgroundColor: isExpanded ? "#DF460118" : i % 2 === 0 ? "transparent" : "#141414" }}
                                    onClick={() => setExpandedSubsessionId((current) => current === r.subsessionId ? null : r.subsessionId)}
                                  >
                                    <td className="px-2.5 py-2 whitespace-nowrap">
                                      <button
                                        type="button"
                                        onClick={(event) => {
                                          event.stopPropagation();
                                          setExpandedSubsessionId((current) => current === r.subsessionId ? null : r.subsessionId);
                                        }}
                                        className="inline-flex items-center gap-1 rounded-full border border-[#DF4601]/40 bg-[#DF4601]/10 px-2.5 py-1 text-[11px] font-semibold text-[#DF4601] transition-colors hover:border-[#DF4601]/70 hover:bg-[#DF4601]/20"
                                        aria-expanded={isExpanded}
                                      >
                                        {isExpanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                                        Results
                                      </button>
                                    </td>
                                    <td className="px-2.5 py-2 text-[#9CA3AF] whitespace-nowrap">{r.date}</td>
                                    <td className="px-2.5 py-2 text-[#F5F5F5] max-w-[180px] overflow-hidden text-ellipsis whitespace-nowrap" title={r.seriesName}>{r.seriesShortName || r.seriesName}</td>
                                    <td className="px-2.5 py-2 text-[#9CA3AF] max-w-[180px] overflow-hidden text-ellipsis whitespace-nowrap" title={trackDisplay}>{trackDisplay}</td>
                                    <td className="px-2.5 py-2 text-[#9CA3AF] whitespace-nowrap">{r.category}</td>
                                    <td className="px-2.5 py-2 text-right text-[#D1D5DB]">{r.startPos}</td>
                                    <td className="px-2.5 py-2 text-right font-semibold" style={{ color: r.won ? "#DF4601" : "#F5F5F5" }}>{r.finishPos}{r.won ? " 🏆" : ""}</td>
                                    <td className="px-2.5 py-2 text-right font-semibold" style={{ color: posC }}>{posDelta === 0 ? "—" : fmtDelta(posDelta)}</td>
                                    <td className="px-2.5 py-2 text-right font-semibold" style={{ color: irC }}>{r.iRatingChange === 0 ? "—" : fmtDelta(r.iRatingChange)}</td>
                                    <td className="px-2.5 py-2 text-right text-[#D1D5DB]">{r.incidents}</td>
                                    <td className="px-2.5 py-2 text-right text-[#9CA3AF]">{r.sof > 0 ? r.sof.toLocaleString() : "—"}</td>
                                  </tr>
                                  {isExpanded && (
                                    <tr className="border-t border-white/5">
                                      <td colSpan={11} className="bg-black/20 p-3">
                                        <HistoryLeaderboardPanel race={r} onIRatingResolved={updateRaceIRating} />
                                      </td>
                                    </tr>
                                  )}
                                </Fragment>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </TabsContent>

                <TabsContent value="analytics" className="overflow-auto flex-1 mt-0 data-[state=inactive]:hidden">
                  {historyLoading && !historyCache ? (
                    <div className="space-y-4 p-5">
                      {Array.from({ length: 3 }).map((_, i) => (
                        <Skeleton key={i} className="h-48 w-full bg-white/5 rounded-xl" />
                      ))}
                    </div>
                  ) : (
                    <TrackAnalytics rows={modalRows} />
                  )}
                </TabsContent>
              </Tabs>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function FilterPill({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  const s = active ? PILL_ON : PILL_OFF;
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-full text-[13px] cursor-pointer transition-colors"
      style={{ padding: "5px 14px", border: s.border, backgroundColor: s.backgroundColor, color: s.color, fontWeight: active ? 600 : 400 }}
    >
      {label}
    </button>
  );
}

const SEGMENTS: { key: keyof FinishBreakdown; label: string; color: string }[] = [
  { key: "p1", label: "P1", color: "#22C55E" },
  { key: "p2", label: "P2", color: "#94A3B8" },
  { key: "p3", label: "P3", color: "#CD7F32" },
  { key: "p4to5", label: "P4–5", color: "#A855F7" },
  { key: "p6to10", label: "P6–10", color: "#3B82F6" },
  { key: "p11plus", label: "P11+", color: "#EF4444" },
];

function FinishBar({ b, total }: { b: FinishBreakdown; total: number }) {
  if (total === 0) return null;
  return (
    <div className="mt-3">
      <div className="text-[#6B7280] text-[10px] uppercase tracking-wider mb-1.5">Finishes in this car</div>
      <div className="flex h-2.5 rounded-full overflow-hidden gap-0.5">
        {SEGMENTS.map((seg) => {
          const n = b[seg.key];
          if (!(n > 0)) return null;
          const pct = total > 0 ? ((n / total) * 100).toFixed(0) : "0";
          return (
            <div
              key={seg.key}
              title={`${seg.label}: ${n} (${pct}%)`}
              style={{ flexGrow: n, flexBasis: 0, minWidth: n > 0 ? 3 : 0, backgroundColor: seg.color }}
            />
          );
        })}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-[11px] text-[#9CA3AF]">
        {SEGMENTS.map((seg) => {
          const n = b[seg.key];
          if (!(n > 0)) return null;
          const pct = total > 0 ? ((n / total) * 100).toFixed(0) : "0";
          return (
            <span key={seg.key} className="whitespace-nowrap">
              <span style={{ color: seg.color, fontWeight: 700 }}>{seg.label}</span> {n}{" "}
              <span className="text-[#6B7280]">({pct}%)</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

function CarCard({ rank, c, onOpen }: { rank: number; c: TopCarStat; onOpen: () => void }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(); } }}
      className="bg-[#1A1A1A] rounded-xl p-4 border-l-4 cursor-pointer outline-none hover:bg-[#222] transition-colors"
      style={{ borderLeftColor: "#DF4601" }}
    >
      <div className="flex items-baseline gap-2 mb-1.5">
        <span className="text-[#6B7280] text-[12px] font-bold flex-shrink-0">#{rank}</span>
        <div className="text-[#F5F5F5] font-bold text-[14px] leading-snug overflow-hidden text-ellipsis whitespace-nowrap min-w-0" title={c.car}>
          {c.car}
        </div>
      </div>
      <div className="flex items-baseline gap-4">
        <div className="text-[#DF4601] text-[22px] font-extrabold leading-tight">
          P{Math.round(c.avgFinish)}
          <span className="text-[#9CA3AF] text-[12px] font-semibold ml-2">avg finish</span>
        </div>
        <div className="text-[#9CA3AF] text-[16px] font-bold leading-tight">
          P{Math.round(c.avgStart)}
          <span className="text-[#6B7280] text-[12px] font-semibold ml-1.5">avg start</span>
        </div>
      </div>
      <div className="text-[#9CA3AF] text-[12px] mt-2">
        {c.starts} starts · {c.wins}W ({c.winPct.toFixed(0)}%) · {c.podiums} podiums ({c.podiumPct.toFixed(0)}%)
      </div>
      <div className="text-[#6B7280] text-[11px] mt-1">{c.avgIncidents.toFixed(2)} avg inc / race</div>
      <div className="text-[11px] mt-1 font-semibold" style={{ color: c.netIR > 0 ? "#22C55E" : c.netIR < 0 ? "#EF4444" : "#6B7280" }}>
        {c.netIR === 0 ? "—" : fmtDelta(c.netIR)} iR net · {fmtDelta(Math.round(c.avgIR))} avg / rated race
      </div>
      <FinishBar b={c.finishBreakdown} total={c.starts} />
    </div>
  );
}
