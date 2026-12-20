import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import type { Subject, TimetableSlot } from '../types/database';
import { AlertCircle, AlertTriangle, Plus, Trash2, X } from 'lucide-react';

const DAYS = [
  { value: 1, short: 'Mon', label: 'Monday' },
  { value: 2, short: 'Tue', label: 'Tuesday' },
  { value: 3, short: 'Wed', label: 'Wednesday' },
  { value: 4, short: 'Thu', label: 'Thursday' },
  { value: 5, short: 'Fri', label: 'Friday' },
  { value: 6, short: 'Sat', label: 'Saturday' },
  { value: 0, short: 'Sun', label: 'Sunday' },
];

const START_HOUR = 8;
const END_HOUR = 18;
const HOUR_HEIGHT = 60;

const THEORY_BORDERS = [
  'border-l-indigo-500 bg-indigo-50/70',
  'border-l-sky-500 bg-sky-50/70',
  'border-l-violet-500 bg-violet-50/70',
  'border-l-amber-500 bg-amber-50/70',
  'border-l-rose-500 bg-rose-50/70',
];

interface DraftClassRow {
  rowId: string;
  subjectId: string;
  days: number[];
  startTime: string;
  endTime: string;
}

function timeToMinutes(time: string) {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

function formatHourLabel(hour: number) {
  if (hour === 0 || hour === 24) return '12 AM';
  if (hour === 12) return '12 PM';
  return hour > 12 ? `${hour - 12} PM` : `${hour} AM`;
}

function formatTime(time: string) {
  const [hoursStr, minutesStr] = time.split(':');
  const hours = Number(hoursStr);
  const suffix = hours >= 12 ? 'PM' : 'AM';
  const displayHour = hours % 12 || 12;
  return `${displayHour}:${minutesStr} ${suffix}`;
}

function getSlotAccent(subject: Subject | undefined) {
  if (!subject) return 'border-l-slate-400 bg-slate-50';
  if (subject.type === 'lab') return 'border-l-emerald-500 bg-emerald-50/75';
  const hash = subject.name.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return THEORY_BORDERS[hash % THEORY_BORDERS.length];
}

function makeDraftRow(defaultSubjectId: string): DraftClassRow {
  return {
    rowId: crypto.randomUUID(),
    subjectId: defaultSubjectId,
    days: [1],
    startTime: '09:00',
    endTime: '10:00',
  };
}

interface TimetableManagerProps {
  onSlotsChanged?: () => void;
}

export function TimetableManager({ onSlotsChanged }: TimetableManagerProps) {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [slots, setSlots] = useState<TimetableSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [drafts, setDrafts] = useState<DraftClassRow[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(id);
  }, []);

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
      setSubjects((subjectsRes.data as Subject[]) ?? []);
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

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  function openAddModal() {
    setError(null);
    const defaultSubject = subjects[0]?.id ?? '';
    setDrafts([makeDraftRow(defaultSubject)]);
    setModalOpen(true);
  }

  function updateDraft(rowId: string, patch: Partial<DraftClassRow>) {
    setDrafts((prev) => prev.map((r) => (r.rowId === rowId ? { ...r, ...patch } : r)));
  }

  function toggleDraftDay(rowId: string, dayValue: number) {
    setDrafts((prev) =>
      prev.map((r) => {
        if (r.rowId !== rowId) return r;
        const nextDays = r.days.includes(dayValue)
          ? r.days.filter((d) => d !== dayValue)
          : [...r.days, dayValue];
        return { ...r, days: nextDays };
      })
    );
  }

  function removeDraft(rowId: string) {
    setDrafts((prev) => (prev.length === 1 ? prev : prev.filter((r) => r.rowId !== rowId)));
  }

  function getRowCollisions(row: DraftClassRow): string[] {
    const warnings: string[] = [];
    if (row.endTime <= row.startTime) {
      warnings.push('End time must be after start time.');
      return warnings;
    }

    const rowStart = `${row.startTime}:00`;
    const rowEnd = `${row.endTime}:00`;

    for (const day of row.days) {
      const dayLabel = DAYS.find((d) => d.value === day)?.short ?? `Day ${day}`;

      const existingConflict = slots.find(
        (s) => s.day_of_week === day && rowStart < s.end_time && rowEnd > s.start_time
      );
      if (existingConflict) {
        const name = subjectMap.get(existingConflict.subject_id)?.name ?? 'existing class';
        warnings.push(
          `${dayLabel}: collides with ${name} (${formatTime(existingConflict.start_time)}–${formatTime(existingConflict.end_time)})`
        );
      }

      const draftConflict = drafts.find(
        (other) =>
          other.rowId !== row.rowId &&
          other.days.includes(day) &&
          other.endTime > other.startTime &&
          rowStart < `${other.endTime}:00` &&
          rowEnd > `${other.startTime}:00`
      );
      if (draftConflict) {
        const name = subjectMap.get(draftConflict.subjectId)?.name ?? 'another new entry';
        warnings.push(`${dayLabel}: collides with new ${name} in this dialog`);
      }
    }

    return warnings;
  }

  const allCollisionMessages = drafts.flatMap((row) => getRowCollisions(row));
  const hasInvalidDraft =
    drafts.some((r) => !r.subjectId || r.days.length === 0 || r.endTime <= r.startTime) ||
    allCollisionMessages.length > 0;

  async function handleSaveAll(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (hasInvalidDraft) {
      setError('Resolve all collision flags and incomplete rows before saving.');
      return;
    }

    const rowsToInsert = drafts.flatMap((row) =>
      row.days.map((day_of_week) => ({
        subject_id: row.subjectId,
        day_of_week,
        start_time: `${row.startTime}:00`,
        end_time: `${row.endTime}:00`,
      }))
    );

    setSubmitting(true);
    try {
      const { data, error: insertError } = await supabase
        .from('timetable_slots')
        .insert(rowsToInsert)
        .select();

      if (insertError) {
        setError(insertError.message);
        return;
      }

      setSlots((prev) =>
        [...prev, ...((data as TimetableSlot[]) ?? [])].sort((a, b) =>
          a.day_of_week === b.day_of_week
            ? a.start_time.localeCompare(b.start_time)
            : a.day_of_week - b.day_of_week
        )
      );
      setModalOpen(false);
      onSlotsChanged?.();
    } catch {
      setError('Network error while adding classes.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteSlot(slot: TimetableSlot) {
    const subjectName = subjectMap.get(slot.subject_id)?.name ?? 'this class';
    const confirmed = window.confirm(
      `Remove ${subjectName} (${formatTime(slot.start_time)} – ${formatTime(slot.end_time)})?`
    );
    if (!confirmed) return;

    const { error: deleteError } = await supabase
      .from('timetable_slots')
      .delete()
      .eq('id', slot.id);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    setSlots((prev) => prev.filter((item) => item.id !== slot.id));
    onSlotsChanged?.();
  }

  const hasWeekend = slots.some((s) => s.day_of_week === 0 || s.day_of_week === 6);
  const visibleDays = hasWeekend ? DAYS : DAYS.slice(0, 5);

  const minHour = slots.reduce((min, s) => Math.min(min, Math.floor(timeToMinutes(s.start_time) / 60)), START_HOUR);
  const maxHour = slots.reduce((max, s) => Math.max(max, Math.ceil(timeToMinutes(s.end_time) / 60)), END_HOUR);

  const hours = Array.from({ length: maxHour - minHour + 1 }, (_, i) => minHour + i);
  const totalHeight = hours.length * HOUR_HEIGHT;

  const todayDow = now.getDay();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const nowTop = ((nowMinutes - minHour * 60) / 60) * HOUR_HEIGHT;
  const showNowLine = nowMinutes >= minHour * 60 && nowMinutes <= (maxHour + 1) * 60;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Timetable Board</h2>
          <p className="text-xs text-slate-500">
            Weekly period-column view · Add multiple subjects and days in one go.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800 transition shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Class
        </button>
      </div>

      {error && !modalOpen && (
        <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="rounded-xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-500">
          Loading timetable...
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-x-auto">
          <div className="min-w-[680px]">
            <div
              className="grid border-b border-slate-200 bg-slate-50/70 sticky top-0 z-10"
              style={{ gridTemplateColumns: `64px repeat(${visibleDays.length}, minmax(0, 1fr))` }}
            >
              <div className="p-2.5 text-[11px] font-medium text-slate-400" />
              {visibleDays.map((day) => {
                const isToday = day.value === todayDow;
                return (
                  <div
                    key={day.value}
                    className={`p-2.5 text-center border-l border-slate-200 text-xs font-semibold ${
                      isToday ? 'text-indigo-700 bg-indigo-50/60' : 'text-slate-700'
                    }`}
                  >
                    {day.label}
                  </div>
                );
              })}
            </div>

            <div
              className="relative grid"
              style={{
                gridTemplateColumns: `64px repeat(${visibleDays.length}, minmax(0, 1fr))`,
                height: `${totalHeight}px`,
              }}
            >
              <div className="relative bg-white">
                {hours.map((hour, idx) => (
                  <div
                    key={hour}
                    className="absolute left-0 right-0 pr-2 text-right text-[11px] text-slate-400 -translate-y-2"
                    style={{ top: `${idx * HOUR_HEIGHT}px` }}
                  >
                    {formatHourLabel(hour)}
                  </div>
                ))}
              </div>

              {visibleDays.map((day) => {
                const isToday = day.value === todayDow;
                const daySlots = slots.filter((s) => s.day_of_week === day.value);

                return (
                  <div
                    key={day.value}
                    className={`relative border-l border-slate-200 ${
                      isToday ? 'bg-indigo-50/20' : 'bg-white'
                    }`}
                  >
                    {hours.map((hour, idx) => (
                      <div
                        key={hour}
                        className="absolute left-0 right-0 border-t border-slate-100"
                        style={{ top: `${idx * HOUR_HEIGHT}px` }}
                      />
                    ))}

                    {daySlots.map((slot) => {
                      const subject = subjectMap.get(slot.subject_id);
                      const startMins = timeToMinutes(slot.start_time);
                      const endMins = timeToMinutes(slot.end_time);
                      const top = ((startMins - minHour * 60) / 60) * HOUR_HEIGHT;
                      const height = Math.max(38, ((endMins - startMins) / 60) * HOUR_HEIGHT - 2);

                      return (
                        <div
                          key={slot.id}
                          style={{ top: `${top}px`, height: `${height}px` }}
                          className={`group absolute left-1 right-1 rounded-lg border border-slate-200 border-l-4 px-2 py-1.5 shadow-xs overflow-hidden ${getSlotAccent(subject)}`}
                        >
                          <div className="flex items-start justify-between gap-1">
                            <p className="text-xs font-semibold text-slate-900 truncate">
                              {subject?.name ?? 'Unknown'}
                            </p>
                            <button
                              type="button"
                              onClick={() => handleDeleteSlot(slot)}
                              aria-label="Delete class slot"
                              className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-slate-400 hover:text-red-600 transition shrink-0"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                          <p className="text-[10px] text-slate-600 truncate">
                            {formatTime(slot.start_time)} – {formatTime(slot.end_time)}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                );
              })}

              {showNowLine && (
                <div
                  className="pointer-events-none absolute left-0 right-0 z-20 flex items-center"
                  style={{ top: `${nowTop}px` }}
                >
                  <span className="ml-1 rounded bg-red-500 px-1 py-0.5 text-[9px] font-bold text-white leading-none">
                    NOW
                  </span>
                  <div className="h-[2px] flex-1 bg-red-500/80" />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setModalOpen(false)}
            aria-hidden="true"
          />

          <div className="relative z-10 w-full max-w-xl max-h-[85vh] rounded-2xl bg-white border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">Add Classes to Timetable</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {error && (
                <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 p-2.5 text-xs text-red-700">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {subjects.length === 0 ? (
                <p className="text-sm text-slate-600">
                  No subjects yet. Open your <strong>Account sidebar → Manage Subjects</strong> first.
                </p>
              ) : (
                <form id="batch-timetable-form" onSubmit={handleSaveAll} className="space-y-4">
                  {drafts.map((row, index) => {
                    const collisions = getRowCollisions(row);
                    return (
                      <div
                        key={row.rowId}
                        className={`rounded-xl border p-4 space-y-3 ${
                          collisions.length > 0
                            ? 'border-red-300 bg-red-50/40'
                            : 'border-slate-200 bg-slate-50/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-600">
                            Class #{index + 1}
                          </span>
                          {drafts.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeDraft(row.rowId)}
                              className="p-1 rounded text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <select
                          value={row.subjectId}
                          onChange={(e) => updateDraft(row.rowId, { subjectId: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        >
                          {subjects.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} ({s.type === 'lab' ? 'Lab' : 'Theory'})
                            </option>
                          ))}
                        </select>

                        <div className="flex flex-wrap gap-1.5">
                          {DAYS.map((day) => {
                            const active = row.days.includes(day.value);
                            return (
                              <button
                                key={day.value}
                                type="button"
                                onClick={() => toggleDraftDay(row.rowId, day.value)}
                                className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                                  active
                                    ? 'bg-slate-900 text-white border-slate-900'
                                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                                }`}
                              >
                                {day.short}
                              </button>
                            );
                          })}
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <input
                            type="time"
                            required
                            value={row.startTime}
                            onChange={(e) => updateDraft(row.rowId, { startTime: e.target.value })}
                            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                          <input
                            type="time"
                            required
                            value={row.endTime}
                            onChange={(e) => updateDraft(row.rowId, { endTime: e.target.value })}
                            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>

                        {collisions.length > 0 && (
                          <div className="space-y-1 pt-1">
                            {collisions.map((msg, i) => (
                              <p
                                key={i}
                                className="flex items-start gap-1.5 text-xs font-medium text-red-700"
                              >
                                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                                <span>{msg}</span>
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() =>
                      setDrafts((prev) => [...prev, makeDraftRow(subjects[0]?.id ?? '')])
                    }
                    className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 py-2.5 text-xs font-semibold text-slate-700 hover:border-slate-500 hover:bg-slate-50 transition"
                  >
                    <Plus className="w-4 h-4" />
                    Add another subject
                  </button>
                </form>
              )}
            </div>

            {subjects.length > 0 && (
              <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-200 bg-slate-50">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="batch-timetable-form"
                  disabled={submitting || hasInvalidDraft}
                  className="rounded-lg bg-slate-900 px-4 py-1.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : 'Save All Classes'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}