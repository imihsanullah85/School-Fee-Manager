import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { formatMonth, requestedMonth } from "@/lib/fees";

function csvCell(value: string | number) {
  return `"${String(value).replaceAll('"', '""')}"`;
}

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return new Response("Unauthorized", { status: 401 });

  const month = requestedMonth(request.nextUrl.searchParams.get("month"));
  const [{ data: students }, { data: payments }] = await Promise.all([
    supabase.from("students").select("id, name, class_name, parent_phone, monthly_fee").order("class_name").order("name"),
    supabase.from("fee_payments").select("student_id, paid, amount_paid").eq("month", month),
  ]);
  const paymentByStudent = new Map((payments ?? []).map((payment) => [payment.student_id, payment]));
  const rows = [
    ["Month", "Student", "Class", "Parent phone", "Expected fee", "Amount paid", "Outstanding", "Status"],
    ...(students ?? []).map((student) => {
      const payment = paymentByStudent.get(student.id);
      const fee = Number(student.monthly_fee);
      const paid = Number(payment?.amount_paid ?? 0);
      return [month, student.name, student.class_name, student.parent_phone, fee, paid, Math.max(fee - paid, 0), payment?.paid ? "Paid" : paid > 0 ? "Partial" : "Unpaid"];
    }),
  ];
  const csv = rows.map((row) => row.map((cell) => csvCell(cell)).join(",")).join("\r\n");
  const filename = `school-fee-report-${month}.csv`;
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "no-store", "X-Report-Month": formatMonth(month) } });
}
