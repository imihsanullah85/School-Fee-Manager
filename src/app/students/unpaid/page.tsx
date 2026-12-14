import Link from "next/link";
import { requireStaff, canManageRecords } from "@/lib/auth";
import { feeReminderSetupError, feeSetupError, formatMonth, monthOptions, requestedMonth } from "@/lib/fees";
import { isWhatsAppCloudConfigured } from "@/lib/whatsapp-cloud";
import ReminderQueue, { type ReminderStudent } from "./reminder-queue";
import type { ReminderRecord } from "./actions";
import type { ReminderStatus } from "@/lib/reminders";

type Student = { id: string; name: string; class_name: string; parent_phone: string; monthly_fee: number | string };
type Payment = { student_id: string; paid: boolean; amount_paid: number | string };
type ReminderRow = { id: string; student_id: string; status: ReminderStatus; created_at: string; sent_at: string | null; provider_message_id: string | null; provider_error: string | null };

export default async function UnpaidStudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const { supabase, role } = await requireStaff();
  const params = await searchParams;
  const month = requestedMonth(params.month);
  const canManage = canManageRecords(role);
  const [studentsResponse, paymentsResponse, remindersResponse] = await Promise.all([
    supabase.from("students").select("id, name, class_name, parent_phone, monthly_fee").order("name"),
    supabase.from("fee_payments").select("student_id, paid, amount_paid").eq("month", month),
    supabase.from("fee_reminders").select("id, student_id, status, created_at, sent_at, provider_message_id, provider_error").eq("month", month).order("created_at", { ascending: false }),
  ]);

  const studentsError = studentsResponse.error;
  const paymentsError = paymentsResponse.error;
  const remindersError = remindersResponse.error;
  const loadError = studentsError
    ? "Could not load students. Please try again."
    : paymentsError
      ? feeSetupError(paymentsError.message) ? "Payment setup is missing. Run migration 202612140002 in this Supabase project." : "Could not load fee status. Please try again."
      : remindersError
        ? feeReminderSetupError(remindersError.message) ? "Reminder tracking is missing. Run migration 202612140004 in this Supabase project." : "Could not load reminder history. Please try again."
        : null;

  const paymentByStudent = new Map((paymentsResponse.data as Payment[] | null)?.map((payment) => [payment.student_id, payment]) ?? []);
  const latestReminderByStudent = new Map<string, ReminderRecord>();
  for (const reminder of (remindersResponse.data as ReminderRow[] | null) ?? []) {
    if (!latestReminderByStudent.has(reminder.student_id)) {
      latestReminderByStudent.set(reminder.student_id, {
        id: reminder.id,
        status: reminder.status,
        createdAt: reminder.created_at,
        sentAt: reminder.sent_at,
        providerMessageId: reminder.provider_message_id,
        providerError: reminder.provider_error,
      });
    }
  }

  const unpaidStudents: ReminderStudent[] = ((studentsResponse.data as Student[] | null) ?? []).flatMap((student) => {
    const monthlyFee = Number(student.monthly_fee);
    const payment = paymentByStudent.get(student.id);
    const amountPaid = Number(payment?.amount_paid ?? 0);
    const isPaid = Boolean(payment?.paid) || amountPaid >= monthlyFee;
    if (isPaid || monthlyFee <= 0) return [];
    return [{ id: student.id, name: student.name, className: student.class_name, parentPhone: student.parent_phone, monthlyFee, amountPaid, outstanding: Math.max(monthlyFee - amountPaid, 0), reminder: latestReminderByStudent.get(student.id) ?? null }];
  });

  return (
    <main className="min-h-dvh bg-slate-100 px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <Link href="/dashboard" className="inline-flex items-center rounded-lg text-sm font-semibold text-emerald-700 transition hover:-translate-x-0.5 hover:text-emerald-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-100">← Staff Dashboard</Link>
            <div className="mt-2 flex flex-wrap items-center gap-3"><h1 className="text-3xl font-bold tracking-tight text-slate-900">Unpaid Students</h1><span className="rounded-full bg-slate-200 px-3 py-1 text-xs font-bold text-slate-700">{role} access</span></div>
            <p className="mt-1 text-sm text-slate-600">{formatMonth(month)} · {unpaidStudents.length} student{unpaidStudents.length === 1 ? "" : "s"} need follow-up</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/students?month=${month}`} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 shadow-sm transition hover:-translate-y-0.5 hover:bg-slate-50 hover:shadow-md">All Students</Link>
            <Link href={`/reports?month=${month}`} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 shadow-sm transition hover:-translate-y-0.5 hover:bg-slate-50 hover:shadow-md">Reports</Link>
            {canManage && <Link href="/students/add" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-[0_8px_20px_rgba(5,150,105,0.2)] transition hover:-translate-y-0.5 hover:bg-emerald-700 hover:shadow-lg">Add Student</Link>}
          </div>
        </header>

        <form action="/students/unpaid" method="get" className="mb-5 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1 sm:max-w-xs"><label htmlFor="unpaid-month" className="mb-2 block text-sm font-semibold text-slate-700">Fee month</label><select id="unpaid-month" name="month" defaultValue={month} className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-3 text-sm font-semibold text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100">{monthOptions(18).map((option) => <option key={option} value={option}>{formatMonth(option)}</option>)}</select></div>
          <button type="submit" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-slate-900 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-slate-800 hover:shadow-md">View month</button>
        </form>

        {loadError ? <section role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-900 shadow-sm">{loadError}</section> : !unpaidStudents.length ? <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-8 text-center text-emerald-800 shadow-sm">All students are paid for {formatMonth(month)}.</section> : <ReminderQueue students={unpaidStudents} month={month} canManage={canManage} cloudEnabled={isWhatsAppCloudConfigured()} />}
      </div>
    </main>
  );
}
