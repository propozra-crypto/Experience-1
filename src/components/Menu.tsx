import { useState } from 'react';
import { TankViewer } from './TankViewer';
import { TankDef } from '../game/tanks';
import { MapData } from '../game/maps';
import { Mode } from '../game/engine';
import { Profile, saveProfile, winrate } from '../game/store';
import { AVATAR_COUNT, AvatarIcon } from './Icons';

export function ProfileCard({ profile, onChange }: { profile: Profile; onChange: (p: Profile) => void }) {
  const [nick, setNick] = useState(profile.nick);
  const commit = (p: Profile) => { saveProfile(p); onChange(p); };
  return (
    <div className="sk-card profile-card flex items-center gap-3 px-3 py-2">
      <button
        className="sk-btn profile-avatar flex h-12 w-12 shrink-0 items-center justify-center"
        title="Сменить аватар"
        aria-label="Сменить аватар"
        onClick={() => commit({ ...profile, avatar: (profile.avatar + 1) % AVATAR_COUNT })}
      >
        <AvatarIcon index={profile.avatar} size={28} />
      </button>
      <div className="min-w-0 flex-1 leading-tight">
        <input
          className="sk-input w-full font-bold"
          value={nick}
          maxLength={14}
          aria-label="Позывной"
          onChange={(e) => setNick(e.target.value)}
          onBlur={() => commit({ ...profile, nick: nick.trim() || profile.nick })}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        />
        <div className="mt-1 flex items-center justify-between gap-2 text-xs opacity-70">
          <span>ID #{profile.id}</span>
          <span>{profile.battles} боёв · WR {winrate(profile)}%</span>
        </div>
        <div className="profile-stats mt-2 grid grid-cols-4 gap-1 text-center text-[10px] leading-tight">
          {[["Победы", profile.wins], ["Смерти", profile.deaths], ["Фраги", profile.frags], ["WR", winrate(profile) + "%"]].map(([label, value]) => (
            <div key={label as string} className="profile-stat rounded-lg border px-1.5 py-1">
              <div className="font-marker text-sm">{value}</div>
              <div className="opacity-65">{label}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Menu(props: {
  profile: Profile; setProfile: (p: Profile) => void; tank: TankDef;
  onPlay: () => void; onTank: () => void; onMods: () => void; onExit: () => void;
}) {
  const { tank } = props;
  const actions: { title: string; subtitle: string; icon: string; onClick: () => void }[] = [
    { title: 'В БОЙ', subtitle: 'Выбрать режим и карту', icon: '⚔', onClick: props.onPlay },
    { title: 'АНГАР', subtitle: 'Выбрать свою машину', icon: '▰', onClick: props.onTank },
    { title: 'АРСЕНАЛ', subtitle: 'Моды, техника и карты', icon: '⌘', onClick: props.onMods },
    { title: 'ВЫХОД', subtitle: 'Завершить игру', icon: '↗', onClick: props.onExit },
  ];

  return (
    <div className="paper menu-screen relative h-full w-full overflow-hidden">
      <div className="pointer-events-none absolute inset-0 opacity-95">
        <TankViewer def={tank} className="h-full w-full" />
      </div>
      <div className="menu-backdrop pointer-events-none absolute inset-0" />
      <div className="menu-content relative z-10 flex h-full w-full flex-col justify-between gap-3 p-4 sm:p-6 lg:p-8">
        <header className="menu-header flex items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="menu-logo-mark flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl font-marker text-2xl">TB</div>
            <div className="min-w-0 leading-none">
              <div className="font-marker text-2xl sm:text-3xl"><span className="text-white">TUNK</span> <span className="brand-accent">BLAZE</span></div>
              <div className="mt-1.5 text-[10px] font-bold uppercase tracking-[0.24em] text-slate-300/70">Armored arena</div>
            </div>
          </div>
          <div className="menu-profile shrink-0">
            <ProfileCard profile={props.profile} onChange={props.setProfile} />
          </div>
        </header>

        <nav className="menu-actions flex w-full max-w-[390px] flex-col gap-2" aria-label="Главное меню">
          {actions.map((item) => (
            <button key={item.title} onClick={item.onClick} className="sk-btn menu-action flex items-center gap-3 px-3.5 py-2.5 text-left">
              <span className="menu-action-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg" aria-hidden="true">{item.icon}</span>
              <span className="menu-action-copy min-w-0 flex-1">
                <span className="menu-action-title block text-base sm:text-lg">{item.title}</span>
                <span className="menu-action-subtitle mt-0.5 block text-xs font-normal opacity-65">{item.subtitle}</span>
              </span>
              <span className="menu-action-arrow text-xl opacity-55" aria-hidden="true">›</span>
            </button>
          ))}
          <div className="menu-selected mt-1 flex items-center gap-2 px-1 text-xs text-slate-200/75">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_10px_rgba(85,223,198,.8)]" />
            <span>Выбрана машина: <b className="text-white">{tank.roman} · {tank.name}</b></span>
          </div>
        </nav>

        <div className="menu-footnote text-xs text-slate-300/60">В ангаре можно вращать модель танка пальцем</div>
      </div>
    </div>
  );
}

const MODES: { id: Mode; name: string; desc: string; icon: string }[] = [
  { id: 'duel', name: 'Дуэль 1×1', desc: 'Вы против одного бота', icon: '⚔' },
  { id: 'team', name: 'Бой 3×3', desc: 'Вы и два союзника против трёх врагов', icon: '▤' },
  { id: 'ffa', name: 'Каждый сам за себя', desc: 'Вы против пяти ботов', icon: '◉' },
];

export function PlayModal({ maps, onStart, onClose }: { maps: MapData[]; onStart: (mode: Mode, mapId: string) => void; onClose: () => void }) {
  const [mode, setMode] = useState<Mode>('team');
  const [mapId, setMapId] = useState(maps[0]?.id ?? 'polygon');
  return (
    <div className="modal-backdrop absolute inset-0 z-30 flex items-center justify-center p-2 sm:p-4" onClick={onClose}>
      <div
        className="sk-card play-modal pop flex w-full max-w-4xl flex-col gap-3 p-3 sm:p-5"
        style={{ height: 'min(700px, calc(100dvh - 20px))' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-3">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-teal-300">Боевой вылет</div>
            <h2 className="font-marker text-2xl sm:text-3xl">Настройка боя</h2>
          </div>
          <button className="sk-btn flex h-10 w-10 shrink-0 items-center justify-center" onClick={onClose} aria-label="Закрыть">✕</button>
        </div>

        <div className="play-modal-content grid min-h-0 flex-1 gap-3 overflow-y-auto sm:grid-cols-2">
          <section className="min-w-0">
            <div className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-slate-300/70">Режим боя</div>
            <div className="flex flex-col gap-2">
              {MODES.map((item) => (
                <button key={item.id} onClick={() => setMode(item.id)} className={'sk-btn mode-card flex items-center gap-3 px-3 py-2.5 text-left ' + (mode === item.id ? 'on' : '')}>
                  <span className="mode-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg">{item.icon}</span>
                  <span className="min-w-0">
                    <span className="block text-base font-bold leading-tight">{item.name}</span>
                    <span className="mt-1 block text-xs font-normal opacity-70">{item.desc}</span>
                  </span>
                  {mode === item.id && <span className="ml-auto shrink-0 text-sm" aria-hidden="true">✓</span>}
                </button>
              ))}
            </div>
          </section>

          <section className="flex min-h-0 min-w-0 flex-col">
            <div className="mb-2 shrink-0 text-xs font-bold uppercase tracking-[0.16em] text-slate-300/70">Полигон операции</div>
            <div className="map-picker scroll-y flex min-h-0 flex-1 flex-col gap-2 pr-1">
              {maps.map((map) => (
                <button key={map.id} onClick={() => setMapId(map.id)} className={'sk-btn map-card shrink-0 px-3 py-2.5 text-left ' + (mapId === map.id ? 'on' : '')}>
                  <span className="flex items-center justify-between gap-2">
                    <span className="block truncate text-base font-bold leading-tight">{map.name}</span>
                    {map.mod && <span className="shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider">МОД</span>}
                  </span>
                  <span className="mt-1 block text-xs font-normal opacity-70">{map.size} × {map.size} м · {map.desc}</span>
                </button>
              ))}
            </div>
          </section>
        </div>

        <div className="play-modal-footer flex shrink-0 items-center justify-between gap-3 border-t border-slate-500/20 pt-3">
          <div className="hidden text-xs text-slate-300/65 sm:block">После старта бой можно поставить на паузу</div>
          <button className="sk-btn primary-action w-full px-6 py-2.5 text-lg sm:w-auto" onClick={() => onStart(mode, mapId)}>НАЧАТЬ БОЙ <span aria-hidden="true">→</span></button>
        </div>
      </div>
    </div>
  );
}
