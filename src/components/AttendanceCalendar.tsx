import { useMemo, useState } from 'react';
import type { ClassSession, OnDutyEntry } from '../types/database';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface AttendanceCalendarProps {
  sessions: ClassSession[];
  odEntries: OnDutyEntry[];
  onSelectDate: (dateStr: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function toDateStr(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function AttendanceCalendar({
  sessions,
  odEntries,
  onSelectDate,
}: AttendanceCalendarProps) {
  const today = new Date();
  const todayStr = toDateStr(today.getFullYear(), today.getMonth(), today.getDate());

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());

  const sessionsByDate = useMemo(() => {
    const map = new Map<string, ClassSession[]>();
    for (const s of sessions) {
      if (s.status === 'cancelled') continue;
      const list = map.get(s.session_date) ?? [];
      list.push(s);
      map.set(s.session_date, list);
    }
    return map;
  }, [sessions]);

  const odDateSet = useMemo(() => new Set(odEntries.map((o) => o.od_date)), [odEntries]);

  const firstDayDow = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  function prevMonth() {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (viewYear === today.getFullYear() && viewMonth === today.getMonth()) return;
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  const isCurrentMonth = viewYear === today.getFullYear() && viewMonth === today.getMonth();

  return (
    <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Attendance History Calendar
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Hover a date to see its attendance %, or click to open its summary.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={prevMonth}
            aria-label="Previous month"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 min-w-[110px] text-center">
            {monthLabel}
          </span>
          <button
            type="button"
            onClick={nextMonth}
            disabled={isCurrentMonth}
            aria-label="Next month"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1.5 text-center">
        {WEEKDAYS.map((day) => (
          <div key={day} className="text-[10px] font-semibold text-slate-400 py-1">
            {day}
          </div>
        ))}

        {Array.from({ length: firstDayDow }).map((_, i) => (
          <div key={`empty-${i}`} />
        ))}

        {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
          const dateStr = toDateStr(viewYear, viewMonth, day);
          const isFuture = dateStr > todayStr;
          const daySessions = sessionsByDate.get(dateStr) ?? [];
          const hasOd = odDateSet.has(dateStr);

          const presentCount = daySessions.filter((s) => s.status === 'present').length;
          const absentCount = daySessions.filter((s) => s.status === 'absent').length;
          const dayPct =
            daySessions.length > 0
              ? Math.round((presentCount / daySessions.length) * 1000) / 10
              : null;

          let cellClass =
            'bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700';

          if (daySessions.length > 0) {
            if (absentCount === 0) {
              cellClass =
                'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800';
            } else if (presentCount === 0) {
              cellClass = hasOd
                ? 'bg-sky-100 dark:bg-sky-900/50 text-sky-800 dark:text-sky-200 border-sky-200 dark:border-sky-800'
                : 'bg-red-100 dark:bg-red-900/50 text-red-800 dark:text-red-200 border-red-200 dark:border-red-800';
            } else {
              cellClass =
                'bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 border-amber-200 dark:border-amber-800';
            }
          }

          return (
            <button
              key={dateStr}
              type="button"
              disabled={isFuture}
              onClick={() => onSelectDate(dateStr)}
              className={`group relative h-9 rounded-lg border text-xs font-semibold transition flex items-center justify-center ${
                isFuture
                  ? 'opacity-30 cursor-not-allowed border-transparent text-slate-400'
                  : `${cellClass} hover:ring-2 hover:ring-slate-400 dark:hover:ring-slate-500`
              } ${dateStr === todayStr ? 'ring-2 ring-indigo-500' : ''}`}
            >
              {day}

              {!isFuture && (
                <span className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 z-20 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-[10px] font-semibold text-white opacity-0 shadow-md transition-opacity group-hover:opacity-100">
                  {dayPct !== null
                    ? `${dayPct}% (${presentCount}/${daySessions.length})${hasOd ? ' · OD' : ''}`
                    : 'No classes'}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400" /> All Present
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-amber-400" /> Mixed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-sky-400" /> Absent (OD)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-red-400" /> Absent
        </span>
      </div>
    </section>
  );
}