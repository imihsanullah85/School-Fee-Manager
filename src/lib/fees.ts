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

export function isValidMonth(value: string | null | undefined): value is string {
  if (!value || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return false;

  const year = Number(value.slice(0, 4));
  return year >= 2020 && year <= 2100;
}

export function requestedMonth(value: string | null | undefined) {
  return isValidMonth(value) ? value : currentMonth();
}

export function monthOptions(count = 12) {
  const options: string[] = [];
  const now = new Date(`${currentMonth()}-01T00:00:00Z`);

  for (let index = 0; index < count; index += 1) {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - index, 1));
    options.push(`${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`);
  }

  return options;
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
