import {
  getCareerStats,
  getIRatingHistory,
  getRecentRaces,
} from "@/lib/iracing";
import DashboardTabs from "@/app/components/DashboardTabs";
import RefreshButton from "@/app/components/RefreshButton";
import DashboardCommandPalette from "@/app/components/DashboardCommandPalette";
import DashboardHero from "@/app/components/DashboardHero";
import { formatAccountSubtitle, formatDataUpdatedLabel } from "@/lib/dashboard-url";

export const dynamic = "force-dynamic";

function errMsg(r: PromiseSettledResult<unknown>): string | undefined {
  if (r.status === "rejected") {
    return r.reason instanceof Error ? r.reason.message : String(r.reason);
  }
  return undefined;
}

function isRateLimit(msg: string | undefined): boolean {
  return !!msg && msg.includes("rate limit exceeded");
}

function isAuthError(msg: string | undefined): boolean {
  if (!msg) return false;
  if (isRateLimit(msg)) return false;
  return msg.includes("credentials") || msg.includes("OAuth") || msg.includes("401") || msg.includes("IRACING_");
}

export default async function DashboardPage() {
  const dataUpdatedAt = new Date().toISOString();
  const [statsResult, iRatingResult, racesResult] =
    await Promise.allSettled([
      getCareerStats(),
      getIRatingHistory(),
      getRecentRaces(),
    ]);

  const stats   = statsResult.status   === "fulfilled" ? statsResult.value   : null;
  const iRating = iRatingResult.status === "fulfilled" ? iRatingResult.value : null;
  const rawRaces = racesResult.status  === "fulfilled" ? racesResult.value   : null;
  const races = rawRaces;

  const errors = [
    errMsg(statsResult),
    errMsg(iRatingResult),
    errMsg(racesResult),
  ].filter(Boolean) as string[];

  const needsAuth  = errors.some(isAuthError);
  const rateLimited = errors.some(isRateLimit);

  const retryMatch = errors.join(" ").match(/retry after (\d+) seconds/);
  const retryAfter = retryMatch ? parseInt(retryMatch[1], 10) : null;

  const updatedLabel = formatDataUpdatedLabel(dataUpdatedAt);
  const accountSubtitle = formatAccountSubtitle();

  return (
    <main className="relative min-h-screen text-[#F5F5F5] px-4 py-5 sm:px-6 sm:py-6 max-w-[1480px] mx-auto pb-[max(6.5rem,calc(5rem+env(safe-area-inset-bottom,0px)))]">
      <div className="pointer-events-none fixed inset-0 -z-10 dashboard-grid opacity-50" />

      <DashboardHero
        stats={stats}
        accountSubtitle={accountSubtitle}
        updatedLabel={updatedLabel}
      />

      {/* Rate-limit banner */}
      {rateLimited && (
        <div className="bg-[#1A1A1A] border border-[#F59E0B] rounded-xl p-5 mb-6">
          <h2 className="text-[#F59E0B] font-bold text-[18px] mt-0 mb-2">
            iRacing API Rate Limited
          </h2>
          <p className="text-[#D1D5DB] m-0 leading-relaxed">
            Too many token requests were made at once. Your credentials are fine —{" "}
            {retryAfter !== null
              ? `wait about ${retryAfter} seconds and refresh the page.`
              : "wait a moment and refresh the page."}
          </p>
        </div>
      )}

      {/* Auth error banner */}
      {needsAuth && (
        <div className="bg-[#1A1A1A] border border-[#DF4601] rounded-xl p-5 mb-6">
          <h2 className="text-[#DF4601] font-bold text-[18px] mt-0 mb-2">
            Authentication Required
          </h2>
          <p className="text-[#D1D5DB] mb-4 leading-relaxed">
            The iRacing API now uses OAuth 2.0. You need to log in once to get an access token.
          </p>
          <div className="bg-[#0D0D0D] rounded-lg p-4 font-mono text-[14px]">
            <div className="text-[#9CA3AF] mb-2"># In the terminal, run:</div>
            <div className="text-[#22C55E]">npm run login</div>
          </div>
          <p className="text-[#9CA3AF] text-[12px] mt-3 mb-0 leading-relaxed">
            This opens a browser window where you log into iRacing. The script captures your access
            token automatically. Re-run when the token expires (every ~10 minutes while the dashboard
            is in use, or whenever you see this screen again).
          </p>
        </div>
      )}

      <DashboardTabs
        stats={stats}
        iRating={iRating}
        races={races}
        history={null}
        statsError={errMsg(statsResult)}
        iRatingError={errMsg(iRatingResult)}
        racesError={errMsg(racesResult)}
      />
      <RefreshButton />
      <DashboardCommandPalette />
    </main>
  );
}
