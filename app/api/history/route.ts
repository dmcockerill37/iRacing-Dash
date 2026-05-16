import { NextResponse } from "next/server";
import { getFullRaceHistory } from "@/lib/iracing";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const history = await getFullRaceHistory();
    return NextResponse.json(history);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
