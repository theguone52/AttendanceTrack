import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import type { Subject, TimetableSlot } from '../types/database';
import { AlertCircle, Clock, Plus, Trash2 } from 'lucide-react';

const DAYS = [
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
  { value: 0, label: 'Sunday' },
];

function formatTime(time: string) {
  const [hoursStr, minutesStr] = time.split(':');
  const hours = Number(hoursStr);
  const suffix = hours >= 12 ? 'PM' : 'AM';
  const displayHour = hours % 12 || 12;
  return `${displayHour}:${minutesStr} ${suffix}`;
}

export function TimetableManager() {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [slots, setSlots] = useState<TimetableSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [subjectId, setSubjectId] = useState('');
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadData() {
    setError(null);
    const [subjectsRes, slotsRes] = await Promise.all([
      supabase.from('subjects').select('*').order('name', { ascending: true }),
      supabase
        .from('timetable_slots')
        .select('*')
        .order('day_of_week', { ascending: true })
        .order('start_time', { ascending: true }),
    ]);

    if (subjectsRes.error) {
      setError(subjectsRes.error.message);
    } else {
      const list = (subjectsRes.data as Subject[]) ?? [];
      setSubjects(list);
      if (list.length > 0 && !subjectId) {
        setSubjectId(list[0].id);
      }
    }

    if (slotsRes.error) {
      setError(slotsRes.error.message);
    } else {
      setSlots((slotsRes.data as TimetableSlot[]) ?? []);
    }

    setLoading(false);
  }

  useEffect(() => {
    loadData();
  }, []);

  async function handleAddSlot(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!subjectId) {
      setError('Please add a subject first before creating a timetable slot.');
      return;
    }
    if (endTime <= startTime) {
      setError('End time must be after start time.');
      return;
    }

    const newStart = `${startTime}:00`;
    const newEnd = `${endTime}:00`;
    const hasOverlap = slots.some(
      (slot) =>
        slot.day_of_week === dayOfWeek &&
        newStart < slot.end_time &&
        newEnd > slot.start_time
    );

    if (hasOverlap) {
      setError('This time slot overlaps with an existing class on the same day.');
      return;
    }

    setSubmitting(true);
    try {
      const { data, error: insertError } = await supabase
        .from('timetable_slots')
        .insert({
          subject_id: subjectId,
          day_of_week: dayOfWeek,
          start_time: newStart,
          end_time: newEnd,
        })
        .select()
        .single();

      if (insertError) {
        setError(insertError.message);
        return;
      }

      setSlots((prev) =>
        [...prev, data as TimetableSlot].sort((a, b) =>
          a.day_of_week === b.day_of_week
            ? a.start_time.localeCompare(b.start_time)
            : a.day_of_week - b.day_of_week
        )
      );
    } catch {
      setError('Network error while adding timetable slot. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteSlot(slot: TimetableSlot) {
    const subjectName = subjectMap.get(slot.subject_id)?.name ?? 'this class';
    const confirmed = window.confirm(
      `Remove ${subjectName} (${formatTime(slot.start_time)} - ${formatTime(slot.end_time)}) from your timetable? Past attendance logs will remain saved.`
    );
    if (!confirmed) return;

    setError(null);
    const { error: deleteError } = await supabase
      .from('timetable_slots')
      .delete()
      .eq('id', slot.id);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    setSlots((prev) => prev.filter((item) => item.id !== slot.id));
  }

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  return (
    <div className="space-y-6">
      <section className="rounded-xl bg-white border border-slate-200 p-5 shadow-xs">
        <h2 className="text-base font-semibold text-slate-900 mb-4">Add Weekly Class Slot</h2>

        {error && (
          <div className="mb-4 flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {subjects.length === 0 && !loading ? (
          <p className="text-sm text-slate-600">
            Add at least one subject in the <strong>Subjects</strong> tab before building your timetable.
          </p>
        ) : (
          <form onSubmit={handleAddSlot} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-4">
              <label htmlFor="slot-subject" className="block text-xs font-medium text-slate-600 mb-1">
                Subject
              </label>
              <select
                id="slot-subject"
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.type === 'lab' ? 'Lab' : 'Theory'})
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="slot-day" className="block text-xs font-medium text-slate-600 mb-1">
                Day
              </label>
              <select
                id="slot-day"
                value={dayOfWeek}
                onChange={(e) => setDayOfWeek(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              >
                {DAYS.map((day) => (
                  <option key={day.value} value={day.value}>
                    {day.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="slot-start" className="block text-xs font-medium text-slate-600 mb-1">
                Start
              </label>
              <input
                id="slot-start"
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="slot-end" className="block text-xs font-medium text-slate-600 mb-1">
                End
              </label>
              <input
                id="slot-end"
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              />
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={submitting || subjects.length === 0}
                className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-not-allowed transition"
              >
                <Plus className="w-4 h-4" />
                {submitting ? 'Adding...' : 'Add'}
              </button>
            </div>
          </form>
        )}
      </section>

      {loading ? (
        <div className="rounded-xl bg-white border border-slate-200 p-6 text-center text-sm text-slate-500">
          Loading timetable...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {DAYS.map((day) => {
            const daySlots = slots.filter((slot) => slot.day_of_week === day.value);
            return (
              <section
                key={day.value}
                className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs"
              >
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-semibold text-slate-900">{day.label}</h3>
                  <span className="text-xs text-slate-500">{daySlots.length} class{daySlots.length === 1 ? '' : 'es'}</span>
                </div>

                {daySlots.length === 0 ? (
                  <p className="text-xs text-slate-400 py-2">No classes scheduled.</p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {daySlots.map((slot) => {
                      const subject = subjectMap.get(slot.subject_id);
                      const isLab = subject?.type === 'lab';
                      return (
                        <li key={slot.id} className="py-2 flex items-center justify-between gap-2">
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
                          <button
                            type="button"
                            onClick={() => handleDeleteSlot(slot)}
                            aria-label={`Remove ${subject?.name ?? 'class'}`}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}