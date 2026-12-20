import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { ClassSession, OnDutyEntry, Subject, TimetableSlot } from '../types/database';
import { AlertCircle, CheckCircle2, ShieldAlert, TrendingUp } from 'lucide-react';
import { AttendanceCalendar } from './AttendanceCalendar';
import { exportAttendanceCsv, exportAttendancePrintReport } from '../lib/exportReport';
import { Download, Printer } from 'lucide-react';

type CalcMode = 'without-od' | 'approved-od' | 'all-od';
type SubjectFilter = 'all' | 'theory' | 'lab' | 'at-risk';

const TARGET_PCT = 75;



interface DualStats {
  totalHeld: number;
  presentCount: number;
  approvedOdCount: number;
  unapprovedOdCount: number;
  absentCount: number;
  pctWithoutOd: number;
  pctApprovedOd: number;
  pctAllOd: number;
}

function calcPct(num: number, den: number) {
  if (den <= 0) return 0;
  return Math.round((num / den) * 1000) / 10;
}

function getActivePct(stats: DualStats, mode: CalcMode) {
  if (mode === 'without-od') return stats.pctWithoutOd;
  if (mode === 'approved-od') return stats.pctApprovedOd;
  return stats.pctAllOd;
}

function getActivePresent(stats: DualStats, mode: CalcMode) {
  if (mode === 'without-od') return stats.presentCount;
  if (mode === 'approved-od') return stats.presentCount + stats.approvedOdCount;
  return stats.presentCount + stats.approvedOdCount + stats.unapprovedOdCount;
}

function getTargetHint(present: number, total: number): { text: string; tone: 'good' | 'warn' } {
  if (total === 0) return { text: 'No classes recorded yet', tone: 'good' };
  const pct = (present / total) * 100;
  if (pct >= TARGET_PCT) {
    // Max consecutive absences while staying >= 75%
    const canMiss = Math.floor((present / (TARGET_PCT / 100)) - total);
    if (canMiss <= 0) {
      return { text: 'On the edge — attend next class', tone: 'warn' };
    }
    return {
      text: `Safe · can miss ${canMiss} more ${canMiss === 1 ? 'class' : 'classes'}`,
      tone: 'good',
    };
  }
  // Min consecutive presents needed to reach >= 75%
  const need = Math.ceil(((TARGET_PCT / 100) * total - present) / (1 - TARGET_PCT / 100));
  return {
    text: `Attend next ${need} ${need === 1 ? 'class' : 'classes'} to reach ${TARGET_PCT}%`,
    tone: 'warn',
  };
}

function getPctColor(pct: number, total: number) {
  if (total === 0) return 'text-slate-400';
  if (pct >= TARGET_PCT) return 'text-emerald-700';
  if (pct >= 65) return 'text-amber-700';
  return 'text-red-600';
}

function computeDualStats(
  sessions: ClassSession[],
  slotMap: Map<string, TimetableSlot>,
  odByDate: Map<string, OnDutyEntry[]>
): DualStats {
  let totalHeld = 0;
  let presentCount = 0;
  let approvedOdCount = 0;
  let unapprovedOdCount = 0;

  for (const session of sessions) {
    if (session.status === 'cancelled') continue;
    totalHeld += 1;

    if (session.status === 'present') {
      presentCount += 1;
      continue;
    }

    if (session.status === 'absent' && session.slot_id) {
      const slot = slotMap.get(session.slot_id);
      const dayOds = odByDate.get(session.session_date) ?? [];
      if (slot && dayOds.length > 0) {
        const approvedMatch = dayOds.find(
          (od) =>
            od.status === 'approved' &&
            slot.start_time < od.end_time &&
            slot.end_time > od.start_time
        );
        if (approvedMatch) {
          approvedOdCount += 1;
          continue;
        }
        const unapprovedMatch = dayOds.find(
          (od) =>
            od.status === 'unapproved' &&
            slot.start_time < od.end_time &&
            slot.end_time > od.start_time
        );
        if (unapprovedMatch) {
          unapprovedOdCount += 1;
        }
      }
    }
  }

  const absentCount = Math.max(0, totalHeld - presentCount - approvedOdCount - unapprovedOdCount);

  return {
    totalHeld,
    presentCount,
    approvedOdCount,
    unapprovedOdCount,
    absentCount,
    pctWithoutOd: calcPct(presentCount, totalHeld),
    pctApprovedOd: calcPct(presentCount + approvedOdCount, totalHeld),
    pctAllOd: calcPct(presentCount + approvedOdCount + unapprovedOdCount, totalHeld),
  };
}

