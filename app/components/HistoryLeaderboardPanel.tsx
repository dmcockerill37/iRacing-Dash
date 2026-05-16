"use client";

import { useEffect, useState } from "react";
import { Trophy } from "lucide-react";
import type { RaceResult, SubsessionData, SubsessionDriverResult } from "@/lib/iracing";
import { Skeleton } from "@/components/ui/skeleton";

const YOUR_CUST_ID = 783425;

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

export default function HistoryLeaderboardPanel({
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
