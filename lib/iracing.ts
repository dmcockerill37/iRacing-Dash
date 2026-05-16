import { createHash } from "crypto";
import { mkdir, readFile, writeFile } from "fs/promises";
import { dirname, join } from "path";

const BASE_URL = "https://members-ng.iracing.com";
export const CUST_ID = process.env.IRACING_CUSTOMER_ID ?? "783425";

// ----- OAuth2 password_limited auth -----

interface TokenCache {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // ms timestamp
}

let cached: TokenCache | null = null;
// Singleton in-flight promise — prevents concurrent callers from each
// firing a separate OAuth request and burning through the rate limit.
let tokenInflight: Promise<TokenCache> | null = null;

function sha256b64(value: string): string {
  return createHash("sha256").update(value).digest("base64");
}

async function fetchNewToken(): Promise<TokenCache> {
  const email = process.env.IRACING_EMAIL;
  const password = process.env.IRACING_PASSWORD;
  const clientId = process.env.IRACING_CLIENT_ID;
  const clientSecret = process.env.IRACING_CLIENT_SECRET;

  if (!email || !password || !clientId || !clientSecret) {
    throw new Error(
      "Missing iRacing credentials. Set IRACING_EMAIL, IRACING_PASSWORD, IRACING_CLIENT_ID, and IRACING_CLIENT_SECRET in .env.local"
    );
  }

  const maskedSecret = sha256b64(clientSecret + clientId.toLowerCase());
  const maskedPassword = sha256b64(password + email.toLowerCase());

  const body = new URLSearchParams({
    grant_type: "password_limited",
    client_id: clientId,
    client_secret: maskedSecret,
    username: email,
    password: maskedPassword,
    scope: "iracing.auth",
  });

  const res = await fetch("https://oauth.iracing.com/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
    cache: "no-store",
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`iRacing OAuth failed (${res.status}): ${text}`);
  }

  const data = await res.json() as {
    access_token: string;
    refresh_token: string;
    expires_in: number;
  };

  console.log("✅ iRacing OAuth token acquired");
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
}

async function refreshToken(): Promise<TokenCache> {
  if (!cached?.refreshToken) return fetchNewToken();

  const clientId = process.env.IRACING_CLIENT_ID!;
  const clientSecret = process.env.IRACING_CLIENT_SECRET!;
  const maskedSecret = sha256b64(clientSecret + clientId.toLowerCase());

  const body = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: clientId,
    client_secret: maskedSecret,
    refresh_token: cached.refreshToken,
  });

  const res = await fetch("https://oauth.iracing.com/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
    cache: "no-store",
  });

  if (!res.ok) {
    console.log("Refresh failed, re-authenticating from scratch...");
    return fetchNewToken();
  }

  const data = await res.json() as {
    access_token: string;
    refresh_token: string;
    expires_in: number;
  };

  console.log("✅ iRacing token refreshed");
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? cached.refreshToken,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
}

async function getToken(): Promise<string> {
  // Token valid for at least 30 more seconds — fast path, no lock needed
  if (cached && Date.now() < cached.expiresAt - 30_000) {
    return cached.accessToken;
  }

  // If a fetch is already in flight, wait for it rather than firing another
  if (!tokenInflight) {
    tokenInflight = (cached ? refreshToken() : fetchNewToken())
      .then((tc) => {
        cached = tc;
        return tc;
      })
      .finally(() => {
        tokenInflight = null;
      });
  }

  const tc = await tokenInflight;
  return tc.accessToken;
}

// ----- Two-step fetch -----

