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

const THEORY_BORDERS = [
  'border-l-indigo-500 bg-indigo-500/15 text-indigo-100',
  'border-l-sky-500 bg-sky-500/15 text-sky-100',
  'border-l-violet-500 bg-violet-500/15 text-violet-100',
  'border-l-amber-500 bg-amber-500/15 text-amber-100',
  'border-l-rose-500 bg-rose-500/15 text-rose-100',
];

const THEORY_BORDERS_LIGHT = [
  'border-l-indigo-500 bg-indigo-50/80',
  'border-l-sky-500 bg-sky-50/80',
  'border-l-violet-500 bg-violet-50/80',
  'border-l-amber-500 bg-amber-50/80',
  'border-l-rose-500 bg-rose-50/80',
];

interface DraftClassRow {
  rowId: string;
  subjectId: string;
  days: number[];
  startTime: string;
  endTime: string;
}

function timeToMinutes(time: string) {
  const [h, m] = time.slice(0, 5).split(':').map(Number);
  return h * 60 + m;
}

function formatTime(time: string) {
  const [hoursStr, minutesStr] = time.slice(0, 5).split(':');
  const hours = Number(hoursStr);
  const suffix = hours >= 12 ? 'PM' : 'AM';
  const displayHour = hours % 12 || 12;
  return `${displayHour}:${minutesStr} ${suffix}`;
}

