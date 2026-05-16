"use client";

import Link from "next/link";
import type { ComponentType, SVGProps } from "react";
import {
  Award,
  BadgeCheck,
  Car,
  Flag,
  Gauge,
  Goal,
  Medal,
  Route,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
} from "lucide-react";
import type { CareerStats, RaceResult, RecentRace } from "@/lib/iracing";
import { dashboardHref } from "@/lib/dashboard-url";

interface DriverCockpitProps {
  stats: CareerStats | null;
  races: RecentRace[] | null;
  history: RaceResult[] | null;
}

const CATEGORY_COLORS: Record<string, string> = {
  Oval: "#DF4601",
  Road: "#3B82F6",
  "Sports Car": "#22C55E",
  "Formula Car": "#A855F7",
  "Dirt Oval": "#F59E0B",
  "Dirt Road": "#EC4899",
};

function pct(value: number, max: number) {
  if (max <= 0) return 0;
  return Math.max(0, Math.min(100, (value / max) * 100));
}

function avg(values: number[]) {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function safetyIsA(value: string | undefined) {
  return !!value && value.trim().toUpperCase().startsWith("A");
}

function bestDiscipline(stats: CareerStats | null) {
  if (!stats) return null;
  const rows = [
    { label: "Oval", value: stats.iRatings.oval, safety: stats.safetyRatings.oval, color: CATEGORY_COLORS.Oval },
    { label: "Sports Car", value: stats.iRatings.road, safety: stats.safetyRatings.road, color: CATEGORY_COLORS["Sports Car"] },
    { label: "Formula Car", value: stats.iRatings.sportsCar, safety: stats.safetyRatings.sportsCar, color: CATEGORY_COLORS["Formula Car"] },
  ];
  return rows.filter((row) => row.value > 0).sort((a, b) => b.value - a.value)[0] ?? rows[0];
}

function cleanStreak(history: RaceResult[] | null) {
  const ordered = [...(history ?? [])].sort((a, b) => b.sessionTime.localeCompare(a.sessionTime));
  let streak = 0;
  for (const race of ordered) {
    if (race.incidents !== 0) break;
    streak += 1;
  }
  return streak;
}

function groupBy<T>(items: T[], getKey: (item: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = getKey(item) || "Unknown";
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return groups;
}

function topIdentity(history: RaceResult[] | null, key: "track" | "carName") {
  return Array.from(groupBy(history ?? [], (race) => race[key]).entries())
    .map(([name, rows]) => ({
      name,
      starts: rows.length,
      wins: rows.filter((race) => race.won).length,
      avgFinish: avg(rows.map((race) => race.finishPos)),
      avgIncidents: avg(rows.map((race) => race.incidents)),
    }))
    .sort((a, b) => b.starts - a.starts)
    .slice(0, 5);
}

function bestTrack(history: RaceResult[] | null) {
  return Array.from(groupBy(history ?? [], (race) => race.track).entries())
    .map(([name, rows]) => ({ name, starts: rows.length, avgFinish: avg(rows.map((race) => race.finishPos)) }))
    .filter((row) => row.starts >= 2)
    .sort((a, b) => a.avgFinish - b.avgFinish)[0];
}

function cleanestCar(history: RaceResult[] | null) {
  return Array.from(groupBy(history ?? [], (race) => race.carName).entries())
    .map(([name, rows]) => ({ name, starts: rows.length, avgIncidents: avg(rows.map((race) => race.incidents)) }))
    .filter((row) => row.starts >= 2)
    .sort((a, b) => a.avgIncidents - b.avgIncidents)[0];
}

function comebackDrive(history: RaceResult[] | null) {
  return [...(history ?? [])]
    .map((race) => ({ ...race, gained: race.startPos - race.finishPos }))
    .sort((a, b) => b.gained - a.gained)[0];
}

function recentForm(races: RecentRace[] | null) {
  const latest = [...(races ?? [])].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  return {
    count: latest.length,
    avgFinish: avg(latest.map((race) => race.finishPos)),
    irating: latest.reduce((sum, race) => sum + race.iRatingChange, 0),
    podiums: latest.filter((race) => race.finishPos <= 3).length,
  };
}

function SectionTitle({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div>
      <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#DF4601]">{eyebrow}</div>
      <h2 className="m-0 mt-1 text-lg font-black tracking-tight text-white">{title}</h2>
    </div>
  );
}

function ProgressBar({ value, color = "#DF4601" }: { value: number; color?: string }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-white/5">
      <div className="h-full rounded-full transition-all duration-700" style={{ width: `${value}%`, backgroundColor: color }} />
    </div>
  );
}

function InsightCard({
  icon: Icon,
  label,
  value,
  sub,
  color = "#DF4601",
}: {
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  label: string;
  value: string;
  sub: string;
  color?: string;
}) {
  return (
    <div className="dashboard-card rounded-2xl p-4">
      <div className="mb-4 flex items-center justify-between">
        <div className="text-[11px] uppercase tracking-[0.18em] text-[#7C8494]">{label}</div>
        <Icon className="h-4 w-4" style={{ color }} />
      </div>
      <div className="truncate text-xl font-black text-white" title={value}>
        {value}
      </div>
      <div className="mt-1 text-[12px] leading-relaxed text-[#8C95A3]">{sub}</div>
    </div>
  );
}

function Achievement({
  title,
  description,
  active,
  color = "#DF4601",
}: {
  title: string;
  description: string;
  active: boolean;
  color?: string;
}) {
  return (
    <div
      className="rounded-2xl border p-4 transition-all duration-300"
      style={{
        borderColor: active ? `${color}66` : "rgba(255,255,255,0.08)",
        background: active ? `${color}14` : "rgba(255,255,255,0.035)",
      }}
    >
      <div className="mb-2 flex items-center gap-2">
        <BadgeCheck className="h-4 w-4" style={{ color: active ? color : "#6B7280" }} />
        <div className="text-sm font-bold text-white">{title}</div>
      </div>
      <div className="text-[12px] leading-relaxed text-[#8C95A3]">{description}</div>
    </div>
  );
}

function RaceTimeline({ races }: { races: RecentRace[] | null }) {
  const latest = [...(races ?? [])].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);
  if (latest.length === 0) return null;

  return (
    <div className="dashboard-card rounded-3xl p-5">
      <div className="mb-4 flex items-end justify-between gap-3">
        <SectionTitle eyebrow="Replay timeline" title="Recent session storyline" />
        <Link href={dashboardHref("last-sessions")} className="text-xs font-semibold text-[#DF4601] hover:underline">
          Open sessions
        </Link>
      </div>
      <div className="flex gap-3 overflow-x-auto pb-1">
        {latest.map((race) => {
          const categoryColor = CATEGORY_COLORS[race.category] ?? "#9CA3AF";
          const gained = race.startPos - race.finishPos;
          const irColor = race.iRatingChange > 0 ? "#22C55E" : race.iRatingChange < 0 ? "#EF4444" : "#9CA3AF";
          return (
            <div key={race.id} className="min-w-[175px] rounded-2xl border border-white/10 bg-black/20 p-3">
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="rounded-full border px-2 py-0.5 text-[10px] font-bold" style={{ borderColor: `${categoryColor}66`, color: categoryColor }}>
                  {race.category}
                </span>
                <span className="font-mono text-[11px] text-[#7C8494]">{race.date}</span>
              </div>
              <div className="truncate text-sm font-bold text-white" title={race.series}>{race.series}</div>
              <div className="mt-1 truncate text-[12px] text-[#8C95A3]" title={race.track}>{race.track}</div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div>
                  <div className="font-mono text-lg font-black text-white">P{race.finishPos}</div>
                  <div className="text-[10px] uppercase tracking-widest text-[#6B7280]">Finish</div>
                </div>
                <div>
                  <div className="font-mono text-lg font-black" style={{ color: gained > 0 ? "#22C55E" : gained < 0 ? "#EF4444" : "#9CA3AF" }}>
                    {gained > 0 ? `+${gained}` : gained}
                  </div>
                  <div className="text-[10px] uppercase tracking-widest text-[#6B7280]">Pos</div>
                </div>
                <div>
                  <div className="font-mono text-lg font-black" style={{ color: irColor }}>
                    {race.iRatingChange > 0 ? `+${race.iRatingChange}` : race.iRatingChange}
                  </div>
                  <div className="text-[10px] uppercase tracking-widest text-[#6B7280]">iR</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function IdentityCloud({ title, icon: Icon, items }: { title: string; icon: ComponentType<SVGProps<SVGSVGElement>>; items: ReturnType<typeof topIdentity> }) {
  return (
    <div className="dashboard-card rounded-3xl p-5">
      <div className="mb-4 flex items-center gap-2">
        <Icon className="h-4 w-4 text-[#DF4601]" />
        <h3 className="m-0 text-sm font-bold text-white">{title}</h3>
      </div>
      <div className="flex flex-wrap gap-2">
        {items.map((item, index) => (
          <span
            key={item.name}
            className="rounded-full border border-white/10 px-3 py-1.5 text-[12px] text-[#D1D5DB]"
            style={{ background: index === 0 ? "linear-gradient(135deg, rgba(223,70,1,0.22), rgba(255,255,255,0.04))" : "rgba(255,255,255,0.035)" }}
            title={`${item.starts} starts, ${item.wins} wins`}
          >
            {item.name} <span className="font-mono text-[#7C8494]">x{item.starts}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export default function DriverCockpit({ stats, races, history }: DriverCockpitProps) {
  const best = bestDiscipline(stats);
  const form = recentForm(races);
  const streak = cleanStreak(history);
  const track = bestTrack(history);
  const car = cleanestCar(history);
  const comeback = comebackDrive(history);
  const biggestGain = [...(races ?? [])].sort((a, b) => b.iRatingChange - a.iRatingChange)[0];
  const avgIncidents = avg((history ?? []).map((race) => race.incidents));
  const podiums = (history ?? []).filter((race) => race.finishPos <= 3).length;
  const bestRating = Math.max(stats?.iRatings.oval ?? 0, stats?.iRatings.road ?? 0, stats?.iRatings.sportsCar ?? 0);
  const hasALicense = stats
    ? Object.values(stats.safetyRatings).some((rating) => safetyIsA(rating))
    : false;

  const goals = [
    { label: "2500 iRating", value: bestRating, max: 2500, color: "#DF4601", detail: `${bestRating.toLocaleString()} current best` },
    { label: "10 wins", value: stats?.wins ?? 0, max: 10, color: "#F59E0B", detail: `${stats?.wins ?? 0} career wins` },
    { label: "A license", value: hasALicense ? 1 : 0, max: 1, color: "#38BDF8", detail: hasALicense ? "A-class achieved" : "Next safety milestone" },
    { label: "Avg incidents under 3.0", value: avgIncidents > 0 ? Math.max(0, 3 - avgIncidents) : 0, max: 3, color: "#22C55E", detail: `${avgIncidents.toFixed(2)} avg incidents` },
  ];

  return (
    <section className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(320px,0.7fr)]">
        <div className="dashboard-card overflow-hidden rounded-3xl p-5">
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-center">
            <div>
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#DF4601]/30 bg-[#DF4601]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#FF8A3D]">
                <Flag className="h-3.5 w-3.5" />
                Driver profile
              </div>
              <h2 className="m-0 text-3xl font-black tracking-tight text-white">Daniel Cockerill</h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#9CA3AF]">
                A personalized racing command center for form, goals, signature tracks, and the drives worth bragging about.
              </p>
              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <InsightCard icon={Gauge} label="Best iRating" value={bestRating > 0 ? bestRating.toLocaleString() : "Awaiting"} sub={best?.label ?? "No samples yet"} color={best?.color} />
                <InsightCard icon={Trophy} label="Wins" value={(stats?.wins ?? 0).toLocaleString()} sub={`${podiums.toLocaleString()} podium finishes`} color="#F59E0B" />
                <InsightCard icon={ShieldCheck} label="Clean streak" value={String(streak)} sub="zero-incident races" color="#38BDF8" />
                <InsightCard icon={Medal} label="Recent form" value={form.count ? `P${form.avgFinish.toFixed(1)}` : "Awaiting"} sub={form.count ? `${form.irating > 0 ? "+" : ""}${form.irating} iR last ${form.count}` : "No recent races"} color="#22C55E" />
              </div>
            </div>

            <div className="rounded-[1.5rem] border border-white/10 bg-black/25 p-5">
              <div className="mb-4 flex items-center justify-between">
                <div className="text-[11px] uppercase tracking-[0.2em] text-[#7C8494]">Driver snapshot</div>
                <Sparkles className="h-4 w-4 text-[#DF4601]" />
              </div>
              <div className="rounded-2xl bg-gradient-to-br from-[#DF4601] via-[#9A2B00] to-[#111] p-px">
                <div className="rounded-2xl bg-[#0B0B0B]/95 p-4">
                  <div className="text-2xl font-black text-white">Daniel Cockerill</div>
                  <div className="mt-1 text-[12px] text-[#9CA3AF]">iRacing driver card</div>
                  <div className="mt-5 grid grid-cols-2 gap-3">
                    <div>
                      <div className="font-mono text-2xl font-black text-[#DF4601]">{bestRating || "-"}</div>
                      <div className="text-[10px] uppercase tracking-widest text-[#6B7280]">Best iR</div>
                    </div>
                    <div>
                      <div className="font-mono text-2xl font-black text-[#F59E0B]">{stats?.wins ?? 0}</div>
                      <div className="text-[10px] uppercase tracking-widest text-[#6B7280]">Wins</div>
                    </div>
                    <div>
                      <div className="font-mono text-2xl font-black text-[#22C55E]">{form.podiums}</div>
                      <div className="text-[10px] uppercase tracking-widest text-[#6B7280]">Recent podiums</div>
                    </div>
                    <div>
                      <div className="font-mono text-2xl font-black text-[#38BDF8]">{streak}</div>
                      <div className="text-[10px] uppercase tracking-widest text-[#6B7280]">Clean streak</div>
                    </div>
                  </div>
                </div>
              </div>
              <div className="mt-3 text-[11px] text-[#7C8494]">Screenshot-ready personal stat card.</div>
            </div>
          </div>
        </div>

        <div className="dashboard-card rounded-3xl p-5">
          <SectionTitle eyebrow="Season goals" title="Targets to chase" />
          <div className="mt-4 space-y-4">
            {goals.map((goal) => (
              <div key={goal.label}>
                <div className="mb-2 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Goal className="h-4 w-4" style={{ color: goal.color }} />
                    {goal.label}
                  </div>
                  <div className="text-[12px] text-[#8C95A3]">{goal.detail}</div>
                </div>
                <ProgressBar value={pct(goal.value, goal.max)} color={goal.color} />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <InsightCard icon={Route} label="Best track" value={track?.name ?? "Awaiting history"} sub={track ? `P${track.avgFinish.toFixed(1)} avg across ${track.starts} starts` : "Load full history for track insight"} />
        <InsightCard icon={Car} label="Cleanest car" value={car?.name ?? "Awaiting history"} sub={car ? `${car.avgIncidents.toFixed(2)} avg incidents across ${car.starts} starts` : "Load full history for car insight"} color="#22C55E" />
        <InsightCard icon={Target} label="Comeback drive" value={comeback && comeback.gained > 0 ? `+${comeback.gained} positions` : "Awaiting drive"} sub={comeback ? `${comeback.track} - P${comeback.startPos} to P${comeback.finishPos}` : "No race history loaded"} color="#A855F7" />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(300px,0.9fr)]">
        <RaceTimeline races={races} />
        <div className="dashboard-card rounded-3xl p-5">
          <SectionTitle eyebrow="Achievements" title="Unlocked badges" />
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            <Achievement title="Clean Racer" description="Average incidents are under the goal pace." active={avgIncidents > 0 && avgIncidents <= 3} color="#22C55E" />
            <Achievement title="Podium Hunter" description="Recent races include podium-level finishes." active={form.podiums > 0} color="#F59E0B" />
            <Achievement title="Comeback Drive" description="A race with 5+ positions gained is on the board." active={!!comeback && comeback.gained >= 5} color="#A855F7" />
            <Achievement title="Big iRating Gain" description="A recent session gained 50+ iRating." active={!!biggestGain && biggestGain.iRatingChange >= 50} color="#38BDF8" />
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <IdentityCloud title="Signature tracks" icon={Route} items={topIdentity(history, "track")} />
        <IdentityCloud title="Garage identity" icon={Car} items={topIdentity(history, "carName")} />
      </div>
    </section>
  );
}
