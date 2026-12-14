import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
}

function signatureIsValid(body: string, signature: string | null) {
  const appSecret = process.env.WHATSAPP_APP_SECRET;
  if (!appSecret || !signature?.startsWith("sha256=")) return false;
  const expected = Buffer.from(`sha256=${createHmac("sha256", appSecret).update(body).digest("hex")}`);
  const received = Buffer.from(signature);
  return expected.length === received.length && timingSafeEqual(expected, received);
}

export async function GET(request: NextRequest) {
  const mode = request.nextUrl.searchParams.get("hub.mode");
  const token = request.nextUrl.searchParams.get("hub.verify_token");
  const challenge = request.nextUrl.searchParams.get("hub.challenge");
  if (mode === "subscribe" && token && challenge && token === process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN) return new Response(challenge, { status: 200 });
  return new Response("Webhook verification failed", { status: 403 });
}

export async function POST(request: NextRequest) {
  const body = await request.text();
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.WHATSAPP_APP_SECRET) return NextResponse.json({ error: "Webhook is not configured" }, { status: 503 });
  if (!signatureIsValid(body, request.headers.get("x-hub-signature-256"))) return NextResponse.json({ error: "Invalid signature" }, { status: 401 });

  let payload: {
    object?: string;
    entry?: Array<{ changes?: Array<{ value?: { statuses?: Array<{ id?: string; status?: string; timestamp?: string; errors?: Array<{ title?: string; message?: string }> }> } }> }>;
  };
  try {
    payload = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: "Invalid webhook payload" }, { status: 400 });
  }
  if (payload.object !== "whatsapp_business_account") return NextResponse.json({ received: true });

  const supabase = serviceClient();
  if (!supabase) return NextResponse.json({ error: "Supabase service client is not configured" }, { status: 503 });

  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const status of change.value?.statuses ?? []) {
        if (!status.id || !["sent", "delivered", "read", "failed"].includes(status.status ?? "")) continue;
        const statusValue = status.status as "sent" | "delivered" | "read" | "failed";
        const eventTime = status.timestamp ? new Date(Number(status.timestamp) * 1000).toISOString() : new Date().toISOString();
        const update: Record<string, string | null> = { status: statusValue, provider_message_id: status.id };
        if (statusValue === "sent") update.sent_at = eventTime;
        if (statusValue === "delivered") update.delivered_at = eventTime;
        if (statusValue === "read") update.read_at = eventTime;
        if (statusValue === "failed") {
          update.failed_at = eventTime;
          update.provider_error = status.errors?.map((error) => error.message ?? error.title).filter(Boolean).join("; ") ?? "WhatsApp reported a delivery failure.";
        }
        await supabase.from("fee_reminders").update(update).eq("provider_message_id", status.id);
      }
    }
  }

  return NextResponse.json({ received: true });
}
