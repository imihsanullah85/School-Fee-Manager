export type ReminderStatus = "opened" | "sent" | "delivered" | "read" | "failed";

export function isProtectedReminder(status: ReminderStatus) {
  return status === "sent" || status === "delivered" || status === "read";
}
