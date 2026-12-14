import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { currentMonth, feeReminderSetupError, feeSetupError, formatMonth } from "@/lib/fees";
import ReminderQueue, { type ReminderStudent } from "./reminder-queue";
import type { ReminderRecord } from "./actions";

type Student = {
  id: string;
  name: string;
  class_name: string;
  parent_phone: string;
  monthly_fee: number | string;
};

type Payment = {
  student_id: string;
  paid: boolean;
  amount_paid: number | string;
};

type ReminderRow = {
  id: string;
  student_id: string;
  status: "opened" | "sent";
  created_at: string;
  sent_at: string | null;
};

export default async function UnpaidStudentsPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/");

  const month = currentMonth();
  const [studentsResponse, paymentsResponse, remindersResponse] = await Promise.all([
    supabase
      .from("students")
      .select("id, name, class_name, parent_phone, monthly_fee")
      .order("name"),
    supabase
      .from("fee_payments")
      .select("student_id, paid, amount_paid")
      .eq("month", month),
    supabase
      .from("fee_reminders")
      .select("id, student_id, status, created_at, sent_at")
      .eq("month", month)
      .order("created_at", { ascending: false }),
  ]);

  const studentsError = studentsResponse.error;
  const paymentsError = paymentsResponse.error;
  const remindersError = remindersResponse.error;
  const loadError = studentsError
    ? "Could not load students. Please try again."
    : paymentsError
      ? feeSetupError(paymentsError.message)
        ? "Payment setup is missing. Run migration 202612140002 in this Supabase project."
        : "Could not load fee status. Please try again."
      : remindersError
        ? feeReminderSetupError(remindersError.message)
          ? "Reminder tracking is missing. Run migration 202612140003 in this Supabase project."
          : "Could not load reminder history. Please try again."
        : null;

  const paymentByStudent = new Map(
    (paymentsResponse.data as Payment[] | null)?.map((payment) => [payment.student_id, payment]) ?? [],
  );
  const latestReminderByStudent = new Map<string, ReminderRecord>();
  for (const reminder of (remindersResponse.data as ReminderRow[] | null) ?? []) {
    if (!latestReminderByStudent.has(reminder.student_id)) {
      latestReminderByStudent.set(reminder.student_id, {
        id: reminder.id,
        status: reminder.status,
        createdAt: reminder.created_at,
        sentAt: reminder.sent_at,
      });
    }
  }

  const unpaidStudents: ReminderStudent[] = ((studentsResponse.data as Student[] | null) ?? []).flatMap((student) => {
    const monthlyFee = Number(student.monthly_fee);
    const payment = paymentByStudent.get(student.id);
    const amountPaid = Number(payment?.amount_paid ?? 0);
    const isPaid = Boolean(payment?.paid) || amountPaid >= monthlyFee;

    if (isPaid || monthlyFee <= 0) return [];

    return [{
      id: student.id,
      name: student.name,
      className: student.class_name,
      parentPhone: student.parent_phone,
      monthlyFee,
      amountPaid,
      outstanding: Math.max(monthlyFee - amountPaid, 0),
      reminder: latestReminderByStudent.get(student.id) ?? null,
    }];
  });

  return (
    <main className="min-h-dvh bg-slate-100 px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <Link href="/dashboard" className="text-sm font-semibold text-emerald-700 hover:text-emerald-800">
              ← Staff Dashboard
            </Link>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">Unpaid Students</h1>
            <p className="mt-1 text-sm text-slate-600">{formatMonth(month)} · {unpaidStudents.length} student{unpaidStudents.length === 1 ? "" : "s"} need follow-up</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/students"
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              All Students
            </Link>
            <Link
              href="/students/add"
              className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
            >
              Add Student
            </Link>
          </div>
        </header>

        {loadError ? (
          <section role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-900 shadow-sm">
            {loadError}
          </section>
        ) : !unpaidStudents.length ? (
          <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-8 text-center text-emerald-800 shadow-sm">
            All students are paid for {formatMonth(month)}.
          </section>
        ) : (
          <ReminderQueue students={unpaidStudents} />
        )}
      </div>
    </main>
  );
}
