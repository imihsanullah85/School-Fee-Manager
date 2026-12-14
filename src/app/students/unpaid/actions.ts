"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { currentMonth, feeReminderSetupError, formatCurrency, formatMonth } from "@/lib/fees";
import { whatsappPhone } from "@/lib/phone";

const REMINDER_COOLDOWN_DAYS = 7;
const REMINDER_COOLDOWN_MS = REMINDER_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;

export type ReminderRecord = {
  id: string;
  status: "opened" | "sent";
  createdAt: string;
  sentAt: string | null;
};

export type ReminderActionResult =
  | { ok: true; reminder: ReminderRecord; url: string; reused: boolean }
  | { ok: false; message: string };

function errorMessage(error: { message?: string } | null, fallback: string) {
  if (error && feeReminderSetupError(error.message)) {
    return "Reminder tracking is not set up. Run migration 202612140003 in this Supabase project.";
  }
  return fallback;
}

async function staffContext() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { supabase, userId: null, schoolId: null };

  const { data: membership } = await supabase
    .from("staff_members")
    .select("school_id")
    .eq("user_id", auth.user.id)
    .single();

  return { supabase, userId: auth.user.id, schoolId: membership?.school_id ?? null };
}

export async function openReminder(studentId: string): Promise<ReminderActionResult> {
  const { supabase, userId, schoolId } = await staffContext();
  if (!userId || !schoolId) return { ok: false, message: "Your staff session is no longer active." };

  const month = currentMonth();
  const [{ data: student, error: studentError }, { data: payment, error: paymentError }] = await Promise.all([
    supabase
      .from("students")
      .select("id, name, parent_phone, monthly_fee")
      .eq("id", studentId)
      .eq("school_id", schoolId)
      .single(),
    supabase
      .from("fee_payments")
      .select("amount_paid")
      .eq("student_id", studentId)
      .eq("month", month)
      .maybeSingle(),
  ]);

  if (studentError || !student) return { ok: false, message: "Student not found." };
  if (paymentError) return { ok: false, message: "Could not calculate the outstanding balance." };

  const monthlyFee = Number(student.monthly_fee);
  const amountPaid = Number(payment?.amount_paid ?? 0);
  const outstanding = Math.max(monthlyFee - amountPaid, 0);
  const phone = whatsappPhone(student.parent_phone);
  if (!phone || phone.length < 10) return { ok: false, message: "This student has no valid WhatsApp number." };

  const message = [
    `Assalam-o-Alaikum. This is a reminder that ${student.name}'s school fee has an outstanding balance of Rs ${formatCurrency(outstanding)} for ${formatMonth(month)}.`,
    "Please arrange payment at your earliest convenience. Thank you.",
  ].join(" ");
  const url = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;

  const { data: latest, error: latestError } = await supabase
    .from("fee_reminders")
    .select("id, status, created_at, sent_at")
    .eq("student_id", studentId)
    .eq("month", month)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (latestError) return { ok: false, message: errorMessage(latestError, "Could not check reminder history.") };

  if (latest) {
    const withinCooldown = Date.now() - new Date(latest.created_at).getTime() < REMINDER_COOLDOWN_MS;
    if (withinCooldown && latest.status === "sent") {
      return {
        ok: false,
        message: `A reminder was already marked sent recently. Try again after ${new Intl.DateTimeFormat("en-PK", {
          dateStyle: "medium",
          timeZone: "Asia/Karachi",
        }).format(new Date(new Date(latest.created_at).getTime() + REMINDER_COOLDOWN_MS))}.`,
      };
    }
    if (withinCooldown && latest.status === "opened") {
      return {
        ok: true,
        reminder: {
          id: latest.id,
          status: "opened",
          createdAt: latest.created_at,
          sentAt: latest.sent_at,
        },
        url,
        reused: true,
      };
    }
  }

  const now = new Date().toISOString();
  const { data: reminder, error: insertError } = await supabase
    .from("fee_reminders")
    .insert({
      school_id: schoolId,
      student_id: studentId,
      month,
      status: "opened",
      opened_at: now,
      created_by: userId,
    })
    .select("id, status, created_at, sent_at")
    .single();

  if (insertError || !reminder) {
    return { ok: false, message: errorMessage(insertError, "Could not record the reminder attempt.") };
  }

  revalidatePath("/students/unpaid");
  return {
    ok: true,
    reminder: {
      id: reminder.id,
      status: "opened",
      createdAt: reminder.created_at,
      sentAt: reminder.sent_at,
    },
    url,
    reused: false,
  };
}

export async function markReminderSent(reminderId: string): Promise<ReminderActionResult | { ok: false; message: string }> {
  const { supabase, userId, schoolId } = await staffContext();
  if (!userId || !schoolId) return { ok: false, message: "Your staff session is no longer active." };

  const { data: reminder, error: reminderError } = await supabase
    .from("fee_reminders")
    .select("id, status, created_at, sent_at")
    .eq("id", reminderId)
    .eq("school_id", schoolId)
    .single();

  if (reminderError || !reminder) {
    return { ok: false, message: errorMessage(reminderError, "Reminder record not found.") };
  }

  if (reminder.status === "sent") {
    return {
      ok: true,
      reminder: {
        id: reminder.id,
        status: "sent",
        createdAt: reminder.created_at,
        sentAt: reminder.sent_at ?? reminder.created_at,
      },
      url: "",
      reused: true,
    };
  }

  const sentAt = new Date().toISOString();
  const { data: updated, error: updateError } = await supabase
    .from("fee_reminders")
    .update({ status: "sent", sent_at: sentAt })
    .eq("id", reminderId)
    .eq("school_id", schoolId)
    .select("id, status, created_at, sent_at")
    .single();

  if (updateError || !updated) {
    return { ok: false, message: errorMessage(updateError, "Could not mark the reminder as sent.") };
  }

  revalidatePath("/students/unpaid");
  return {
    ok: true,
    reminder: {
      id: updated.id,
      status: "sent",
      createdAt: updated.created_at,
      sentAt: updated.sent_at,
    },
    url: "",
    reused: false,
  };
}
