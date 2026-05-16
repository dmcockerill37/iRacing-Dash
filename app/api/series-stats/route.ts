import { NextResponse, type NextRequest } from "next/server";
import { getFullRaceHistory } from "@/lib/iracing";
import { computeTopSeries, isSeriesSortBy, isSeriesStatCategory } from "@/lib/series-stats";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const rawCat = request.nextUrl.searchParams.get("category")?.trim() ?? "";
    const category = rawCat && isSeriesStatCategory(rawCat) ? rawCat : undefined;

    const rawSort = request.nextUrl.searchParams.get("sort")?.trim() ?? "";
    const sortBy = rawSort && isSeriesSortBy(rawSort) ? rawSort : "avgFinish";

    const history = await getFullRaceHistory();
    const series = computeTopSeries(history, { category, sortBy });

    return NextResponse.json({ series, category: category ?? null, sortBy });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
