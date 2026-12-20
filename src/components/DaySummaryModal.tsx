import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import type {
  AttendanceStatus,
  ClassSession,
  OnDutyEntry,
  Subject,
  TimetableSlot,
} from '../types/database';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Clock,
  Pencil,
  Plus,
  RotateCcw,
  X,
  XCircle,
} from 'lucide-react';

interface DaySummaryModalProps {
  date: string;
  onDateChange: (nextDate: string) => void;
  onClose: () => void;
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function getTodayDateString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDayOfWeekFromDateString(dateStr: string) {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, month - 1, day).getDay();
}

function formatReadableDate(dateStr: string) {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatTime(time: string) {
  const [hoursStr, minutesStr] = time.split(':');
  const hours = Number(hoursStr);
  const suffix = hours >= 12 ? 'PM' : 'AM';
  const displayHour = hours % 12 || 12;
  return `${displayHour}:${minutesStr} ${suffix}`;
}

export function DaySummaryModal({ date, onDateChange, onClose }: DaySummaryModalProps) {
  const todayStr = getTodayDateString();
  const [isEditing, setIsEditing] = useState(false);

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [slots, setSlots] = useState<TimetableSlot[]>([]);
  const [sessions, setSessions] = useState<ClassSession[]>([]);
  const [odEntries, setOdEntries] = useState<OnDutyEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [extraSubjectId, setExtraSubjectId] = useState('');
  const [extraStatus, setExtraStatus] = useState<AttendanceStatus>('present');
  const [addingExtra, setAddingExtra] = useState(false);

  const dayOfWeek = getDayOfWeekFromDateString(date);

  async function loadDate(dateStr: string) {
    setError(null);
    setLoading(true);
    try {
      const [subjectsRes, slotsRes, sessionsRes, odRes] = await Promise.all([
        supabase.from('subjects').select('*').order('name', { ascending: true }),
        supabase.from('timetable_slots').select('*').order('start_time', { ascending: true }),
        supabase
          .from('class_sessions')
          .select('*')
          .eq('session_date', dateStr)
          .order('created_at', { ascending: true }),
        supabase
          .from('on_duty_entries')
          .select('*')
          .eq('od_date', dateStr)
          .order('start_time', { ascending: true }),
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

      if (!odRes.error) setOdEntries((odRes.data as OnDutyEntry[]) ?? []);
    } catch {
      setError('Network error while loading date details.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setIsEditing(false);
    loadDate(date);
  }, [date]);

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
            session_date: date,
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
      setError('Network error while updating attendance.');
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
          session_date: date,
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

  function getMatchingOd(slot: TimetableSlot) {
    return odEntries.find(
      (od) => slot.start_time < od.end_time && slot.end_time > od.start_time
    );
  }

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-xl max-h-[85vh] rounded-2xl bg-white border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200">
          <div>
            <h3 className="text-base font-bold text-slate-900">{formatReadableDate(date)}</h3>
            <p className="text-xs text-slate-500">
              {isEditing ? 'Editing enabled for this day' : 'Read-only summary'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="date"
              max={todayStr}
              value={date}
              onChange={(e) => {
                if (e.target.value && e.target.value <= todayStr) {
                  onDateChange(e.target.value);
                }
              }}
              className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close day summary"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {error && (
            <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <p className="text-center text-sm text-slate-500 py-6">Loading classes...</p>
          ) : (
            <>
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Scheduled ({DAY_NAMES[dayOfWeek]})
                </h4>
                {daySlots.length === 0 ? (
                  <p className="text-sm text-slate-500 py-2">No classes scheduled on this day.</p>
                ) : (
                  <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl px-3">
                    {daySlots.map((slot) => {
                      const subject = subjectMap.get(slot.subject_id);
                      const session = slotSessionMap.get(slot.id);
                      const odMatch = getMatchingOd(slot);
                      const isLab = subject?.type === 'lab';
                      const isBusy = savingKey === slot.id;

                      return (
                        <li key={slot.id} className="py-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap min-w-0">
                              <span className="text-sm font-semibold text-slate-900 truncate">
                                {subject?.name ?? 'Unknown'}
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
                              {odMatch && (
                                <span
                                  className={`text-[11px] font-medium px-1.5 py-0.5 rounded-full ${
                                    odMatch.status === 'approved'
                                      ? 'bg-sky-50 text-sky-700'
                                      : 'bg-amber-50 text-amber-700'
                                  }`}
                                >
                                  OD · {odMatch.status === 'approved' ? 'Approved' : 'Unapproved'}
                                </span>
                              )}
                            </div>
                            <span className="text-xs text-slate-500 flex items-center gap-1 shrink-0">
                              <Clock className="w-3 h-3" />
                              {formatTime(slot.start_time)} – {formatTime(slot.end_time)}
                            </span>
                          </div>

                          {isEditing ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleMarkSlot(slot, 'present')}
                                className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium border transition ${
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
                                className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium border transition ${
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
                                className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium border transition ${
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
                                  aria-label="Clear status"
                                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          ) : (
                            <p className="text-xs font-medium text-slate-600 capitalize">
                              Status: {session?.status ?? 'Not marked'}
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {(extraSessions.length > 0 || isEditing) && (
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Extra Classes
                  </h4>

                  {isEditing && subjects.length > 0 && (
                    <form onSubmit={handleAddExtra} className="flex flex-wrap gap-2 items-center">
                      <select
                        value={extraSubjectId}
                        onChange={(e) => setExtraSubjectId(e.target.value)}
                        className="flex-1 min-w-[140px] rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                      >
                        {subjects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.type === 'lab' ? 'Lab' : 'Theory'})
                          </option>
                        ))}
                      </select>
                      <select
                        value={extraStatus}
                        onChange={(e) => setExtraStatus(e.target.value as AttendanceStatus)}
                        className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                      >
                        <option value="present">Present</option>
                        <option value="absent">Absent</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                      <button
                        type="submit"
                        disabled={addingExtra}
                        className="flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add
                      </button>
                    </form>
                  )}

                  {extraSessions.length > 0 && (
                    <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl px-3">
                      {extraSessions.map((session) => {
                        const subject = subjectMap.get(session.subject_id);
                        return (
                          <li key={session.id} className="py-2 flex items-center justify-between gap-2">
                            <span className="text-sm font-medium text-slate-900">
                              {subject?.name ?? 'Unknown'}{' '}
                              <span className="text-xs text-slate-500 capitalize">
                                ({session.status})
                              </span>
                            </span>
                            {isEditing && (
                              <button
                                type="button"
                                onClick={() => handleDeleteSession(session)}
                                className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-slate-200 bg-slate-50">
          {!isEditing ? (
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-1.5 text-sm font-semibold text-white hover:bg-slate-800"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit Details
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="rounded-lg bg-emerald-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Done Editing
            </button>
          )}
        </div>
      </div>
    </div>
  );
}