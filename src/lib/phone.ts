export function normalizePhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("92") && digits.length >= 12) return `0${digits.slice(2)}`;
  if (digits.startsWith("0")) return digits;
  return `0${digits}`;
}

export function whatsappPhone(phone: string) {
  const digits = normalizePhone(phone).replace(/\D/g, "");

  if (digits.startsWith("0")) return `92${digits.slice(1)}`;
  return digits;
}
