import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import type { AttendanceStatus, ClassSession, Subject, TimetableSlot } from '../types/database';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Clock,
  Plus,
  RotateCcw,
  XCircle,
} from 'lucide-react';

function getTodayDateString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatTime(time: string) {
  const [hoursStr, minutesStr] = time.split(':');
  const hours = Number(hoursStr);
  const suffix = hours >= 12 ? 'PM' : 'AM';
  const displayHour = hours % 12 || 12;
  return `${displayHour}:${minutesStr} ${suffix}`;
}

export function AttendanceLogger() {
  const todayStr = getTodayDateString();
  const todayDow = new Date().getDay();

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [slots, setSlots] = useState<TimetableSlot[]>([]);
  const [sessions, setSessions] = useState<ClassSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [extraSubjectId, setExtraSubjectId] = useState('');
  const [extraStatus, setExtraStatus] = useState<AttendanceStatus>('present');
  const [addingExtra, setAddingExtra] = useState(false);

  async function loadToday() {
    setError(null);
    setLoading(true);
    try {
      const [subjectsRes, slotsRes, sessionsRes] = await Promise.all([
        supabase.from('subjects').select('*').order('name', { ascending: true }),
        supabase
          .from('timetable_slots')
          .select('*')
          .eq('day_of_week', todayDow)
          .order('start_time', { ascending: true }),
        supabase
          .from('class_sessions')
          .select('*')
          .eq('session_date', todayStr)
          .order('created_at', { ascending: true }),
      ]);

      if (subjectsRes.error) setError(subjectsRes.error.message);
      else {
        const list = (subjectsRes.data as Subject[]) ?? [];
        setSubjects(list);
        if (list.length > 0 && !extraSubjectId) setExtraSubjectId(list[0].id);
      }

      if (slotsRes.error) setError(slotsRes.error.message);
      else setSlots((slotsRes.data as TimetableSlot[]) ?? []);

      if (sessionsRes.error) setError(sessionsRes.error.message);
      else setSessions((sessionsRes.data as ClassSession[]) ?? []);
    } catch {
      setError('Network error while loading today’s classes.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadToday();
  }, []);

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
            session_date: todayStr,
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
        return exists ? prev.map((s) => (s.slot_id === slot.id ? saved : s)) : [...prev, saved];
      });
    } catch {
      setError('Network error while saving attendance.');
    } finally {
      setSavingKey(null);
    }
  }

  async function handleClearSession(session: ClassSession) {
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
      setError('Network error while clearing entry.');
    } finally {
      setSavingKey(null);
    }
  }

  async function handleAddExtra(e: FormEvent) {
    e.preventDefault();
    if (!extraSubjectId) return;
    setError(null);
    setAddingExtra(true);
    try {
      const { data, error: insertError } = await supabase
        .from('class_sessions')
        .insert({
          subject_id: extraSubjectId,
          slot_id: null,
          session_date: todayStr,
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
  const slotSessionMap = new Map(
    sessions.filter((s) => s.slot_id !== null).map((s) => [s.slot_id as string, s])
  );
  const extraSessions = sessions.filter((s) => s.slot_id === null);

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <section className="rounded-xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Today’s Classes</h2>
          <p className="text-xs text-slate-500">
            Log today’s attendance here. To view past dates, use Jump to Date in the sidebar.
          </p>
        </div>

        {loading ? (
          <p className="text-sm text-slate-500 py-6 text-center">Loading schedule...</p>
        ) : slots.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">
            No classes scheduled for today.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {slots.map((slot) => {
              const subject = subjectMap.get(slot.subject_id);
              const session = slotSessionMap.get(slot.id);
              const isLab = subject?.type === 'lab';
              const isBusy = savingKey === slot.id;

              return (
                <li
                  key={slot.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-slate-900 truncate">
                        {subject?.name ?? 'Unknown'}
                      </span>
                      <span
                        className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                          isLab
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-indigo-50 text-indigo-700'
                        }`}
                      >
                        {isLab ? 'Lab' : 'Theory'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {formatTime(slot.start_time)} – {formatTime(slot.end_time)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleMarkSlot(slot, 'present')}
                      className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium border transition ${
                        session?.status === 'present'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-emerald-50'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Present
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleMarkSlot(slot, 'absent')}
                      className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium border transition ${
                        session?.status === 'absent'
                          ? 'bg-red-600 text-white border-red-600'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-red-50'
                      }`}
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Absent
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleMarkSlot(slot, 'cancelled')}
                      className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium border transition ${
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
                        onClick={() => handleClearSession(session)}
                        aria-label="Clear status"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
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
        <h2 className="text-base font-semibold text-slate-900">Extra Class Today</h2>

        {subjects.length > 0 && (
          <form onSubmit={handleAddExtra} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-6">
              <label htmlFor="extra-subj" className="block text-xs font-medium text-slate-600 mb-1">
                Subject
              </label>
              <select
                id="extra-subj"
                value={extraSubjectId}
                onChange={(e) => setExtraSubjectId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.type === 'lab' ? 'Lab' : 'Theory'})
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3">
              <label htmlFor="extra-st" className="block text-xs font-medium text-slate-600 mb-1">
                Status
              </label>
              <select
                id="extra-st"
                value={extraStatus}
                onChange={(e) => setExtraStatus(e.target.value as AttendanceStatus)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
                className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                <Plus className="w-4 h-4" />
                {addingExtra ? 'Adding...' : 'Log Extra'}
              </button>
            </div>
          </form>
        )}

        {extraSessions.length > 0 && (
          <ul className="divide-y divide-slate-100">
            {extraSessions.map((session) => {
              const subject = subjectMap.get(session.subject_id);
              return (
                <li key={session.id} className="py-2 flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-slate-900">
                    {subject?.name ?? 'Unknown'}{' '}
                    <span className="text-xs text-slate-500 capitalize">({session.status})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleClearSession(session)}
                    className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}