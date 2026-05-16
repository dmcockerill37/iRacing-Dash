import { NextResponse } from "next/server";
import { getRecentRaces, getFullRaceHistory } from "@/lib/iracing";

export async function GET() {
  try {
    const [recent, history] = await Promise.all([
      getRecentRaces(),
      getFullRaceHistory(),
    ]);

    const carBySubsession = new Map(history.map((r) => [r.subsessionId, r.carName]));

    const enriched = recent.map((r) => ({
      ...r,
      car: carBySubsession.get(r.id) ?? "",
    }));

    return NextResponse.json(enriched);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
