import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { currentMonth, feeSetupError, formatCurrency, formatMonth } from "@/lib/fees";
import { text } from "@/lib/text";

async function setFeeStatus(formData: FormData) {
  "use server";

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/");

  const { data: membership } = await supabase
    .from("staff_members")
    .select("school_id")
    .eq("user_id", auth.user.id)
    .single();

  if (!membership) redirect("/students?error=This%20staff%20account%20is%20not%20linked%20to%20a%20school.");

  const studentId = String(formData.get("studentId") ?? "");
  const amountPaid = Number(formData.get("amountPaid") ?? 0);
  const searchQuery = String(formData.get("searchQuery") ?? "").trim();
  const month = currentMonth();

  const { data: student } = await supabase
    .from("students")
    .select("monthly_fee")
    .eq("id", studentId)
    .eq("school_id", membership.school_id)
    .single();

  if (!student) redirect("/students?error=Student%20not%20found.");
  if (!Number.isFinite(amountPaid) || amountPaid < 0) {
    redirect("/students?error=Enter%20a%20valid%20payment%20amount.");
  }

  const monthlyFee = Number(student.monthly_fee);
  if (amountPaid > monthlyFee) {
    redirect("/students?error=Payment%20cannot%20be%20more%20than%20the%20monthly%20fee.");
  }

  const { error } = await supabase.from("fee_payments").upsert(
    {
      school_id: membership.school_id,
      student_id: studentId,
      month,
      amount_paid: amountPaid,
      paid: amountPaid >= monthlyFee,
      paid_at: amountPaid > 0 ? new Date().toISOString() : null,
    },
    { onConflict: "school_id,student_id,month" }
  );

  if (error) {
    if (feeSetupError(error.message)) {
      redirect("/students?error=Fee%20setup%20is%20missing.%20Run%20migration%20202612140002%20in%20this%20Supabase%20project.");
    }
    redirect("/students?error=Could%20not%20save%20the%20payment.%20Please%20try%20again.");
  }

  revalidatePath("/students");
  revalidatePath("/students/unpaid");
  revalidatePath("/dashboard");
  const querySuffix = searchQuery ? `&q=${encodeURIComponent(searchQuery)}` : "";
  redirect(`/students?success=Payment%20saved%20successfully.${querySuffix}`);
}

