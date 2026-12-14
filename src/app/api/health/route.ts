import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  return NextResponse.json({
    ok: configured,
    service: "school-fee-manager",
    timestamp: new Date().toISOString(),
  }, { status: configured ? 200 : 503 });
}
