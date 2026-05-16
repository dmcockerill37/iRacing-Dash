"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import StatsHeader from "@/app/components/StatsHeader";
import IRatingChart from "@/app/components/IRatingChart";
import CategoryBreakdown from "@/app/components/CategoryBreakdown";
import TopTracks from "@/app/components/TopTracks";
import TopCars from "@/app/components/TopCars";
import TopSeries from "@/app/components/TopSeries";
import RecentRacesView from "@/app/components/RecentRacesView";
import StatsExplorer from "@/app/components/StatsExplorer";
import ActivityHeatmap from "@/app/components/ActivityHeatmap";
import DriverCockpit from "@/app/components/DriverCockpit";
import {
  type DashboardTabId,
  parseDashboardTabParam,
} from "@/lib/dashboard-url";
import type { CareerStats, IRatingHistory, RecentRace, RaceResult } from "@/lib/iracing";

interface Props {
  stats: CareerStats | null;
  iRating: IRatingHistory | null;
  races: RecentRace[] | null;
  history: RaceResult[] | null;
  statsError?: string;
  iRatingError?: string;
  racesError?: string;
  historyError?: string;
}

const tabTriggerClass =
  "rounded-full border border-transparent px-4 h-9 text-sm font-medium " +
  "text-[#9CA3AF] hover:text-[#F5F5F5] transition-colors " +
  "data-active:border-[#DF4601]/40 data-active:text-white data-active:bg-[#DF4601]/15 bg-transparent " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4601]/90 " +
  "focus-visible:ring-offset-2 focus-visible:ring-offset-[#0D0D0D]";

// Shared fade-up entrance — inline props avoid Framer Motion Variants typing issues
const fadeUp = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.25, ease: [0.25, 0.1, 0.25, 1] as [number, number, number, number] },
};

function OverviewEmptyCallout({ stats }: { stats: CareerStats | null }) {
  if (!stats || stats.starts > 0) return null;
  return (
    <div
      className="rounded-xl border border-white/10 bg-[#1A1A1A] px-4 py-4 text-[13px] text-[#D1D5DB]"
      role="status"
    >
      <p className="m-0 font-semibold text-[#F5F5F5]">No career starts yet</p>
      <p className="mt-1 mb-0 text-[#9CA3AF] leading-relaxed">
        Once you complete official races, your summary, category split, and activity heatmap will fill in here.
      </p>
    </div>
  );
}

