export interface AvatarPreset {
  id: string;
  label: string;
  bgClass: string;
  emoji: string | null;
}

export const AVATAR_PRESETS: AvatarPreset[] = [
  { id: 'initials', label: 'Initials', bgClass: 'bg-indigo-600 text-white', emoji: null },
  { id: 'slate', label: 'Minimal', bgClass: 'bg-slate-800 text-white', emoji: null },
  { id: 'emerald', label: 'Emerald', bgClass: 'bg-emerald-600 text-white', emoji: null },
  { id: 'rose', label: 'Rose', bgClass: 'bg-rose-500 text-white', emoji: null },
  { id: 'amber', label: 'Amber', bgClass: 'bg-amber-500 text-white', emoji: null },
  { id: 'grad', label: 'Scholar', bgClass: 'bg-indigo-100 text-indigo-700', emoji: '🎓' },
  { id: 'code', label: 'Coder', bgClass: 'bg-slate-900 text-white', emoji: '💻' },
  { id: 'rocket', label: 'Builder', bgClass: 'bg-violet-100 text-violet-700', emoji: '🚀' },
  { id: 'coffee', label: 'Night Owl', bgClass: 'bg-amber-100 text-amber-800', emoji: '☕' },
  { id: 'star', label: 'Star', bgClass: 'bg-sky-100 text-sky-700', emoji: '✨' },
];

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'S';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getAvatarPreset(avatarId?: string | null): AvatarPreset {
  return AVATAR_PRESETS.find((preset) => preset.id === avatarId) ?? AVATAR_PRESETS[0];
}