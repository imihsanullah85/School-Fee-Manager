export function currentMonth() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());

  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;

  return `${year}-${month}`;
}

export function formatMonth(month: string) {
  return new Intl.DateTimeFormat("en-PK", {
    timeZone: "Asia/Karachi",
    month: "long",
    year: "numeric",
  }).format(new Date(`${month}-01T00:00:00Z`));
}

export function formatCurrency(amount: number) {
  return amount.toLocaleString("en-PK", {
    maximumFractionDigits: 2,
  });
}

export function feeSetupError(message?: string) {
  const normalized = message?.toLowerCase() ?? "";

  return (
    normalized.includes("pgrst205") ||
    normalized.includes("schema cache") ||
    normalized.includes('relation "public.fee_payments" does not exist') ||
    (normalized.includes("fee_payments") && normalized.includes("amount_paid") && normalized.includes("column"))
  );
}

export function feeReminderSetupError(message?: string) {
  const normalized = message?.toLowerCase() ?? "";

  return (
    normalized.includes("pgrst205") ||
    normalized.includes("schema cache") ||
    normalized.includes('relation "public.fee_reminders" does not exist') ||
    normalized.includes("fee_reminders")
  );
}
