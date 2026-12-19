import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import type { AttendanceStatus, ClassSession, Subject, TimetableSlot } from '../types/database';
import { AlertCircle, CheckCircle2, Clock, Plus, RotateCcw, XCircle, Ban } from 'lucide-react';

function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getDayOfWeekFromDateString(dateStr: string) {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, month - 1, day).getDay();
}

function formatTime(time: string) {
  const [hoursStr, minutesStr] = time.split(':');
  const hours = Number(hoursStr);
  const suffix = hours >= 12 ? 'PM' : 'AM';
  const displayHour = hours % 12 || 12;
  return `${displayHour}:${minutesStr} ${suffix}`;
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function AttendanceLogger() {
  const [selectedDate, setSelectedDate] = useState(getLocalDateString());
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [slots, setSlots] = useState<TimetableSlot[]>([]);
  const [sessions, setSessions] = useState<ClassSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [extraSubjectId, setExtraSubjectId] = useState('');
  const [extraStatus, setExtraStatus] = useState<AttendanceStatus>('present');
  const [addingExtra, setAddingExtra] = useState(false);

  const dayOfWeek = getDayOfWeekFromDateString(selectedDate);

  async function loadBaseAndDate(dateStr: string) {
    setError(null);
    setLoading(true);
    try {
      const [subjectsRes, slotsRes, sessionsRes] = await Promise.all([
        supabase.from('subjects').select('*').order('name', { ascending: true }),
        supabase.from('timetable_slots').select('*').order('start_time', { ascending: true }),
        supabase
          .from('class_sessions')
          .select('*')
          .eq('session_date', dateStr)
          .order('created_at', { ascending: true }),
      ]);

      if (subjectsRes.error) {
        setError(subjectsRes.error.message);
      } else {
        const list = (subjectsRes.data as Subject[]) ?? [];
        setSubjects(list);
        if (list.length > 0 && !extraSubjectId) {
          setExtraSubjectId(list[0].id);
        }
      }

      if (slotsRes.error) {
        setError(slotsRes.error.message);
      } else {
        setSlots((slotsRes.data as TimetableSlot[]) ?? []);
      }

      if (sessionsRes.error) {
        setError(sessionsRes.error.message);
      } else {
        setSessions((sessionsRes.data as ClassSession[]) ?? []);
      }
    } catch {
      setError('Network error while loading attendance records.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadBaseAndDate(selectedDate);
  }, [selectedDate]);

  async function handleMarkSlot(slot: TimetableSlot, status: AttendanceStatus) {
    setError(null);
    setSavingKey(slot.id);
    try {
      const { data, error: upsertError } = await supabase
        .from('class_sessions')
        .upsert(
          {
            subject_id: slot.subject_id,
            slot_id: slot.id,
            session_date: selectedDate,
            status,
          },
          { onConflict: 'slot_id,session_date' }
        )
        .select()
        .single();

      if (upsertError) {
        setError(upsertError.message);
        return;
      }

      const saved = data as ClassSession;
      setSessions((prev) => {
        const exists = prev.some((s) => s.slot_id === slot.id);
        if (exists) {
          return prev.map((s) => (s.slot_id === slot.id ? saved : s));
        }
        return [...prev, saved];
      });
    } catch {
      setError('Network error while saving attendance. Please try again.');
    } finally {
      setSavingKey(null);
    }
  }

  async function handleDeleteSession(session: ClassSession) {
    setError(null);
    setSavingKey(session.slot_id ?? session.id);
    try {
      const { error: deleteError } = await supabase
        .from('class_sessions')
        .delete()
        .eq('id', session.id);

      if (deleteError) {
        setError(deleteError.message);
        return;
      }

      setSessions((prev) => prev.filter((item) => item.id !== session.id));
    } catch {
      setError('Network error while clearing attendance entry.');
    } finally {
      setSavingKey(null);
    }
  }

  async function handleAddExtraClass(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!extraSubjectId) {
      setError('Please select a subject for the extra class.');
      return;
    }

    setAddingExtra(true);
    try {
      const { data, error: insertError } = await supabase
        .from('class_sessions')
        .insert({
          subject_id: extraSubjectId,
          slot_id: null,
          session_date: selectedDate,
          status: extraStatus,
        })
        .select()
        .single();

      if (insertError) {
        setError(insertError.message);
        return;
      }

      setSessions((prev) => [...prev, data as ClassSession]);
    } catch {
      setError('Network error while logging extra class.');
    } finally {
      setAddingExtra(false);
    }
  }

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const daySlots = slots.filter((s) => s.day_of_week === dayOfWeek);
  const slotSessionMap = new Map(
    sessions.filter((s) => s.slot_id !== null).map((s) => [s.slot_id as string, s])
  );
  const extraSessions = sessions.filter((s) => s.slot_id === null);

  return (
    <div className="space-y-6">
      <section className="rounded-xl bg-white border border-slate-200 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Daily Attendance — {DAY_NAMES[dayOfWeek]}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Select any date to log or update attendance. Cancelled classes do not count as held.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
          {selectedDate !== getLocalDateString() && (
            <button
              type="button"
              onClick={() => setSelectedDate(getLocalDateString())}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition"
            >
              Today
            </button>
          )}
        </div>
      </section>

      {error && (
        <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="rounded-xl bg-white border border-slate-200 p-6 text-center text-sm text-slate-500">
          Loading schedule...
        </div>
      ) : (
        <>
          <section className="rounded-xl bg-white border border-slate-200 p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">Scheduled Classes</h3>
            {daySlots.length === 0 ? (
              <p className="text-sm text-slate-500 py-2">
                No classes scheduled for {DAY_NAMES[dayOfWeek]}. You can log an extra class below.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {daySlots.map((slot) => {
                  const subject = subjectMap.get(slot.subject_id);
                  const session = slotSessionMap.get(slot.id);
                  const isLab = subject?.type === 'lab';
                  const isBusy = savingKey === slot.id;

                  return (
                    <li
                      key={slot.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-slate-900 truncate">
                            {subject?.name ?? 'Unknown Subject'}
                          </span>
                          <span
                            className={`text-[11px] font-medium px-1.5 py-0.5 rounded-full ${
                              isLab
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-indigo-50 text-indigo-700'
                            }`}
                          >
                            {isLab ? 'Lab' : 'Theory'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                          <Clock className="w-3 h-3" />
                          {formatTime(slot.start_time)} – {formatTime(slot.end_time)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleMarkSlot(slot, 'present')}
                          className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium border transition disabled:opacity-60 ${
                            session?.status === 'present'
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-emerald-50 hover:text-emerald-700'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Present
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleMarkSlot(slot, 'absent')}
                          className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium border transition disabled:opacity-60 ${
                            session?.status === 'absent'
                              ? 'bg-red-600 text-white border-red-600'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-red-50 hover:text-red-700'
                          }`}
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Absent
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleMarkSlot(slot, 'cancelled')}
                          className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium border transition disabled:opacity-60 ${
                            session?.status === 'cancelled'
                              ? 'bg-slate-700 text-white border-slate-700'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          <Ban className="w-3.5 h-3.5" />
                          Cancelled
                        </button>
                        {session && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDeleteSession(session)}
                            aria-label="Clear attendance"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="rounded-xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">Log Extra / Unscheduled Class</h3>

            {subjects.length === 0 ? (
              <p className="text-xs text-slate-500">Add a subject first to log extra classes.</p>
            ) : (
              <form onSubmit={handleAddExtraClass} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-6">
                  <label htmlFor="extra-subject" className="block text-xs font-medium text-slate-600 mb-1">
                    Subject
                  </label>
                  <select
                    id="extra-subject"
                    value={extraSubjectId}
                    onChange={(e) => setExtraSubjectId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.type === 'lab' ? 'Lab' : 'Theory'})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <label htmlFor="extra-status" className="block text-xs font-medium text-slate-600 mb-1">
                    Status
                  </label>
                  <select
                    id="extra-status"
                    value={extraStatus}
                    onChange={(e) => setExtraStatus(e.target.value as AttendanceStatus)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="present">Present</option>
                    <option value="absent">Absent</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    disabled={addingExtra}
                    className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 transition"
                  >
                    <Plus className="w-4 h-4" />
                    {addingExtra ? 'Logging...' : 'Log Extra'}
                  </button>
                </div>
              </form>
            )}

            {extraSessions.length > 0 && (
              <ul className="divide-y divide-slate-100 pt-2">
                {extraSessions.map((session) => {
                  const subject = subjectMap.get(session.subject_id);
                  const isLab = subject?.type === 'lab';
                  return (
                    <li key={session.id} className="py-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-sm font-medium text-slate-900 truncate">
                          {subject?.name ?? 'Unknown Subject'}
                        </span>
                        <span
                          className={`text-[11px] font-medium px-1.5 py-0.5 rounded-full ${
                            isLab
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-indigo-50 text-indigo-700'
                          }`}
                        >
                          {isLab ? 'Lab' : 'Theory'}
                        </span>
                        <span className="text-xs text-slate-500 capitalize">({session.status})</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteSession(session)}
                        aria-label="Remove extra class"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}