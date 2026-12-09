import React, { useEffect, useState } from 'react';

export type StaffAvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface StaffAvatarProps {
  photoUrl?: string | null;
  name?: string | null;
  size?: StaffAvatarSize;
  className?: string;
}

const SIZE_MAP: Record<StaffAvatarSize, { box: string; text: string }> = {
  xs: { box: 'w-6 h-6', text: 'text-[10px]' },
  sm: { box: 'w-8 h-8', text: 'text-xs' },
  md: { box: 'w-10 h-10', text: 'text-sm' },
  lg: { box: 'w-12 h-12', text: 'text-base' },
  xl: { box: 'w-20 h-20', text: 'text-xl' },
};

const THAI_PREFIXES = [
  'พว.',
  'นพ.',
  'พญ.',
  'ผศ.',
  'รศ.',
  'ศ.',
  'ดร.',
  'คุณ',
  'นาย',
  'นางสาว',
  'น.ส.',
  'นาง',
  'ว่าที่ร้อยตรี',
];

function extractInitials(rawName?: string | null): string {
  const cleaned = (rawName || '').trim();
  if (!cleaned) return 'AN';

  let stripped = cleaned;
  for (const prefix of THAI_PREFIXES) {
    if (stripped.startsWith(prefix)) {
      stripped = stripped.slice(prefix.length).trim();
      break;
    }
  }

  const target = stripped || cleaned;
  const parts = target.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    const firstChar = Array.from(parts[0])[0] || '';
    const secondChar = Array.from(parts[1])[0] || '';
    const combined = `${firstChar}${secondChar}`.toUpperCase();
    return combined || 'AN';
  }
  const chars = Array.from(parts[0] || target);
  return (chars.slice(0, 2).join('') || 'AN').toUpperCase();
}

export const StaffAvatar: React.FC<StaffAvatarProps> = ({
  photoUrl,
  name,
  size = 'md',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [photoUrl]);

  const trimmedPhoto = (photoUrl || '').trim();
  const showImage = Boolean(trimmedPhoto) && !imgFailed;
  const sizeSpec = SIZE_MAP[size] || SIZE_MAP.md;
  const initials = extractInitials(name);

  return (
    <div
      className={`relative shrink-0 rounded-full overflow-hidden flex items-center justify-center font-bold select-none ring-1 ring-violet-200/80 ${
        showImage
          ? 'bg-slate-100'
          : 'bg-gradient-to-br from-violet-100 via-indigo-50 to-fuchsia-100 text-violet-700'
      } ${sizeSpec.box} ${sizeSpec.text} ${className}`}
      title={name || undefined}
      aria-label={name ? `รูปโปรไฟล์ ${name}` : 'รูปโปรไฟล์'}
    >
      {showImage ? (
        <img
          src={trimmedPhoto}
          alt={name || 'Profile photo'}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
          loading="lazy"
        />
      ) : (
        <span>{initials}</span>
      )}
    </div>
  );
};

export default StaffAvatar;
