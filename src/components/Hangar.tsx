import { useState } from 'react';
import { TankViewer } from './TankViewer';
import { TankDef } from '../game/tanks';

const Bar = ({ label, v, max, text, unit = '' }: { label: string; v: number; max: number; text?: string; unit?: string }) => (
  <div className="text-sm leading-tight">
    <div className="flex justify-between"><span>{label}</span><b>{text ?? `${Math.round(v * 10) / 10}${unit}`}</b></div>
    <div className="h-2.5 rounded-sm border-2 border-black bg-white">
      <div className="hatch-bar h-full" style={{ width: Math.max(4, Math.min(100, (v / max) * 100)) + '%' }} />
    </div>
  </div>
);

export function Hangar({ tanks, selected, onSelect, onBack }: { tanks: TankDef[]; selected: string; onSelect: (id: string) => void; onBack: () => void }) {
  const [view, setView] = useState(selected);
  const [tris, setTris] = useState(0);
  const def = tanks.find((t) => t.id === view) ?? tanks[0];
  const s = def.stats;
  return (
    <div className="paper hangar-screen relative flex h-full w-full flex-col text-black">
      <div className="hangar-header flex shrink-0 items-center justify-between gap-2 px-3 pt-2">
        <button className="sk-btn px-4 py-1 text-xl" onClick={onBack}>← НАЗАД</button>
        <h2 className="font-marker text-2xl sm:text-4xl">АНГАР</h2>
        <div className="w-24" />
      </div>
      <div className="hangar-content flex min-h-0 flex-1 gap-3 p-3">
        <div className="tank-list scroll-y sk-card flex w-40 shrink-0 flex-col gap-1.5 p-2 sm:w-56">
          {tanks.map((t) => (
            <button key={t.id} onClick={() => setView(t.id)} className={'sk-btn flex items-center gap-2 px-2 py-1 text-left text-sm sm:text-base ' + (view === t.id ? 'on' : '')}>
              <span className="w-9 shrink-0 text-center font-marker text-base">{t.roman}</span>
              <span className="min-w-0 flex-1 truncate">{t.name}</span>
              {selected === t.id && <span title="Выбран">★</span>}
            </button>
          ))}
        </div>
        <div className="relative min-w-0 flex-1 overflow-hidden rounded-2xl border border-slate-700 bg-[#152330] shadow-xl">
          <TankViewer def={def} color={undefined} className="h-full w-full" onInfo={(i) => setTris(i.tris)} />
          <div className="pointer-events-none absolute left-3 top-2 rounded bg-white/85 px-2 py-0.5 text-sm font-bold">
            {def.roman} · {def.name} <span className="font-normal opacity-70">({def.year})</span>
          </div>
          <div className="pointer-events-none absolute bottom-2 left-3 rounded border-2 border-black bg-white px-2 py-0.5 text-xs">
            ▲ {tris.toLocaleString('ru-RU')} полигонов · вращайте пальцем 360°
          </div>
        </div>
        <div className="tank-stats sk-card scroll-y hidden w-60 shrink-0 flex-col gap-2 p-3 md:flex">
          <div className="font-marker text-xl leading-none">{def.name}</div>
          <div className="flex flex-wrap items-center gap-1 text-xs opacity-80">
            <span>{def.role} · ур. {def.roman}</span>
            {def.extra?.fly && <span className="rounded border border-black bg-black px-1 text-[10px] font-bold text-white">ПОЛЁТ</span>}
            {def.extra?.burst && def.extra.burst > 1 && <span className="rounded border border-black bg-white px-1 text-[10px] font-bold">×{def.extra.burst}</span>}
            {def.extra?.splash && def.extra.splash > 0 && <span className="rounded border border-black bg-white px-1 text-[10px] font-bold">ОФ {def.extra.splash}м</span>}
          </div>
          <Bar label="Прочность" v={s.hp} max={2400} />
          <Bar label="Урон" v={s.dmg} max={450} />
          <Bar label="Перезарядка" v={Math.max(0.4, 6 - s.reload)} max={5.5} text={`${Math.round(s.reload * 10) / 10} с`} />
          <Bar label="Скорость" v={s.speed * 3.6} max={65} unit=" км/ч" />
          <Bar label="Поворот башни" v={s.tspeed} max={2.4} />
          <Bar label="УВН" v={s.gunUp + s.gunDown} max={45} text={`-${s.gunDown}° / +${s.gunUp}°`} />
          <p className="text-xs leading-snug">{def.desc}</p>
          <button className="sk-btn mt-auto py-1.5 text-xl" disabled={selected === def.id} onClick={() => onSelect(def.id)}>
            {selected === def.id ? 'ВЫБРАН ★' : 'ВЫБРАТЬ'}
          </button>
        </div>
      </div>
      <div className="hangar-mobile-footer flex shrink-0 items-center gap-3 border-t border-slate-500/20 px-3 py-2 md:hidden">
        <div className="min-w-0 flex-1 text-xs leading-tight">
          ХП {s.hp} · урон {s.dmg} · {Math.round(s.speed * 3.6)} км/ч
        </div>
        <button className="sk-btn px-4 py-1 text-lg" disabled={selected === def.id} onClick={() => onSelect(def.id)}>{selected === def.id ? 'ВЫБРАН ★' : 'ВЫБРАТЬ'}</button>
      </div>
    </div>
  );
}
