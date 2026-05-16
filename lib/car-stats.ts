import type { RaceResult } from "@/lib/iracing";
import type { FinishBreakdown } from "@/lib/track-stats";
import { TRACK_STAT_CATEGORIES } from "@/lib/track-stats";
import type { TrackStatCategory } from "@/lib/track-stats";

export type { FinishBreakdown };
export { TRACK_STAT_CATEGORIES };
export type { TrackStatCategory };

export type CarSortBy = "avgFinish" | "wins" | "starts" | "irGain";

export interface TopCarStat {
  car: string;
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

export function isCarSortBy(s: string): s is CarSortBy {
  return s === "avgFinish" || s === "wins" || s === "starts" || s === "irGain";
}

interface CarAgg {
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

function emptyAgg(): CarAgg {
  return {
    starts: 0, finishes: 0, starts_pos: 0, incidents: 0, irating: 0, iratingStarts: 0, wins: 0, podiums: 0,
    p1: 0, p2: 0, p3: 0, p4to5: 0, p6to10: 0, p11plus: 0,
  };
}

function addFinishBucket(a: CarAgg, finishPos: number) {
  if (finishPos <= 1) a.p1 += 1;
  else if (finishPos === 2) a.p2 += 1;
  else if (finishPos === 3) a.p3 += 1;
  else if (finishPos <= 5) a.p4to5 += 1;
  else if (finishPos <= 10) a.p6to10 += 1;
  else a.p11plus += 1;
}

function breakdownFromAgg(a: CarAgg): FinishBreakdown {
  return { p1: a.p1, p2: a.p2, p3: a.p3, p4to5: a.p4to5, p6to10: a.p6to10, p11plus: a.p11plus };
}

function makeSortFn(sortBy: CarSortBy) {
  return (x: TopCarStat, y: TopCarStat) => {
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

function hasIRatingDelta(race: RaceResult): boolean {
  return race.iRatingBefore > 0 || race.iRatingAfter > 0 || race.iRatingChange !== 0;
}

export function computeTopCars(
  races: RaceResult[],
  opts?: {
    minStarts?: number;
    limit?: number;
    category?: TrackStatCategory;
    sortBy?: CarSortBy;
  }
): TopCarStat[] {
  const minStarts = opts?.minStarts ?? 3;
  const limit = opts?.limit ?? 20;
  const category = opts?.category;
  const sortBy = opts?.sortBy ?? "avgFinish";

  const filtered = category
    ? races.filter((r) => r.category === category)
    : races;

  const map = new Map<string, CarAgg>();

  for (const r of filtered) {
    const car = r.carName?.trim();
    if (!car) continue;

    let row = map.get(car);
    if (!row) { row = emptyAgg(); map.set(car, row); }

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

  const rows: TopCarStat[] = [];
  for (const [car, a] of map) {
    if (a.starts < minStarts) continue;
    rows.push({
      car,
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
      finishBreakdown: breakdownFromAgg(a),
    });
  }

  rows.sort(makeSortFn(sortBy));
  return rows.slice(0, limit);
}
