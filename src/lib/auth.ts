import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type StaffRole = "admin" | "accountant" | "teacher";

export type StaffContext = {
  supabase: Awaited<ReturnType<typeof createClient>>;
  userId: string;
  email: string;
  schoolId: string;
  role: StaffRole;
};

export function normalizeRole(value: string | null | undefined): StaffRole {
  if (value === "admin" || value === "accountant") return value;
  return "teacher";
}

export function canManageRecords(role: StaffRole) {
  return role === "admin" || role === "accountant";
}

export function roleLabel(role: StaffRole) {
  return role.charAt(0).toUpperCase() + role.slice(1);
}

export async function requireStaff(): Promise<StaffContext> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();

  if (!auth.user) redirect("/");

  const { data: membership } = await supabase
    .from("staff_members")
    .select("school_id, role")
    .eq("user_id", auth.user.id)
    .single();

  if (!membership) {
    redirect("/dashboard?error=This%20staff%20account%20is%20not%20linked%20to%20a%20school.");
  }

  return {
    supabase,
    userId: auth.user.id,
    email: auth.user.email ?? "Staff user",
    schoolId: membership.school_id,
    role: normalizeRole(membership.role),
  };
}

export async function requireManager() {
  const context = await requireStaff();
  if (!canManageRecords(context.role)) {
    redirect("/dashboard?error=Your%20role%20has%20view-only%20access%20to%20this%20action.");
  }
  return context;
}
