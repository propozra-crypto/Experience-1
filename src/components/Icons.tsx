import React from 'react';

type P = { className?: string; size?: number };

const S = ({ size = 24, className, children, viewBox = '0 0 24 24' }: P & { children: React.ReactNode; viewBox?: string }) => (
  <svg width={size} height={size} viewBox={viewBox} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className} style={{ display: 'inline-block', verticalAlign: 'middle' }}>
    {children}
  </svg>
);

export const IcSoundOn = (p: P) => (
  <S {...p}><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" /><path d="M15.5 8.5a5 5 0 0 1 0 7" /><path d="M19 5a9 9 0 0 1 0 14" /></S>
);
export const IcSoundOff = (p: P) => (
  <S {...p}><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" /><line x1="22" y1="9" x2="16" y2="15" /><line x1="16" y1="9" x2="22" y2="15" /></S>
);
export const IcMenu = (p: P) => (
  <S {...p}><line x1="4" y1="6" x2="20" y2="6" /><line x1="4" y1="12" x2="20" y2="12" /><line x1="4" y1="18" x2="20" y2="18" /></S>
);
export const IcWrench = (p: P) => (
  <S {...p}><path d="M14.7 6.3a4.5 4.5 0 0 0-5.9 5.9L4 17l3 3 4.8-4.8a4.5 4.5 0 0 0 5.9-5.9l-2.6 2.6-3-3 2.6-2.6z" /></S>
);
export const IcBulb = (p: P) => (
  <S {...p}>
    <path d="M9 18h6M10 21h4M12 2v2M4.9 4.9l1.4 1.4M19.1 4.9l-1.4 1.4M2 11h2M20 11h2" stroke="#ffe04d" />
    <path d="M9 15c0-1.5-2-2.8-2-5a5 5 0 1 1 10 0c0 2.2-2 3.5-2 5H9z" fill="#ffe04d" stroke="#111" strokeWidth="1.8" />
  </S>
);
export const IcBoom = (p: P) => (
  <S {...p}><polygon points="12 2 14.8 7.5 21 6.5 17 11.5 21.5 16.5 15.2 16 12 22 8.8 16 2.5 16.5 7 11.5 3 6.5 9.2 7.5" fill="currentColor" stroke="none" /></S>
);
export const IcCrosshair = (p: P) => (
  <S {...p}><circle cx="12" cy="12" r="7" /><line x1="12" y1="2" x2="12" y2="6" /><line x1="12" y1="18" x2="12" y2="22" /><line x1="2" y1="12" x2="6" y2="12" /><line x1="18" y1="12" x2="22" y2="12" /></S>
);
export const IcTrash = (p: P) => (
  <S {...p}><polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14H6L5 6" /><path d="M10 11v6M14 11v6M9 6V4h6v2" /></S>
);
export const IcEdit = (p: P) => (
  <S {...p}><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></S>
);
export const IcDownload = (p: P) => (
  <S {...p}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></S>
);

export const AVATAR_COUNT = 6;
export function AvatarIcon({ index, size = 34 }: { index: number; size?: number }) {
  switch (index % AVATAR_COUNT) {
    case 0: // танковый шлем
      return (
        <S size={size}>
          <path d="M4 14a8 8 0 0 1 16 0v3a2 2 0 0 1-2 2h-2v-4H8v4H6a2 2 0 0 1-2-2v-3z" fill="currentColor" opacity="0.18" />
          <path d="M4 14a8 8 0 0 1 16 0v3a2 2 0 0 1-2 2h-2v-4H8v4H6a2 2 0 0 1-2-2v-3z" />
          <path d="M9 7v4M12 6v5M15 7v4" />
          <rect x="7" y="11.5" width="4.2" height="2.6" rx="1" />
          <rect x="12.8" y="11.5" width="4.2" height="2.6" rx="1" />
        </S>
      );
    case 1: // звезда
      return <S size={size}><polygon points="12 2 15 9 22 9.5 16.5 14 18.2 21 12 17.3 5.8 21 7.5 14 2 9.5 9 9" fill="currentColor" /></S>;
    case 2: // щит
      return <S size={size}><path d="M12 3l8 3v6c0 5-3.4 8.2-8 9.5C7.4 20.2 4 17 4 12V6l8-3z" /><path d="M12 7v9M8.5 11.5h7" /></S>;
    case 3: // танк-силуэт
      return (
        <S size={size}>
          <rect x="3" y="14" width="18" height="5" rx="2.5" />
          <path d="M6 14l2-4h7l2 4" />
          <line x1="15" y1="11.5" x2="22" y2="11.5" />
          <circle cx="6.5" cy="16.5" r="0.8" fill="currentColor" />
          <circle cx="10.2" cy="16.5" r="0.8" fill="currentColor" />
          <circle cx="13.8" cy="16.5" r="0.8" fill="currentColor" />
          <circle cx="17.5" cy="16.5" r="0.8" fill="currentColor" />
        </S>
      );
    case 4: // прицел
      return <IcCrosshair size={size} />;
    default: // вспышка
      return <S size={size}><polygon points="13 2 4 14 11 14 10 22 20 10 13 10 13 2" fill="currentColor" /></S>;
  }
}
