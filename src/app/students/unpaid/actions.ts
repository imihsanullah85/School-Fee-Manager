"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { currentMonth, feeReminderSetupError, formatCurrency, formatMonth, requestedMonth } from "@/lib/fees";
import { canManageRecords, normalizeRole, type StaffRole } from "@/lib/auth";
import { whatsappPhone } from "@/lib/phone";
import { isProtectedReminder, type ReminderStatus } from "@/lib/reminders";
import { isWhatsAppCloudConfigured, sendWhatsAppCloudMessage } from "@/lib/whatsapp-cloud";

const REMINDER_COOLDOWN_DAYS = 7;
const REMINDER_COOLDOWN_MS = REMINDER_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;

export type ReminderRecord = {
  id: string;
  status: ReminderStatus;
  createdAt: string;
  sentAt: string | null;
  providerMessageId?: string | null;
  providerError?: string | null;
};

export type ReminderActionResult =
  | { ok: true; reminder: ReminderRecord; url: string; reused: boolean }
  | { ok: false; message: string };

function errorMessage(error: { message?: string } | null, fallback: string) {
  if (error && feeReminderSetupError(error.message)) {
    return "Reminder tracking is not set up. Run migration 202612140004 in this Supabase project.";
  }
  return fallback;
}

async function staffContext() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { supabase, userId: null, schoolId: null, role: null as StaffRole | null };

  const { data: membership } = await supabase
    .from("staff_members")
    .select("school_id, role")
    .eq("user_id", auth.user.id)
    .single();

  return {
    supabase,
    userId: auth.user.id,
    schoolId: membership?.school_id ?? null,
    role: normalizeRole(membership?.role),
  };
}

function reminderMessage(studentName: string, outstanding: number, month: string) {
  return [
    `Assalam-o-Alaikum. This is a reminder that ${studentName}'s school fee has an outstanding balance of Rs ${formatCurrency(outstanding)} for ${formatMonth(month)}.`,
    "Please arrange payment at your earliest convenience. Thank you.",
  ].join(" ");
}

function cooldownMessage(createdAt: string) {
  return `A reminder was already marked sent recently. Try again after ${new Intl.DateTimeFormat("en-PK", {
    dateStyle: "medium",
    timeZone: "Asia/Karachi",
  }).format(new Date(new Date(createdAt).getTime() + REMINDER_COOLDOWN_MS))}.`;
}

async function reminderContext(studentId: string, monthInput: string) {
  const { supabase, userId, schoolId, role } = await staffContext();
  const month = requestedMonth(monthInput);
  if (!userId || !schoolId) return { supabase, userId: null, schoolId: null, role, month };

  const [{ data: student, error: studentError }, { data: payment, error: paymentError }] = await Promise.all([
    supabase.from("students").select("id, name, parent_phone, monthly_fee").eq("id", studentId).eq("school_id", schoolId).single(),
    supabase.from("fee_payments").select("amount_paid").eq("student_id", studentId).eq("month", month).maybeSingle(),
  ]);

  if (studentError || !student) return { supabase, userId, schoolId, role, month, error: "Student not found." };
  if (paymentError) return { supabase, userId, schoolId, role, month, error: "Could not calculate the outstanding balance." };

  const monthlyFee = Number(student.monthly_fee);
  const amountPaid = Number(payment?.amount_paid ?? 0);
  const outstanding = Math.max(monthlyFee - amountPaid, 0);
  const phone = whatsappPhone(student.parent_phone);
  if (!phone || phone.length < 10) return { supabase, userId, schoolId, role, month, error: "This student has no valid WhatsApp number." };

  const { data: latest, error: latestError } = await supabase
    .from("fee_reminders")
    .select("id, status, created_at, sent_at, provider_message_id, provider_error")
    .eq("student_id", studentId)
    .eq("month", month)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (latestError) return { supabase, userId, schoolId, role, month, error: errorMessage(latestError, "Could not check reminder history.") };

  return { supabase, userId, schoolId, role, month, student, phone, outstanding, latest };
}

function toReminderRecord(reminder: { id: string; status: string; created_at: string; sent_at: string | null; provider_message_id?: string | null; provider_error?: string | null }): ReminderRecord {
  return {
    id: reminder.id,
    status: reminder.status as ReminderStatus,
    createdAt: reminder.created_at,
    sentAt: reminder.sent_at,
    providerMessageId: reminder.provider_message_id,
    providerError: reminder.provider_error,
  };
}

