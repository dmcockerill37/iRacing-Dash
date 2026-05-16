import { NextResponse, type NextRequest } from "next/server";
import { getFullRaceHistory } from "@/lib/iracing";
import { computeTopCars, isCarSortBy } from "@/lib/car-stats";
import { isTrackStatCategory } from "@/lib/track-stats";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const rawCat = request.nextUrl.searchParams.get("category")?.trim() ?? "";
    const category = rawCat && isTrackStatCategory(rawCat) ? rawCat : undefined;

    const rawSort = request.nextUrl.searchParams.get("sort")?.trim() ?? "";
    const sortBy = rawSort && isCarSortBy(rawSort) ? rawSort : "avgFinish";

    const history = await getFullRaceHistory();
    const cars = computeTopCars(history, { category, sortBy });

    return NextResponse.json({ cars, category: category ?? null, sortBy });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
