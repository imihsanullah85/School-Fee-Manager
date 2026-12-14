"use client";

import { useMemo, useState, useTransition } from "react";
import { formatCurrency } from "@/lib/fees";
import {
  markReminderSent,
  openReminder,
  type ReminderRecord,
} from "./actions";

const REMINDER_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

export type ReminderStudent = {
  id: string;
  name: string;
  className: string;
  parentPhone: string;
  monthlyFee: number;
  amountPaid: number;
  outstanding: number;
  reminder: ReminderRecord | null;
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-PK", {
    dateStyle: "medium",
    timeZone: "Asia/Karachi",
  }).format(new Date(value));
}

function isCoolingDown(reminder: ReminderRecord | null) {
  return Boolean(reminder && Date.now() - new Date(reminder.createdAt).getTime() < REMINDER_COOLDOWN_MS);
}

export default function ReminderQueue({ students }: { students: ReminderStudent[] }) {
  const [reminders, setReminders] = useState<Record<string, ReminderRecord | null>>(
    Object.fromEntries(students.map((student) => [student.id, student.reminder])),
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [queueIndex, setQueueIndex] = useState(0);
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const currentStudent = students.find((student) => student.id === queueIds[queueIndex]) ?? null;
  const activeReminder = currentStudent ? reminders[currentStudent.id] : null;
  const selectableStudents = useMemo(
    () => students.filter((student) => {
      const reminder = reminders[student.id];
      return !(reminder?.status === "sent" && isCoolingDown(reminder));
    }),
    [reminders, students],
  );

  function toggleSelected(studentId: string) {
    setSelectedIds((current) => current.includes(studentId)
      ? current.filter((id) => id !== studentId)
      : [...current, studentId]);
  }

  function selectAll() {
    setSelectedIds((current) => current.length === selectableStudents.length
      ? []
      : selectableStudents.map((student) => student.id));
  }

  function openWhatsApp(student: ReminderStudent, advanceQueue = false) {
    setError(null);
    setNotice(null);
    const popup = window.open("about:blank", "_blank");
    if (!popup) {
      setError("Your browser blocked the WhatsApp window. Allow pop-ups for this site and try again.");
      return;
    }

    startTransition(async () => {
      const result = await openReminder(student.id);
      if (!result.ok) {
        popup.close();
        setError(result.message);
        return;
      }

      popup.location.href = result.url;
      setReminders((current) => ({ ...current, [student.id]: result.reminder }));
      setOpenedFor(student.id);
      setNotice(result.reused
        ? `WhatsApp reopened for ${student.name}. This is still the same tracked reminder.`
        : `WhatsApp opened for ${student.name}. Send it there, then mark it sent here.`);
      if (advanceQueue) setOpenedFor(student.id);
    });
  }

  function startBulk() {
    const eligibleIds = selectedIds.filter((id) => {
      const reminder = reminders[id];
      return !(reminder?.status === "sent" && isCoolingDown(reminder));
    });
    if (!eligibleIds.length) {
      setError("Select at least one student who is ready for a reminder.");
      return;
    }
    setQueueIds(eligibleIds);
    setQueueIndex(0);
    setOpenedFor(null);
    setError(null);
    setNotice(`Bulk reminders ready: ${eligibleIds.length} student${eligibleIds.length === 1 ? "" : "s"}.`);
  }

  function finishBulk() {
    setQueueIds([]);
    setQueueIndex(0);
    setOpenedFor(null);
    setSelectedIds([]);
    setNotice("Bulk reminder run completed.");
  }

  function skipCurrent() {
    if (queueIndex >= queueIds.length - 1) {
      finishBulk();
      return;
    }
    setQueueIndex((current) => current + 1);
    setOpenedFor(null);
    setNotice("Student skipped. Continue with the next reminder.");
  }

  function markSent(student: ReminderStudent, advanceQueue = false) {
    const reminder = reminders[student.id];
    if (!reminder) {
      setError("Open the WhatsApp reminder first, then mark it as sent.");
      return;
    }

    setError(null);
    startTransition(async () => {
      const result = await markReminderSent(reminder.id);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setReminders((current) => ({ ...current, [student.id]: result.reminder }));
      setOpenedFor(null);
      if (advanceQueue && queueIndex < queueIds.length - 1) {
        setQueueIndex((current) => current + 1);
        setNotice(`${student.name} marked sent. Continue with the next student.`);
      } else if (advanceQueue) {
        finishBulk();
      } else {
        setNotice(`${student.name} marked as sent. It will be protected from duplicate reminders for 7 days.`);
      }
    });
  }

  return (
    <div>
      <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Reminder control</h2>
            <p className="mt-1 text-sm text-slate-600">WhatsApp must still be sent by the staff member. The app records what was opened and marked sent.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={selectAll}
              disabled={!selectableStudents.length || isPending}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-slate-400 hover:bg-slate-50 hover:shadow-md active:translate-y-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-slate-200 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {selectedIds.length === selectableStudents.length && selectableStudents.length ? "Clear selection" : "Select ready students"}
            </button>
            <button
              type="button"
              onClick={startBulk}
              disabled={!selectedIds.length || isPending || queueIds.length > 0}
              className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-[0_8px_20px_rgba(5,150,105,0.2)] transition duration-200 hover:-translate-y-0.5 hover:bg-emerald-700 hover:shadow-lg active:translate-y-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Start bulk reminders ({selectedIds.length})
            </button>
          </div>
        </div>

        {notice && <p role="status" className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p>}
        {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        {currentStudent && (
          <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-700">Bulk reminder {queueIndex + 1} of {queueIds.length}</p>
                <p className="mt-1 font-bold text-slate-900">{currentStudent.name}</p>
                <p className="text-sm text-slate-600">Outstanding: Rs {formatCurrency(currentStudent.outstanding)}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => openWhatsApp(currentStudent, true)}
                  disabled={isPending || Boolean(activeReminder?.status === "sent" && isCoolingDown(activeReminder))}
                  className="rounded-xl bg-[#25D366] px-4 py-2.5 text-sm font-bold text-white shadow-[0_8px_20px_rgba(37,211,102,0.22)] transition duration-200 hover:-translate-y-0.5 hover:bg-[#1ebe5d] hover:shadow-lg active:translate-y-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-200 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {openedFor === currentStudent.id ? "Open again" : "Open WhatsApp"}
                </button>
                <button
                  type="button"
                  onClick={() => markSent(currentStudent, true)}
                  disabled={isPending || !activeReminder || activeReminder.status === "sent"}
                  className="rounded-xl border border-emerald-600 bg-white px-4 py-2.5 text-sm font-bold text-emerald-700 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:bg-emerald-100 hover:shadow-md active:translate-y-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Mark sent & next
                </button>
                <button type="button" onClick={skipCurrent} disabled={isPending} className="rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 transition duration-200 hover:-translate-y-0.5 hover:bg-white hover:shadow-sm active:translate-y-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-slate-200">
                  Skip
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      <div className="grid gap-3">
        {students.map((student) => {
          const reminder = reminders[student.id];
          const coolingDown = reminder?.status === "sent" && isCoolingDown(reminder);
          const openedOnly = reminder?.status === "opened" && isCoolingDown(reminder);
          const selected = selectedIds.includes(student.id);

          return (
            <article key={student.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex min-w-0 gap-3">
                  <input
                    type="checkbox"
                    checked={selected}
                    onChange={() => toggleSelected(student.id)}
                    disabled={coolingDown || isPending}
                    aria-label={`Select ${student.name} for a reminder`}
                    className="mt-1 h-5 w-5 shrink-0 accent-emerald-600 disabled:opacity-50"
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-bold text-slate-900">{student.name}</h2>
                      {coolingDown && <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">Reminder protected</span>}
                      {openedOnly && <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">Opened, not marked sent</span>}
                    </div>
                    <p className="mt-1 text-sm text-slate-600">Class: {student.className}</p>
                    <p className="text-sm text-slate-600">Parent phone: {student.parentPhone}</p>
                    <p className="mt-2 text-sm text-slate-600">Monthly fee: Rs {formatCurrency(student.monthlyFee)} · Paid: Rs {formatCurrency(student.amountPaid)}</p>
                    <p className="text-sm font-bold text-red-700">Outstanding: Rs {formatCurrency(student.outstanding)}</p>
                    {reminder && (
                      <p className="mt-2 text-xs text-slate-500">
                        {reminder.status === "sent" ? "Marked sent" : "WhatsApp opened"} on {formatDate(reminder.sentAt ?? reminder.createdAt)}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 lg:justify-end">
                  <button
                    type="button"
                    onClick={() => openWhatsApp(student)}
                    disabled={coolingDown || isPending}
                    className="inline-flex w-full items-center justify-center rounded-xl bg-[#25D366] px-4 py-2.5 text-sm font-bold text-white shadow-[0_8px_20px_rgba(37,211,102,0.2)] transition duration-200 hover:-translate-y-0.5 hover:bg-[#1ebe5d] hover:shadow-lg active:translate-y-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-200 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                  >
                    {coolingDown ? "Protected for 7 days" : openedOnly ? "Open again" : "Open WhatsApp"}
                  </button>
                  <button
                    type="button"
                    onClick={() => markSent(student)}
                    disabled={!reminder || reminder.status === "sent" || isPending}
                    className="inline-flex w-full items-center justify-center rounded-xl border border-emerald-600 bg-white px-4 py-2.5 text-sm font-bold text-emerald-700 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:bg-emerald-50 hover:shadow-md active:translate-y-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-100 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                  >
                    Mark as sent
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
