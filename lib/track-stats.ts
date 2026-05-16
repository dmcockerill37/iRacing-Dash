import type { RaceResult } from "@/lib/iracing";

/** Counts of finishes at this track within the selected discipline filter. */
export interface FinishBreakdown {
  p1: number;
  p2: number;
  p3: number;
  p4to5: number;
  p6to10: number;
  p11plus: number;
}

export type TrackSortBy = "avgFinish" | "wins" | "starts" | "irGain";

/** Per-layout breakdown shown inside the drill-down modal. */
export interface LayoutStat {
  /** Config name after the " — " separator, or "Full Course" if no config. */
  layout: string;
  /** Original full track string as stored in RaceResult.track */
  fullTrack: string;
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

export interface TopTrackStat {
  /** Base track name (before " — "). Same as fullTrack when no config. */
  track: string;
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
  /** Per-layout breakdown. Only present when groupByBase=true and >1 layout exists. */
  layouts?: LayoutStat[];
}

// ---- Track name helpers ----

/** "Watkins Glen International — Boot" → "Watkins Glen International" */
export function baseTrackName(track: string): string {
  const idx = track.indexOf(" — ");
  return idx >= 0 ? track.substring(0, idx) : track;
}

/** "Watkins Glen International — Boot" → "Boot" (or "Full Course" if no config) */
export function layoutName(track: string): string {
  const idx = track.indexOf(" — ");
  return idx >= 0 ? track.substring(idx + 3) : "Full Course";
}

export const TRACK_STAT_CATEGORIES = [
  "Oval",
  "Road",
  "Sports Car",
  "Formula Car",
  "Dirt Oval",
  "Dirt Road",
] as const;

export type TrackStatCategory = (typeof TRACK_STAT_CATEGORIES)[number];

interface TrackAgg {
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

function emptyAgg(): TrackAgg {
  return {
    starts: 0, finishes: 0, starts_pos: 0, incidents: 0, irating: 0, iratingStarts: 0, wins: 0, podiums: 0,
    p1: 0, p2: 0, p3: 0, p4to5: 0, p6to10: 0, p11plus: 0,
  };
}

function addFinishBucket(a: TrackAgg, finishPos: number) {
  if (finishPos <= 1) a.p1 += 1;
  else if (finishPos === 2) a.p2 += 1;
  else if (finishPos === 3) a.p3 += 1;
  else if (finishPos <= 5) a.p4to5 += 1;
  else if (finishPos <= 10) a.p6to10 += 1;
  else a.p11plus += 1;
}

function breakdownFromAgg(a: TrackAgg): FinishBreakdown {
  return {
    p1: a.p1,
    p2: a.p2,
    p3: a.p3,
    p4to5: a.p4to5,
    p6to10: a.p6to10,
    p11plus: a.p11plus,
  };
}

export function isTrackStatCategory(s: string): s is TrackStatCategory {
  return (TRACK_STAT_CATEGORIES as readonly string[]).includes(s);
}

export function isTrackSortBy(s: string): s is TrackSortBy {
  return s === "avgFinish" || s === "wins" || s === "starts" || s === "irGain";
}

function hasIRatingDelta(race: RaceResult): boolean {
  return race.iRatingBefore > 0 || race.iRatingAfter > 0 || race.iRatingChange !== 0;
}

/**
 * Tracks with the best average finish (official races), after a minimum start count.
 * Optional `category` limits races to that iRacing license category (Oval, Road, etc.).
 * Optional `irLookup` adds net iRating (chart-linked, same heuristic as Stats Explorer).
 * Optional `groupByBase` (default true) merges all layouts of the same track into one row,
 * with per-layout breakdown available in `stat.layouts`.
 */
export function computeTopTracks(
  races: RaceResult[],
  opts?: {
    minStarts?: number;
    limit?: number;
    category?: TrackStatCategory;
    sortBy?: TrackSortBy;
    groupByBase?: boolean;
  }
): TopTrackStat[] {
  const minStarts = opts?.minStarts ?? 3;
  const limit = opts?.limit ?? 20;
  const category = opts?.category;
  const sortBy = opts?.sortBy ?? "avgFinish";
  const groupByBase = opts?.groupByBase ?? true;

  const filtered = category
    ? races.filter((r) => r.category === category)
    : races;

  // Aggregate by key — either base name (grouped) or full track string
  const map = new Map<string, TrackAgg>();
  // Also keep per-layout aggs when grouping
  const layoutMap = new Map<string, Map<string, TrackAgg>>();

  for (const r of filtered) {
    const fullTrack = r.track?.trim();
    if (!fullTrack) continue;
    const key = groupByBase ? baseTrackName(fullTrack) : fullTrack;

    let row = map.get(key);
    if (!row) { row = emptyAgg(); map.set(key, row); }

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

    // Track per-layout stats when grouping
    if (groupByBase) {
      let lm = layoutMap.get(key);
      if (!lm) { lm = new Map(); layoutMap.set(key, lm); }
      let la = lm.get(fullTrack);
      if (!la) { la = emptyAgg(); lm.set(fullTrack, la); }
      la.starts += 1;
      la.finishes += r.finishPos;
      la.starts_pos += r.startPos;
      la.incidents += r.incidents;
      if (hasIRatingDelta(r)) {
        la.irating += r.iRatingChange;
        la.iratingStarts += 1;
      }
      if (r.won) la.wins += 1;
      if (r.finishPos <= 3) la.podiums += 1;
      addFinishBucket(la, r.finishPos);
    }
  }

  const sortFn = makeSortFn(sortBy);
  const rows: TopTrackStat[] = [];

  for (const [key, a] of map) {
    if (a.starts < minStarts) continue;
    const avgFinish = a.finishes / a.starts;

    // Build layout breakdown (only when multiple layouts exist)
    let layouts: LayoutStat[] | undefined;
    const lm = layoutMap.get(key);
    if (lm && lm.size > 1) {
      layouts = [];
      for (const [fullTrack, la] of lm) {
        layouts.push({
          layout: layoutName(fullTrack),
          fullTrack,
          starts: la.starts,
          wins: la.wins,
          podiums: la.podiums,
          avgStart: la.starts_pos / la.starts,
          avgFinish: la.finishes / la.starts,
          avgIncidents: la.incidents / la.starts,
          netIR: la.irating,
          avgIR: la.iratingStarts > 0 ? la.irating / la.iratingStarts : 0,
          winPct: (la.wins / la.starts) * 100,
          podiumPct: (la.podiums / la.starts) * 100,
          finishBreakdown: breakdownFromAgg(la),
        });
      }
      layouts.sort((a, b) => b.starts - a.starts); // most-raced layout first
    }

    rows.push({
      track: key,
      starts: a.starts,
      wins: a.wins,
      podiums: a.podiums,
      avgStart: a.starts_pos / a.starts,
      avgFinish,
      avgIncidents: a.incidents / a.starts,
      netIR: a.irating,
      avgIR: a.iratingStarts > 0 ? a.irating / a.iratingStarts : 0,
      winPct: (a.wins / a.starts) * 100,
      podiumPct: (a.podiums / a.starts) * 100,
      finishBreakdown: breakdownFromAgg(a),
      layouts,
    });
  }

  rows.sort(sortFn);
  return rows.slice(0, limit);
}

function makeSortFn(sortBy: TrackSortBy) {
  return (x: TopTrackStat, y: TopTrackStat) => {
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
