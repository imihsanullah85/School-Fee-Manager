import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { text } from "@/lib/text";
import { normalizePhone } from "@/lib/phone";

async function addStudent(formData: FormData) {
  "use server";

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();

  if (!auth.user) redirect("/");

  const { data: membership } = await supabase
    .from("staff_members")
    .select("school_id")
    .eq("user_id", auth.user.id)
    .single();

  if (!membership) throw new Error("This staff account is not linked to a school.");

  const name = String(formData.get("name") ?? "").trim();
  const className = String(formData.get("className") ?? "").trim();
  const parentPhone = normalizePhone(String(formData.get("parentPhone") ?? "").trim());
  const monthlyFee = Number(formData.get("monthlyFee"));

  if (!name || !className || !parentPhone || !Number.isFinite(monthlyFee) || monthlyFee < 0) {
    redirect("/students/add?error=Please%20fill%20in%20every%20field%20correctly.");
  }

  const { data: existingStudents } = await supabase
    .from("students")
    .select("name, class_name, parent_phone")
    .eq("school_id", membership.school_id);

  const duplicate = existingStudents?.find((student) =>
    student.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase()
    && student.class_name.trim().toLocaleLowerCase() === className.toLocaleLowerCase()
    && normalizePhone(student.parent_phone) === parentPhone
  );

  if (duplicate) {
    redirect("/students/add?error=This%20student%20already%20exists%20in%20this%20class%20with%20the%20same%20parent%20phone%20number.");
  }

  const { error } = await supabase.from("students").insert({
    school_id: membership.school_id,
    name,
    class_name: className,
    parent_phone: parentPhone,
    monthly_fee: monthlyFee,
  });

  if (error) redirect("/students/add?error=Could%20not%20save%20the%20student.%20Please%20try%20again.");

  revalidatePath("/dashboard");
  revalidatePath("/students");
  redirect("/students/add?success=Student%20added%20successfully.");
}

export default async function AddStudentPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; success?: string }>;
}) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/");

  const params = await searchParams;

  return (
    <main className="min-h-dvh bg-slate-100 px-4 py-8 sm:px-6">
      <section className="mx-auto w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <a href="/dashboard" className="inline-flex items-center rounded-lg text-sm font-semibold text-emerald-700 transition hover:-translate-x-0.5 hover:text-emerald-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-100">
          ← {text.dashboard}
        </a>
        <h1 className="mt-4 text-2xl font-bold text-slate-900">{text.addStudent}</h1>

        {params.error && (
          <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {params.error}
          </p>
        )}
        {params.success && (
          <p role="status" className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {params.success}
          </p>
        )}

        <form action={addStudent} className="mt-6 space-y-5">
          <div>
            <label htmlFor="name" className="mb-2 block text-sm font-semibold text-slate-700">
              {text.studentName}
            </label>
            <input id="name" name="name" required className="w-full rounded-lg border border-slate-300 px-3 py-3 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100" />
          </div>

          <div>
            <label htmlFor="className" className="mb-2 block text-sm font-semibold text-slate-700">
              {text.className}
            </label>
            <input id="className" name="className" required className="w-full rounded-lg border border-slate-300 px-3 py-3 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100" />
          </div>

          <div>
            <label htmlFor="parentPhone" className="mb-2 block text-sm font-semibold text-slate-700">
              {text.parentPhone}
            </label>
            <input id="parentPhone" name="parentPhone" type="tel" required placeholder="03xxxxxxxxx" className="w-full rounded-lg border border-slate-300 px-3 py-3 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100" />
          </div>

          <div>
            <label htmlFor="monthlyFee" className="mb-2 block text-sm font-semibold text-slate-700">
              {text.monthlyFee}
            </label>
            <input id="monthlyFee" name="monthlyFee" type="number" min="0" step="0.01" required className="w-full rounded-lg border border-slate-300 px-3 py-3 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100" />
          </div>

          <button type="submit" className="w-full rounded-xl bg-emerald-600 px-4 py-3 font-bold text-white shadow-[0_10px_24px_rgba(5,150,105,0.2)] transition duration-200 hover:-translate-y-0.5 hover:bg-emerald-700 hover:shadow-lg active:translate-y-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-100">
            {text.saveStudent}
          </button>
        </form>
      </section>
    </main>
  );
}