function SegmentedBar({ stats, mode, height = 'h-2.5' }: { stats: DualStats; mode: CalcMode; height?: string }) {
  if (stats.totalHeld === 0) {
    return <div className={`${height} w-full rounded-full bg-slate-100`} />;
  }

  const presentW = (stats.presentCount / stats.totalHeld) * 100;
  const approvedW = mode !== 'without-od' ? (stats.approvedOdCount / stats.totalHeld) * 100 : 0;
  const pendingW = mode === 'all-od' ? (stats.unapprovedOdCount / stats.totalHeld) * 100 : 0;

  return (
    <div className={`relative ${height} w-full rounded-full bg-red-100 overflow-hidden flex`}>
      {presentW > 0 && (
        <div
          className="h-full bg-emerald-500 transition-all duration-300"
          style={{ width: `${presentW}%` }}
          title={`Present: ${stats.presentCount}`}
        />
      )}
      {approvedW > 0 && (
        <div
          className="h-full bg-sky-500 transition-all duration-300"
          style={{ width: `${approvedW}%` }}
          title={`Approved OD: ${stats.approvedOdCount}`}
        />
      )}
      {pendingW > 0 && (
        <div
          className="h-full bg-amber-400 transition-all duration-300"
          style={{ width: `${pendingW}%` }}
          title={`Pending OD: ${stats.unapprovedOdCount}`}
        />
      )}
      <div
        className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-slate-900/50"
        style={{ left: `${TARGET_PCT}%` }}
        title={`${TARGET_PCT}% target`}
      />
    </div>
  );
}

interface StatsDashboardProps {
  onOpenDate?: (date: string) => void;
}

