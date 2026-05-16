import { NextResponse } from "next/server";
import { existsSync } from "fs";
import { join } from "path";

export async function GET() {
  const authStatePath = join(process.cwd(), "auth-state.json");
  const hasAuthState = existsSync(authStatePath);
  const hasEnvToken = !!process.env.IRACING_ACCESS_TOKEN;

  if (!hasAuthState && !hasEnvToken) {
    return NextResponse.json(
      { authenticated: false, message: "Run `npm run login` to authenticate." },
      { status: 401 }
    );
  }

  return NextResponse.json({ authenticated: true });
}
