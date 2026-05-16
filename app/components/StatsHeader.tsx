"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { ComponentType } from "react";
import { motion } from "framer-motion";
import { Flag, Medal, Percent, Trophy, Zap } from "lucide-react";
import type { CareerStats } from "@/lib/iracing";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { dashboardHref } from "@/lib/dashboard-url";

const EASE = [0.25, 0.1, 0.25, 1] as [number, number, number, number];

const STAGGER = {
  container: { animate: { transition: { staggerChildren: 0.07 } } },
  item: {
    initial: { opacity: 0, y: 12 },
    animate: { opacity: 1, y: 0, transition: { duration: 0.3, ease: EASE } },
  },
};

interface Props {
  data: CareerStats | null;
  error?: string;
}

const CATEGORY_COLORS: Record<string, string> = {
  Oval: "#DF4601",
  "Sports Car": "#22C55E",
  "Formula Car": "#A855F7",
};

function AnimatedNumber({
  value,
  format = (n) => Math.round(n).toLocaleString(),
}: {
  value: number;
  format?: (value: number) => string;
}) {
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    const duration = 650;
    const start = performance.now();
    let frame = 0;

    function tick(now: number) {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setCurrent(value * eased);
      if (progress < 1) frame = requestAnimationFrame(tick);
    }

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return <>{format(current)}</>;
}

function Tile({
  label,
  value,
  icon: Icon,
  accent,
  format,
}: {
  label: string;
  value: number;
  icon: ComponentType<{ className?: string }>;
  accent?: boolean;
  format?: (value: number) => string;
}) {
  const color = accent ? "#DF4601" : "#F5F5F5";
  return (
    <Card className="group flex-1 min-w-[120px] dashboard-card transition-all duration-300 hover:-translate-y-0.5 hover:border-[#DF4601]/30 hover:shadow-[#DF4601]/10">
      <CardContent className="p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="text-[#9CA3AF] text-[11px] uppercase tracking-widest">{label}</div>
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-[#DF4601] transition-transform duration-300 group-hover:scale-110">
            <Icon className="h-4 w-4" />
          </span>
        </div>
        <div className="font-mono text-[26px] font-black leading-tight" style={{ color }}>
          <AnimatedNumber value={value} format={format} />
        </div>
      </CardContent>
    </Card>
  );
}

function CategoryRating({
  label,
  filterCategory,
  irating,
  safety,
}: {
  label: string;
  filterCategory: string;
  irating: number;
  safety: string;
}) {
  const accent = CATEGORY_COLORS[label] ?? "#DF4601";
  return (
    <Card
      className="group flex-1 min-w-[140px] dashboard-card transition-all duration-300 hover:-translate-y-0.5"
      style={{ borderTop: `2px solid ${accent}` }}
    >
      <CardContent className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="text-[#9CA3AF] text-[11px] uppercase tracking-widest">{label}</div>
          <Zap className="h-4 w-4 opacity-70 transition-opacity group-hover:opacity-100" style={{ color: accent }} />
        </div>
        <div className="flex gap-3 items-baseline">
          <span className="font-mono text-[24px] font-black" style={{ color: accent }}>
            {irating > 0 ? <AnimatedNumber value={irating} /> : "—"}
          </span>
          <span className="text-[#9CA3AF] text-[13px]">iR</span>
          <span className="text-[#F5F5F5] text-[14px] font-semibold ml-1">{safety}</span>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/5">
          <div
            className="h-full rounded-full"
            style={{ width: `${Math.min(Math.max(irating / 45, 8), 100)}%`, backgroundColor: accent }}
          />
        </div>
        <Link
          href={dashboardHref("explorer", { categories: [filterCategory] })}
          className="inline-block mt-3 text-[11px] font-semibold text-[#DF4601] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4601]/90 focus-visible:ring-offset-2 focus-visible:ring-offset-[#1A1A1A] rounded-sm"
        >
          Search races in this discipline →
        </Link>
      </CardContent>
    </Card>
  );
}

function LoadingSkeleton() {
  return (
    <div>
      <div className="flex gap-3 flex-wrap mb-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i} className="flex-1 min-w-[120px] bg-[#1A1A1A] border-white/5">
            <CardContent className="p-4">
              <Skeleton className="h-3 w-20 mb-3 bg-white/5" />
              <Skeleton className="h-7 w-16 bg-white/5" />
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="flex gap-3 flex-wrap">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i} className="flex-1 min-w-[140px] bg-[#1A1A1A] border-white/5">
            <CardContent className="p-4">
              <Skeleton className="h-3 w-24 mb-3 bg-white/5" />
              <Skeleton className="h-6 w-28 bg-white/5" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

export default function StatsHeader({ data, error }: Props) {
  if (error) {
    return (
      <Card className="bg-[#1A1A1A] border-white/5">
        <CardContent className="p-4">
          <p className="text-[#EF4444] m-0">Failed to load stats: {error}</p>
        </CardContent>
      </Card>
    );
  }

  if (!data) return <LoadingSkeleton />;

  return (
    <div>
      <motion.div className="flex gap-3 flex-wrap mb-3" variants={STAGGER.container} initial="initial" animate="animate">
        <motion.div variants={STAGGER.item} className="flex-1 min-w-[120px]"><Tile label="Career Starts" value={data.starts} icon={Flag} /></motion.div>
        <motion.div variants={STAGGER.item} className="flex-1 min-w-[120px]"><Tile label="Avg Finish" value={data.avgFinish} icon={Medal} format={(v) => data.avgFinish > 0 ? `P${Math.round(v)}` : "—"} /></motion.div>
        <motion.div variants={STAGGER.item} className="flex-1 min-w-[120px]"><Tile label="Top 5%" value={data.top5Percent} icon={Percent} accent format={(v) => `${Math.round(v)}%`} /></motion.div>
        <motion.div variants={STAGGER.item} className="flex-1 min-w-[120px]"><Tile label="Wins" value={data.wins} icon={Trophy} accent /></motion.div>
      </motion.div>
      <motion.div className="flex gap-3 flex-wrap" variants={STAGGER.container} initial="initial" animate="animate">
        <motion.div variants={STAGGER.item} className="flex-1 min-w-[140px]"><CategoryRating label="Oval" filterCategory="Oval" irating={data.iRatings.oval} safety={data.safetyRatings.oval} /></motion.div>
        <motion.div variants={STAGGER.item} className="flex-1 min-w-[140px]"><CategoryRating label="Sports Car" filterCategory="Sports Car" irating={data.iRatings.road} safety={data.safetyRatings.road} /></motion.div>
        <motion.div variants={STAGGER.item} className="flex-1 min-w-[140px]"><CategoryRating label="Formula Car" filterCategory="Formula Car" irating={data.iRatings.sportsCar} safety={data.safetyRatings.sportsCar} /></motion.div>
      </motion.div>
    </div>
  );
}
