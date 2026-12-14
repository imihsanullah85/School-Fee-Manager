import Link from "next/link";
import { requireStaff, roleLabel } from "@/lib/auth";
import { feeSetupError, formatCurrency, formatMonth, monthOptions, requestedMonth } from "@/lib/fees";
import PrintButton from "@/components/print-button";

type Student = { id: string; name: string; class_name: string; parent_phone: string; monthly_fee: number | string };
type Payment = { student_id: string; paid: boolean; amount_paid: number | string };

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const { supabase, role } = await requireStaff();
  const params = await searchParams;
  const month = requestedMonth(params.month);
  const [{ data: students }, { data: payments, error: paymentsError }] = await Promise.all([
    supabase.from("students").select("id, name, class_name, parent_phone, monthly_fee").order("class_name").order("name"),
    supabase.from("fee_payments").select("student_id, paid, amount_paid").eq("month", month),
  ]);

  const studentList = (students as Student[] | null) ?? [];
  const paymentByStudent = new Map((payments as Payment[] | null)?.map((payment) => [payment.student_id, payment]) ?? []);
  const totalFees = studentList.reduce((sum, student) => sum + Number(student.monthly_fee), 0);
  const totalPaid = studentList.reduce((sum, student) => sum + Number(paymentByStudent.get(student.id)?.amount_paid ?? 0), 0);
  const totalOutstanding = Math.max(totalFees - totalPaid, 0);
  const paidCount = studentList.filter((student) => paymentByStudent.get(student.id)?.paid).length;
  const partialCount = studentList.filter((student) => {
    const amount = Number(paymentByStudent.get(student.id)?.amount_paid ?? 0);
    return amount > 0 && !paymentByStudent.get(student.id)?.paid;
  }).length;
  const unpaidCount = Math.max(studentList.length - paidCount - partialCount, 0);

  const classMap = new Map<string, { students: number; fees: number; collected: number; paid: number }>();
  for (const student of studentList) {
    const current = classMap.get(student.class_name) ?? { students: 0, fees: 0, collected: 0, paid: 0 };
    const payment = paymentByStudent.get(student.id);
    current.students += 1;
    current.fees += Number(student.monthly_fee);
    current.collected += Number(payment?.amount_paid ?? 0);
    if (payment?.paid) current.paid += 1;
    classMap.set(student.class_name, current);
  }

  return (
    <main className="min-h-dvh bg-slate-100 px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <header className="mb-7 flex flex-wrap items-end justify-between gap-4 print:mb-4">
          <div>
            <Link href="/dashboard" className="inline-flex items-center rounded-lg text-sm font-semibold text-emerald-700 transition hover:-translate-x-0.5 hover:text-emerald-800 print:hidden">← Staff Dashboard</Link>
            <div className="mt-2 flex flex-wrap items-center gap-3"><h1 className="text-3xl font-bold tracking-tight text-slate-900">Collection Reports</h1><span className="rounded-full bg-slate-200 px-3 py-1 text-xs font-bold text-slate-700 print:hidden">{roleLabel(role)}</span></div>
            <p className="mt-1 text-sm text-slate-600">Management overview for {formatMonth(month)}</p>
          </div>
          <div className="flex flex-wrap gap-2 print:hidden"><a href={`/reports/export?month=${month}`} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 shadow-sm transition hover:-translate-y-0.5 hover:bg-slate-50 hover:shadow-md">Export CSV</a><PrintButton label="Print report" /></div>
        </header>

        <form action="/reports" method="get" className="mb-5 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-end print:hidden">
          <div className="min-w-0 flex-1 sm:max-w-xs"><label htmlFor="report-month" className="mb-2 block text-sm font-semibold text-slate-700">Report month</label><select id="report-month" name="month" defaultValue={month} className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-3 text-sm font-semibold text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100">{monthOptions(18).map((option) => <option key={option} value={option}>{formatMonth(option)}</option>)}</select></div>
          <button type="submit" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-slate-900 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-slate-800 hover:shadow-md">View month</button>
        </form>

        {paymentsError && <p role="alert" className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{feeSetupError(paymentsError.message) ? "Payment setup is missing. Run migration 202612140002 in this Supabase project." : "Could not load payment records."}</p>}

        <section aria-label="Report summary" className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Students</p><p className="mt-1 text-2xl font-bold text-slate-900">{studentList.length}</p></div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Collected</p><p className="mt-1 text-2xl font-bold text-emerald-700">Rs {formatCurrency(totalPaid)}</p></div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Outstanding</p><p className="mt-1 text-2xl font-bold text-amber-700">Rs {formatCurrency(totalOutstanding)}</p></div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Paid</p><p className="mt-1 text-2xl font-bold text-slate-900">{paidCount}</p></div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Follow-up</p><p className="mt-1 text-2xl font-bold text-red-700">{partialCount + unpaidCount}</p><p className="mt-1 text-xs text-slate-500">{partialCount} partial · {unpaidCount} unpaid</p></div>
        </section>

        <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="text-lg font-bold text-slate-900">Collection by class</h2><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-3 py-3">Class</th><th className="px-3 py-3">Students</th><th className="px-3 py-3">Expected</th><th className="px-3 py-3">Collected</th><th className="px-3 py-3">Outstanding</th><th className="px-3 py-3">Paid</th></tr></thead><tbody>{Array.from(classMap.entries()).map(([className, summary]) => <tr key={className} className="border-b border-slate-100 last:border-0"><td className="px-3 py-3 font-bold text-slate-900">{className}</td><td className="px-3 py-3 text-slate-600">{summary.students}</td><td className="px-3 py-3 text-slate-600">Rs {formatCurrency(summary.fees)}</td><td className="px-3 py-3 font-semibold text-emerald-700">Rs {formatCurrency(summary.collected)}</td><td className="px-3 py-3 font-semibold text-amber-700">Rs {formatCurrency(Math.max(summary.fees - summary.collected, 0))}</td><td className="px-3 py-3 text-slate-600">{summary.paid}/{summary.students}</td></tr>)}</tbody></table></div></section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="text-lg font-bold text-slate-900">Student collection detail</h2><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-3 py-3">Student</th><th className="px-3 py-3">Class</th><th className="px-3 py-3">Expected</th><th className="px-3 py-3">Paid</th><th className="px-3 py-3">Due</th><th className="px-3 py-3">Status</th></tr></thead><tbody>{studentList.map((student) => { const payment = paymentByStudent.get(student.id); const fee = Number(student.monthly_fee); const paid = Number(payment?.amount_paid ?? 0); const status = payment?.paid ? "Paid" : paid > 0 ? "Partial" : "Unpaid"; return <tr key={student.id} className="border-b border-slate-100 last:border-0"><td className="px-3 py-3 font-bold text-slate-900">{student.name}</td><td className="px-3 py-3 text-slate-600">{student.class_name}</td><td className="px-3 py-3 text-slate-600">Rs {formatCurrency(fee)}</td><td className="px-3 py-3 text-emerald-700">Rs {formatCurrency(paid)}</td><td className="px-3 py-3 text-amber-700">Rs {formatCurrency(Math.max(fee - paid, 0))}</td><td className="px-3 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${status === "Paid" ? "bg-emerald-100 text-emerald-800" : status === "Partial" ? "bg-amber-100 text-amber-800" : "bg-slate-200 text-slate-700"}`}>{status}</span></td></tr>; })}</tbody></table></div></section>
      </div>
    </main>
  );
}
