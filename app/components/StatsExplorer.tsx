"use client";

import {
  Fragment, useState, useMemo, useCallback, useEffect, Suspense,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type PaginationState,
  type SortingState,
  type VisibilityState,
} from "@tanstack/react-table";
import { ChevronDown, ChevronRight, SlidersHorizontal, Trophy } from "lucide-react";
import { toast } from "sonner";
import type { RaceResult, SubsessionData, SubsessionDriverResult } from "@/lib/iracing";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";

// ---- Types ----
interface Filters {
  categories: string[];
  series: string;
  track: string;
  car: string;
  yearFrom: number;
  yearTo: number;
}

interface EnrichedRace extends RaceResult {
  posDelta: number;
}

interface ComputedStats {
  races: number; wins: number; top5: number; top10: number;
  avgStart: number; avgFinish: number; avgPosDelta: number;
  avgSOF: number; avgIncidents: number; lapsLedPct: number;
  winPct: number; top5Pct: number; top10Pct: number;
  totalLaps: number; lapsLed: number; avgChampPts: number; netIR: number;
}

interface TopIRGain {
  label: string;
  total: number;
  starts: number;
  avg: number;
}

// ---- Helpers ----
function computeStats(races: EnrichedRace[]): ComputedStats {
  if (races.length === 0) {
    return { races: 0, wins: 0, top5: 0, top10: 0, avgStart: 0, avgFinish: 0, avgPosDelta: 0, avgSOF: 0, avgIncidents: 0, lapsLedPct: 0, winPct: 0, top5Pct: 0, top10Pct: 0, totalLaps: 0, lapsLed: 0, avgChampPts: 0, netIR: 0 };
  }
  const n = races.length;
  const wins = races.filter((r) => r.won).length;
  const top5 = races.filter((r) => r.finishPos <= 5).length;
  const top10 = races.filter((r) => r.finishPos <= 10).length;
  const totalLaps = races.reduce((s, r) => s + r.laps, 0);
  const lapsLed = races.reduce((s, r) => s + r.lapsLed, 0);
  return {
    races: n, wins, top5, top10,
    avgStart: races.reduce((s, r) => s + r.startPos, 0) / n,
    avgFinish: races.reduce((s, r) => s + r.finishPos, 0) / n,
    avgPosDelta: races.reduce((s, r) => s + r.posDelta, 0) / n,
    avgSOF: races.reduce((s, r) => s + r.sof, 0) / n,
    avgIncidents: races.reduce((s, r) => s + r.incidents, 0) / n,
    totalLaps, lapsLed,
    lapsLedPct: totalLaps > 0 ? (lapsLed / totalLaps) * 100 : 0,
    winPct: (wins / n) * 100, top5Pct: (top5 / n) * 100, top10Pct: (top10 / n) * 100,
    avgChampPts: races.reduce((s, r) => s + r.champPoints, 0) / n,
    netIR: races.reduce((s, r) => s + r.iRatingChange, 0),
  };
}

function topIRGainBy(races: EnrichedRace[], getLabel: (race: EnrichedRace) => string): TopIRGain | null {
  const rows = new Map<string, { total: number; starts: number }>();

  for (const race of races) {
    const label = getLabel(race).trim();
    if (!label) continue;
    const row = rows.get(label) ?? { total: 0, starts: 0 };
    row.total += race.iRatingChange;
    row.starts += 1;
    rows.set(label, row);
  }

  const top = Array.from(rows.entries())
    .map(([label, row]) => ({
      label,
      total: row.total,
      starts: row.starts,
      avg: row.starts > 0 ? row.total / row.starts : 0,
    }))
    .sort((a, b) => {
      if (b.total !== a.total) return b.total - a.total;
      return b.starts - a.starts;
    })[0];

  return top && top.total !== 0 ? top : null;
}

function unique<T>(arr: T[]): T[] {
  return Array.from(new Set(arr)).sort((a, b) => String(a).localeCompare(String(b)));
}

const PAGE_SIZE = 50;
const ALL_YEARS = [2022, 2023, 2024, 2025, 2026];
const ALL_CATEGORIES = ["Oval", "Road", "Sports Car", "Formula Car", "Dirt Oval", "Dirt Road"];
const YOUR_CUST_ID = 783425;

const CATEGORY_COLORS: Record<string, string> = {
  Oval: "#DF4601", Road: "#3B82F6", "Sports Car": "#22C55E",
  "Formula Car": "#A855F7", "Dirt Oval": "#F59E0B", "Dirt Road": "#EC4899",
};

function formatDelta(v: number, precision = 1) {
  const s = !Number.isInteger(v) ? v.toFixed(precision) : String(v);
  return v > 0 ? `+${s}` : s;
}

