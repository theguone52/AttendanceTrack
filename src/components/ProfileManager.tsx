import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { SubjectsManager } from './SubjectsManager';
import { OnDutyManager } from './OnDutyManager';
import { AVATAR_COLORS, AVATAR_SYMBOLS, encodeAvatar, parseAvatar } from '../lib/avatars';
import type { Profile } from '../types/database';
import {
  AlertCircle,
  BookOpen,
  CalendarCheck2,
  CalendarSearch,
  CheckCircle2,
  ChevronRight,
  Lock,
  LogOut,
  Moon,
  Pencil,
  Save,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';

interface ProfileManagerProps {
  initialProfile: Profile | null;
  isOnboarding?: boolean;
  onSaved: (profile: Profile) => void;
  onClose?: () => void;
  onOpenDate?: (date: string) => void;
}

type ActiveModal =
  | 'none'
  | 'edit-profile'
  | 'change-password'
  | 'avatar'
  | 'subjects'
  | 'date'
  | 'on-duty';

function getTodayDateString() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function ProfileManager({
  initialProfile,
  isOnboarding = false,
  onSaved,
  onClose,
  onOpenDate,
}: ProfileManagerProps) {
  const { user, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const todayStr = getTodayDateString();
  const [activeModal, setActiveModal] = useState<ActiveModal>('none');
  const [onboardingStep, setOnboardingStep] = useState<'profile' | 'setup'>('profile');
  const [savedProfileRef, setSavedProfileRef] = useState<Profile | null>(null);
  const [jumpDate, setJumpDate] = useState(todayStr);

  const initialAvatar = parseAvatar(initialProfile?.avatar_id);

  const [fullName, setFullName] = useState(initialProfile?.full_name ?? '');
  const [course, setCourse] = useState(initialProfile?.course ?? '');
  const [rollNumber, setRollNumber] = useState(initialProfile?.roll_number ?? '');
  const [collegeName, setCollegeName] = useState(initialProfile?.college_name ?? '');
  const [semester, setSemester] = useState(initialProfile?.semester ?? '');
  const [section, setSection] = useState(initialProfile?.section ?? '');
  const [avatarSymbol, setAvatarSymbol] = useState(initialAvatar.symbol);
  const [avatarColor, setAvatarColor] = useState(initialAvatar.colorId);

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);

  useEffect(() => {
    const parsed = parseAvatar(initialProfile?.avatar_id);
    setFullName(initialProfile?.full_name ?? '');
    setCourse(initialProfile?.course ?? '');
    setRollNumber(initialProfile?.roll_number ?? '');
    setCollegeName(initialProfile?.college_name ?? '');
    setSemester(initialProfile?.semester ?? '');
    setSection(initialProfile?.section ?? '');
    setAvatarSymbol(parsed.symbol);
    setAvatarColor(parsed.colorId);
  }, [initialProfile]);

  const currentBg =
    AVATAR_COLORS.find((c) => c.id === avatarColor)?.bgClass ?? AVATAR_COLORS[0].bgClass;
  const previewSymbol = avatarSymbol.trim().slice(0, 4) || ':)';

  async function saveProfileToDb(encodedAvatarValue: string) {
    if (!user) return null;
    if (!fullName.trim()) {
      setProfileError('Full Name is required.');
      return null;
    }
    if (!course.trim()) {
      setProfileError('Course is required.');
      return null;
    }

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
          avatar_id: encodedAvatarValue,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      )
      .select()
      .single();

    if (error) {
      setProfileError(error.message);
      return null;
    }
    return data as Profile;
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setProfileError(null);
    setProfileMessage(null);
    setSavingProfile(true);
    try {
      const saved = await saveProfileToDb(encodeAvatar(avatarSymbol, avatarColor));
      if (saved) {
        if (isOnboarding) {
          setSavedProfileRef(saved);
          setOnboardingStep('setup');
        } else {
          onSaved(saved);
          setProfileMessage('Profile updated.');
          setTimeout(() => {
            setProfileMessage(null);
            setActiveModal('none');
          }, 700);
        }
      }
    } catch {
      setProfileError('Network error while saving profile.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSaveAvatar(e: FormEvent) {
    e.preventDefault();
    setProfileError(null);
    setSavingProfile(true);
    try {
      const saved = await saveProfileToDb(encodeAvatar(avatarSymbol, avatarColor));
      if (saved) {
        onSaved(saved);
        setActiveModal('none');
      }
    } catch {
      setProfileError('Network error while saving avatar.');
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
      setTimeout(() => {
        setPasswordMessage(null);
        setActiveModal('none');
      }, 900);
    } catch {
      setPasswordError('Network error while updating password.');
    } finally {
      setSavingPassword(false);
    }
  }

  const avatarCustomizer = (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div
          className={`w-14 h-14 rounded-2xl flex items-center justify-center font-mono text-lg font-bold tracking-tight shrink-0 shadow-xs ${currentBg}`}
        >
          {previewSymbol}
        </div>
        <div className="flex-1 min-w-0">
          <label htmlFor="custom-symbol" className="block text-xs font-medium text-slate-600 mb-1">
            Custom symbol (up to 4 chars)
          </label>
          <input
            id="custom-symbol"
            type="text"
            maxLength={4}
            value={avatarSymbol}
            onChange={(e) => setAvatarSymbol(e.target.value)}
            placeholder=":)"
            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>

      <div className="grid grid-cols-6 gap-2">
        {AVATAR_SYMBOLS.map((sym) => (
          <button
            key={sym}
            type="button"
            onClick={() => setAvatarSymbol(sym)}
            className={`h-9 rounded-lg font-mono text-xs font-semibold border transition ${
              avatarSymbol === sym
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400'
            }`}
          >
            {sym}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2">
        {AVATAR_COLORS.map((color) => (
          <button
            key={color.id}
            type="button"
            onClick={() => setAvatarColor(color.id)}
            aria-label={color.label}
            className={`w-8 h-8 rounded-full ${color.bgClass} transition ${
              avatarColor === color.id
                ? 'ring-2 ring-offset-2 ring-slate-900 scale-105'
                : 'opacity-80 hover:opacity-100'
            }`}
          />
        ))}
      </div>
    </div>
  );

  if (isOnboarding) {
    if (onboardingStep === 'setup' && savedProfileRef) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 p-6 shadow-sm space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-slate-900">Add Subjects (Optional)</h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Add your Theory and Lab subjects now, or skip and set them up later from your sidebar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSaved(savedProfileRef)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                Skip for now
              </button>
            </div>

            <SubjectsManager />

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => onSaved(savedProfileRef)}
                className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Done — Go to Tracker
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 p-6 shadow-sm space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold text-slate-900">Complete Your Profile</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Pick a symbol avatar and enter your Name &amp; Course to get started.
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

          {avatarCustomizer}

          {profileError && (
            <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 p-2.5 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{profileError}</span>
            </div>
          )}

          <form onSubmit={handleSaveProfile} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="onb-name" className="block text-xs font-medium text-slate-600 mb-1">
                Full Name <span className="text-red-500">*</span>
              </label>
              <input
                id="onb-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label htmlFor="onb-course" className="block text-xs font-medium text-slate-600 mb-1">
                Course <span className="text-red-500">*</span>
              </label>
              <input
                id="onb-course"
                type="text"
                required
                value={course}
                onChange={(e) => setCourse(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label htmlFor="onb-roll" className="block text-xs font-medium text-slate-600 mb-1">
                Roll Number
              </label>
              <input
                id="onb-roll"
                type="text"
                value={rollNumber}
                onChange={(e) => setRollNumber(e.target.value)}
                placeholder="Optional"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label htmlFor="onb-college" className="block text-xs font-medium text-slate-600 mb-1">
                College Name
              </label>
              <input
                id="onb-college"
                type="text"
                value={collegeName}
                onChange={(e) => setCollegeName(e.target.value)}
                placeholder="Optional"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label htmlFor="onb-sem" className="block text-xs font-medium text-slate-600 mb-1">
                Semester / Year
              </label>
              <input
                id="onb-sem"
                type="text"
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                placeholder="Optional"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label htmlFor="onb-sec" className="block text-xs font-medium text-slate-600 mb-1">
                Section / Batch
              </label>
              <input
                id="onb-sec"
                type="text"
                value={section}
                onChange={(e) => setSection(e.target.value)}
                placeholder="Optional"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="sm:col-span-2 pt-2">
              <button
                type="submit"
                disabled={savingProfile}
                className="w-full flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 transition"
              >
                <Save className="w-4 h-4" />
                {savingProfile ? 'Saving...' : 'Save & Continue'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="relative z-10 w-full max-w-xs bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <span className="text-sm font-semibold text-slate-900">Account &amp; Tools</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sidebar"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 flex flex-col items-center text-center border-b border-slate-100">
          <button
            type="button"
            onClick={() => {
              setProfileError(null);
              setActiveModal('avatar');
            }}
            className={`w-20 h-20 rounded-2xl flex items-center justify-center font-mono text-2xl font-bold tracking-tight shadow-sm hover:scale-105 transition ${currentBg}`}
          >
            {previewSymbol}
          </button>
          <h2 className="mt-3 text-base font-bold text-slate-900 truncate max-w-full">
            {initialProfile?.full_name}
          </h2>
          <p className="text-xs text-slate-500 truncate max-w-full">
            {initialProfile?.course}
            {initialProfile?.college_name ? ` · ${initialProfile.college_name}` : ''}
          </p>
        </div>

        <div className="flex-1 p-3 space-y-1 overflow-y-auto">
          <button
            type="button"
            onClick={() => setActiveModal('date')}
            className="w-full flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 transition"
          >
            <span className="flex items-center gap-2.5">
              <CalendarSearch className="w-4 h-4 text-slate-500" />
              Jump to Date
            </span>
            <ChevronRight className="w-4 h-4 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={() => setActiveModal('subjects')}
            className="w-full flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 transition"
          >
            <span className="flex items-center gap-2.5">
              <BookOpen className="w-4 h-4 text-slate-500" />
              Manage Subjects
            </span>
            <ChevronRight className="w-4 h-4 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={() => setActiveModal('on-duty')}
            className="w-full flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 transition"
          >
            <span className="flex items-center gap-2.5">
              <CalendarCheck2 className="w-4 h-4 text-slate-500" />
              Manage On-Duty
            </span>
            <ChevronRight className="w-4 h-4 text-slate-400" />
          </button>

          <div className="my-2 border-t border-slate-100" />

          <button
            type="button"
            onClick={() => {
              setProfileError(null);
              setActiveModal('avatar');
            }}
            className="w-full flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 transition"
          >
            <span className="flex items-center gap-2.5">
              <Sparkles className="w-4 h-4 text-slate-500" />
              Customize Avatar
            </span>
            <ChevronRight className="w-4 h-4 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={() => {
              setProfileError(null);
              setProfileMessage(null);
              setActiveModal('edit-profile');
            }}
            className="w-full flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 transition"
          >
            <span className="flex items-center gap-2.5">
              <Pencil className="w-4 h-4 text-slate-500" />
              Edit Profile
            </span>
            <ChevronRight className="w-4 h-4 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={() => {
              setPasswordError(null);
              setPasswordMessage(null);
              setActiveModal('change-password');
            }}
            className="w-full flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 transition"
          >
            <span className="flex items-center gap-2.5">
              <Lock className="w-4 h-4 text-slate-500" />
              Change Password
            </span>
            <ChevronRight className="w-4 h-4 text-slate-400" />
          </button>
        </div>

        <div className="p-3 border-t border-slate-100 space-y-1">
          <button
            type="button"
            onClick={toggleTheme}
            className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-slate-500" />
            )}
            {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
          </button>

          <button
            type="button"
            onClick={signOut}
            className="w-full flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50 transition"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {activeModal !== 'none' && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setActiveModal('none')}
            aria-hidden="true"
          />

          <div
            className={`relative z-10 w-full rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 space-y-4 max-h-[85vh] overflow-y-auto ${
              activeModal === 'subjects' || activeModal === 'on-duty' ? 'max-w-2xl' : 'max-w-md'
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {activeModal === 'date' && 'Jump to Date'}
                {activeModal === 'subjects' && 'Manage Subjects'}
                {activeModal === 'on-duty' && 'Manage On-Duty'}
                {activeModal === 'avatar' && 'Customize Avatar'}
                {activeModal === 'edit-profile' && 'Edit Profile'}
                {activeModal === 'change-password' && 'Change Password'}
              </h3>
              <button
                type="button"
                onClick={() => setActiveModal('none')}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeModal === 'date' && (
              <div className="space-y-4">
                <div>
                  <label htmlFor="jump-date" className="block text-xs font-medium text-slate-600 mb-1">
                    Select any date to view &amp; edit its classes
                  </label>
                  <input
                    id="jump-date"
                    type="date"
                    max={todayStr}
                    value={jumpDate}
                    onChange={(e) => {
                      if (e.target.value && e.target.value <= todayStr) {
                        setJumpDate(e.target.value);
                      }
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveModal('none')}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (jumpDate <= todayStr) {
                        setActiveModal('none');
                        onClose?.();
                        onOpenDate?.(jumpDate);
                      }
                    }}
                    className="rounded-lg bg-slate-900 px-4 py-1.5 text-sm font-semibold text-white hover:bg-slate-800"
                  >
                    Open Day Summary
                  </button>
                </div>
              </div>
            )}

            {activeModal === 'subjects' && <SubjectsManager />}

            {activeModal === 'on-duty' && <OnDutyManager />}

            {activeModal === 'avatar' && (
              <form onSubmit={handleSaveAvatar} className="space-y-4">
                {avatarCustomizer}
                {profileError && <p className="text-xs text-red-600">{profileError}</p>}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveModal('none')}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="rounded-lg bg-slate-900 px-4 py-1.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    {savingProfile ? 'Saving...' : 'Save Avatar'}
                  </button>
                </div>
              </form>
            )}

            {activeModal === 'edit-profile' && (
              <form onSubmit={handleSaveProfile} className="space-y-3">
                {profileError && (
                  <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 p-2.5 text-xs text-red-700">
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>{profileError}</span>
                  </div>
                )}
                {profileMessage && (
                  <div className="flex items-start gap-2 rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 text-xs text-emerald-700">
                    <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>{profileMessage}</span>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="dlg-name" className="block text-xs font-medium text-slate-600 mb-1">
                      Full Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="dlg-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="dlg-course" className="block text-xs font-medium text-slate-600 mb-1">
                      Course <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="dlg-course"
                      type="text"
                      required
                      value={course}
                      onChange={(e) => setCourse(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="dlg-roll" className="block text-xs font-medium text-slate-600 mb-1">
                      Roll Number
                    </label>
                    <input
                      id="dlg-roll"
                      type="text"
                      value={rollNumber}
                      onChange={(e) => setRollNumber(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="dlg-college" className="block text-xs font-medium text-slate-600 mb-1">
                      College Name
                    </label>
                    <input
                      id="dlg-college"
                      type="text"
                      value={collegeName}
                      onChange={(e) => setCollegeName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="dlg-sem" className="block text-xs font-medium text-slate-600 mb-1">
                      Semester / Year
                    </label>
                    <input
                      id="dlg-sem"
                      type="text"
                      value={semester}
                      onChange={(e) => setSemester(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="dlg-sec" className="block text-xs font-medium text-slate-600 mb-1">
                      Section / Batch
                    </label>
                    <input
                      id="dlg-sec"
                      type="text"
                      value={section}
                      onChange={(e) => setSection(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveModal('none')}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="rounded-lg bg-slate-900 px-4 py-1.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    {savingProfile ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            )}

            {activeModal === 'change-password' && (
              <form onSubmit={handleChangePassword} className="space-y-3">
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
                <div>
                  <label htmlFor="dlg-new-pw" className="block text-xs font-medium text-slate-600 mb-1">
                    New Password
                  </label>
                  <input
                    id="dlg-new-pw"
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label htmlFor="dlg-confirm-pw" className="block text-xs font-medium text-slate-600 mb-1">
                    Confirm New Password
                  </label>
                  <input
                    id="dlg-confirm-pw"
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveModal('none')}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingPassword}
                    className="rounded-lg bg-slate-900 px-4 py-1.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    {savingPassword ? 'Updating...' : 'Update Password'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}