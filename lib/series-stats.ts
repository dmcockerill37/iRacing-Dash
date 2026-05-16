import type { RaceResult } from "@/lib/iracing";
import type { FinishBreakdown } from "@/lib/track-stats";

export type SeriesSortBy = "avgFinish" | "wins" | "starts" | "irGain";

export interface TopSeriesStat {
  seriesName: string;
  seriesShortName: string;
  starts: number;
  wins: number;
  podiums: number;
  avgStart: number;
  avgFinish: number;
  avgIncidents: number;
  netIR: number;
  avgIR: number;
  winPct: number;
  podiumPct: number;
  finishBreakdown: FinishBreakdown;
}

export const SERIES_STAT_CATEGORIES = [
  "Oval",
  "Road",
  "Sports Car",
  "Formula Car",
  "Dirt Oval",
  "Dirt Road",
] as const;

export type SeriesStatCategory = (typeof SERIES_STAT_CATEGORIES)[number];

export function isSeriesStatCategory(s: string): s is SeriesStatCategory {
  return (SERIES_STAT_CATEGORIES as readonly string[]).includes(s);
}

export function isSeriesSortBy(s: string): s is SeriesSortBy {
  return s === "avgFinish" || s === "wins" || s === "starts" || s === "irGain";
}

interface SeriesAgg {
  seriesShortName: string;
  starts: number;
  finishes: number;
  starts_pos: number;
  incidents: number;
  irating: number;
  iratingStarts: number;
  wins: number;
  podiums: number;
  p1: number;
  p2: number;
  p3: number;
  p4to5: number;
  p6to10: number;
  p11plus: number;
}

function emptyAgg(shortName: string): SeriesAgg {
  return {
    seriesShortName: shortName,
    starts: 0, finishes: 0, starts_pos: 0, incidents: 0, irating: 0, iratingStarts: 0, wins: 0, podiums: 0,
    p1: 0, p2: 0, p3: 0, p4to5: 0, p6to10: 0, p11plus: 0,
  };
}

function addFinishBucket(a: SeriesAgg, finishPos: number) {
  if (finishPos <= 1) a.p1 += 1;
  else if (finishPos === 2) a.p2 += 1;
  else if (finishPos === 3) a.p3 += 1;
  else if (finishPos <= 5) a.p4to5 += 1;
  else if (finishPos <= 10) a.p6to10 += 1;
  else a.p11plus += 1;
}

function hasIRatingDelta(race: RaceResult): boolean {
  return race.iRatingBefore > 0 || race.iRatingAfter > 0 || race.iRatingChange !== 0;
}

export function computeTopSeries(
  races: RaceResult[],
  opts?: {
    minStarts?: number;
    limit?: number;
    category?: SeriesStatCategory;
    sortBy?: SeriesSortBy;
  }
): TopSeriesStat[] {
  const minStarts = opts?.minStarts ?? 3;
  const limit = opts?.limit ?? 30;
  const category = opts?.category;
  const sortBy = opts?.sortBy ?? "avgFinish";

  const filtered = category
    ? races.filter((r) => r.category === category)
    : races;

  const map = new Map<string, SeriesAgg>();

  for (const r of filtered) {
    const key = r.seriesName?.trim();
    if (!key) continue;

    let row = map.get(key);
    if (!row) { row = emptyAgg(r.seriesShortName ?? key); map.set(key, row); }

    // Keep the most recent shortName we've seen
    if (r.seriesShortName) row.seriesShortName = r.seriesShortName;

    row.starts += 1;
    row.finishes += r.finishPos;
    row.starts_pos += r.startPos;
    row.incidents += r.incidents;
    if (hasIRatingDelta(r)) {
      row.irating += r.iRatingChange;
      row.iratingStarts += 1;
    }
    if (r.won) row.wins += 1;
    if (r.finishPos <= 3) row.podiums += 1;
    addFinishBucket(row, r.finishPos);
  }

  const rows: TopSeriesStat[] = [];

  for (const [seriesName, a] of map) {
    if (a.starts < minStarts) continue;
    rows.push({
      seriesName,
      seriesShortName: a.seriesShortName || seriesName,
      starts: a.starts,
      wins: a.wins,
      podiums: a.podiums,
      avgStart: a.starts_pos / a.starts,
      avgFinish: a.finishes / a.starts,
      avgIncidents: a.incidents / a.starts,
      netIR: a.irating,
      avgIR: a.iratingStarts > 0 ? a.irating / a.iratingStarts : 0,
      winPct: (a.wins / a.starts) * 100,
      podiumPct: (a.podiums / a.starts) * 100,
      finishBreakdown: {
        p1: a.p1,
        p2: a.p2,
        p3: a.p3,
        p4to5: a.p4to5,
        p6to10: a.p6to10,
        p11plus: a.p11plus,
      },
    });
  }

  rows.sort(makeSortFn(sortBy));
  return rows.slice(0, limit);
}

function makeSortFn(sortBy: SeriesSortBy) {
  return (x: TopSeriesStat, y: TopSeriesStat) => {
    if (sortBy === "wins") {
      if (y.wins !== x.wins) return y.wins - x.wins;
      if (x.avgFinish !== y.avgFinish) return x.avgFinish - y.avgFinish;
      return y.starts - x.starts;
    }
    if (sortBy === "starts") return y.starts - x.starts;
    if (sortBy === "irGain") {
      if (y.netIR !== x.netIR) return y.netIR - x.netIR;
      if (y.avgIR !== x.avgIR) return y.avgIR - x.avgIR;
      return y.starts - x.starts;
    }
    // default: avgFinish
    if (x.avgFinish !== y.avgFinish) return x.avgFinish - y.avgFinish;
    if (y.wins !== x.wins) return y.wins - x.wins;
    return y.starts - x.starts;
  };
}
