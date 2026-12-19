import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { SubjectStat, TypeStat } from '../types/database';
import { AlertCircle, BookOpen, FlaskConical, RefreshCw, TrendingUp } from 'lucide-react';

function getAttendanceAdvice(attended: number, held: number, requiredPct: number) {
  if (held === 0) {
    return { text: 'No classes held yet', tone: 'neutral' as const };
  }
  const r = requiredPct / 100;
  if (r <= 0) {
    return { text: 'No minimum required', tone: 'safe' as const };
  }

  const currentPct = (attended / held) * 100;
  if (currentPct >= requiredPct) {
    const canMiss = Math.floor(attended / r - held);
    if (canMiss <= 0) {
      return { text: 'On the border — attend next class', tone: 'warn' as const };
    }
    return {
      text: `Safe to miss ${canMiss} class${canMiss === 1 ? '' : 'es'}`,
      tone: 'safe' as const,
    };
  }

  if (r >= 1) {
    return { text: '100% required — cannot reach after an absence', tone: 'danger' as const };
  }

  const need = Math.ceil((r * held - attended) / (1 - r));
  return {
    text: `Attend next ${need} class${need === 1 ? '' : 'es'} to reach ${requiredPct}%`,
    tone: 'danger' as const,
  };
}

export function StatsDashboard() {
  const [subjectStats, setSubjectStats] = useState<SubjectStat[]>([]);
  const [typeStats, setTypeStats] = useState<TypeStat[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadStats() {
    setError(null);
    setLoading(true);
    try {
      const [subjectsRes, typesRes] = await Promise.all([
        supabase
          .from('subject_stats')
          .select('*')
          .order('type', { ascending: true })
          .order('name', { ascending: true }),
        supabase.from('type_stats').select('*'),
      ]);

      if (subjectsRes.error) {
        setError(subjectsRes.error.message);
      } else {
        const normalizedSubjects = ((subjectsRes.data ?? []) as SubjectStat[]).map((row) => ({
          ...row,
          held: Number(row.held),
          attended: Number(row.attended),
          required_percentage: Number(row.required_percentage),
          percentage: row.percentage === null ? null : Number(row.percentage),
        }));
        setSubjectStats(normalizedSubjects);
      }

      if (typesRes.error) {
        setError(typesRes.error.message);
      } else {
        const normalizedTypes = ((typesRes.data ?? []) as TypeStat[]).map((row) => ({
          ...row,
          held: Number(row.held),
          attended: Number(row.attended),
          percentage: row.percentage === null ? null : Number(row.percentage),
        }));
        setTypeStats(normalizedTypes);
      }
    } catch {
      setError('Network error while loading attendance stats.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadStats();
  }, []);

  const theoryStat = typeStats.find((t) => t.type === 'theory') ?? {
    held: 0,
    attended: 0,
    percentage: null,
  };
  const labStat = typeStats.find((t) => t.type === 'lab') ?? {
    held: 0,
    attended: 0,
    percentage: null,
  };
  const overallHeld = theoryStat.held + labStat.held;
  const overallAttended = theoryStat.attended + labStat.attended;
  const overallPct = overallHeld === 0 ? null : Math.round((overallAttended / overallHeld) * 10000) / 100;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Attendance Overview</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Calculated live from your database views (cancelled classes excluded).
          </p>
        </div>
        <button
          type="button"
          onClick={loadStats}
          disabled={loading}
          className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="rounded-xl bg-white border border-slate-200 p-6 text-center text-sm text-slate-500">
          Loading statistics...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <SummaryCard
              title="Overall"
              icon={<TrendingUp className="w-4 h-4 text-slate-700" />}
              attended={overallAttended}
              held={overallHeld}
              percentage={overallPct}
              accentClass="bg-slate-900"
            />
            <SummaryCard
              title="Theory"
              icon={<BookOpen className="w-4 h-4 text-indigo-600" />}
              attended={theoryStat.attended}
              held={theoryStat.held}
              percentage={theoryStat.percentage}
              accentClass="bg-indigo-600"
            />
            <SummaryCard
              title="Lab"
              icon={<FlaskConical className="w-4 h-4 text-emerald-600" />}
              attended={labStat.attended}
              held={labStat.held}
              percentage={labStat.percentage}
              accentClass="bg-emerald-600"
            />
          </div>

          <section className="rounded-xl bg-white border border-slate-200 p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-900 mb-4">Per-Subject Breakdown</h3>

            {subjectStats.length === 0 ? (
              <p className="text-sm text-slate-500 py-2">
                No subjects added yet. Add subjects and log attendance to see your breakdown.
              </p>
            ) : (
              <div className="space-y-4">
                {subjectStats.map((stat) => {
                  const isLab = stat.type === 'lab';
                  const pct = stat.percentage ?? 0;
                  const meetsReq = stat.held === 0 || pct >= stat.required_percentage;
                  const advice = getAttendanceAdvice(
                    stat.attended,
                    stat.held,
                    stat.required_percentage
                  );

                  const adviceClass =
                    advice.tone === 'safe'
                      ? 'text-emerald-700'
                      : advice.tone === 'warn'
                        ? 'text-amber-700'
                        : advice.tone === 'danger'
                          ? 'text-red-700'
                          : 'text-slate-500';

                  return (
                    <div
                      key={stat.subject_id}
                      className="rounded-lg border border-slate-100 bg-slate-50/60 p-4 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-sm font-semibold text-slate-900 truncate">
                            {stat.name}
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
                        <div className="text-right">
                          <span
                            className={`text-sm font-bold ${
                              stat.held === 0
                                ? 'text-slate-400'
                                : meetsReq
                                  ? 'text-emerald-700'
                                  : 'text-red-600'
                            }`}
                          >
                            {stat.percentage === null ? '—' : `${stat.percentage.toFixed(1)}%`}
                          </span>
                          <span className="text-xs text-slate-500 ml-2">
                            ({stat.attended}/{stat.held} held)
                          </span>
                        </div>
                      </div>

                      <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            stat.held === 0
                              ? 'bg-slate-300'
                              : meetsReq
                                ? 'bg-emerald-500'
                                : 'bg-red-500'
                          }`}
                          style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-slate-500">Target: {stat.required_percentage}%</span>
                        <span className={`font-medium ${adviceClass}`}>{advice.text}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

interface SummaryCardProps {
  title: string;
  icon: React.ReactNode;
  attended: number;
  held: number;
  percentage: number | null;
  accentClass: string;
}

function SummaryCard({ title, icon, attended, held, percentage, accentClass }: SummaryCardProps) {
  return (
    <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          {title}
        </span>
        {icon}
      </div>
      <div className="flex items-baseline justify-between">
        <span className="text-2xl font-bold text-slate-900">
          {percentage === null ? '—' : `${percentage.toFixed(1)}%`}
        </span>
        <span className="text-xs text-slate-500">
          {attended}/{held} classes
        </span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
        <div
          className={`h-full rounded-full ${accentClass}`}
          style={{ width: `${percentage === null ? 0 : Math.min(100, Math.max(0, percentage))}%` }}
        />
      </div>
    </div>
  );
}