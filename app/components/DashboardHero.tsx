import { Search, Sparkles, Trophy } from "lucide-react";
import type { CareerStats } from "@/lib/iracing";

interface DashboardHeroProps {
  stats: CareerStats | null;
  accountSubtitle: string;
  updatedLabel: string | null;
}

function MetricPill({
  label,
  value,
  tone = "#DF4601",
}: {
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <div className="rounded-full border border-white/10 bg-white/[0.045] px-3 py-1.5 shadow-inner shadow-white/5">
      <span className="text-[10px] uppercase tracking-[0.18em] text-[#7C8494]">{label}</span>{" "}
      <span className="font-mono text-[12px] font-semibold" style={{ color: tone }}>
        {value}
      </span>
    </div>
  );
}

export default function DashboardHero({
  stats,
  accountSubtitle,
  updatedLabel,
}: DashboardHeroProps) {
  const winRate = stats && stats.starts > 0 ? ((stats.wins / stats.starts) * 100).toFixed(1) : "0.0";

  return (
    <section className="relative mb-7 overflow-hidden rounded-[2rem] border border-white/10 bg-[#111]/80 px-5 py-6 shadow-2xl shadow-black/30 backdrop-blur-xl sm:px-7 sm:py-7">
      <div className="absolute inset-0 dashboard-grid opacity-70" />
      <div className="absolute -right-20 -top-24 h-64 w-64 rounded-full bg-[#DF4601]/25 blur-3xl" />
      <div className="absolute bottom-0 left-1/3 h-32 w-72 rounded-full bg-[#22C55E]/10 blur-3xl" />

      <div className="relative">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#DF4601]/30 bg-[#DF4601]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#FF8A3D]">
          <Sparkles className="h-3.5 w-3.5" />
          Daniel Cockerill race telemetry
        </div>
        <h1 className="text-balance m-0 max-w-3xl text-[34px] font-black leading-[0.95] tracking-tight text-white sm:text-[48px] lg:text-[58px]">
          Daniel Cockerill's iRacing season,
          <span className="block bg-gradient-to-r from-[#FF7A1A] via-[#DF4601] to-[#F59E0B] bg-clip-text text-transparent">
            tuned like a cockpit.
          </span>
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[#A1AAB8] sm:text-[15px]">
          {accountSubtitle}. Fast glance stats, race history, form trends, and searchable performance slices in one
          command-friendly dashboard.
        </p>

        <div className="mt-5 flex flex-wrap gap-2">
          <MetricPill label="Starts" value={(stats?.starts ?? 0).toLocaleString()} />
          <MetricPill label="Wins" value={(stats?.wins ?? 0).toLocaleString()} tone="#F59E0B" />
          <MetricPill label="Win rate" value={`${winRate}%`} tone="#22C55E" />
          {updatedLabel && <MetricPill label="Data" value={updatedLabel} tone="#A1AAB8" />}
        </div>
      </div>

      <div className="relative mt-5 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4 text-[12px] text-[#8C95A3]">
        <Trophy className="h-4 w-4 text-[#DF4601]" />
        Press <kbd className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[11px] text-white">⌘K</kbd>
        or <kbd className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[11px] text-white">Ctrl K</kbd>
        to jump around.
        <Search className="ml-auto hidden h-4 w-4 text-[#6B7280] sm:block" />
      </div>
    </section>
  );
}
