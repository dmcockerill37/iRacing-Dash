"use client";

import Link from "next/link";
import { useState } from "react";
import type { CategoryStat } from "@/lib/iracing";
import { dashboardHref } from "@/lib/dashboard-url";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface Props {
  categories: CategoryStat[];
}

const CATEGORY_COLORS: Record<string, string> = {
  Oval: "#DF4601",
  Road: "#3B82F6",
  "Sports Car": "#22C55E",
  "Formula Car": "#A855F7",
  "Dirt Oval": "#F59E0B",
  "Dirt Road": "#EC4899",
};

function StatRow({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="flex justify-between items-baseline py-[5px] border-b border-white/5">
      <span className="text-[#9CA3AF] text-xs">{label}</span>
      <span className="text-[#F5F5F5] text-[13px] font-semibold text-right">
        {value}
        {sub && <span className="text-[#9CA3AF] font-normal ml-1">{sub}</span>}
      </span>
    </div>
  );
}

function CategoryCard({ cat }: { cat: CategoryStat }) {
  const accent = CATEGORY_COLORS[cat.name] ?? "#DF4601";

  return (
    <Card className="overflow-hidden bg-[#1A1A1A] border-white/5">
      <CardHeader
        className="flex flex-row justify-between items-start pb-3 border-b border-white/5"
        style={{ borderLeft: `4px solid ${accent}` }}
      >
        <div>
          <div className="text-[#F5F5F5] font-bold text-[15px]">{cat.name}</div>
          <div className="text-[#9CA3AF] text-xs mt-0.5">
            {cat.starts.toLocaleString()} starts{cat.licenseClass !== "—" ? ` · ${cat.licenseClass}` : ""}
          </div>
        </div>
        <div className="text-right">
          {cat.irating > 0 && (
            <div className="text-[22px] font-extrabold leading-none" style={{ color: accent }}>
              {cat.irating.toLocaleString()}
            </div>
          )}
          {cat.safetyRating && cat.safetyRating !== "—" && (
            <Badge variant="outline" className="mt-1 text-[10px] border-white/10 text-[#9CA3AF]">
              {cat.safetyRating}
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="pt-2 pb-3 px-4">
        <StatRow label="Wins" value={cat.wins} sub={`${cat.winPct.toFixed(1)}%`} />
        <StatRow label="Top 5" value={cat.top5} sub={`${cat.top5Pct.toFixed(1)}%`} />
        <StatRow label="Poles" value={cat.poles} sub={cat.polesPct > 0 ? `${cat.polesPct.toFixed(1)}%` : undefined} />
        <StatRow label="Avg Start" value={`P${cat.avgStart}`} />
        <StatRow label="Avg Finish" value={`P${Math.round(cat.avgFinish)}`} />
        <StatRow label="Avg Incidents" value={cat.avgIncidents.toFixed(2)} />
        <StatRow label="Laps Led" value={cat.lapsLed.toLocaleString()} sub={`${cat.lapsLedPct.toFixed(1)}%`} />
        <StatRow label="Avg Points" value={cat.avgPoints} />
        <div className="pt-2 mt-1 border-t border-white/5">
          <Link
            href={dashboardHref("explorer", { categories: [cat.name] })}
            className="text-[11px] font-semibold text-[#DF4601] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4601]/90 focus-visible:ring-offset-2 focus-visible:ring-offset-[#1A1A1A] rounded-sm inline-block"
          >
            Search &amp; filters: {cat.name} races →
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

export default function CategoryBreakdown({ categories }: Props) {
  const [hidden, setHidden] = useState<Set<string>>(new Set());

  if (!categories || categories.length === 0) return null;

  function toggleCategory(name: string) {
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }

  const visible = categories.filter((c) => !hidden.has(c.name));

  return (
    <div>
      <div className="flex items-start justify-between flex-wrap gap-3 mb-4">
        <div>
          <h2 className="m-0 text-lg font-extrabold text-[#F5F5F5]">By Category</h2>
          <p className="mt-0.5 text-[#9CA3AF] text-[13px]">Career stats broken down per discipline</p>
        </div>

        {/* Category toggles */}
        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => {
            const accent = CATEGORY_COLORS[cat.name] ?? "#DF4601";
            const isHidden = hidden.has(cat.name);
            return (
              <button
                key={cat.categoryId}
                onClick={() => toggleCategory(cat.name)}
                className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-all border"
                style={{
                  backgroundColor: isHidden ? "transparent" : `${accent}18`,
                  borderColor: isHidden ? "#333" : `${accent}60`,
                  color: isHidden ? "#555" : accent,
                }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: isHidden ? "#444" : accent }}
                />
                {cat.name}
              </button>
            );
          })}
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="text-[#555] text-sm py-8 text-center">All categories hidden — click one above to show it.</p>
      ) : (
        <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))" }}>
          {visible.map((cat) => (
            <CategoryCard key={cat.categoryId} cat={cat} />
          ))}
        </div>
      )}
    </div>
  );
}
