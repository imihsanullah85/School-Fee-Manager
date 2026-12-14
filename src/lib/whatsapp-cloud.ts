type WhatsAppSendResult =
  | { ok: true; messageId: string }
  | { ok: false; message: string };

function cloudConfig() {
  return {
    accessToken: process.env.WHATSAPP_ACCESS_TOKEN,
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID,
    apiVersion: process.env.WHATSAPP_API_VERSION ?? "v22.0",
  };
}

export function isWhatsAppCloudConfigured() {
  const config = cloudConfig();
  return Boolean(config.accessToken && config.phoneNumberId);
}

export async function sendWhatsAppCloudMessage(to: string, body: string): Promise<WhatsAppSendResult> {
  const config = cloudConfig();
  if (!config.accessToken || !config.phoneNumberId) {
    return { ok: false, message: "WhatsApp Cloud API is not configured." };
  }

  try {
    const response = await fetch(`https://graph.facebook.com/${config.apiVersion}/${config.phoneNumberId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "text",
        text: { preview_url: false, body },
      }),
      cache: "no-store",
    });

    const payload = await response.json().catch(() => null) as { messages?: Array<{ id?: string }>; error?: { message?: string } } | null;
    if (!response.ok) return { ok: false, message: payload?.error?.message ?? "WhatsApp rejected the message." };

    const messageId = payload?.messages?.[0]?.id;
    if (!messageId) return { ok: false, message: "WhatsApp accepted the request without returning a message ID." };
    return { ok: true, messageId };
  } catch {
    return { ok: false, message: "Could not reach the WhatsApp Cloud API." };
  }
}