function getSlotAccent(subject: Subject | undefined) {
  if (!subject) {
    return 'border-l-slate-400 bg-[var(--bg-surface-muted)]';
  }
  if (subject.type === 'lab') {
    return 'border-l-emerald-500 bg-emerald-50 dark:bg-emerald-500/15';
  }
  const hash = subject.name.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const idx = hash % THEORY_BORDERS.length;
  return `${THEORY_BORDERS_LIGHT[idx]} dark:${THEORY_BORDERS[idx].split(' ')[1]}`;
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
  const todayDow = now.getDay();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  // Build unique sorted time windows strictly from user's added slots
  const timeWindows = Array.from(
    new Map(
      slots.map((slot) => {
        const start = slot.start_time.slice(0, 5);
        const end = slot.end_time.slice(0, 5);
        const key = `${start}-${end}`;
        return [key, { key, start, end }];
      })
    ).values()
  ).sort((a, b) => {
    const startDiff = timeToMinutes(a.start) - timeToMinutes(b.start);
    return startDiff !== 0 ? startDiff : timeToMinutes(a.end) - timeToMinutes(b.end);
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[var(--text-primary)]">Timetable Board</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Dynamic weekly schedule · Rows adapt automatically to your added class timings.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="btn-shiny flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-3.5 py-2 text-sm font-bold text-white shadow-sm hover:opacity-95 transition shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Class
        </button>
      </div>

      {error && !modalOpen && (
        <div className="flex items-start gap-2 rounded-xl bg-red-500/15 border border-red-500/40 p-3 text-sm text-red-700 dark:text-red-300">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-8 text-center text-sm text-[var(--text-secondary)]">
          Loading timetable...
        </div>
      ) : timeWindows.length === 0 ? (
        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-10 text-center space-y-2">
          <p className="font-dotted text-base font-bold text-[var(--text-primary)]">
            No classes added yet
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            Click <strong>Add Class</strong> to start building your timetable. Only your active time slots will appear here.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-xs overflow-x-auto">
          <div className="min-w-[680px]">
            {/* Days Header Row — styled directly with theme CSS variables */}
            <div
              className="grid border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] sticky top-0 z-10"
              style={{ gridTemplateColumns: `112px repeat(${visibleDays.length}, minmax(0, 1fr))` }}
            >
              <div className="p-3 text-center text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center justify-center">
                Time
              </div>
              {visibleDays.map((day) => {
                const isToday = day.value === todayDow;
                return (
                  <div
                    key={day.value}
                    className={`p-3 text-center border-l border-[var(--border-subtle)] text-xs font-bold ${
                      isToday
                        ? 'bg-[var(--accent-primary)]/20 text-[var(--accent-primary)]'
                        : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {day.label}
                  </div>
                );
              })}
            </div>

            {/* Dynamic Time Slot Rows */}
            {timeWindows.map((win) => {
              const startMins = timeToMinutes(win.start);
              const endMins = timeToMinutes(win.end);
              const isOngoingWindow = nowMinutes >= startMins && nowMinutes < endMins;

              return (
                <div
                  key={win.key}
                  className="grid border-b last:border-b-0 border-[var(--border-subtle)]"
                  style={{ gridTemplateColumns: `112px repeat(${visibleDays.length}, minmax(0, 1fr))` }}
                >
                  {/* Time Column */}
                  <div
                    className={`p-3 flex flex-col items-center justify-center text-center leading-tight tabular-nums ${
                      isOngoingWindow
                        ? 'bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]'
                        : 'bg-[var(--bg-surface-muted)]/40 text-[var(--text-secondary)]'
                    }`}
                  >
                    <span className="text-xs font-bold">{formatTime(win.start)}</span>
                    <span className="text-[10px] opacity-75">{formatTime(win.end)}</span>
                    {isOngoingWindow && (
                      <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-red-500 px-1.5 py-0.5 text-[9px] font-bold text-white leading-none">
                        NOW
                      </span>
                    )}
                  </div>

                  {/* Day Cells */}
                  {visibleDays.map((day) => {
                    const isToday = day.value === todayDow;
                    const cellSlots = slots.filter(
                      (s) =>
                        s.day_of_week === day.value &&
                        s.start_time.slice(0, 5) === win.start &&
                        s.end_time.slice(0, 5) === win.end
                    );

                    return (
                      <div
                        key={`${win.key}-${day.value}`}
                        className={`p-1.5 border-l border-[var(--border-subtle)] min-h-[74px] flex flex-col gap-1.5 ${
                          isToday ? 'bg-[var(--accent-primary)]/5' : ''
                        }`}
                      >
                        {cellSlots.map((slot) => {
                          const subject = subjectMap.get(slot.subject_id);
                          return (
                            <div
                              key={slot.id}
                              className={`group rounded-xl border border-[var(--border-subtle)] border-l-4 px-2.5 py-2 shadow-xs transition hover:border-[var(--accent-primary)] ${getSlotAccent(subject)}`}
                            >
                              <div className="flex items-start justify-between gap-1">
                                <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                                  {subject?.name ?? 'Unknown'}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSlot(slot)}
                                  aria-label="Delete class slot"
                                  className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-[var(--text-secondary)] hover:text-red-500 transition shrink-0"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                              <p className="text-[10px] text-[var(--text-secondary)] truncate tabular-nums">
                                {subject?.type === 'lab' ? 'Lab' : 'Theory'} · {formatTime(slot.start_time)} – {formatTime(slot.end_time)}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
            onClick={() => setModalOpen(false)}
            aria-hidden="true"
          />

          <div className="relative z-10 w-full max-w-xl max-h-[85vh] rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-2xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                Add Classes to Timetable
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {error && (
                <div className="flex items-start gap-2 rounded-xl bg-red-500/15 border border-red-500/40 p-2.5 text-xs text-red-700 dark:text-red-300">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {subjects.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">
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
                            ? 'border-red-500/50 bg-red-500/10'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[var(--text-secondary)]">
                            Class #{index + 1}
                          </span>
                          {drafts.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeDraft(row.rowId)}
                              className="p-1 rounded text-[var(--text-secondary)] hover:text-red-500"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <select
                          value={row.subjectId}
                          onChange={(e) => updateDraft(row.rowId, { subjectId: e.target.value })}
                          className="w-full rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-sm bg-[var(--bg-surface)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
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
                                className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition ${
                                  active
                                    ? 'bg-[var(--accent-primary)] text-white border-[var(--accent-primary)]'
                                    : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--accent-primary)]'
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
                            className="w-full rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-sm bg-[var(--bg-surface)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
                          />
                          <input
                            type="time"
                            required
                            value={row.endTime}
                            onChange={(e) => updateDraft(row.rowId, { endTime: e.target.value })}
                            className="w-full rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-sm bg-[var(--bg-surface)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
                          />
                        </div>

                        {collisions.length > 0 && (
                          <div className="space-y-1 pt-1">
                            {collisions.map((msg, i) => (
                              <p
                                key={i}
                                className="flex items-start gap-1.5 text-xs font-bold text-red-600 dark:text-red-400"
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
                    className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--border-subtle)] py-2.5 text-xs font-bold text-[var(--text-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)] transition"
                  >
                    <Plus className="w-4 h-4" />
                    Add another subject
                  </button>
                </form>
              )}
            </div>

            {subjects.length > 0 && (
              <div className="flex justify-end gap-2 px-5 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-sm font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="batch-timetable-form"
                  disabled={submitting || hasInvalidDraft}
                  className="btn-shiny rounded-xl bg-[var(--accent-primary)] px-4 py-1.5 text-sm font-bold text-white hover:opacity-95 disabled:opacity-50"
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