async function iracingFetch<T>(path: string): Promise<T> {
  const token = await getToken();

  const res = await fetch(`${BASE_URL}${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
    cache: "no-store",
  });

  if (res.status === 401) {
    cached = null; // force re-auth on next call
    throw new Error("iRacing API returned 401 — credentials may be invalid.");
  }

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`iRacing API error ${res.status} on ${path}: ${body}`);
  }

  const json = await res.json();

  // Two-step pattern: some endpoints return { link } indirection to an S3 URL
  if (
    typeof json === "object" &&
    json !== null &&
    "link" in json &&
    typeof (json as Record<string, unknown>).link === "string"
  ) {
    const { link } = json as { link: string };
    const dataRes = await fetch(link, { cache: "no-store" });
    if (!dataRes.ok)
      throw new Error(`S3 data fetch failed ${dataRes.status} for ${link}`);
    return dataRes.json() as Promise<T>;
  }

  return json as T;
}

// ----- Chunked fetch (result_search_series returns multiple S3 chunk files) -----

interface ChunkInfo {
  base_download_url: string;
  chunk_file_names: string[];
  rows: number;
}

async function iracingFetchChunked<T>(path: string): Promise<T[]> {
  const token = await getToken();

  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });

  if (res.status === 401) { cached = null; throw new Error("401 Unauthorized"); }
  if (!res.ok) throw new Error(`iRacing API error ${res.status} on ${path}`);

  const envelope = await res.json() as { data?: { chunk_info?: ChunkInfo } };
  const chunkInfo = envelope?.data?.chunk_info;
  if (!chunkInfo || chunkInfo.rows === 0) return [];

  const { base_download_url, chunk_file_names } = chunkInfo;

  const chunks = await Promise.all(
    chunk_file_names.map((name) =>
      fetch(`${base_download_url}${name}`, { cache: "no-store" })
        .then((r) => r.json() as Promise<T[]>)
    )
  );

  return chunks.flat();
}

// ----- TypeScript interfaces -----

export interface CategoryStat {
  name: string;
  categoryId: number;
  irating: number;
  safetyRating: string;
  licenseClass: string;
  starts: number;
  wins: number;
  winPct: number;
  top5: number;
  top5Pct: number;
  poles: number;
  polesPct: number;
  avgStart: number;
  avgFinish: number;
  avgIncidents: number;
  avgPoints: number;
  laps: number;
  lapsLed: number;
  lapsLedPct: number;
}

export interface CareerStats {
  starts: number;
  avgFinish: number;
  top5Percent: number;
  wins: number;
  iRatings: { oval: number; road: number; sportsCar: number };
  safetyRatings: { oval: string; road: string; sportsCar: string };
  categories: CategoryStat[];
}

export interface IRatingDataPoint {
  date: string;
  oval?: number;
  road?: number;
  sportsCar?: number;
}

export interface IRatingHistory {
  series: IRatingDataPoint[];
  current: { oval: number; road: number; sportsCar: number };
}

export interface RecentRace {
  id: number;
  date: string;
  series: string;
  car: string;
  track: string;
  startPos: number;
  finishPos: number;
  incidents: number;
  iRatingBefore: number;
  iRatingAfter: number;
  iRatingChange: number;
  category: string;
}

export interface SeasonRace {
  week: number;
  seriesName: string;
  track: string;
  carClass: string;
  startDate: string;
  isNext: boolean;
  isWithin48h: boolean;
}

// ----- Raw iRacing shapes -----

interface RawChartPoint {
  when: string;
  value: number;
}

interface RawChartData {
  data: RawChartPoint[];
}

interface RawCareerStatCategory {
  category_id: number;
  category: string;
  starts: number;
  wins: number;
  top5: number;
  poles: number;
  avg_start_position: number;
  avg_finish_position: number;
  laps: number;
  laps_led: number;
  avg_incidents: number;
  avg_points: number;
  win_percentage: number;
  top5_percentage: number;
  laps_led_percentage: number;
  poles_percentage: number;
}

interface RawCareerStatsResponse {
  stats: RawCareerStatCategory[];
}

interface RawLicense {
  category_id: number;
  category: string;
  irating: number;
  safety_rating: number;
  license_level: number;
  group_name: string;
}

interface RawMemberInfo {
  licenses?: Record<string, RawLicense>;
}

interface RawRecentRace {
  subsession_id: number;
  series_name: string;
  car_name?: string;
  start_position: number;
  finish_position: number;
  incidents: number;
  newi_rating: number;
  oldi_rating: number;
  session_start_time: string;
  track: { track_name: string; config_name?: string };
  license_level: number;
  category_id?: number;
  category?: string;
  season_year?: number;
  season_quarter?: number;
}

interface RawRecentRacesResponse {
  races: RawRecentRace[];
}

interface RawScheduleWeek {
  race_week_num: number;
  track?: { track_name: string; config_name?: string };
  race_time_descriptors?: { start_date?: string }[];
  category?: string;
  category_id?: number;
}

interface RawSeriesSeason {
  season_id: number;
  season_name: string;
  series_id: number;
  race_week?: number;
  schedules?: RawScheduleWeek[];
  active?: boolean;
}

// ----- Category constants -----
// iRacing category IDs for chart_data and license endpoints
const CATEGORY = { oval: 1, road: 2, sportsCar: 5, formulaCar: 6 } as const;

/** Same IDs as getIRatingDeltaMap — normalize search_series to these labels */
const LICENSE_CATEGORY_ID_TO_NAME: Record<number, string> = {
  1: "Oval",
  2: "Road",
  3: "Dirt Oval",
  4: "Dirt Road",
  5: "Sports Car",
  6: "Formula Car",
};

const IRATING_CHART_CATEGORY_BY_DISCIPLINE: Record<string, number> = {
  Oval: 1,
  Road: 2,
  "Dirt Oval": 3,
  "Dirt Road": 4,
  "Sports Car": 5,
  "Formula Car": 6,
};

function disciplineFromCategoryId(id?: number): string | undefined {
  return id != null ? LICENSE_CATEGORY_ID_TO_NAME[id] : undefined;
}

function disciplineFromSearchSeriesRaw(raw: {
  license_category_id?: number;
  license_category?: string;
}): string {
  const id = raw.license_category_id;
  if (typeof id === "number" && id >= 1 && id <= 6) {
    return LICENSE_CATEGORY_ID_TO_NAME[id] ?? "";
  }
  const s = (raw.license_category ?? "").trim();
  if (!s) return "";
  const lower = s.toLowerCase();
  const alias: Record<string, string> = {
    oval: "Oval",
    road: "Road",
    "sports car": "Sports Car",
    "formula car": "Formula Car",
    "dirt oval": "Dirt Oval",
    "dirt road": "Dirt Road",
  };
  return alias[lower] ?? s;
}

function licenseLevel(n: number): string {
  if (n <= 4) return "R";
  if (n <= 8) return "D";
  if (n <= 12) return "C";
  if (n <= 16) return "B";
  return "A";
}

function formatSafetyRating(sr: number, level: number): string {
  return `${licenseLevel(level)} ${sr.toFixed(2)}`;
}

// ----- Exported data functions -----

// Maps career stat category_id to the member_info license key
const CATID_TO_LICENSE_KEY: Record<number, string> = {
  1: "oval",
  3: "dirt_oval",
  4: "dirt_road",
  5: "sports_car",
  6: "formula_car",
};

export async function getCareerStats(): Promise<CareerStats> {
  const [careerStats, memberInfo] = await Promise.all([
    iracingFetch<RawCareerStatsResponse>(`/data/stats/member_career?cust_id=${CUST_ID}`),
    iracingFetch<RawMemberInfo>(`/data/member/info`),
  ]);

  const allCats = careerStats.stats ?? [];
  const starts = allCats.reduce((s, c) => s + (c.starts ?? 0), 0);
  const wins = allCats.reduce((s, c) => s + (c.wins ?? 0), 0);
  const top5s = allCats.reduce((s, c) => s + (c.top5 ?? 0), 0);
  const avgFinish =
    allCats.length > 0
      ? allCats.reduce((s, c) => s + (c.avg_finish_position ?? 0), 0) / allCats.length
      : 0;

  const licenses = memberInfo.licenses ?? {};
  const lic = (key: string) => licenses[key];
  const ovalLic = lic("oval");
  const sportsLic = lic("sports_car");
  const formulaLic = lic("formula_car");

  // Build per-category breakdown
  const categories: CategoryStat[] = allCats
    .filter((c) => c.starts > 0)
    .map((c): CategoryStat => {
      const licKey = CATID_TO_LICENSE_KEY[c.category_id];
      const catLic = licKey ? lic(licKey) : undefined;
      return {
        name: c.category,
        categoryId: c.category_id,
        irating: catLic?.irating ?? 0,
        safetyRating: catLic ? formatSafetyRating(catLic.safety_rating, catLic.license_level) : "—",
        licenseClass: catLic?.group_name ?? "—",
        starts: c.starts,
        wins: c.wins,
        winPct: c.win_percentage,
        top5: c.top5,
        top5Pct: c.top5_percentage,
        poles: c.poles,
        polesPct: c.poles_percentage,
        avgStart: c.avg_start_position,
        avgFinish: c.avg_finish_position,
        avgIncidents: c.avg_incidents,
        avgPoints: c.avg_points,
        laps: c.laps,
        lapsLed: c.laps_led,
        lapsLedPct: c.laps_led_percentage,
      };
    })
    .sort((a, b) => b.starts - a.starts);

  return {
    starts,
    avgFinish: Math.round(avgFinish * 10) / 10,
    top5Percent: starts > 0 ? Math.round((top5s / starts) * 100) : 0,
    wins,
    iRatings: {
      oval: ovalLic?.irating ?? 0,
      road: sportsLic?.irating ?? 0,
      sportsCar: formulaLic?.irating ?? 0,
    },
    safetyRatings: {
      oval: ovalLic ? formatSafetyRating(ovalLic.safety_rating, ovalLic.license_level) : "—",
      road: sportsLic ? formatSafetyRating(sportsLic.safety_rating, sportsLic.license_level) : "—",
      sportsCar: formulaLic ? formatSafetyRating(formulaLic.safety_rating, formulaLic.license_level) : "—",
    },
    categories,
  };
}

export async function getIRatingHistory(): Promise<IRatingHistory> {
  const [ovalData, sportsData, formulaData] = await Promise.all([
    iracingFetch<RawChartData>(
      `/data/member/chart_data?cust_id=${CUST_ID}&category_id=${CATEGORY.oval}&chart_type=1`
    ),
    iracingFetch<RawChartData>(
      `/data/member/chart_data?cust_id=${CUST_ID}&category_id=${CATEGORY.sportsCar}&chart_type=1`
    ),
    iracingFetch<RawChartData>(
      `/data/member/chart_data?cust_id=${CUST_ID}&category_id=${CATEGORY.formulaCar}&chart_type=1`
    ),
  ]);

  const map = new Map<string, IRatingDataPoint>();

  const addPoints = (points: RawChartPoint[], key: "oval" | "road" | "sportsCar") => {
    for (const pt of points ?? []) {
      const date = pt.when.substring(0, 10);
      const entry = map.get(date) ?? { date };
      entry[key] = pt.value;
      map.set(date, entry);
    }
  };

  addPoints(ovalData.data ?? [], "oval");
  addPoints(sportsData.data ?? [], "road");       // sports car in "road" slot
  addPoints(formulaData.data ?? [], "sportsCar"); // formula car in third slot

  const series = Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));

  const lastOf = (points: RawChartPoint[]) =>
    (points ?? []).length > 0 ? points[points.length - 1]?.value ?? 0 : 0;

  return {
    series,
    current: {
      oval: lastOf(ovalData.data ?? []),
      road: lastOf(sportsData.data ?? []),
      sportsCar: lastOf(formulaData.data ?? []),
    },
  };
}

export async function getRecentRaces(): Promise<RecentRace[]> {
  const raw = await iracingFetch<RawRecentRacesResponse>(
    `/data/stats/member_recent_races?cust_id=${CUST_ID}`
  );

  const races = (raw.races ?? []).slice(0, 20);

  return races.map((r): RecentRace => ({
    id: r.subsession_id,
    date: r.session_start_time?.substring(0, 10) ?? "",
    series: r.series_name ?? "",
    car: r.car_name ?? "",
    track: r.track?.track_name ?? "",
    startPos: (r.start_position ?? 0) + 1, // API returns 0-based
    finishPos: (r.finish_position ?? 0) + 1,
    incidents: r.incidents ?? 0,
    iRatingBefore: r.oldi_rating ?? 0,
    iRatingAfter: r.newi_rating ?? 0,
    iRatingChange: (r.newi_rating ?? 0) - (r.oldi_rating ?? 0),
    category: disciplineFromCategoryId(r.category_id) ?? r.category ?? "",
  }));
}

export async function getSeasonSchedule(): Promise<SeasonRace[]> {
  const allSeries = await iracingFetch<RawSeriesSeason[]>(
    `/data/series/seasons?include_schedule=1`
  );

  const now = Date.now();
  const ms48h = 48 * 60 * 60 * 1000;
  const races: SeasonRace[] = [];

  for (const series of allSeries ?? []) {
    if (!series.active) continue;
    const schedules = series.schedules ?? [];
    const currentWeek = series.race_week ?? 0;

    // Only show current week for each series (keeps the list manageable)
    const weekData = schedules.find((s) => s.race_week_num === currentWeek) ?? schedules[currentWeek];
    if (!weekData) continue;

    const trackName = weekData.track
      ? [weekData.track.track_name, weekData.track.config_name].filter(Boolean).join(" — ")
      : "TBD";

    const startDate = weekData.race_time_descriptors?.[0]?.start_date ?? "";

    races.push({
      week: currentWeek + 1,
      seriesName: series.season_name,
      track: trackName,
      carClass: weekData.category ?? "",
      startDate,
      isNext: false,
      isWithin48h: false,
    });
  }

  races.sort((a, b) => a.seriesName.localeCompare(b.seriesName));

  for (const race of races) {
    if (!race.startDate) continue;
    const raceMs = new Date(race.startDate).getTime();
    race.isWithin48h = raceMs > now - ms48h && raceMs < now + ms48h;
  }

  return races;
}

// ----- Full race history -----

export interface RaceResult {
  subsessionId: number;
  date: string;               // ISO date string "YYYY-MM-DD"
  seriesName: string;
  seriesShortName: string;
  track: string;              // "Track Name — Config"
  carName: string;
  carClass: string;
  category: string;           // "Oval" | "Sports Car" | "Formula Car" | "Dirt Oval" | "Dirt Road"
  startPos: number;           // 1-based
  finishPos: number;          // 1-based
  numDrivers: number;
  laps: number;
  lapsLed: number;
  incidents: number;
  iRatingBefore: number;
  iRatingAfter: number;
  iRatingChange: number;
  sof: number;
  champPoints: number;
  seasonYear: number;
  seasonQuarter: number;
  winner: string;
  won: boolean;
  /**
   * Session start (ISO) from search_series — used to order multiple races on the same calendar day
   * when matching chart iRating steps.
   */
  sessionTime: string;
}

interface RawSearchResult {
  subsession_id: number;
  start_time: string;
  series_name: string;
  series_short_name: string;
  track: { track_name: string; config_name?: string };
  car_name: string;
  car_class_name: string;
  license_category: string;
  license_category_id?: number;
  starting_position: number;
  finish_position: number;
  num_drivers: number;
  laps_complete: number;
  laps_led: number;
  incidents: number;
  oldi_rating?: number;
  newi_rating?: number;
  event_strength_of_field: number;
  champ_points: number;
  season_year: number;
  season_quarter: number;
  winner_name: string;
  cust_id: number;
  winner_group_id: number;
}

function allQuarters(fromYear: number, fromQ: number): { year: number; quarter: number }[] {
  const quarters: { year: number; quarter: number }[] = [];
  const now = new Date();
  const toYear = now.getFullYear();
  const toQ = Math.ceil((now.getMonth() + 1) / 3);

  let y = fromYear;
  let q = fromQ;
  while (y < toYear || (y === toYear && q <= toQ)) {
    quarters.push({ year: y, quarter: q });
    q++;
    if (q > 4) { q = 1; y++; }
  }
  return quarters;
}

// Module-level cache so repeated page loads don't re-fetch
let historyCache: RaceResult[] | null = null;
let historyCachedAt = 0;
const HISTORY_TTL_MS = 5 * 60 * 1000; // 5 minutes

// Bump when race row shape changes so in-memory cache refreshes.
const HISTORY_SCHEMA_REV = 11;
let historyCacheRev = -1;

interface CachedRaceIRating {
  before: number;
  after: number;
}

interface RaceIRatingCacheFile {
  rev: number;
  values: Record<string, CachedRaceIRating>;
}

const IRATING_RESULT_CACHE_REV = 1;
const IRATING_RESULT_CACHE_PATH = join(process.cwd(), ".cache", "race-iratings.json");
let raceIRatingResultCache: Map<number, CachedRaceIRating> | null = null;

async function loadRaceIRatingResultCache(): Promise<Map<number, CachedRaceIRating>> {
  if (raceIRatingResultCache) return raceIRatingResultCache;

  try {
    const raw = await readFile(IRATING_RESULT_CACHE_PATH, "utf8");
    const parsed = JSON.parse(raw) as RaceIRatingCacheFile;
    if (parsed.rev !== IRATING_RESULT_CACHE_REV) {
      raceIRatingResultCache = new Map();
      return raceIRatingResultCache;
    }

    raceIRatingResultCache = new Map(
      Object.entries(parsed.values ?? {})
        .map(([subsessionId, value]) => [Number(subsessionId), value] as const)
        .filter(([subsessionId, value]) =>
          Number.isFinite(subsessionId) &&
          value.before > 0 &&
          value.after > 0
        )
    );
  } catch {
    raceIRatingResultCache = new Map();
  }

  return raceIRatingResultCache;
}

async function saveRaceIRatingResultCache(cache: Map<number, CachedRaceIRating>) {
  await mkdir(dirname(IRATING_RESULT_CACHE_PATH), { recursive: true });
  await writeFile(
    IRATING_RESULT_CACHE_PATH,
    JSON.stringify({
      rev: IRATING_RESULT_CACHE_REV,
      values: Object.fromEntries(cache),
    } satisfies RaceIRatingCacheFile, null, 2)
  );
}

function chartPointTime(point: RawChartPoint): number {
  const time = new Date(point.when).getTime();
  return Number.isFinite(time) ? time : 0;
}

function raceTime(race: RaceResult): number {
  const time = new Date(race.sessionTime || race.date).getTime();
  return Number.isFinite(time) ? time : 0;
}

function chartDate(point: RawChartPoint): string {
  return point.when.substring(0, 10);
}

async function getIRatingChartsByDiscipline(): Promise<Map<string, RawChartPoint[]>> {
  const entries = await Promise.all(
    Object.entries(IRATING_CHART_CATEGORY_BY_DISCIPLINE).map(async ([discipline, categoryId]) => {
      const chart = await iracingFetch<RawChartData>(
        `/data/member/chart_data?cust_id=${CUST_ID}&category_id=${categoryId}&chart_type=1`
      ).catch(() => ({ data: [] }));
      return [discipline, [...(chart.data ?? [])].sort((a, b) => chartPointTime(a) - chartPointTime(b))] as const;
    })
  );

  return new Map(entries);
}

function applyChartIRatingDeltas(races: RaceResult[], charts: Map<string, RawChartPoint[]>) {
  const racesByCategory = new Map<string, RaceResult[]>();
  for (const race of races) {
    if (race.iRatingBefore > 0 || race.iRatingAfter > 0 || race.iRatingChange !== 0) continue;
    const rows = racesByCategory.get(race.category) ?? [];
    rows.push(race);
    racesByCategory.set(race.category, rows);
  }

  for (const [category, categoryRaces] of racesByCategory) {
    const points = charts.get(category) ?? [];
    if (points.length < 2 || categoryRaces.length === 0) continue;

    const orderedRaces = [...categoryRaces].sort((a, b) => raceTime(a) - raceTime(b));
    const unmatched = new Set(orderedRaces);

    for (let i = 1; i < points.length; i++) {
      const before = points[i - 1];
      const after = points[i];
      const afterTime = chartPointTime(after);
      const delta = after.value - before.value;
      if (!Number.isFinite(delta)) continue;

      const hasTimeOfDay = after.when.includes("T");
      const candidates = orderedRaces.filter((race) => {
        if (!unmatched.has(race)) return false;
        if (hasTimeOfDay) {
          const time = raceTime(race);
          return time > chartPointTime(before) && time <= afterTime;
        }
        return race.date > chartDate(before) && race.date < chartDate(after);
      });

      if (candidates.length !== 1) continue;

      const race = candidates[0];
      race.iRatingBefore = before.value;
      race.iRatingAfter = after.value;
      race.iRatingChange = delta;
      unmatched.delete(race);
    }
  }
}

function hasRaceIRating(race: RaceResult): boolean {
  return race.iRatingBefore > 0 || race.iRatingAfter > 0 || race.iRatingChange !== 0;
}

function applyRaceIRating(race: RaceResult, before: number, after: number) {
  race.iRatingBefore = before;
  race.iRatingAfter = after;
  race.iRatingChange = after - before;
}

async function rememberRaceIRating(subsessionId: number, before: number, after: number) {
  if (before <= 0 || after <= 0) return;
  const resultCache = await loadRaceIRatingResultCache();
  const cachedRating = resultCache.get(subsessionId);
  if (cachedRating?.before === before && cachedRating.after === after) return;

  resultCache.set(subsessionId, { before, after });
  await saveRaceIRatingResultCache(resultCache);
}

async function applyCachedRaceIRatings(races: RaceResult[]) {
  const resultCache = await loadRaceIRatingResultCache();
  for (const race of races) {
    const cachedRating = resultCache.get(race.subsessionId);
    if (!cachedRating) continue;
    applyRaceIRating(race, cachedRating.before, cachedRating.after);
  }
}

function pickSubsessionRaceSession(data: SubsessionData) {
  return data.sessionResults.find((session) =>
    session.simsessionName.toUpperCase().includes("RACE") && session.results.length > 0
  ) ?? data.sessionResults
    .filter((session) => session.results.length > 0)
    .sort((a, b) => b.results.length - a.results.length)[0];
}

async function resolveMissingIRatingsFromRaceResults(races: RaceResult[]) {
  await applyCachedRaceIRatings(races);

  const missing = races.filter((race) => !hasRaceIRating(race));
  if (missing.length === 0) return;

  const resultCache = await loadRaceIRatingResultCache();
  let changed = false;
  for (let i = 0; i < missing.length; i += 4) {
    const batch = missing.slice(i, i + 4);
    const resolved = await Promise.all(batch.map(async (race) => {
      const data = await getSubsessionData(race.subsessionId).catch(() => null);
      if (!data) return null;

      const session = pickSubsessionRaceSession(data);
      const ownDriver = session?.results.find((driver) => String(driver.custId) === CUST_ID);
      if (!ownDriver || ownDriver.oldiRating <= 0 || ownDriver.newiRating <= 0) return null;

      return {
        race,
        before: ownDriver.oldiRating,
        after: ownDriver.newiRating,
      };
    }));

    for (const rating of resolved) {
      if (!rating) continue;
      applyRaceIRating(rating.race, rating.before, rating.after);
      resultCache.set(rating.race.subsessionId, {
        before: rating.before,
        after: rating.after,
      });
      changed = true;
    }

    if (changed) await saveRaceIRatingResultCache(resultCache);
  }
}

export async function getFullRaceHistory(): Promise<RaceResult[]> {
  if (
    historyCache &&
    historyCacheRev === HISTORY_SCHEMA_REV &&
    Date.now() - historyCachedAt < HISTORY_TTL_MS
  ) {
    await resolveMissingIRatingsFromRaceResults(historyCache);
    return historyCache;
  }

  const quarters = allQuarters(2022, 2); // joined iRacing in 2022 Q2

  // Fetch all quarters in parallel batches of 4 to avoid overwhelming the API
  const results: RaceResult[] = [];
  const seen = new Set<number>();

  for (let i = 0; i < quarters.length; i += 4) {
    const batch = quarters.slice(i, i + 4);
    const batchResults = await Promise.all(
      batch.map(({ year, quarter }) =>
        iracingFetchChunked<RawSearchResult>(
          `/data/results/search_series?cust_id=${CUST_ID}&season_year=${year}&season_quarter=${quarter}&event_types=5&official_only=true`
        ).catch(() => [] as RawSearchResult[])
      )
    );

    for (const raw of batchResults.flat()) {
      if (seen.has(raw.subsession_id)) continue;
      seen.add(raw.subsession_id);

      const trackParts = [raw.track?.track_name, raw.track?.config_name].filter(Boolean);
      results.push({
        subsessionId: raw.subsession_id,
        date: raw.start_time?.substring(0, 10) ?? "",
        seriesName: raw.series_name ?? "",
        seriesShortName: raw.series_short_name ?? "",
        track: trackParts.join(" — "),
        carName: raw.car_name ?? "",
        carClass: raw.car_class_name ?? "",
        category: disciplineFromSearchSeriesRaw(raw),
        sessionTime: raw.start_time ?? "",
        startPos: (raw.starting_position ?? 0) + 1,
        finishPos: (raw.finish_position ?? 0) + 1,
        numDrivers: raw.num_drivers ?? 0,
        laps: raw.laps_complete ?? 0,
        lapsLed: raw.laps_led ?? 0,
        incidents: raw.incidents ?? 0,
        iRatingBefore: raw.oldi_rating ?? 0,
        iRatingAfter: raw.newi_rating ?? 0,
        iRatingChange: (raw.newi_rating ?? 0) - (raw.oldi_rating ?? 0),
        sof: raw.event_strength_of_field ?? 0,
        champPoints: raw.champ_points ?? 0,
        seasonYear: raw.season_year ?? 0,
        seasonQuarter: raw.season_quarter ?? 0,
        winner: raw.winner_name ?? "",
        won: (raw.finish_position ?? 99) === 0,
      });
    }
  }

  const recent = await getRecentRaces().catch(() => [] as RecentRace[]);
  const recentBySubsession = new Map(recent.map((race) => [race.id, race]));
  for (const race of results) {
    const recentRace = recentBySubsession.get(race.subsessionId);
    if (!recentRace) continue;
    race.iRatingBefore = recentRace.iRatingBefore;
    race.iRatingAfter = recentRace.iRatingAfter;
    race.iRatingChange = recentRace.iRatingChange;
  }

  const charts = await getIRatingChartsByDiscipline();
  applyChartIRatingDeltas(results, charts);
  await resolveMissingIRatingsFromRaceResults(results);

  // Newest session first; tie-break same calendar day by session clock
  results.sort((a, b) => {
    const d = b.date.localeCompare(a.date);
    if (d !== 0) return d;
    return (b.sessionTime || "").localeCompare(a.sessionTime || "");
  });

  historyCache = results;
  historyCacheRev = HISTORY_SCHEMA_REV;
  historyCachedAt = Date.now();
  return results;
}

// ----- Subsession results (full leaderboard) -----

export interface SubsessionDriverResult {
  custId: number;
  displayName: string;
  finishPosition: number;      // 1-based
  startingPosition: number;    // 1-based
  finishPositionInClass: number;
  startingPositionInClass: number;
  carId: number;
  carName: string;
  carClassId: number;
  carClassName: string;
  carClassShortName: string;
  division: number;
  countryCode: string;
  oldiRating: number;
  newiRating: number;
  iRatingChange: number;
  oldLicenseLevel: number;
  newLicenseLevel: number;
  incidents: number;
  lapsComplete: number;
  lapsLead: number;
  interval: number;            // ms behind leader (0 for leader)
  reasonOut: string;
  reasonOutId: number;
  averageLap: number;          // ms
  bestLapTime: number;         // ms
  bestLapNum: number;
  qualLapTime: number;         // ms
  bestQualLapTime: number;
  bestQualLapNum: number;
  champPoints: number;
  aggregateChampPoints: number;
  leaguePoints: number;
  leagueAggPoints: number;
  ai: boolean;
  friend: boolean;
  watched: boolean;
  weightPenaltyKg: number;
  maxPctFuelFill: number;
  dropRace: boolean;
  newCpi: number;
  oldCpi: number;
  newSubLevel: number;
  oldSubLevel: number;
  newTtRating: number;
  oldTtRating: number;
  teamId: number;
  licenseChangeOval: number;
  licenseChangeRoad: number;
  carClassRelSpeed: number;
  carScreenName?: string;
}

export interface SubsessionSimsessionResult {
  simsessionName: string;
  simsessionNumber: number;
  results: SubsessionDriverResult[];
}

export interface SubsessionData {
  subsessionId: number;
  seasonId: number;
  seasonYear: number;
  seasonQuarter: number;
  seriesId: number;
  seriesName: string;
  seriesShortName: string;
  sessionId: number;
  startTime: string;
  track: {
    trackId: number;
    trackName: string;
    configName?: string;
  };
  raceWeekNum: number;
  eventType: number;
  eventTypeName?: string;
  licenseCategory: string;
  licenseCategoryId: number;
  sessionResults: SubsessionSimsessionResult[];
  carClasses: {
    carClassId: number;
    name: string;
    shortName: string;
    strengthOfField: number;
    carsInClass: { carId: number; carName: string }[];
  }[];
  raceSummary?: {
    subsessionId: number;
    averageLap: number;
    bestLap: number;
    bestLapByCustId: number;
    bestLapByDisplayName: string;
    cautionType: number;
    cautionLaps: number;
    complete: number;
    greenLaps: number;
    lapsToLead: number;
    leaderName: string;
    laps: number;
    maxFuelFillPct: number;
    numCautions: number;
    numCautionLaps: number;
    numLeaders: number;
    numLeadChanges: number;
    qualifyingTime: number;
    timeOfDay: number;
    startTime: string;
    winnerGroupId: number;
    winnerName: string;
  };
  weather?: {
    humidity: number;
    tempUnits: number;
    tempValue: number;
    windDir: number;
    windUnits: number;
    windValue: number;
    sky: string;
    weatherType: string;
    fog: boolean;
    allowFog: boolean;
    relHumidity: number;
    simMode: number;
    precip: boolean;
    skys: number;
    tempChange: number;
    version: number;
    windSpeedUnits: number;
    windSpeed: number;
  };
  sessionSplits: {
    subsessionId: number;
    eventStrengthOfField: number;
  }[];
  allowedLicenses: {
    licenseGroup: number;
    minLicenseLevel: number;
    maxLicenseLevel: number;
    groupName: string;
  }[];
  eventStrengthOfField: number;
  numSessions: number;
  numSplits: number;
  seasonName: string;
  specialEventType: number;
  privateSessionId: number;
  restrictViewing: boolean;
  cooldownMinutes: number;
  driverChanges: boolean;
  minTeamDrivers: number;
  maxTeamDrivers: number;
  maxWeeks: number;
  pointsCsv: string;
  startDate: string;
  endDate: string;
}

interface RawSubsessionDriverResult {
  cust_id: number;
  display_name: string;
  finish_position: number;
  starting_position: number;
  finish_position_in_class: number;
  starting_position_in_class: number;
  car_id: number;
  car_name: string;
  car_class_id: number;
  car_class_name: string;
  car_class_short_name: string;
  division: number;
  country_code: string;
  oldi_rating: number;
  newi_rating: number;
  old_license_level: number;
  new_license_level: number;
  incidents: number;
  laps_complete: number;
  laps_lead: number;
  interval: number;
  reason_out: string;
  reason_out_id: number;
  average_lap: number;
  best_lap_time: number;
  best_lap_num: number;
  qual_lap_time: number;
  best_qual_lap_time: number;
  best_qual_lap_num: number;
  champ_points: number;
  aggregate_champ_points: number;
  league_points: number;
  league_agg_points: number;
  ai: boolean;
  friend: boolean;
  watched: boolean;
  weight_penalty_kg: number;
  max_pct_fuel_fill: number;
  drop_race: boolean;
  new_cpi: number;
  old_cpi: number;
  new_sub_level: number;
  old_sub_level: number;
  new_ttrating: number;
  old_ttrating: number;
  team_id: number;
  license_change_oval: number;
  license_change_road: number;
  [key: string]: unknown;
}

function rawNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function rawLapTimeToMs(value: unknown): number {
  const ticks = rawNumber(value);
  return ticks > 0 ? ticks / 10 : 0;
}

function rawString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function rawBoolean(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function isRawSubsessionDriverResult(value: unknown): value is RawSubsessionDriverResult {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return typeof row.cust_id === "number" && typeof row.display_name === "string";
}

function extractDriverResults(
  results: Array<RawSubsessionDriverResult | { driver_results?: RawSubsessionDriverResult[] }>
): RawSubsessionDriverResult[] {
  return results.flatMap((result) => {
    if (isRawSubsessionDriverResult(result)) return [result];
    return result.driver_results ?? [];
  });
}

function parseSubsessionDriverResult(raw: RawSubsessionDriverResult): SubsessionDriverResult {
  return {
    custId: rawNumber(raw.cust_id),
    displayName: rawString(raw.display_name),
    finishPosition: rawNumber(raw.finish_position) + 1,
    startingPosition: rawNumber(raw.starting_position) + 1,
    finishPositionInClass: rawNumber(raw.finish_position_in_class) + 1,
    startingPositionInClass: rawNumber(raw.starting_position_in_class) + 1,
    carId: rawNumber(raw.car_id),
    carName: raw.car_name ?? "",
    carClassId: rawNumber(raw.car_class_id),
    carClassName: raw.car_class_name ?? "",
    carClassShortName: raw.car_class_short_name ?? "",
    division: rawNumber(raw.division),
    countryCode: raw.country_code ?? "",
    oldiRating: raw.oldi_rating ?? 0,
    newiRating: raw.newi_rating ?? 0,
    iRatingChange: (raw.newi_rating ?? 0) - (raw.oldi_rating ?? 0),
    oldLicenseLevel: raw.old_license_level ?? 0,
    newLicenseLevel: raw.new_license_level ?? 0,
    incidents: raw.incidents ?? 0,
    lapsComplete: raw.laps_complete ?? 0,
    lapsLead: raw.laps_lead ?? 0,
    interval: raw.interval ?? 0,
    reasonOut: raw.reason_out ?? "",
    reasonOutId: raw.reason_out_id ?? 0,
    averageLap: rawLapTimeToMs(raw.average_lap),
    bestLapTime: rawLapTimeToMs(raw.best_lap_time),
    bestLapNum: raw.best_lap_num ?? 0,
    qualLapTime: rawLapTimeToMs(raw.qual_lap_time),
    bestQualLapTime: rawLapTimeToMs(raw.best_qual_lap_time),
    bestQualLapNum: raw.best_qual_lap_num ?? 0,
    champPoints: raw.champ_points ?? 0,
    aggregateChampPoints: raw.aggregate_champ_points ?? 0,
    leaguePoints: raw.league_points ?? 0,
    leagueAggPoints: raw.league_agg_points ?? 0,
    ai: raw.ai ?? false,
    friend: raw.friend ?? false,
    watched: raw.watched ?? false,
    weightPenaltyKg: raw.weight_penalty_kg ?? 0,
    maxPctFuelFill: raw.max_pct_fuel_fill ?? 0,
    dropRace: raw.drop_race ?? false,
    newCpi: raw.new_cpi ?? 0,
    oldCpi: raw.old_cpi ?? 0,
    newSubLevel: raw.new_sub_level ?? 0,
    oldSubLevel: raw.old_sub_level ?? 0,
    newTtRating: raw.new_ttrating ?? 0,
    oldTtRating: raw.old_ttrating ?? 0,
    teamId: raw.team_id ?? 0,
    licenseChangeOval: raw.license_change_oval ?? 0,
    licenseChangeRoad: raw.license_change_road ?? 0,
    carClassRelSpeed: (raw as { car_class_rel_speed?: number }).car_class_rel_speed ?? 0,
    carScreenName: (raw as { car_screen_name?: string }).car_screen_name ?? undefined,
  };
}

export async function getSubsessionData(subsessionId: number): Promise<SubsessionData | null> {
  try {
    const raw = await iracingFetch<Record<string, unknown>>(
      `/data/results/get?subsession_id=${subsessionId}`
    );

    if (!raw || !raw.subsession_id) return null;

    const trackRaw = raw.track as { track_id?: number; track_name?: string; config_name?: string } | undefined;
    const sessionResultsRaw = (raw.session_results as {
      simsession_name?: string;
      simsession_number?: number;
      results?: Array<RawSubsessionDriverResult | { driver_results?: RawSubsessionDriverResult[] }>;
    }[]) ?? [];
    const carClassesRaw = (raw.car_classes as {
      car_class_id?: number;
      name?: string;
      short_name?: string;
      strength_of_field?: number;
      cars_in_class?: { car_id?: number; car_name?: string }[];
    }[]) ?? [];
    const raceSummaryRaw = raw.race_summary as Record<string, unknown> | undefined;
    const weatherRaw = raw.weather as Record<string, unknown> | undefined;
    const sessionSplitsRaw = (raw.session_splits as {
      subsession_id?: number;
      event_strength_of_field?: number;
    }[]) ?? [];
    const allowedLicensesRaw = (raw.allowed_licenses as {
      license_group?: number;
      min_license_level?: number;
      max_license_level?: number;
      group_name?: string;
    }[]) ?? [];

    const parsed: SubsessionData = {
      subsessionId: raw.subsession_id as number,
      seasonId: rawNumber(raw.season_id),
      seasonYear: rawNumber(raw.season_year),
      seasonQuarter: rawNumber(raw.season_quarter),
      seriesId: rawNumber(raw.series_id),
      seriesName: (raw.series_name as string) ?? "",
      seriesShortName: (raw.series_short_name as string) ?? "",
      sessionId: rawNumber(raw.session_id),
      startTime: (raw.start_time as string) ?? "",
      track: {
        trackId: trackRaw?.track_id ?? 0,
        trackName: trackRaw?.track_name ?? "",
        configName: trackRaw?.config_name,
      },
      raceWeekNum: rawNumber(raw.race_week_num),
      eventType: rawNumber(raw.event_type),
      eventTypeName: raw.event_type_name as string,
      licenseCategory: (raw.license_category as string) ?? "",
      licenseCategoryId: rawNumber(raw.license_category_id),
      eventStrengthOfField: rawNumber(raw.event_strength_of_field),
      numSessions: rawNumber(raw.num_sessions),
      numSplits: rawNumber(raw.num_splits),
      seasonName: (raw.season_name as string) ?? "",
      specialEventType: rawNumber(raw.special_event_type),
      privateSessionId: rawNumber(raw.private_session_id),
      restrictViewing: rawBoolean(raw.restrict_viewing),
      cooldownMinutes: rawNumber(raw.cooldown_minutes),
      driverChanges: rawBoolean(raw.driver_changes),
      minTeamDrivers: rawNumber(raw.min_team_drivers),
      maxTeamDrivers: rawNumber(raw.max_team_drivers),
      maxWeeks: rawNumber(raw.max_weeks),
      pointsCsv: (raw.points_csv as string) ?? "",
      startDate: (raw.start_date as string) ?? "",
      endDate: (raw.end_date as string) ?? "",
      sessionResults: sessionResultsRaw.map((sr) => ({
        simsessionName: sr.simsession_name ?? "",
        simsessionNumber: sr.simsession_number ?? 0,
        results: extractDriverResults(sr.results ?? []).map(parseSubsessionDriverResult),
      })),
      carClasses: carClassesRaw.map((cc) => ({
        carClassId: cc.car_class_id ?? 0,
        name: cc.name ?? "",
        shortName: cc.short_name ?? "",
        strengthOfField: cc.strength_of_field ?? 0,
        carsInClass: (cc.cars_in_class ?? []).map((c) => ({
          carId: c.car_id ?? 0,
          carName: c.car_name ?? "",
        })),
      })),
      raceSummary: raceSummaryRaw
        ? {
            subsessionId: rawNumber(raceSummaryRaw.subsession_id),
            averageLap: rawLapTimeToMs(raceSummaryRaw.average_lap),
            bestLap: rawLapTimeToMs(raceSummaryRaw.best_lap),
            bestLapByCustId: rawNumber(raceSummaryRaw.best_lap_by_cust_id),
            bestLapByDisplayName: (raceSummaryRaw.best_lap_by_display_name as string) ?? "",
            cautionType: rawNumber(raceSummaryRaw.caution_type),
            cautionLaps: rawNumber(raceSummaryRaw.caution_laps),
            complete: rawNumber(raceSummaryRaw.complete),
            greenLaps: rawNumber(raceSummaryRaw.green_laps),
            lapsToLead: rawNumber(raceSummaryRaw.laps_to_lead),
            leaderName: (raceSummaryRaw.leader_name as string) ?? "",
            laps: rawNumber(raceSummaryRaw.laps),
            maxFuelFillPct: rawNumber(raceSummaryRaw.max_fuel_fill_pct),
            numCautions: rawNumber(raceSummaryRaw.num_cautions),
            numCautionLaps: rawNumber(raceSummaryRaw.num_caution_laps),
            numLeaders: rawNumber(raceSummaryRaw.num_leaders),
            numLeadChanges: rawNumber(raceSummaryRaw.num_lead_changes),
            qualifyingTime: rawLapTimeToMs(raceSummaryRaw.qualifying_time),
            timeOfDay: rawNumber(raceSummaryRaw.time_of_day),
            startTime: (raceSummaryRaw.start_time as string) ?? "",
            winnerGroupId: rawNumber(raceSummaryRaw.winner_group_id),
            winnerName: (raceSummaryRaw.winner_name as string) ?? "",
          }
        : undefined,
      weather: weatherRaw
        ? {
            humidity: weatherRaw.humidity as number,
            tempUnits: weatherRaw.temp_units as number,
            tempValue: weatherRaw.temp_value as number,
            windDir: weatherRaw.wind_dir as number,
            windUnits: weatherRaw.wind_units as number,
            windValue: weatherRaw.wind_value as number,
            sky: (weatherRaw.sky as string) ?? "",
            weatherType: (weatherRaw.weather_type as string) ?? "",
            fog: weatherRaw.fog as boolean ?? false,
            allowFog: weatherRaw.allow_fog as boolean ?? false,
            relHumidity: weatherRaw.rel_humidity as number,
            simMode: weatherRaw.sim_mode as number,
            precip: weatherRaw.precip as boolean ?? false,
            skys: weatherRaw.skys as number,
            tempChange: weatherRaw.temp_change as number,
            version: weatherRaw.version as number,
            windSpeedUnits: weatherRaw.wind_speed_units as number,
            windSpeed: weatherRaw.wind_speed as number,
          }
        : undefined,
      sessionSplits: sessionSplitsRaw.map((ss) => ({
        subsessionId: ss.subsession_id ?? 0,
        eventStrengthOfField: ss.event_strength_of_field ?? 0,
      })),
      allowedLicenses: allowedLicensesRaw.map((al) => ({
        licenseGroup: al.license_group ?? 0,
        minLicenseLevel: al.min_license_level ?? 0,
        maxLicenseLevel: al.max_license_level ?? 0,
        groupName: al.group_name ?? "",
      })),
    };

    const ownResult = parsed.sessionResults
      .flatMap((session) => session.results)
      .find((driver) => String(driver.custId) === CUST_ID);

    if (ownResult && historyCache) {
      const cachedRace = historyCache.find((race) => race.subsessionId === parsed.subsessionId);
      if (cachedRace && ownResult.oldiRating > 0 && ownResult.newiRating > 0) {
        cachedRace.iRatingBefore = ownResult.oldiRating;
        cachedRace.iRatingAfter = ownResult.newiRating;
        cachedRace.iRatingChange = ownResult.iRatingChange;
      }
    }

    if (ownResult && ownResult.oldiRating > 0 && ownResult.newiRating > 0) {
      await rememberRaceIRating(parsed.subsessionId, ownResult.oldiRating, ownResult.newiRating);
    }

    return parsed;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`Failed to fetch subsession ${subsessionId}: ${msg}`);
    return null;
  }
}

