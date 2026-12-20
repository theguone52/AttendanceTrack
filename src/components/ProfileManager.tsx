import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import type { Profile } from '../types/database';
import { AlertCircle, CheckCircle2, Lock, LogOut, Save, User } from 'lucide-react';

interface ProfileManagerProps {
  initialProfile: Profile | null;
  isOnboarding?: boolean;
  onSaved: (profile: Profile) => void;
}

export function ProfileManager({
  initialProfile,
  isOnboarding = false,
  onSaved,
}: ProfileManagerProps) {
  const { user, signOut } = useAuth();

  const [fullName, setFullName] = useState(initialProfile?.full_name ?? '');
  const [course, setCourse] = useState(initialProfile?.course ?? '');
  const [rollNumber, setRollNumber] = useState(initialProfile?.roll_number ?? '');
  const [collegeName, setCollegeName] = useState(initialProfile?.college_name ?? '');
  const [semester, setSemester] = useState(initialProfile?.semester ?? '');
  const [section, setSection] = useState(initialProfile?.section ?? '');

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);

  useEffect(() => {
    setFullName(initialProfile?.full_name ?? '');
    setCourse(initialProfile?.course ?? '');
    setRollNumber(initialProfile?.roll_number ?? '');
    setCollegeName(initialProfile?.college_name ?? '');
    setSemester(initialProfile?.semester ?? '');
    setSection(initialProfile?.section ?? '');
  }, [initialProfile]);

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setProfileError(null);
    setProfileMessage(null);

    if (!user) return;
    if (!fullName.trim()) {
      setProfileError('Full Name is required.');
      return;
    }
    if (!course.trim()) {
      setProfileError('Course is required.');
      return;
    }

    setSavingProfile(true);
    try {
      const { data, error } = await supabase
        .from('profiles')
        .upsert(
          {
            user_id: user.id,
            full_name: fullName.trim(),
            course: course.trim(),
            roll_number: rollNumber.trim() || null,
            college_name: collegeName.trim() || null,
            semester: semester.trim() || null,
            section: section.trim() || null,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' }
        )
        .select()
        .single();

      if (error) {
        setProfileError(error.message);
        return;
      }

      setProfileMessage('Profile saved successfully.');
      onSaved(data as Profile);
    } catch {
      setProfileError('Network error while saving profile.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setPasswordError(null);
    setPasswordMessage(null);

    if (newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Passwords do not match.');
      return;
    }

    setSavingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        setPasswordError(error.message);
        return;
      }
      setNewPassword('');
      setConfirmPassword('');
      setPasswordMessage('Password updated successfully.');
    } catch {
      setPasswordError('Network error while updating password.');
    } finally {
      setSavingPassword(false);
    }
  }

  const profileFormCard = (
    <section className="rounded-xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <User className="w-5 h-5 text-indigo-600" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {isOnboarding ? 'Complete Your Profile' : 'Student Profile'}
            </h2>
            <p className="text-xs text-slate-500">
              {isOnboarding
                ? 'Only Name and Course are required to get started.'
                : 'Update your personal and academic details anytime.'}
            </p>
          </div>
        </div>
        {isOnboarding && (
          <button
            type="button"
            onClick={signOut}
            className="flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        )}
      </div>

      {profileError && (
        <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{profileError}</span>
        </div>
      )}

      {profileMessage && !isOnboarding && (
        <div className="flex items-start gap-2 rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-700">
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{profileMessage}</span>
        </div>
      )}

      <form onSubmit={handleSaveProfile} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="profile-name" className="block text-xs font-medium text-slate-600 mb-1">
            Full Name <span className="text-red-500">*</span>
          </label>
          <input
            id="profile-name"
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="e.g. Thiyagarajan Yadav"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label htmlFor="profile-course" className="block text-xs font-medium text-slate-600 mb-1">
            Course <span className="text-red-500">*</span>
          </label>
          <input
            id="profile-course"
            type="text"
            required
            value={course}
            onChange={(e) => setCourse(e.target.value)}
            placeholder="e.g. B.Tech CSE"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label htmlFor="profile-roll" className="block text-xs font-medium text-slate-600 mb-1">
            Roll Number (Optional)
          </label>
          <input
            id="profile-roll"
            type="text"
            value={rollNumber}
            onChange={(e) => setRollNumber(e.target.value)}
            placeholder="e.g. SAU/CS/2025/001"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label htmlFor="profile-college" className="block text-xs font-medium text-slate-600 mb-1">
            College Name (Optional)
          </label>
          <input
            id="profile-college"
            type="text"
            value={collegeName}
            onChange={(e) => setCollegeName(e.target.value)}
            placeholder="e.g. South Asian University"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label htmlFor="profile-semester" className="block text-xs font-medium text-slate-600 mb-1">
            Semester / Year (Optional)
          </label>
          <input
            id="profile-semester"
            type="text"
            value={semester}
            onChange={(e) => setSemester(e.target.value)}
            placeholder="e.g. Semester 3"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label htmlFor="profile-section" className="block text-xs font-medium text-slate-600 mb-1">
            Section / Batch (Optional)
          </label>
          <input
            id="profile-section"
            type="text"
            value={section}
            onChange={(e) => setSection(e.target.value)}
            placeholder="e.g. Batch A"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="sm:col-span-2 pt-1">
          <button
            type="submit"
            disabled={savingProfile}
            className="flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 transition"
          >
            <Save className="w-4 h-4" />
            {savingProfile
              ? 'Saving...'
              : isOnboarding
                ? 'Save & Continue to Tracker'
                : 'Save Profile'}
          </button>
        </div>
      </form>
    </section>
  );

  if (isOnboarding) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-xl">{profileFormCard}</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {profileFormCard}

      <section className="rounded-xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <Lock className="w-5 h-5 text-slate-700" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">Change Password</h2>
            <p className="text-xs text-slate-500">Update the password for {user?.email}</p>
          </div>
        </div>

        {passwordError && (
          <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{passwordError}</span>
          </div>
        )}

        {passwordMessage && (
          <div className="flex items-start gap-2 rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-700">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{passwordMessage}</span>
          </div>
        )}

        <form onSubmit={handleChangePassword} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="change-new" className="block text-xs font-medium text-slate-600 mb-1">
              New Password
            </label>
            <input
              id="change-new"
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label htmlFor="change-confirm" className="block text-xs font-medium text-slate-600 mb-1">
              Confirm New Password
            </label>
            <input
              id="change-confirm"
              type="password"
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="sm:col-span-2 pt-1">
            <button
              type="submit"
              disabled={savingPassword}
              className="flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 transition"
            >
              <Lock className="w-4 h-4" />
              {savingPassword ? 'Updating...' : 'Update Password'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}