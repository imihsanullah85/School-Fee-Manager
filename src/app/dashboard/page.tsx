import { canManageRecords, requireStaff, roleLabel } from "@/lib/auth";
import { currentMonth, formatCurrency, formatMonth } from "@/lib/fees";
import { text } from "@/lib/text";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { supabase, email, role, schoolId } = await requireStaff();
  const params = await searchParams;
  const canManage = canManageRecords(role);
  const month = currentMonth();
  const [{ data: school }, { data: students }, { data: payments }] = await Promise.all([
    supabase.from("schools").select("name").eq("id", schoolId).single(),
    supabase.from("students").select("id, monthly_fee").order("created_at", { ascending: false }),
    supabase.from("fee_payments").select("student_id, paid, amount_paid").eq("month", month),
  ]);
  const studentList = students ?? [];
  const paymentByStudent = new Map(payments?.map((payment) => [payment.student_id, payment]) ?? []);
  const expected = studentList.reduce((sum, student) => sum + Number(student.monthly_fee), 0);
  const collected = studentList.reduce((sum, student) => sum + Number(paymentByStudent.get(student.id)?.amount_paid ?? 0), 0);
  const paidCount = studentList.filter((student) => paymentByStudent.get(student.id)?.paid).length;
  const followUpCount = studentList.length - paidCount;

  return (
    <main className="min-h-dvh bg-slate-100 px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-slate-950 p-6 text-white shadow-xl shadow-slate-900/10 sm:p-8">
          <div><p className="text-sm font-semibold text-emerald-300">{school?.name ?? "Private school operations"}</p><h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">{text.dashboard}</h1><p className="mt-2 text-sm text-slate-300">{email} · {roleLabel(role)} account</p></div>
          <form action="/auth/signout" method="post"><button type="submit" className="inline-flex min-h-10 items-center justify-center rounded-xl border border-white/20 px-4 py-2 text-sm font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:border-white/40 hover:bg-white/10 hover:shadow-md active:translate-y-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300">{text.signOut}</button></form>
        </header>

        {params.error && <p role="alert" className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{params.error}</p>}

        <section className="mb-5 flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-end sm:justify-between sm:p-6"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">Monthly command center</p><h2 className="mt-2 text-xl font-bold text-slate-900">{formatMonth(month)} collection</h2><p className="mt-1 text-sm text-slate-600">See what is collected, what is outstanding, and which families need follow-up.</p></div><div className="flex flex-wrap gap-2"><a href={`/reports?month=${month}`} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-slate-800 hover:shadow-md">Open reports</a><a href={`/students/unpaid?month=${month}`} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-amber-300 bg-white px-4 py-2.5 text-sm font-bold text-amber-700 shadow-sm transition hover:-translate-y-0.5 hover:bg-amber-50 hover:shadow-md">Follow up unpaid</a></div></section>

        <section aria-label="Dashboard summary" className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Students</p><p className="mt-2 text-3xl font-bold text-slate-900">{studentList.length}</p></div><div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Expected</p><p className="mt-2 text-3xl font-bold text-slate-900">Rs {formatCurrency(expected)}</p></div><div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Collected</p><p className="mt-2 text-3xl font-bold text-emerald-700">Rs {formatCurrency(collected)}</p></div><div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Follow-up</p><p className="mt-2 text-3xl font-bold text-amber-700">{followUpCount}</p><p className="mt-1 text-xs text-slate-500">{paidCount} fully paid</p></div></section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><h2 className="text-lg font-bold text-slate-900">Workspace</h2><p className="mt-1 text-sm text-slate-600">Use the controls below to run the school’s monthly collection process.</p><div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><a href="/students" className="rounded-2xl border border-slate-200 bg-slate-50 p-5 transition hover:-translate-y-0.5 hover:border-emerald-300 hover:bg-emerald-50 hover:shadow-md"><p className="font-bold text-slate-900">All students</p><p className="mt-1 text-sm text-slate-600">Search, review status, and record payments.</p></a><a href="/reports" className="rounded-2xl border border-slate-200 bg-slate-50 p-5 transition hover:-translate-y-0.5 hover:border-emerald-300 hover:bg-emerald-50 hover:shadow-md"><p className="font-bold text-slate-900">Reports & exports</p><p className="mt-1 text-sm text-slate-600">Print management reports or export CSV.</p></a>{canManage ? <a href="/students/add" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 transition hover:-translate-y-0.5 hover:border-emerald-400 hover:bg-emerald-100 hover:shadow-md"><p className="font-bold text-emerald-900">Add a student</p><p className="mt-1 text-sm text-emerald-800">Register a learner with duplicate protection.</p></a> : <div className="rounded-2xl border border-blue-200 bg-blue-50 p-5"><p className="font-bold text-blue-900">View-only role</p><p className="mt-1 text-sm text-blue-800">Teachers can monitor collection without changing records.</p></div>}</div></section>
      </div>
    </main>
  );
}
