export interface AvatarColor {
  id: string;
  label: string;
  bgClass: string;
}

export const AVATAR_COLORS: AvatarColor[] = [
  { id: 'slate', label: 'Slate', bgClass: 'bg-slate-900 text-white' },
  { id: 'indigo', label: 'Indigo', bgClass: 'bg-indigo-600 text-white' },
  { id: 'emerald', label: 'Emerald', bgClass: 'bg-emerald-600 text-white' },
  { id: 'rose', label: 'Rose', bgClass: 'bg-rose-500 text-white' },
  { id: 'amber', label: 'Amber', bgClass: 'bg-amber-500 text-slate-950' },
  { id: 'sky', label: 'Sky', bgClass: 'bg-sky-500 text-white' },
];

export const AVATAR_SYMBOLS: string[] = [
  ':)',
  ':D',
  ';)',
  ':P',
  '^.^',
  '>_<',
  'o_o',
  '-_-',
  '>_',
  '</>',
  '*_*',
  '~_~',
];

export interface ParsedAvatar {
  symbol: string;
  colorId: string;
  bgClass: string;
}

export function encodeAvatar(symbol: string, colorId: string): string {
  const cleanSymbol = symbol.trim().slice(0, 4) || ':)';
  const validColor = AVATAR_COLORS.some((c) => c.id === colorId) ? colorId : 'slate';
  return `${cleanSymbol}|${validColor}`;
}

export function parseAvatar(avatarId?: string | null): ParsedAvatar {
  if (!avatarId || !avatarId.includes('|')) {
    return {
      symbol: ':)',
      colorId: 'slate',
      bgClass: AVATAR_COLORS[0].bgClass,
    };
  }

  const [rawSymbol, rawColor] = avatarId.split('|');
  const symbol = rawSymbol.trim().slice(0, 4) || ':)';
  const color = AVATAR_COLORS.find((c) => c.id === rawColor) ?? AVATAR_COLORS[0];

  return {
    symbol,
    colorId: color.id,
    bgClass: color.bgClass,
  };
}