import { useEffect, useState } from 'react';
import { AuthForm } from './components/AuthForm';
import { ResetPasswordForm } from './components/ResetPasswordForm';
import { ProfileManager } from './components/ProfileManager';
import { TimetableManager } from './components/TimetableManager';
import { AttendanceLogger } from './components/AttendanceLogger';
import { StatsDashboard } from './components/StatsDashboard';
import { DaySummaryModal } from './components/DaySummaryModal';
import { useAuth } from './context/AuthContext';
import { supabase } from './lib/supabase';
import { parseAvatar } from './lib/avatars';
import type { Profile, Subject, TimetableSlot } from './types/database';
import { BarChart3, CalendarDays, ClipboardCheck } from 'lucide-react';

type Tab = 'attendance' | 'stats' | 'timetable';

function getTodayDateString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function timeToMinutes(time: string) {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

function formatClock(date: Date) {
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

function formatHeaderDate(date: Date) {
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export default function App() {
  const { user, loading, isPasswordRecovery, clearPasswordRecovery } = useAuth();
  const [activeTab, setActiveTab] = useState<Tab>('attendance');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [summaryDate, setSummaryDate] = useState<string | null>(null);

  const [now, setNow] = useState(new Date());
  const [slots, setSlots] = useState<TimetableSlot[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);

  async function refreshSchedule() {
    if (!user) return;
    const [slotsRes, subjectsRes] = await Promise.all([
      supabase.from('timetable_slots').select('*').order('start_time', { ascending: true }),
      supabase.from('subjects').select('*'),
    ]);
    if (!slotsRes.error) setSlots((slotsRes.data as TimetableSlot[]) ?? []);
    if (!subjectsRes.error) setSubjects((subjectsRes.data as Subject[]) ?? []);
  }

  useEffect(() => {
    if (!user) {
      setProfile(null);
      setProfileLoading(false);
      setSidebarOpen(false);
      setSlots([]);
      setSubjects([]);
      return;
    }

    let cancelled = false;
    setProfileLoading(true);
    supabase
      .from('profiles')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) {
          setProfile((data as Profile | null) ?? null);
          setProfileLoading(false);
        }
      });

    refreshSchedule();

    return () => {
      cancelled = true;
    };
  }, [user]);

  if (loading || (user && profileLoading && !isPasswordRecovery)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600 text-sm">
        Loading session...
      </div>
    );
  }

  if (isPasswordRecovery && user) {
    return <ResetPasswordForm onComplete={clearPasswordRecovery} />;
  }

  if (!user) {
    return <AuthForm />;
  }

  if (!profile) {
    return (
      <ProfileManager
        initialProfile={null}
        isOnboarding
        onSaved={(saved) => {
          setProfile(saved);
          refreshSchedule();
        }}
      />
    );
  }

  const avatar = parseAvatar(profile.avatar_id);
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const todaySlots = slots.filter((s) => s.day_of_week === now.getDay());
  const ongoingSlot = todaySlots.find(
    (s) => nowMinutes >= timeToMinutes(s.start_time) && nowMinutes < timeToMinutes(s.end_time)
  );
  const nextSlot = !ongoingSlot
    ? todaySlots.find((s) => timeToMinutes(s.start_time) > nowMinutes)
    : undefined;

  const statusText = ongoingSlot
    ? `Now: ${subjectMap.get(ongoingSlot.subject_id)?.name ?? 'Class'}`
    : nextSlot
      ? `Next: ${subjectMap.get(nextSlot.subject_id)?.name ?? 'Class'}`
      : 'No class now';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setSummaryDate(getTodayDateString(now))}
          className="text-left min-w-0 group"
        >
          <p className="text-sm font-bold text-slate-900 truncate group-hover:text-indigo-600 transition">
            {formatClock(now)} · {formatHeaderDate(now)}
          </p>
          <p className="text-xs text-slate-500 truncate flex items-center gap-1.5">
            {ongoingSlot && (
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            )}
            <span>{statusText}</span>
          </p>
        </button>

        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          aria-label="Open profile and account menu"
          className={`w-10 h-10 rounded-xl flex items-center justify-center font-mono text-xs font-bold tracking-tight shrink-0 shadow-xs hover:scale-105 transition ${avatar.bgClass}`}
        >
          {avatar.symbol}
        </button>
      </header>

      <nav className="bg-white border-b border-slate-200 px-4 overflow-x-auto">
        <div className="max-w-5xl mx-auto flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('attendance')}
            className={`flex items-center gap-1.5 px-3 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition ${
              activeTab === 'attendance'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <ClipboardCheck className="w-4 h-4" />
            Attendance
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('stats')}
            className={`flex items-center gap-1.5 px-3 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition ${
              activeTab === 'stats'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            Stats
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('timetable')}
            className={`flex items-center gap-1.5 px-3 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition ${
              activeTab === 'timetable'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarDays className="w-4 h-4" />
            Timetable
          </button>
        </div>
      </nav>

      <main className="max-w-5xl mx-auto p-4 sm:p-6">
        {activeTab === 'attendance' && <AttendanceLogger />}
        {activeTab === 'stats' && <StatsDashboard onOpenDate={setSummaryDate} />} 
        {activeTab === 'timetable' && <TimetableManager onSlotsChanged={refreshSchedule} />}
      </main>

      {sidebarOpen && (
        <ProfileManager
          initialProfile={profile}
          onSaved={setProfile}
          onClose={() => setSidebarOpen(false)}
          onOpenDate={(date) => setSummaryDate(date)}
        />
      )}

      {summaryDate && (
        <DaySummaryModal
          date={summaryDate}
          onDateChange={setSummaryDate}
          onClose={() => setSummaryDate(null)}
        />
      )}
    </div>
  );
}