function baseTrackName(track: string): string {
  const idx = track.indexOf(" — ");
  return idx >= 0 ? track.substring(0, idx) : track;
}

function formatLapTime(ms: number): string {
  if (ms <= 0) return "—";
  const totalSec = ms / 1000;
  const min = Math.floor(totalSec / 60);
  const sec = (totalSec % 60).toFixed(3);
  return `${min}:${sec.padStart(6, "0")}`;
}

function formatInterval(ms: number, isLapped: boolean): string {
  if (ms <= 0) return "Leader";
  if (isLapped) return "-1 Lap";
  const sec = ms / 1000;
  return sec < 60 ? `+${sec.toFixed(1)}s` : `+${Math.floor(sec / 60)}:${Math.floor(sec % 60).toString().padStart(2, "0")}`;
}

function pickRaceSession(data: SubsessionData) {
  return data.sessionResults.find((session) =>
    session.simsessionName.toUpperCase().includes("RACE") && session.results.length > 0
  ) ?? data.sessionResults
    .filter((session) => session.results.length > 0)
    .sort((a, b) => b.results.length - a.results.length)[0];
}

function HistoryLeaderboardPanel({
  race,
  onIRatingResolved,
}: {
  race: RaceResult;
  onIRatingResolved?: (subsessionId: number, before: number, after: number) => void;
}) {
  const [data, setData] = useState<SubsessionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/subsession?id=${race.subsessionId}`);
        const json = await res.json();
        if (!res.ok || json.error) {
          throw new Error(json.error ?? `Subsession fetch failed (${res.status})`);
        }
        if (!cancelled) setData(json as SubsessionData);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [race.subsessionId]);

  useEffect(() => {
    if (!data || !onIRatingResolved) return;
    const session = pickRaceSession(data);
    const ownDriver = session?.results.find((driver) => driver.custId === YOUR_CUST_ID);
    if (!ownDriver || ownDriver.oldiRating <= 0 || ownDriver.newiRating <= 0) return;
    onIRatingResolved(race.subsessionId, ownDriver.oldiRating, ownDriver.newiRating);
  }, [data, onIRatingResolved, race.subsessionId]);

  if (loading) {
    return (
      <div className="space-y-2 rounded-xl border border-white/5 bg-[#0D0D0D] p-4">
        <div className="text-[12px] font-semibold text-[#DF4601]">Loading results leaderboard…</div>
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-full bg-white/5" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-[#EF4444]/30 bg-[#0D0D0D] p-4 text-[13px] text-[#EF4444]">
        Could not load results leaderboard: {error}
      </div>
    );
  }

  if (!data) return null;

  const session = pickRaceSession(data);
  const drivers = [...(session?.results ?? [])].sort((a, b) => a.finishPosition - b.finishPosition);
  const maxLaps = Math.max(0, ...drivers.map((driver) => driver.lapsComplete));
  const winner = drivers[0];

  return (
    <div className="rounded-xl border border-white/5 bg-[#0D0D0D] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[12px] font-bold uppercase tracking-[0.2em] text-[#DF4601]">
            {session?.simsessionName || "Race"} Results
          </div>
          <div className="mt-1 text-[12px] text-[#9CA3AF]">
            {drivers.length} drivers
            {data.eventStrengthOfField > 0 && <> · SOF {data.eventStrengthOfField.toLocaleString()}</>}
            {winner && <> · Winner {winner.displayName}</>}
          </div>
        </div>
        <a
          href={`https://members.iracing.com/membersite/member/EventResult.do?&subsessionid=${race.subsessionId}`}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-lg border border-white/10 px-3 py-1.5 text-[12px] font-semibold text-[#9CA3AF] hover:border-white/20 hover:text-white"
        >
          Open in iRacing
        </a>
      </div>

      {drivers.length === 0 ? (
        <div className="rounded-lg border border-white/5 bg-[#111] px-3 py-3 text-[13px] text-[#9CA3AF]">
          No driver result rows were returned for this subsession.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-white/5">
          <table className="w-full border-collapse text-[12px]">
            <thead>
              <tr className="bg-[#111] text-[10px] uppercase tracking-wider text-[#9CA3AF]">
                <th className="px-3 py-2 text-left">Pos</th>
                <th className="px-3 py-2 text-left">Driver</th>
                <th className="px-3 py-2 text-right">Start</th>
                <th className="px-3 py-2 text-right">±Pos</th>
                <th className="px-3 py-2 text-right">iRating</th>
                <th className="px-3 py-2 text-right">iR ±</th>
                <th className="px-3 py-2 text-right">Gap</th>
                <th className="px-3 py-2 text-right">Inc</th>
                <th className="px-3 py-2 text-right">Laps</th>
                <th className="px-3 py-2 text-right">Led</th>
                <th className="px-3 py-2 text-right">Best</th>
                <th className="px-3 py-2 text-right">Avg</th>
                <th className="px-3 py-2 text-right">Pts</th>
              </tr>
            </thead>
            <tbody>
              {drivers.map((driver: SubsessionDriverResult, i) => {
                const delta = driver.startingPosition - driver.finishPosition;
                const deltaColor = delta > 0 ? "#22C55E" : delta < 0 ? "#EF4444" : "#6B7280";
                const isLapped = maxLaps > 0 && driver.lapsComplete < maxLaps;
                const isYou = driver.custId === YOUR_CUST_ID;
                return (
                  <tr
                    key={`${driver.custId}-${driver.finishPosition}-${driver.carClassId}`}
                    className={`border-t border-white/[0.04] ${isYou ? "bg-[#DF4601]/10" : i % 2 ? "bg-white/[0.015]" : ""}`}
                  >
                    <td className="px-3 py-2">
                      <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md px-1.5 text-[11px] font-bold" style={{ backgroundColor: driver.finishPosition === 1 ? "#DF4601" : "rgba(255,255,255,0.06)", color: driver.finishPosition === 1 ? "#fff" : "#F5F5F5" }}>
                        {driver.finishPosition}
                      </span>
                    </td>
                    <td className={`px-3 py-2 font-semibold ${isYou ? "text-[#DF4601]" : "text-[#F5F5F5]"}`}>
                      <div className="flex items-center gap-1.5">
                        {driver.finishPosition === 1 && <Trophy className="h-3 w-3 text-[#DF4601]" />}
                        <span className="max-w-[220px] truncate" title={driver.displayName}>{driver.displayName}</span>
                        <span className="font-mono text-[9px] text-[#6B7280]">{driver.countryCode}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right text-[#9CA3AF]">{driver.startingPosition}</td>
                    <td className="px-3 py-2 text-right font-semibold" style={{ color: deltaColor }}>{delta === 0 ? "—" : delta > 0 ? `+${delta}` : delta}</td>
                    <td className="px-3 py-2 text-right font-mono text-[#F5F5F5]">{driver.newiRating > 0 ? driver.newiRating.toLocaleString() : "—"}</td>
                    <td className="px-3 py-2 text-right font-mono font-semibold" style={{ color: driver.iRatingChange > 0 ? "#22C55E" : driver.iRatingChange < 0 ? "#EF4444" : "#6B7280" }}>
                      {driver.iRatingChange === 0 ? "—" : driver.iRatingChange > 0 ? `+${driver.iRatingChange}` : driver.iRatingChange}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-[#9CA3AF]">{formatInterval(driver.interval, isLapped)}</td>
                    <td className="px-3 py-2 text-right font-mono" style={{ color: driver.incidents === 0 ? "#22C55E" : driver.incidents > 4 ? "#EF4444" : "#F59E0B" }}>{driver.incidents}x</td>
                    <td className="px-3 py-2 text-right text-[#9CA3AF]">{driver.lapsComplete}</td>
                    <td className="px-3 py-2 text-right" style={{ color: driver.lapsLead > 0 ? "#DF4601" : "#555" }}>{driver.lapsLead || "—"}</td>
                    <td className="px-3 py-2 text-right font-mono text-[#22C55E]">{formatLapTime(driver.bestLapTime)}</td>
                    <td className="px-3 py-2 text-right font-mono text-[#9CA3AF]">{formatLapTime(driver.averageLap)}</td>
                    <td className="px-3 py-2 text-right font-mono text-[#F59E0B]">{driver.champPoints || "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function StatTile({ label, value, sub, accent, positive }: {
  label: string; value: string | number; sub?: string; accent?: boolean; positive?: boolean | null;
}) {
  const valueColor = positive === true ? "#22C55E" : positive === false ? "#EF4444" : accent ? "#DF4601" : "#F5F5F5";
  const valueLabel = String(value);
  return (
    <Card className="bg-[#1A1A1A] border-white/5 flex-1 min-w-[110px]">
      <CardContent className="p-3.5">
        <div className="text-[#9CA3AF] text-[10px] uppercase tracking-widest mb-1.5">{label}</div>
        <div className="truncate text-[20px] font-bold leading-tight" style={{ color: valueColor }} title={valueLabel}>{value}</div>
        {sub && <div className="text-[#6B7280] text-[11px] mt-0.5">{sub}</div>}
      </CardContent>
    </Card>
  );
}

function FilterPill({ label, active, onClick, color }: {
  label: string; active: boolean; onClick: () => void; color?: string;
}) {
  const c = color ?? "#DF4601";
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-all border"
      style={{
        backgroundColor: active ? `${c}18` : "transparent",
        borderColor: active ? `${c}60` : "#2A2A2A",
        color: active ? c : "#9CA3AF",
      }}
    >
      {color && <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: active ? c : "#444" }} />}
      {label}
    </button>
  );
}

function SearchFilter({ label, value, onChange, options }: {
  label: string; value: string; onChange: (v: string) => void; options: string[];
}) {
  const [open, setOpen] = useState(false);
  const filtered = options.filter((o) => o.toLowerCase().includes(value.toLowerCase())).slice(0, 50);

  return (
    <div className="relative flex-1 min-w-[180px]">
      <div className="text-[#9CA3AF] text-[10px] uppercase tracking-widest mb-1.5">{label}</div>
      <div className="relative">
        <input
          value={value}
          onChange={(e) => { onChange(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder={`Filter ${label.toLowerCase()}…`}
          className="w-full bg-[#0D0D0D] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F5] text-[13px] outline-none focus:border-[#DF4601]/50 transition-colors pr-8"
        />
        {value && (
          <button
            onClick={() => onChange("")}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#555] hover:text-[#9CA3AF] text-base leading-none transition-colors"
          >×</button>
        )}
      </div>
      {open && value && filtered.length > 0 && (
        <div className="absolute top-full left-0 right-0 mt-1 bg-[#1A1A1A] border border-white/10 rounded-lg max-h-[200px] overflow-y-auto z-50 shadow-xl">
          {filtered.map((opt) => (
            <div
              key={opt}
              onMouseDown={() => { onChange(opt); setOpen(false); }}
              className="px-3 py-2 text-[13px] text-[#F5F5F5] cursor-pointer hover:bg-white/5 border-b border-white/5 last:border-0"
            >{opt}</div>
          ))}
        </div>
      )}
    </div>
  );
}

function StatsExplorerInner() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const categoryQueryKey = searchParams.getAll("category").join("|");

  const [rawData, setRawData] = useState<RaceResult[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<Filters>({
    categories: [], series: "", track: "", car: "",
    yearFrom: Math.min(...ALL_YEARS), yearTo: Math.max(...ALL_YEARS),
  });
  const [sorting, setSorting] = useState<SortingState>([{ id: "date", desc: true }]);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: PAGE_SIZE,
  });
  const [expandedSubsessionId, setExpandedSubsessionId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await fetch("/api/history");
      if (!res.ok) throw new Error(`History fetch failed (${res.status})`);
      const json = await res.json();
      if (json.error) throw new Error(json.error);
      setRawData(json);
      toast.success("Full race history loaded", {
        description: `${Array.isArray(json) ? json.length.toLocaleString() : "All"} sessions ready to search.`,
      });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setError(message);
      toast.error("Could not load race history", { description: message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!rawData) return;
    const fromUrl = searchParams.getAll("category").filter((c) => ALL_CATEGORIES.includes(c));
    if (fromUrl.length === 0) return;
    setFilters((f) => ({ ...f, categories: [...new Set(fromUrl)] }));
    setPagination((p) => ({ ...p, pageIndex: 0 }));
  }, [rawData, categoryQueryKey, searchParams]);

  const setFilter = useCallback(<K extends keyof Filters>(key: K, val: Filters[K]) => {
    setFilters((f) => ({ ...f, [key]: val }));
    setPagination((p) => ({ ...p, pageIndex: 0 }));
    setExpandedSubsessionId(null);
  }, []);

  const toggleCategory = useCallback((cat: string) => {
    setFilters((f) => ({
      ...f,
      categories: f.categories.includes(cat) ? f.categories.filter((c) => c !== cat) : [...f.categories, cat],
    }));
    setPagination((p) => ({ ...p, pageIndex: 0 }));
    setExpandedSubsessionId(null);
  }, []);

  const updateRaceIRating = useCallback((subsessionId: number, before: number, after: number) => {
    setRawData((current) => current?.map((race) => {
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

  const enriched = useMemo<EnrichedRace[]>(() =>
    (rawData ?? []).map((r) => ({ ...r, posDelta: r.startPos - r.finishPos })),
    [rawData]
  );

  const options = useMemo(() => ({
    series: unique(enriched.map((r) => r.seriesName)),
    tracks: unique(enriched.map((r) => r.track)),
    cars: unique(enriched.map((r) => r.carName)),
  }), [enriched]);

  const filtered = useMemo(() => enriched.filter((r) => {
    if (filters.categories.length > 0 && !filters.categories.includes(r.category)) return false;
    if (filters.series && !r.seriesName.toLowerCase().includes(filters.series.toLowerCase())) return false;
    if (filters.track && !r.track.toLowerCase().includes(filters.track.toLowerCase())) return false;
    if (filters.car && !r.carName.toLowerCase().includes(filters.car.toLowerCase())) return false;
    if (r.seasonYear < filters.yearFrom || r.seasonYear > filters.yearTo) return false;
    return true;
  }), [enriched, filters]);

  const stats = useMemo(() => computeStats(filtered), [filtered]);
  const topIR = useMemo(() => ({
    track: topIRGainBy(filtered, (race) => baseTrackName(race.track)),
    car: topIRGainBy(filtered, (race) => race.carName),
    series: topIRGainBy(filtered, (race) => race.seriesShortName || race.seriesName),
  }), [filtered]);

  const columns = useMemo<ColumnDef<EnrichedRace>[]>(() => [
    {
      id: "results",
      header: "Results",
      enableHiding: false,
      enableSorting: false,
      cell: ({ row }) => (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            setExpandedSubsessionId((current) =>
            current === row.original.subsessionId ? null : row.original.subsessionId
            );
          }}
          className="inline-flex items-center gap-1 rounded-full border border-[#DF4601]/40 bg-[#DF4601]/10 px-2.5 py-1 text-[11px] font-semibold text-[#DF4601] transition-colors hover:border-[#DF4601]/70 hover:bg-[#DF4601]/20"
          aria-expanded={expandedSubsessionId === row.original.subsessionId}
        >
          {expandedSubsessionId === row.original.subsessionId ? (
            <ChevronDown className="h-3 w-3" />
          ) : (
            <ChevronRight className="h-3 w-3" />
          )}
          Results
        </button>
      ),
    },
    {
      accessorKey: "date",
      header: "Date",
      enableHiding: false,
      cell: ({ getValue }) => <span className="text-[#9CA3AF]">{getValue<string>()}</span>,
    },
    {
      accessorKey: "seriesName",
      header: "Series",
      enableHiding: false,
      cell: ({ row }) => (
        <span className="block max-w-[190px] overflow-hidden text-ellipsis whitespace-nowrap text-[#F5F5F5]" title={row.original.seriesName}>
          {row.original.seriesShortName || row.original.seriesName}
        </span>
      ),
    },
    {
      accessorKey: "track",
      header: "Track",
      cell: ({ getValue }) => (
        <span className="block max-w-[190px] overflow-hidden text-ellipsis whitespace-nowrap text-[#D1D5DB]" title={getValue<string>()}>
          {getValue<string>()}
        </span>
      ),
    },
    {
      accessorKey: "carName",
      header: "Car",
      cell: ({ getValue }) => (
        <span className="block max-w-[140px] overflow-hidden text-ellipsis whitespace-nowrap text-[#9CA3AF]" title={getValue<string>()}>
          {getValue<string>()}
        </span>
      ),
    },
    {
      accessorKey: "category",
      header: "Cat.",
      cell: ({ getValue }) => {
        const category = getValue<string>();
        const color = CATEGORY_COLORS[category] ?? "#9CA3AF";
        return (
          <Badge variant="outline" className="whitespace-nowrap border-white/10 text-[10px]" style={{ color, borderColor: `${color}40` }}>
            {category}
          </Badge>
        );
      },
    },
    {
      accessorKey: "startPos",
      header: "Start",
      meta: { align: "right" },
      cell: ({ getValue }) => <span className="text-[#9CA3AF]">{getValue<number>()}</span>,
    },
    {
      accessorKey: "finishPos",
      header: "Finish",
      meta: { align: "right" },
      cell: ({ row, getValue }) => {
        const finish = getValue<number>();
        return (
          <span className="font-semibold" style={{ color: row.original.won ? "#DF4601" : finish <= 5 ? "#22C55E" : "#F5F5F5" }}>
            {finish}
            {row.original.won ? " #1" : ""}
          </span>
        );
      },
    },
    {
      accessorKey: "posDelta",
      header: "+/- Pos",
      meta: { align: "right" },
      cell: ({ getValue }) => {
        const value = getValue<number>();
        const color = value > 0 ? "#22C55E" : value < 0 ? "#EF4444" : "#6B7280";
        return (
          <span className="font-semibold" style={{ color }}>
            {value === 0 ? <span className="text-[#555]">—</span> : formatDelta(value, 0)}
          </span>
        );
      },
    },
    {
      accessorKey: "iRatingChange",
      header: "iR ±",
      meta: { align: "right" },
      cell: ({ getValue }) => {
        const value = getValue<number>();
        const color = value > 0 ? "#22C55E" : value < 0 ? "#EF4444" : "#6B7280";
        return (
          <span className="font-mono font-semibold" style={{ color }}>
            {value === 0 ? <span className="text-[#555]">—</span> : formatDelta(value, 0)}
          </span>
        );
      },
    },
    {
      accessorKey: "numDrivers",
      header: "Field",
      meta: { align: "right" },
      cell: ({ getValue }) => <span className="text-[#9CA3AF]">{getValue<number>()}</span>,
    },
    {
      accessorKey: "incidents",
      header: "Inc.",
      meta: { align: "right" },
      cell: ({ getValue }) => {
        const incidents = getValue<number>();
        return (
          <span style={{ color: incidents === 0 ? "#22C55E" : incidents >= 8 ? "#EF4444" : "#D1D5DB" }}>
            {incidents}
          </span>
        );
      },
    },
    {
      accessorKey: "lapsLed",
      header: "Led",
      meta: { align: "right" },
      cell: ({ getValue }) => {
        const laps = getValue<number>();
        return <span style={{ color: laps > 0 ? "#DF4601" : "#555" }}>{laps > 0 ? laps : "—"}</span>;
      },
    },
    {
      accessorKey: "sof",
      header: "SOF",
      meta: { align: "right" },
      cell: ({ getValue }) => {
        const sof = getValue<number>();
        return <span className="text-[#9CA3AF]">{sof > 0 ? sof.toLocaleString() : "—"}</span>;
      },
    },
    {
      accessorKey: "champPoints",
      header: "Pts",
      meta: { align: "right" },
      cell: ({ getValue }) => <span className="text-[#9CA3AF]">{getValue<number>()}</span>,
    },
  ], [expandedSubsessionId]);

  const table = useReactTable({
    data: filtered,
    columns,
    state: {
      sorting,
      columnVisibility,
      pagination,
    },
    onSortingChange: setSorting,
    onColumnVisibilityChange: setColumnVisibility,
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    autoResetPageIndex: false,
  });

  const clearFilters = () => {
    setFilters({ categories: [], series: "", track: "", car: "", yearFrom: Math.min(...ALL_YEARS), yearTo: Math.max(...ALL_YEARS) });
    setPagination((p) => ({ ...p, pageIndex: 0 }));
    setExpandedSubsessionId(null);
    const p = new URLSearchParams(searchParams.toString());
    while (p.has("category")) p.delete("category");
    router.replace(`${pathname}?${p.toString()}`, { scroll: false });
  };

  const hasFilters = filters.categories.length > 0 || filters.series || filters.track || filters.car
    || filters.yearFrom !== Math.min(...ALL_YEARS) || filters.yearTo !== Math.max(...ALL_YEARS);

  // ---- Not loaded state ----
  if (!rawData && !loading && !error) {
    return (
      <Card className="bg-[#1A1A1A] border-white/5">
        <CardContent className="p-12 flex flex-col items-center text-center">
          <div className="w-12 h-12 rounded-full bg-[#DF4601]/10 flex items-center justify-center mb-4">
            <svg className="w-6 h-6 text-[#DF4601]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
          </div>
          <h3 className="text-[#F5F5F5] text-lg font-bold mb-2">Stats Explorer</h3>
          <p className="text-[#9CA3AF] text-[13px] leading-relaxed mb-6 max-w-sm">
            Filter your full race history by track, series, car, or category — including position gain/loss per race.
          </p>
          <button
            onClick={load}
            className="bg-[#DF4601] hover:bg-[#C23D00] text-white font-bold px-6 py-2.5 rounded-lg text-sm transition-colors"
          >
            Load Full Race History
          </button>
        </CardContent>
      </Card>
    );
  }

  // ---- Loading state ----
  if (loading) {
    return (
      <Card className="bg-[#1A1A1A] border-white/5">
        <CardContent className="p-8">
          <div className="text-center mb-6">
            <div className="text-[#DF4601] text-[15px] font-semibold mb-1">Loading race history…</div>
            <div className="text-[#9CA3AF] text-[13px]">Fetching all seasons — this takes about 10 seconds</div>
          </div>
          <div className="space-y-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full bg-white/5" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  // ---- Error state ----
  if (error) {
    return (
      <Card className="bg-[#1A1A1A] border-white/5">
        <CardContent className="p-8 text-center">
          <p className="text-[#EF4444] mb-4">Error: {error}</p>
          <button onClick={load} className="bg-[#DF4601] hover:bg-[#C23D00] text-white font-bold px-6 py-2.5 rounded-lg text-sm transition-colors">
            Retry
          </button>
        </CardContent>
      </Card>
    );
  }

  // ---- Loaded ----
  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-[20px] font-extrabold text-[#F5F5F5] m-0">Stats Explorer</h2>
          <div className="text-[#9CA3AF] text-[13px] mt-0.5">
            {enriched.length.toLocaleString()} races loaded
            {hasFilters && (
              <span className="ml-1">
                · <span className="text-[#DF4601] font-medium">{filtered.length.toLocaleString()} matching</span>
              </span>
            )}
          </div>
        </div>
        {hasFilters && (
          <button
            onClick={clearFilters}
            className="text-[13px] text-[#9CA3AF] hover:text-[#F5F5F5] border border-white/10 hover:border-white/20 px-3 py-1.5 rounded-lg transition-colors"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Filters */}
      <Card className="bg-[#1A1A1A] border-white/5">
        <CardContent className="p-5 space-y-4">
          <div>
            <div className="text-[#9CA3AF] text-[10px] uppercase tracking-widest mb-2">Category</div>
            <div className="flex gap-2 flex-wrap">
              {ALL_CATEGORIES.map((cat) => (
                <FilterPill
                  key={cat} label={cat}
                  active={filters.categories.includes(cat)}
                  onClick={() => toggleCategory(cat)}
                  color={CATEGORY_COLORS[cat]}
                />
              ))}
            </div>
          </div>

          <div>
            <div className="text-[#9CA3AF] text-[10px] uppercase tracking-widest mb-2">Season Year</div>
            <div className="flex gap-2 flex-wrap">
              <FilterPill
                label="All years" active={filters.yearFrom === Math.min(...ALL_YEARS) && filters.yearTo === Math.max(...ALL_YEARS)}
                onClick={() => { setFilter("yearFrom", Math.min(...ALL_YEARS)); setFilter("yearTo", Math.max(...ALL_YEARS)); }}
              />
              {ALL_YEARS.map((yr) => (
                <FilterPill key={yr} label={String(yr)}
                  active={filters.yearFrom === yr && filters.yearTo === yr}
                  onClick={() => { setFilter("yearFrom", yr); setFilter("yearTo", yr); }}
                />
              ))}
            </div>
          </div>

          <div className="flex gap-3 flex-wrap pt-1">
            <SearchFilter label="Series" value={filters.series} onChange={(v) => setFilter("series", v)} options={options.series} />
            <SearchFilter label="Track" value={filters.track} onChange={(v) => setFilter("track", v)} options={options.tracks} />
            <SearchFilter label="Car" value={filters.car} onChange={(v) => setFilter("car", v)} options={options.cars} />
          </div>
        </CardContent>
      </Card>

      {/* Stat tiles */}
      <div className="flex gap-2.5 flex-wrap">
        <StatTile label="Races" value={stats.races.toLocaleString()} />
        <StatTile label="Wins" value={stats.wins} sub={`${stats.winPct.toFixed(1)}%`} accent />
        <StatTile label="Top 5" value={stats.top5} sub={`${stats.top5Pct.toFixed(1)}%`} accent />
        <StatTile label="Top 10" value={stats.top10} sub={`${stats.top10Pct.toFixed(1)}%`} />
        <StatTile label="Avg Start" value={`P${stats.avgStart.toFixed(1)}`} />
        <StatTile label="Avg Finish" value={`P${Math.round(stats.avgFinish)}`} />
        <StatTile label="Pos Gained" value={formatDelta(stats.avgPosDelta)}
          positive={stats.avgPosDelta > 0.05 ? true : stats.avgPosDelta < -0.05 ? false : null} />
        <StatTile label="Avg Inc." value={stats.avgIncidents.toFixed(2)} />
        <StatTile label="Avg SOF" value={stats.avgSOF > 0 ? Math.round(stats.avgSOF).toLocaleString() : "—"} />
        <StatTile label="Laps Led" value={stats.lapsLed.toLocaleString()} sub={`${stats.lapsLedPct.toFixed(1)}% of laps`} />
        <StatTile label="Avg Pts" value={stats.avgChampPts.toFixed(0)} />
        <StatTile label="Net iR" value={formatDelta(stats.netIR, 0)}
          positive={stats.netIR > 0 ? true : stats.netIR < 0 ? false : null} />
        <StatTile label="Top iR Track" value={topIR.track?.label ?? "—"}
          sub={topIR.track ? `${formatDelta(topIR.track.total, 0)} iR · ${topIR.track.starts} starts` : "No iR deltas"} positive={topIR.track ? topIR.track.total > 0 : null} />
        <StatTile label="Top iR Car" value={topIR.car?.label ?? "—"}
          sub={topIR.car ? `${formatDelta(topIR.car.total, 0)} iR · ${topIR.car.starts} starts` : "No iR deltas"} positive={topIR.car ? topIR.car.total > 0 : null} />
        <StatTile label="Top iR Series" value={topIR.series?.label ?? "—"}
          sub={topIR.series ? `${formatDelta(topIR.series.total, 0)} iR · ${topIR.series.starts} starts` : "No iR deltas"} positive={topIR.series ? topIR.series.total > 0 : null} />
      </div>

      {/* Table */}
      <Card className="bg-[#1A1A1A] border-white/5 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 px-4 py-3">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[#F5F5F5]">
            <SlidersHorizontal className="h-4 w-4 text-[#DF4601]" />
            Table controls
          </div>
          <div className="flex flex-wrap gap-2">
            {table.getAllLeafColumns().map((column) => (
              <button
                key={column.id}
                type="button"
                disabled={!column.getCanHide()}
                onClick={column.getToggleVisibilityHandler()}
                className="rounded-full border border-white/10 px-2.5 py-1 text-[11px] font-medium text-[#9CA3AF] transition-colors hover:border-white/20 hover:text-white disabled:cursor-default disabled:opacity-60 data-[active=true]:border-[#DF4601]/50 data-[active=true]:bg-[#DF4601]/10 data-[active=true]:text-white"
                data-active={column.getIsVisible()}
              >
                {typeof column.columnDef.header === "string" ? column.columnDef.header : column.id}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <Table className="text-[13px]">
            <TableHeader>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id} className="border-white/5 hover:bg-transparent">
                  {headerGroup.headers.map((header) => {
                    const align = (header.column.columnDef.meta as { align?: "right" } | undefined)?.align;
                    const sorted = header.column.getIsSorted();
                    return (
                      <TableHead
                        key={header.id}
                        onClick={header.column.getToggleSortingHandler()}
                        className="cursor-pointer select-none whitespace-nowrap uppercase tracking-wider text-[11px] font-semibold"
                        style={{ textAlign: align ?? "left", color: sorted ? "#DF4601" : "#9CA3AF" }}
                      >
                        {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                        {sorted ? (sorted === "asc" ? " ↑" : " ↓") : ""}
                      </TableHead>
                    );
                  })}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {table.getRowModel().rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={table.getVisibleLeafColumns().length} className="text-center text-[#9CA3AF] py-12">
                    No races match the current filters
                  </TableCell>
                </TableRow>
              ) : table.getRowModel().rows.map((row, i) => {
                const isExpanded = expandedSubsessionId === row.original.subsessionId;
                return (
                  <Fragment key={row.id}>
                    <TableRow
                      className="cursor-pointer border-white/5 transition-colors hover:bg-white/[0.035]"
                      style={{ backgroundColor: isExpanded ? "rgba(223,70,1,0.08)" : i % 2 === 0 ? "transparent" : "#111" }}
                      onClick={() => setExpandedSubsessionId((current) =>
                        current === row.original.subsessionId ? null : row.original.subsessionId
                      )}
                    >
                      {row.getVisibleCells().map((cell) => {
                        const align = (cell.column.columnDef.meta as { align?: "right" } | undefined)?.align;
                        return (
                          <TableCell key={cell.id} className={align === "right" ? "text-right" : undefined}>
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                    {isExpanded && (
                      <TableRow className="border-white/5 hover:bg-transparent">
                        <TableCell colSpan={table.getVisibleLeafColumns().length} className="bg-black/20 p-3">
                          <HistoryLeaderboardPanel race={row.original} onIRatingResolved={updateRaceIRating} />
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
        </div>

        {/* Pagination */}
        {table.getPageCount() > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-white/5">
            <span className="text-[#9CA3AF] text-[13px]">
              {(pagination.pageIndex * pagination.pageSize + 1).toLocaleString()}–{Math.min((pagination.pageIndex + 1) * pagination.pageSize, filtered.length).toLocaleString()} of {filtered.length.toLocaleString()}
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => table.previousPage()}
                disabled={!table.getCanPreviousPage()}
                className="text-[13px] text-[#F5F5F5] border border-white/10 px-3 py-1.5 rounded-lg disabled:opacity-30 disabled:cursor-default hover:border-white/20 transition-colors"
              >← Prev</button>
              <span className="text-[#9CA3AF] text-[13px] px-1">{pagination.pageIndex + 1} / {table.getPageCount()}</span>
              <button
                onClick={() => table.nextPage()}
                disabled={!table.getCanNextPage()}
                className="text-[13px] text-[#F5F5F5] border border-white/10 px-3 py-1.5 rounded-lg disabled:opacity-30 disabled:cursor-default hover:border-white/20 transition-colors"
              >Next →</button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

function StatsExplorerSuspenseFallback() {
  return (
    <Card className="bg-[#1A1A1A] border-white/5">
      <CardContent className="p-8">
        <div className="text-center mb-6">
          <div className="text-[#DF4601] text-[15px] font-semibold mb-1">Loading explorer…</div>
          <div className="text-[#9CA3AF] text-[13px]">Preparing filters from your link</div>
        </div>
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full bg-white/5" />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export default function StatsExplorer() {
  return (
    <Suspense fallback={<StatsExplorerSuspenseFallback />}>
      <StatsExplorerInner />
    </Suspense>
  );
}
