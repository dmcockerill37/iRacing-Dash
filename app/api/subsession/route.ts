import { NextRequest, NextResponse } from "next/server";
import { getSubsessionData } from "@/lib/iracing";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const subsessionId = request.nextUrl.searchParams.get("id");

  if (!subsessionId || !/^\d+$/.test(subsessionId)) {
    return NextResponse.json(
      { error: "Missing or invalid 'id' query parameter (must be a numeric subsession ID)" },
      { status: 400 }
    );
  }

  try {
    const data = await getSubsessionData(parseInt(subsessionId, 10));
    if (!data) {
      return NextResponse.json(
        { error: "Subsession not found or could not be loaded" },
        { status: 404 }
      );
    }
    return NextResponse.json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
