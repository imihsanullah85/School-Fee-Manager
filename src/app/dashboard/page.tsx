import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { text } from "@/lib/text";

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();

  if (!data.user) {
    redirect("/");
  }

  return (
    <main className="min-h-dvh bg-slate-100 px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <header className="mb-6 flex items-center justify-between rounded-2xl bg-white p-5 shadow-sm">
          <div>
            <p className="text-sm text-slate-500">{text.welcome}</p>
            <h1 className="text-xl font-bold text-slate-900">{data.user.email}</h1>
          </div>
          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="inline-flex min-h-10 items-center justify-center rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-slate-400 hover:bg-slate-50 hover:shadow-md active:translate-y-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-slate-200"
            >
              {text.signOut}
            </button>
          </form>
        </header>

        <section className="rounded-2xl bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">{text.dashboard}</h2>
          <p className="mt-2 text-sm text-slate-600">
            Manage your students and their monthly fee status.
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <a
              href="/students/add"
              className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-emerald-600 px-5 py-3 font-bold text-white shadow-[0_10px_24px_rgba(5,150,105,0.22)] transition duration-200 hover:-translate-y-0.5 hover:bg-emerald-700 hover:shadow-lg active:translate-y-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-200 sm:w-auto"
            >
              {text.addStudent}
            </a>
            <a
              href="/students"
              className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-emerald-300 bg-white px-5 py-3 font-bold text-emerald-700 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-emerald-500 hover:bg-emerald-50 hover:shadow-md active:translate-y-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-100 sm:w-auto"
            >
              {text.allStudents}
            </a>
            <a
              href="/students/unpaid"
              className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-amber-300 bg-white px-5 py-3 font-bold text-amber-700 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-amber-400 hover:bg-amber-50 hover:shadow-md active:translate-y-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-100 sm:w-auto"
            >
              Unpaid Students
            </a>
          </div>
        </section>
      </div>
    </main>
  );
}