function DashboardTabsInner({
  stats,
  iRating,
  races,
  history,
  statsError,
  iRatingError,
  racesError,
  historyError,
}: Omit<Props, "dataUpdatedAt">) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [lazyHistory, setLazyHistory] = useState<RaceResult[] | null>(history);
  const [lazyHistoryError, setLazyHistoryError] = useState<string | undefined>(historyError);
  const [hasRequestedHistory, setHasRequestedHistory] = useState(Boolean(history));

  const tab = useMemo(
    () => parseDashboardTabParam(searchParams.get("tab")),
    [searchParams]
  );

  useEffect(() => {
    if (history) {
      setLazyHistory(history);
      setLazyHistoryError(historyError);
      setHasRequestedHistory(true);
    }
  }, [history, historyError]);

  useEffect(() => {
    if (tab !== "overview" || hasRequestedHistory) return;

    let cancelled = false;
    setHasRequestedHistory(true);
    setLazyHistoryError(undefined);

    async function loadHistory() {
      try {
        const res = await fetch("/api/history");
        const json = await res.json();
        if (!res.ok || json.error) {
          throw new Error(json.error ?? `History fetch failed (${res.status})`);
        }
        if (!cancelled) setLazyHistory(json as RaceResult[]);
      } catch (err) {
        if (!cancelled) {
          setLazyHistoryError(err instanceof Error ? err.message : String(err));
        }
      }
    }

    loadHistory();
    return () => {
      cancelled = true;
    };
  }, [hasRequestedHistory, tab]);

  const onTabChange = useCallback(
    (next: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("tab", next);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  const showCategoryHint =
    stats &&
    (!stats.categories || stats.categories.length === 0) &&
    stats.starts > 0;

  return (
    <Tabs value={tab} onValueChange={onTabChange} className="w-full">
      <div className="sticky top-0 z-10 -mx-4 mb-6 overflow-x-auto border-b border-white/10 bg-[#080808]/75 px-4 py-2 shadow-lg shadow-black/20 backdrop-blur-xl sm:-mx-6 sm:px-6">
        <TabsList
          className="bg-transparent gap-1.5 h-10 p-0 w-max min-w-full"
          variant="line"
          aria-label="Dashboard sections"
        >
          <TabsTrigger value="overview" className={tabTriggerClass}>
            Overview
          </TabsTrigger>
          <TabsTrigger value="tracks" className={tabTriggerClass}>
            Tracks
          </TabsTrigger>
          <TabsTrigger value="cars" className={tabTriggerClass}>
            Cars
          </TabsTrigger>
          <TabsTrigger value="series" className={tabTriggerClass}>
            Series
          </TabsTrigger>
          <TabsTrigger value="last-sessions" className={tabTriggerClass}>
            Last sessions
          </TabsTrigger>
          <TabsTrigger value="explorer" className={tabTriggerClass}>
            Search &amp; filters
          </TabsTrigger>
        </TabsList>
      </div>

      <TabsContent value="overview" className="mt-0">
        <motion.div {...fadeUp} className="space-y-6">
          <OverviewEmptyCallout stats={stats} />
          {showCategoryHint && (
            <div
              className="rounded-xl border border-white/10 bg-[#1A1A1A] px-4 py-3 text-[13px] text-[#9CA3AF]"
              role="status"
            >
              Category breakdown is not available for this response. Tracks, cars, and the race explorer still use your
              full history.
            </div>
          )}
          <DriverCockpit stats={stats} races={races} history={lazyHistory} />
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
            <div className="min-w-0 lg:col-span-7">
              <StatsHeader data={stats} error={statsError} />
            </div>
            <div className="min-w-0 lg:col-span-5">
              <IRatingChart data={iRating} error={iRatingError} />
            </div>
          </section>

          {stats?.categories && stats.categories.length > 0 && (
            <section>
              <CategoryBreakdown categories={stats.categories} />
            </section>
          )}

          <section>
            <ActivityHeatmap races={lazyHistory} error={lazyHistoryError} />
          </section>
        </motion.div>
      </TabsContent>

      <TabsContent value="tracks" className="mt-0">
        <motion.div {...fadeUp}>
          <TopTracks />
        </motion.div>
      </TabsContent>

      <TabsContent value="cars" className="mt-0">
        <motion.div {...fadeUp}>
          <TopCars />
        </motion.div>
      </TabsContent>

      <TabsContent value="series" className="mt-0">
        <motion.div {...fadeUp}>
          <TopSeries />
        </motion.div>
      </TabsContent>

      <TabsContent value="last-sessions" className="mt-0">
        <motion.div {...fadeUp}>
          <RecentRacesView data={races} error={racesError} />
        </motion.div>
      </TabsContent>

      <TabsContent value="explorer" className="mt-0">
        <motion.div {...fadeUp}>
          <StatsExplorer />
        </motion.div>
      </TabsContent>
    </Tabs>
  );
}

function TabsFallback() {
  const fallbackTab = "overview" as DashboardTabId;
  return (
    <Tabs defaultValue={fallbackTab} className="w-full">
      <div className="sticky top-0 z-10 -mx-4 mb-6 overflow-x-auto border-b border-white/10 bg-[#080808]/75 px-4 py-2 shadow-lg shadow-black/20 backdrop-blur-xl sm:-mx-6 sm:px-6">
        <TabsList className="bg-transparent gap-1.5 h-10 p-0 w-max min-w-full" variant="line">
          <TabsTrigger value="overview" className={tabTriggerClass}>
            Overview
          </TabsTrigger>
          <TabsTrigger value="tracks" className={tabTriggerClass}>
            Tracks
          </TabsTrigger>
          <TabsTrigger value="cars" className={tabTriggerClass}>
            Cars
          </TabsTrigger>
          <TabsTrigger value="series" className={tabTriggerClass}>
            Series
          </TabsTrigger>
          <TabsTrigger value="last-sessions" className={tabTriggerClass}>
            Last sessions
          </TabsTrigger>
          <TabsTrigger value="explorer" className={tabTriggerClass}>
            Search &amp; filters
          </TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="overview" className="mt-0">
        <div className="h-40 bg-white/5 rounded-lg animate-pulse" />
      </TabsContent>
    </Tabs>
  );
}

export default function DashboardTabs(props: Props) {
  const {
    stats,
    iRating,
    races,
    history,
    statsError,
    iRatingError,
    racesError,
    historyError,
  } = props;
  return (
    <Suspense fallback={<TabsFallback />}>
      <DashboardTabsInner
        stats={stats}
        iRating={iRating}
        races={races}
        history={history}
        statsError={statsError}
        iRatingError={iRatingError}
        racesError={racesError}
        historyError={historyError}
      />
    </Suspense>
  );
}
