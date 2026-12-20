import { useEffect, useState } from 'react';
import { AuthForm } from './components/AuthForm';
import { ResetPasswordForm } from './components/ResetPasswordForm';
import { ProfileManager } from './components/ProfileManager';
import { SubjectsManager } from './components/SubjectsManager';
import { TimetableManager } from './components/TimetableManager';
import { AttendanceLogger } from './components/AttendanceLogger';
import { StatsDashboard } from './components/StatsDashboard';
import { useAuth } from './context/AuthContext';
import { supabase } from './lib/supabase';
import type { Profile } from './types/database';
import { BarChart3, BookOpen, CalendarDays, ClipboardCheck, LogOut, User } from 'lucide-react';

type Tab = 'attendance' | 'stats' | 'timetable' | 'subjects' | 'profile';

export default function App() {
  const { user, loading, isPasswordRecovery, clearPasswordRecovery, signOut } = useAuth();
  const [activeTab, setActiveTab] = useState<Tab>('attendance');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  useEffect(() => {
    if (!user) {
      setProfile(null);
      setProfileLoading(false);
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
    return <ProfileManager initialProfile={null} isOnboarding onSaved={setProfile} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg font-bold truncate">Attendance Tracker</h1>
          <p className="text-xs text-slate-500 truncate">
            {profile.full_name} · {profile.course}
          </p>
        </div>
        <button
          onClick={signOut}
          className="flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 transition shrink-0"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </header>

      <nav className="bg-white border-b border-slate-200 px-4 overflow-x-auto">
        <div className="max-w-4xl mx-auto flex gap-2">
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
          <button
            type="button"
            onClick={() => setActiveTab('subjects')}
            className={`flex items-center gap-1.5 px-3 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition ${
              activeTab === 'subjects'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            Subjects
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`flex items-center gap-1.5 px-3 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition ${
              activeTab === 'profile'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <User className="w-4 h-4" />
            Profile
          </button>
        </div>
      </nav>

      <main className="max-w-4xl mx-auto p-4 sm:p-6">
        {activeTab === 'attendance' && <AttendanceLogger />}
        {activeTab === 'stats' && <StatsDashboard />}
        {activeTab === 'timetable' && <TimetableManager />}
        {activeTab === 'subjects' && <SubjectsManager />}
        {activeTab === 'profile' && (
          <ProfileManager initialProfile={profile} onSaved={setProfile} />
        )}
      </main>
    </div>
  );
}