export async function openReminder(studentId: string, monthInput = currentMonth()): Promise<ReminderActionResult> {
  const context = await reminderContext(studentId, monthInput);
  if (!context.userId || !context.schoolId) return { ok: false, message: "Your staff session is no longer active." };
  if (!canManageRecords(context.role ?? "teacher")) return { ok: false, message: "Your role has view-only access to reminders." };
  if ("error" in context && context.error) return { ok: false, message: context.error };

  const { student, phone, outstanding, month, latest, supabase, schoolId, userId } = context;
  if (!student || !phone || !schoolId || !userId) return { ok: false, message: "Student reminder details are unavailable." };
  const url = `https://wa.me/${phone}?text=${encodeURIComponent(reminderMessage(student.name, outstanding, month))}`;

  if (latest) {
    const withinCooldown = Date.now() - new Date(latest.created_at).getTime() < REMINDER_COOLDOWN_MS;
    if (withinCooldown && isProtectedReminder(latest.status as ReminderStatus)) return { ok: false, message: cooldownMessage(latest.created_at) };
    if (withinCooldown && latest.status === "opened") return { ok: true, reminder: toReminderRecord(latest), url, reused: true };
  }

  const now = new Date().toISOString();
  const { data: reminder, error: insertError } = await supabase.from("fee_reminders").insert({ school_id: schoolId, student_id: student.id, month, status: "opened", opened_at: now, created_by: userId }).select("id, status, created_at, sent_at, provider_message_id, provider_error").single();
  if (insertError || !reminder) return { ok: false, message: errorMessage(insertError, "Could not record the reminder attempt.") };

  revalidatePath(`/students/unpaid?month=${month}`);
  return { ok: true, reminder: toReminderRecord(reminder), url, reused: false };
}

export async function sendCloudReminder(studentId: string, monthInput = currentMonth()): Promise<ReminderActionResult> {
  if (!isWhatsAppCloudConfigured()) return { ok: false, message: "WhatsApp Cloud API is not configured. Use the manual WhatsApp option or add the production WhatsApp environment variables." };

  const context = await reminderContext(studentId, monthInput);
  if (!context.userId || !context.schoolId) return { ok: false, message: "Your staff session is no longer active." };
  if (!canManageRecords(context.role ?? "teacher")) return { ok: false, message: "Your role has view-only access to reminders." };
  if ("error" in context && context.error) return { ok: false, message: context.error };

  const { student, phone, outstanding, month, latest, supabase, schoolId, userId } = context;
  if (!student || !phone || !schoolId || !userId) return { ok: false, message: "Student reminder details are unavailable." };
  if (latest && Date.now() - new Date(latest.created_at).getTime() < REMINDER_COOLDOWN_MS && isProtectedReminder(latest.status as ReminderStatus)) return { ok: false, message: cooldownMessage(latest.created_at) };

  const now = new Date().toISOString();
  const result = await sendWhatsAppCloudMessage(phone, reminderMessage(student.name, outstanding, month));
  if (!result.ok) {
    await supabase.from("fee_reminders").insert({ school_id: schoolId, student_id: student.id, month, status: "failed", opened_at: now, failed_at: now, provider_error: result.message, created_by: userId });
    return { ok: false, message: result.message };
  }

  const { data: reminder, error: insertError } = await supabase.from("fee_reminders").insert({ school_id: schoolId, student_id: student.id, month, status: "sent", opened_at: now, sent_at: now, provider_message_id: result.messageId, created_by: userId }).select("id, status, created_at, sent_at, provider_message_id, provider_error").single();
  if (insertError || !reminder) return { ok: false, message: errorMessage(insertError, "Message sent, but the local reminder record could not be saved.") };

  revalidatePath(`/students/unpaid?month=${month}`);
  return { ok: true, reminder: toReminderRecord(reminder), url: "", reused: false };
}

export async function markReminderSent(reminderId: string): Promise<ReminderActionResult> {
  const { supabase, userId, schoolId, role } = await staffContext();
  if (!userId || !schoolId) return { ok: false, message: "Your staff session is no longer active." };
  if (!canManageRecords(role ?? "teacher")) return { ok: false, message: "Your role has view-only access to reminders." };

  const { data: reminder, error: reminderError } = await supabase.from("fee_reminders").select("id, status, created_at, sent_at, provider_message_id, provider_error").eq("id", reminderId).eq("school_id", schoolId).single();
  if (reminderError || !reminder) return { ok: false, message: errorMessage(reminderError, "Reminder record not found.") };
  if (isProtectedReminder(reminder.status as ReminderStatus)) return { ok: true, reminder: toReminderRecord(reminder), url: "", reused: true };

  const sentAt = new Date().toISOString();
  const { data: updated, error: updateError } = await supabase.from("fee_reminders").update({ status: "sent", sent_at: sentAt }).eq("id", reminderId).eq("school_id", schoolId).select("id, status, created_at, sent_at, provider_message_id, provider_error").single();
  if (updateError || !updated) return { ok: false, message: errorMessage(updateError, "Could not mark the reminder as sent.") };

  revalidatePath("/students/unpaid");
  return { ok: true, reminder: toReminderRecord(updated), url: "", reused: false };
}
