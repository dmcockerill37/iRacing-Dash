import { NextResponse } from "next/server";
import { getIRatingHistory } from "@/lib/iracing";

export async function GET() {
  try {
    const data = await getIRatingHistory();
    return NextResponse.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