export function StatsDashboard({ onOpenDate }: StatsDashboardProps) {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [slots, setSlots] = useState<TimetableSlot[]>([]);
  const [sessions, setSessions] = useState<ClassSession[]>([]);
  const [odEntries, setOdEntries] = useState<OnDutyEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [mode, setMode] = useState<CalcMode>('approved-od');
  const [filter, setFilter] = useState<SubjectFilter>('all');

  useEffect(() => {
    async function load() {
      setError(null);
      try {
        const [subjectsRes, slotsRes, sessionsRes, odRes] = await Promise.all([
          supabase.from('subjects').select('*').order('name', { ascending: true }),
          supabase.from('timetable_slots').select('*'),
          supabase.from('class_sessions').select('*'),
          supabase.from('on_duty_entries').select('*'),
        ]);

        if (subjectsRes.error) setError(subjectsRes.error.message);
        else setSubjects((subjectsRes.data as Subject[]) ?? []);

        if (slotsRes.error) setError(slotsRes.error.message);
        else setSlots((slotsRes.data as TimetableSlot[]) ?? []);

        if (sessionsRes.error) setError(sessionsRes.error.message);
        else setSessions((sessionsRes.data as ClassSession[]) ?? []);

        if (odRes.error) setError(odRes.error.message);
        else setOdEntries((odRes.data as OnDutyEntry[]) ?? []);
      } catch {
        setError('Network error while loading stats.');
      } finally {
        setLoading(false);
      }
    }

    load();
  }, []);

  if (loading) {
    return (
      <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center text-sm text-slate-500">
        Calculating attendance stats...
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-3.5 text-sm text-red-700">
        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
        <span>{error}</span>
      </div>
    );
  }

  const slotMap = new Map(slots.map((s) => [s.id, s]));
  const odByDate = new Map<string, OnDutyEntry[]>();
  for (const od of odEntries) {
    const list = odByDate.get(od.od_date) ?? [];
    list.push(od);
    odByDate.set(od.od_date, list);
  }

  const overall = computeDualStats(sessions, slotMap, odByDate);
  const theoryIds = new Set(subjects.filter((s) => s.type === 'theory').map((s) => s.id));
  const labIds = new Set(subjects.filter((s) => s.type === 'lab').map((s) => s.id));

  const theoryStats = computeDualStats(
    sessions.filter((s) => theoryIds.has(s.subject_id)),
    slotMap,
    odByDate
  );
  const labStats = computeDualStats(
    sessions.filter((s) => labIds.has(s.subject_id)),
    slotMap,
    odByDate
  );

  const overallPct = getActivePct(overall, mode);
  const overallPresent = getActivePresent(overall, mode);
  const overallHint = getTargetHint(overallPresent, overall.totalHeld);

  const subjectRows = subjects.map((subject) => {
    const st = computeDualStats(
      sessions.filter((s) => s.subject_id === subject.id),
      slotMap,
      odByDate
    );
    return { subject, st, activePct: getActivePct(st, mode), activePresent: getActivePresent(st, mode) };
  });

  const filteredRows = subjectRows.filter(({ subject, st, activePct }) => {
    if (filter === 'theory') return subject.type === 'theory';
    if (filter === 'lab') return subject.type === 'lab';
    if (filter === 'at-risk') return st.totalHeld > 0 && activePct < TARGET_PCT;
    return true;
  });

  const atRiskCount = subjectRows.filter((r) => r.st.totalHeld > 0 && r.activePct < TARGET_PCT).length;

  return (
    <div className="space-y-5">
      {/* Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">Attendance Overview</h2>
          <p className="text-xs text-slate-500">
            Switch how On-Duty (OD) hours are counted. Dark line marks {TARGET_PCT}%.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            {(
              [
                { id: 'without-od', label: 'Without OD' },
                { id: 'approved-od', label: 'Approved OD' },
                { id: 'all-od', label: 'All OD' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  mode === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => exportAttendanceCsv(subjects, slots, sessions, odEntries)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>

          <button
            type="button"
            onClick={() => exportAttendancePrintReport(subjects, slots, sessions, odEntries)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
          >
            <Printer className="w-3.5 h-3.5" />
            PDF
          </button>
        </div>
      </div>

      {/* Hero Card + Theory/Lab Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Overall Attendance
              </p>
              <div className="flex items-baseline gap-2.5 mt-1">
                <span className={`text-4xl font-extrabold tracking-tight ${getPctColor(overallPct, overall.totalHeld)}`}>
                  {overall.totalHeld === 0 ? '—' : `${overallPct}%`}
                </span>
                <span className="text-xs font-medium text-slate-500">
                  {overallPresent} / {overall.totalHeld} classes
                </span>
              </div>
            </div>

            {overall.totalHeld > 0 && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                  overallPct >= TARGET_PCT
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-red-50 text-red-700'
                }`}
              >
                {overallPct >= TARGET_PCT ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <ShieldAlert className="w-3.5 h-3.5" />
                )}
                {overallPct >= TARGET_PCT ? 'On Track' : `Below ${TARGET_PCT}%`}
              </span>
            )}
          </div>

          <SegmentedBar stats={overall} mode={mode} height="h-3" />

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-3 text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                Present ({overall.presentCount})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
                Approved OD ({overall.approvedOdCount})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                Pending OD ({overall.unapprovedOdCount})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-red-200" />
                Absent ({overall.absentCount})
              </span>
            </div>
          </div>

          <p
            className={`text-xs font-medium flex items-center gap-1.5 pt-2 border-t border-slate-100 ${
              overallHint.tone === 'good' ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5 shrink-0" />
            {overallHint.text}
          </p>
        </div>

        {/* Theory & Lab Side Cards */}
        <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
          {[
            { title: 'Theory', st: theoryStats, badge: 'bg-indigo-50 text-indigo-700' },
            { title: 'Lab', st: labStats, badge: 'bg-emerald-50 text-emerald-700' },
          ].map(({ title, st, badge }) => {
            const pct = getActivePct(st, mode);
            const attended = getActivePresent(st, mode);
            return (
              <div
                key={title}
                className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs space-y-2.5 flex flex-col justify-center"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${badge}`}>
                    {title}
                  </span>
                  <span className={`text-xl font-bold ${getPctColor(pct, st.totalHeld)}`}>
                    {st.totalHeld === 0 ? '—' : `${pct}%`}
                  </span>
                </div>
                <SegmentedBar stats={st} mode={mode} height="h-2" />
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>
                    {attended}/{st.totalHeld} attended
                  </span>
                  <span>
                    No OD: {st.pctWithoutOd}% · All OD: {st.pctAllOd}%
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Subject Breakdown */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">By Subject</h3>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: `All (${subjects.length})` },
                { id: 'theory', label: 'Theory' },
                { id: 'lab', label: 'Lab' },
                { id: 'at-risk', label: `Below ${TARGET_PCT}% (${atRiskCount})` },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setFilter(pill.id)}
                className={`px-2.5 py-1 rounded-full text-xs font-medium border transition ${
                  filter === pill.id
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>

        {filteredRows.length === 0 ? (
          <div className="rounded-2xl bg-white border border-slate-200 p-6 text-center text-sm text-slate-500">
            No subjects match this filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredRows.map(({ subject, st, activePct, activePresent }) => {
              const hint = getTargetHint(activePresent, st.totalHeld);
              const isLab = subject.type === 'lab';
              const hasOd = st.approvedOdCount > 0 || st.unapprovedOdCount > 0;

              return (
                <div
                  key={subject.id}
                  className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{subject.name}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
                            isLab
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-indigo-50 text-indigo-700'
                          }`}
                        >
                          {isLab ? 'Lab' : 'Theory'}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {activePresent} / {st.totalHeld} classes
                        </span>
                      </div>
                    </div>

                    <span className={`text-2xl font-bold shrink-0 ${getPctColor(activePct, st.totalHeld)}`}>
                      {st.totalHeld === 0 ? '—' : `${activePct}%`}
                    </span>
                  </div>

                  <SegmentedBar stats={st} mode={mode} height="h-2" />

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className={hint.tone === 'good' ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                      {hint.text}
                    </span>

                    {hasOd && (
                      <span className="text-slate-500">
                        No OD {st.pctWithoutOd}% · Appr {st.pctApprovedOd}% · All {st.pctAllOd}%
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
      <AttendanceCalendar
        sessions={sessions}
        odEntries={odEntries}
        onSelectDate={(dateStr) => onOpenDate?.(dateStr)}
      />
    </div>
  );
}