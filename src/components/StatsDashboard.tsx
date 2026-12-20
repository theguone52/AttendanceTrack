import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { ClassSession, OnDutyEntry, Subject, TimetableSlot } from '../types/database';
import { AlertCircle } from 'lucide-react';

interface DualStats {
  totalHeld: number;
  presentCount: number;
  approvedOdCount: number;
  unapprovedOdCount: number;
  pctWithoutOd: number;
  pctApprovedOd: number;
  pctAllOd: number;
}

function calcPct(num: number, den: number) {
  if (den <= 0) return 0;
  return Math.round((num / den) * 1000) / 10;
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

  return {
    totalHeld,
    presentCount,
    approvedOdCount,
    unapprovedOdCount,
    pctWithoutOd: calcPct(presentCount, totalHeld),
    pctApprovedOd: calcPct(presentCount + approvedOdCount, totalHeld),
    pctAllOd: calcPct(presentCount + approvedOdCount + unapprovedOdCount, totalHeld),
  };
}

export function StatsDashboard() {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [slots, setSlots] = useState<TimetableSlot[]>([]);
  const [sessions, setSessions] = useState<ClassSession[]>([]);
  const [odEntries, setOdEntries] = useState<OnDutyEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
      <div className="rounded-xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-500">
        Calculating attendance stats...
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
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
  const subjectIdsByType = (type: 'theory' | 'lab') =>
    new Set(subjects.filter((s) => s.type === type).map((s) => s.id));

  const theoryIds = subjectIdsByType('theory');
  const labIds = subjectIdsByType('lab');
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

  function SummaryCard({ title, stats }: { title: string; stats: DualStats }) {
    return (
      <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          <span className="text-xs text-slate-500">
            {stats.presentCount}/{stats.totalHeld} held
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-2">
            <p className="text-lg font-bold text-slate-900">{stats.pctWithoutOd}%</p>
            <p className="text-[10px] font-medium text-slate-500">Without OD</p>
          </div>
          <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2">
            <p className="text-lg font-bold text-emerald-700">{stats.pctApprovedOd}%</p>
            <p className="text-[10px] font-medium text-emerald-700">
              Approved OD (+{stats.approvedOdCount})
            </p>
          </div>
          <div className="rounded-lg bg-amber-50 border border-amber-200 p-2">
            <p className="text-lg font-bold text-amber-700">{stats.pctAllOd}%</p>
            <p className="text-[10px] font-medium text-amber-700">
              Incl. Pending (+{stats.unapprovedOdCount})
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <SummaryCard title="Overall" stats={overall} />
        <SummaryCard title="Theory" stats={theoryStats} />
        <SummaryCard title="Lab" stats={labStats} />
      </div>

      <section className="rounded-xl bg-white border border-slate-200 p-5 shadow-xs space-y-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Subject Breakdown</h2>
          <p className="text-xs text-slate-500">
            OD entries cross-check against scheduled class times. Manage approvals in the sidebar.
          </p>
        </div>

        {subjects.length === 0 ? (
          <p className="text-sm text-slate-500 py-4 text-center">No subjects added yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 pr-3 font-medium">Subject</th>
                  <th className="py-2 px-2 font-medium text-center">Without OD</th>
                  <th className="py-2 px-2 font-medium text-center">Approved OD</th>
                  <th className="py-2 pl-2 font-medium text-center">Incl. Unapproved</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {subjects.map((subject) => {
                  const st = computeDualStats(
                    sessions.filter((s) => s.subject_id === subject.id),
                    slotMap,
                    odByDate
                  );
                  return (
                    <tr key={subject.id}>
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-900">{subject.name}</span>
                          <span
                            className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${
                              subject.type === 'lab'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-indigo-50 text-indigo-700'
                            }`}
                          >
                            {subject.type === 'lab' ? 'Lab' : 'Theory'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-2 text-center font-semibold text-slate-800">
                        {st.pctWithoutOd}%
                      </td>
                      <td className="py-3 px-2 text-center font-semibold text-emerald-700">
                        {st.pctApprovedOd}%
                      </td>
                      <td className="py-3 pl-2 text-center font-semibold text-amber-700">
                        {st.pctAllOd}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}