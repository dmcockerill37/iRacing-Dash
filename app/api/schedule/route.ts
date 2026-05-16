import { NextResponse } from "next/server";
import { getSeasonSchedule } from "@/lib/iracing";

export async function GET() {
  try {
    const data = await getSeasonSchedule();
    return NextResponse.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
