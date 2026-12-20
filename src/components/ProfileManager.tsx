import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { AVATAR_PRESETS, getAvatarPreset, getInitials } from '../lib/avatars';
import type { Profile } from '../types/database';
import { AlertCircle, CheckCircle2, Lock, LogOut, Save, X } from 'lucide-react';

interface ProfileManagerProps {
  initialProfile: Profile | null;
  isOnboarding?: boolean;
  onSaved: (profile: Profile) => void;
  onClose?: () => void;
}

export function ProfileManager({
  initialProfile,
  isOnboarding = false,
  onSaved,
  onClose,
}: ProfileManagerProps) {
  const { user, signOut } = useAuth();

  const [fullName, setFullName] = useState(initialProfile?.full_name ?? '');
  const [course, setCourse] = useState(initialProfile?.course ?? '');
  const [rollNumber, setRollNumber] = useState(initialProfile?.roll_number ?? '');
  const [collegeName, setCollegeName] = useState(initialProfile?.college_name ?? '');
  const [semester, setSemester] = useState(initialProfile?.semester ?? '');
  const [section, setSection] = useState(initialProfile?.section ?? '');
  const [avatarId, setAvatarId] = useState(initialProfile?.avatar_id ?? 'initials');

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
    setAvatarId(initialProfile?.avatar_id ?? 'initials');
  }, [initialProfile]);

  const activePreset = getAvatarPreset(avatarId);
  const initials = getInitials(fullName || user?.email || 'S');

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
            avatar_id: avatarId,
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

      setProfileMessage('Profile saved.');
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
      setPasswordMessage('Password updated.');
    } catch {
      setPasswordError('Network error while updating password.');
    } finally {
      setSavingPassword(false);
    }
  }

  const avatarPicker = (
    <div className="space-y-2.5">
      <div className="flex items-center gap-3">
        <div
          className={`w-14 h-14 rounded-full flex items-center justify-center text-lg font-bold shrink-0 ring-2 ring-indigo-100 ${activePreset.bgClass}`}
        >
          {activePreset.emoji ?? initials}
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900 truncate">
            {fullName.trim() || 'Student'}
          </p>
          <p className="text-xs text-slate-500 truncate">{user?.email}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 pt-1">
        {AVATAR_PRESETS.map((preset) => {
          const selected = preset.id === avatarId;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => setAvatarId(preset.id)}
              title={preset.label}
              className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-semibold transition ${preset.bgClass} ${
                selected ? 'ring-2 ring-offset-2 ring-indigo-600 scale-105' : 'opacity-80 hover:opacity-100'
              }`}
            >
              {preset.emoji ?? initials}
            </button>
          );
        })}
      </div>
    </div>
  );

  const profileFields = (
    <form onSubmit={handleSaveProfile} className="space-y-3">
      {profileError && (
        <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 p-2.5 text-xs text-red-700">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{profileError}</span>
        </div>
      )}

      {profileMessage && !isOnboarding && (
        <div className="flex items-start gap-2 rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 text-xs text-emerald-700">
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{profileMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
            Roll Number
          </label>
          <input
            id="profile-roll"
            type="text"
            value={rollNumber}
            onChange={(e) => setRollNumber(e.target.value)}
            placeholder="Optional"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label htmlFor="profile-college" className="block text-xs font-medium text-slate-600 mb-1">
            College Name
          </label>
          <input
            id="profile-college"
            type="text"
            value={collegeName}
            onChange={(e) => setCollegeName(e.target.value)}
            placeholder="Optional"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label htmlFor="profile-semester" className="block text-xs font-medium text-slate-600 mb-1">
            Semester / Year
          </label>
          <input
            id="profile-semester"
            type="text"
            value={semester}
            onChange={(e) => setSemester(e.target.value)}
            placeholder="Optional"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div>
          <label htmlFor="profile-section" className="block text-xs font-medium text-slate-600 mb-1">
            Section / Batch
          </label>
          <input
            id="profile-section"
            type="text"
            value={section}
            onChange={(e) => setSection(e.target.value)}
            placeholder="Optional"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={savingProfile}
        className="w-full flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 transition"
      >
        <Save className="w-4 h-4" />
        {savingProfile
          ? 'Saving...'
          : isOnboarding
            ? 'Save & Continue to Tracker'
            : 'Save Profile'}
      </button>
    </form>
  );

  if (isOnboarding) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-xl rounded-2xl bg-white border border-slate-200 p-6 shadow-sm space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold text-slate-900">Complete Your Profile</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Pick an avatar and enter your Name and Course to get started.
              </p>
            </div>
            <button
              type="button"
              onClick={signOut}
              className="flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
          {avatarPicker}
          {profileFields}
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative z-10 w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-bold text-slate-900">Account & Profile</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile sidebar"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Profile Picture
            </h3>
            {avatarPicker}
          </div>

          <div className="space-y-3 pt-4 border-t border-slate-100">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Student Details
            </h3>
            {profileFields}
          </div>

          <div className="space-y-3 pt-4 border-t border-slate-100">
            <div className="flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-slate-600" />
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Change Password
              </h3>
            </div>

            {passwordError && (
              <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 p-2.5 text-xs text-red-700">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{passwordError}</span>
              </div>
            )}

            {passwordMessage && (
              <div className="flex items-start gap-2 rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 text-xs text-emerald-700">
                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{passwordMessage}</span>
              </div>
            )}

            <form onSubmit={handleChangePassword} className="space-y-3">
              <div>
                <label htmlFor="side-new-pw" className="block text-xs font-medium text-slate-600 mb-1">
                  New Password
                </label>
                <input
                  id="side-new-pw"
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
                <label htmlFor="side-confirm-pw" className="block text-xs font-medium text-slate-600 mb-1">
                  Confirm New Password
                </label>
                <input
                  id="side-confirm-pw"
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <button
                type="submit"
                disabled={savingPassword}
                className="w-full flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 transition"
              >
                <Lock className="w-4 h-4" />
                {savingPassword ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          </div>
        </div>

        <div className="p-4 border-t border-slate-200 bg-slate-50">
          <button
            type="button"
            onClick={signOut}
            className="w-full flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 hover:border-red-200 transition"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>
    </div>
  );
}