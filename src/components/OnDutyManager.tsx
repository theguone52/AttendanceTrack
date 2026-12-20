import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import type { OnDutyEntry, OnDutyStatus } from '../types/database';
import { AlertCircle, CheckCircle2, Clock, Plus, Trash2 } from 'lucide-react';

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

export function OnDutyManager() {
  const todayStr = getTodayDateString();
  const [entries, setEntries] = useState<OnDutyEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [odDate, setOdDate] = useState(todayStr);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('17:00');
  const [reason, setReason] = useState('');
  const [status, setStatus] = useState<OnDutyStatus>('unapproved');
  const [submitting, setSubmitting] = useState(false);

  async function loadEntries() {
    setError(null);
    const { data, error: fetchError } = await supabase
      .from('on_duty_entries')
      .select('*')
      .order('od_date', { ascending: false });

    if (fetchError) setError(fetchError.message);
    else setEntries((data as OnDutyEntry[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    loadEntries();
  }, []);

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (endTime <= startTime) {
      setError('End time must be after start time.');
      return;
    }

    setSubmitting(true);
    try {
      const { data, error: insertError } = await supabase
        .from('on_duty_entries')
        .insert({
          od_date: odDate,
          start_time: `${startTime}:00`,
          end_time: `${endTime}:00`,
          reason: reason.trim() || null,
          status,
        })
        .select()
        .single();

      if (insertError) {
        setError(insertError.message);
        return;
      }

      setEntries((prev) =>
        [data as OnDutyEntry, ...prev].sort((a, b) => b.od_date.localeCompare(a.od_date))
      );
      setReason('');
    } catch {
      setError('Network error while adding on-duty entry.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleStatus(entry: OnDutyEntry) {
    const nextStatus: OnDutyStatus = entry.status === 'approved' ? 'unapproved' : 'approved';
    const { error: updateError } = await supabase
      .from('on_duty_entries')
      .update({ status: nextStatus })
      .eq('id', entry.id);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setEntries((prev) =>
      prev.map((item) => (item.id === entry.id ? { ...item, status: nextStatus } : item))
    );
  }

  async function handleDelete(entry: OnDutyEntry) {
    const { error: deleteError } = await supabase
      .from('on_duty_entries')
      .delete()
      .eq('id', entry.id);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    setEntries((prev) => prev.filter((item) => item.id !== entry.id));
  }

  return (
    <div className="space-y-5">
      {error && (
        <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 p-2.5 text-xs text-red-700">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleAdd} className="space-y-3 rounded-xl bg-slate-50 border border-slate-200 p-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="od-date" className="block text-xs font-medium text-slate-600 mb-1">
              Date
            </label>
            <input
              id="od-date"
              type="date"
              required
              value={odDate}
              onChange={(e) => setOdDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white"
            />
          </div>
          <div>
            <label htmlFor="od-start" className="block text-xs font-medium text-slate-600 mb-1">
              Start Time
            </label>
            <input
              id="od-start"
              type="time"
              required
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white"
            />
          </div>
          <div>
            <label htmlFor="od-end" className="block text-xs font-medium text-slate-600 mb-1">
              End Time
            </label>
            <input
              id="od-end"
              type="time"
              required
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-6">
            <label htmlFor="od-reason" className="block text-xs font-medium text-slate-600 mb-1">
              Reason (Optional)
            </label>
            <input
              id="od-reason"
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Hackathon / Sports meet"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="od-status" className="block text-xs font-medium text-slate-600 mb-1">
              Status
            </label>
            <select
              id="od-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as OnDutyStatus)}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white"
            >
              <option value="unapproved">Unapproved</option>
              <option value="approved">Approved</option>
            </select>
          </div>
          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              Add OD
            </button>
          </div>
        </div>
      </form>

      {loading ? (
        <p className="text-center text-sm text-slate-500 py-4">Loading on-duty entries...</p>
      ) : entries.length === 0 ? (
        <p className="text-center text-sm text-slate-500 py-4">No on-duty entries yet.</p>
      ) : (
        <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl px-3">
          {entries.map((entry) => (
            <li
              key={entry.id}
              className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">
                  {entry.od_date}
                  {entry.reason ? ` · ${entry.reason}` : ''}
                </p>
                <p className="text-xs text-slate-500 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {formatTime(entry.start_time)} – {formatTime(entry.end_time)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleToggleStatus(entry)}
                  className={`flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold border transition ${
                    entry.status === 'approved'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                      : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {entry.status === 'approved' ? 'Approved' : 'Unapproved'}
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(entry)}
                  aria-label="Delete on-duty entry"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}