export default async function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; success?: string; q?: string }>;
}) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/");

  const month = currentMonth();
  const params = await searchParams;
  const query = params.q?.trim() ?? "";

  const [{ data: students }, { data: payments, error: paymentsError }] = await Promise.all([
    supabase
      .from("students")
      .select("id, name, class_name, parent_phone, monthly_fee")
      .order("name"),
    supabase
      .from("fee_payments")
      .select("student_id, paid, amount_paid")
      .eq("month", month),
  ]);

  const studentList = students ?? [];
  const paymentByStudent = new Map(
    payments?.map((payment) => [payment.student_id, payment]) ?? []
  );
  const totalFees = studentList.reduce((sum, student) => sum + Number(student.monthly_fee), 0);
  const totalPaid = studentList.reduce(
    (sum, student) => sum + Number(paymentByStudent.get(student.id)?.amount_paid ?? 0),
    0
  );
  const totalOutstanding = Math.max(totalFees - totalPaid, 0);
  const unpaidCount = studentList.filter((student) => !paymentByStudent.get(student.id)?.paid).length;
  const visibleStudents = query
    ? studentList.filter((student) => {
        const haystack = `${student.name} ${student.class_name} ${student.parent_phone}`.toLocaleLowerCase();
        return haystack.includes(query.toLocaleLowerCase());
      })
    : studentList;

  return (
    <main className="min-h-dvh bg-slate-100 px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <a href="/dashboard" className="inline-flex items-center rounded-lg text-sm font-semibold text-emerald-700 transition hover:-translate-x-0.5 hover:text-emerald-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-100">
              ← {text.dashboard}
            </a>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">{text.allStudents}</h1>
            <p className="mt-1 text-sm text-slate-600">Fee collection for {formatMonth(month)}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href="/students/unpaid"
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-amber-300 bg-white px-4 py-2.5 text-sm font-bold text-amber-700 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-amber-400 hover:bg-amber-50 hover:shadow-md active:translate-y-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-100"
            >
              Unpaid Students
            </a>
            <a
              href="/students/add"
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-[0_8px_20px_rgba(5,150,105,0.22)] transition duration-200 hover:-translate-y-0.5 hover:bg-emerald-700 hover:shadow-lg active:translate-y-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-200"
            >
              {text.addStudent}
            </a>
          </div>
        </header>

        {params.success && (
          <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
            {params.success}
          </p>
        )}
        {params.error && (
          <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {params.error}
          </p>
        )}
        {paymentsError && (
          <p role="alert" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            {feeSetupError(paymentsError.message)
              ? "Payment setup is unavailable. Run migration 202612140002 in this Supabase project."
              : "Could not load fee status. Please refresh and try again."}
          </p>
        )}

        {!!studentList.length && (
          <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <form action="/students" method="get" className="flex flex-col gap-3 sm:flex-row">
              <div className="relative min-w-0 flex-1">
                <label htmlFor="student-search" className="sr-only">Search students</label>
                <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">⌕</span>
                <input
                  id="student-search"
                  name="q"
                  type="search"
                  defaultValue={query}
                  placeholder="Search by name, class, or parent phone"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 py-3 pl-10 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                />
              </div>
              <button
                type="submit"
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-slate-900 px-5 py-3 text-sm font-bold text-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:bg-slate-800 hover:shadow-md active:translate-y-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-slate-200"
              >
                Search students
              </button>
              {query && (
                <a
                  href="/students"
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 px-5 py-3 text-sm font-bold text-slate-700 transition duration-200 hover:-translate-y-0.5 hover:bg-slate-50 hover:shadow-md active:translate-y-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-slate-200"
                >
                  Clear
                </a>
              )}
            </form>
            <p className="mt-3 text-xs text-slate-500">
              {query ? `Showing ${visibleStudents.length} of ${studentList.length} students for “${query}”.` : "Search updates the list without changing your fee records."}
            </p>
          </section>
        )}

        {!!studentList.length && !paymentsError && (
          <section aria-label="Fee summary" className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Students</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{studentList.length}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Collected</p>
              <p className="mt-1 text-2xl font-bold text-emerald-700">Rs {formatCurrency(totalPaid)}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Outstanding</p>
              <p className="mt-1 text-2xl font-bold text-amber-700">Rs {formatCurrency(totalOutstanding)}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Needs follow-up</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{unpaidCount}</p>
            </div>
          </section>
        )}

        {!studentList.length ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-slate-600 shadow-sm">
            {text.noStudents}
          </section>
        ) : !visibleStudents.length ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-slate-600 shadow-sm">
            No students match “{query}”. Try a different name, class, or phone number.
          </section>
        ) : (
          <div className="grid gap-4">
            {visibleStudents.map((student) => {
              const payment = paymentByStudent.get(student.id);
              const monthlyFee = Number(student.monthly_fee);
              const amountPaid = Number(payment?.amount_paid ?? 0);
              const outstanding = Math.max(monthlyFee - amountPaid, 0);
              const status = payment?.paid ? "Paid" : amountPaid > 0 ? "Partial" : "Unpaid";
              const statusClass = payment?.paid
                ? "bg-emerald-100 text-emerald-800"
                : amountPaid > 0
                  ? "bg-amber-100 text-amber-800"
                  : "bg-slate-200 text-slate-700";

              return (
                <article key={student.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-3">
                        <h2 className="text-lg font-bold text-slate-900">{student.name}</h2>
                        <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${statusClass}`}>{status}</span>
                      </div>
                      <div className="mt-2 grid gap-1 text-sm text-slate-600 sm:grid-cols-2">
                        <p>{text.className}: {student.class_name}</p>
                        <p>{text.parentPhone}: {student.parent_phone}</p>
                      </div>
                      <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm">
                        <p><span className="text-slate-500">Monthly fee</span> <strong className="text-slate-900">Rs {formatCurrency(monthlyFee)}</strong></p>
                        <p><span className="text-slate-500">Paid</span> <strong className="text-emerald-700">Rs {formatCurrency(amountPaid)}</strong></p>
                        <p><span className="text-slate-500">Due</span> <strong className="text-amber-700">Rs {formatCurrency(outstanding)}</strong></p>
                      </div>
                    </div>

                    <form action={setFeeStatus} className="w-full rounded-xl border border-slate-200 bg-slate-50 p-4 lg:max-w-sm">
                      <input type="hidden" name="studentId" value={student.id} />
                      <input type="hidden" name="searchQuery" value={query} />
                      <label htmlFor={`amount-${student.id}`} className="text-sm font-semibold text-slate-800">
                        Payment received in {formatMonth(month)}
                      </label>
                      <p className="mt-1 text-xs text-slate-500">Enter the amount received. Partial payments are supported.</p>
                      <div className="mt-3 flex flex-col gap-2 sm:flex-row lg:flex-col xl:flex-row">
                        <input
                          id={`amount-${student.id}`}
                          type="number"
                          name="amountPaid"
                          min="0"
                          max={monthlyFee}
                          step="0.01"
                          inputMode="decimal"
                          defaultValue={amountPaid}
                          required
                          aria-label={`Payment amount for ${student.name}`}
                          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-3 text-slate-900 outline-none transition focus:border-emerald-600 focus:ring-4 focus:ring-emerald-100"
                        />
                        <button
                          type="submit"
                          className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-[0_8px_20px_rgba(5,150,105,0.18)] transition duration-200 hover:-translate-y-0.5 hover:bg-emerald-700 hover:shadow-lg active:translate-y-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-100"
                        >
                          Save payment
                        </button>
                      </div>
                      <p className="mt-2 text-xs text-slate-500">Current record: {status.toLowerCase()} · Rs {formatCurrency(amountPaid)} saved</p>
                    </form>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
