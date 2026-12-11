import { useEffect, useRef, useState } from 'react';
import { Game, GameConfig, Hud, Result } from '../game/engine';
import { IcBoom, IcBulb, IcCrosshair, IcMenu, IcSoundOff, IcSoundOn, IcWrench } from './Icons';

const isTouch = () => typeof window !== 'undefined' && (
  navigator.maxTouchPoints > 0 || 'ontouchstart' in window || window.matchMedia?.('(pointer: coarse)').matches
);

const CONTROL_PREFS_KEY = 'tb_controls_v1';
type ControlPrefs = { sensitivity: number; leftHanded: boolean };
function loadControlPrefs(): ControlPrefs {
  const fallback: ControlPrefs = { sensitivity: 1.35, leftHanded: false };
  try {
    const saved = JSON.parse(localStorage.getItem(CONTROL_PREFS_KEY) || 'null');
    if (!saved || typeof saved !== 'object') return fallback;
    return {
      sensitivity: typeof saved.sensitivity === 'number' ? Math.max(0.5, Math.min(2.5, saved.sensitivity)) : fallback.sensitivity,
      leftHanded: saved.leftHanded === true,
    };
  } catch { return fallback; }
}

export function Battle({ cfg, onEnd, onExit }: { cfg: Omit<GameConfig, 'canvas' | 'minimap' | 'onHud' | 'onEnd'>; onEnd: (r: Result) => void; onExit: () => void }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const mm = useRef<HTMLCanvasElement>(null);
  const game = useRef<Game | null>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [showControlSettings, setShowControlSettings] = useState(false);
  const [controlPrefs, setControlPrefs] = useState<ControlPrefs>(loadControlPrefs);
  const controlPrefsRef = useRef(controlPrefs);
  controlPrefsRef.current = controlPrefs;
  const [stick, setStick] = useState<{ ox: number; oy: number; x: number; y: number } | null>(null);
  const [hit, setHit] = useState(0);
  const [hurt, setHurt] = useState(0);
  const [rich, setRich] = useState(0);
  const [err, setErr] = useState('');
  const [showTouchHint, setShowTouchHint] = useState(() => isTouch());
  const touch = isTouch();
  const prev = useRef({ hit: 0, hurt: 0, rich: 0 });
  const stickId = useRef<number | null>(null);
  const lookId = useRef<number | null>(null);
  const lookPos = useRef({ x: 0, y: 0 });
  const onEndRef = useRef(onEnd);
  onEndRef.current = onEnd;

  useEffect(() => {
    try { localStorage.setItem(CONTROL_PREFS_KEY, JSON.stringify(controlPrefs)); } catch { /* settings are optional */ }
  }, [controlPrefs]);

  useEffect(() => {
    if (!showTouchHint) return;
    const timer = window.setTimeout(() => setShowTouchHint(false), 6500);
    return () => window.clearTimeout(timer);
  }, [showTouchHint]);

  useEffect(() => {
    const suspendInput = () => {
      const activeGame = game.current;
      if (!activeGame) return;
      activeGame.input.sx = 0; activeGame.input.sy = 0;
      activeGame.input.lookX = 0; activeGame.input.lookY = 0;
      activeGame.input.fire = false; activeGame.input.repair = false; activeGame.input.fly = 0;
      stickId.current = null; lookId.current = null;
      setStick(null);
      if (document.visibilityState === 'hidden') {
        activeGame.setPaused(true);
        setPaused(true);
      }
    };
    window.addEventListener('blur', suspendInput);
    document.addEventListener('visibilitychange', suspendInput);
    return () => {
      window.removeEventListener('blur', suspendInput);
      document.removeEventListener('visibilitychange', suspendInput);
    };
  }, []);

  useEffect(() => {
    let g: Game;
    try {
      g = new Game({
        ...cfg, canvas: cv.current!, minimap: mm.current,
        onHud: (h) => {
          setHud(h);
          if (h.hitSeq !== prev.current.hit) { prev.current.hit = h.hitSeq; setHit(h.hitSeq); }
          if (h.hurtSeq !== prev.current.hurt) { prev.current.hurt = h.hurtSeq; setHurt(h.hurtSeq); }
          if (h.richSeq !== prev.current.rich) { prev.current.rich = h.richSeq; setRich(h.richSeq); }
        },
        onEnd: (r) => onEndRef.current(r),
      });
    } catch (e) {
      setErr('Не удалось запустить WebGL: ' + (e as Error).message);
      return;
    }
    game.current = g;
    const iv = setInterval(() => { if (g.paused !== undefined) setPaused((p) => (p !== g.paused ? g.paused : p)); }, 150);
    return () => { clearInterval(iv); g.dispose(); game.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setP = (p: boolean) => { game.current?.setPaused(p); setPaused(p); };

  /* ---- сенсорный джойстик ---- */
  const R = 62;
  const stickDown = (e: React.PointerEvent) => {
    if (stickId.current !== null) return;
    stickId.current = e.pointerId;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    game.current?.sfx.init();
    setStick({ ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY });
  };
  const stickMove = (e: React.PointerEvent) => {
    if (e.pointerId !== stickId.current || !stick || !game.current) return;
    let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy;
    const l = Math.hypot(dx, dy);
    if (l > R) { dx = (dx / l) * R; dy = (dy / l) * R; }
    game.current.input.sx = dx / R;
    game.current.input.sy = -dy / R;
    setStick({ ...stick, x: stick.ox + dx, y: stick.oy + dy });
  };
  const stickUp = (e: React.PointerEvent) => {
    if (e.pointerId !== stickId.current) return;
    stickId.current = null;
    if (game.current) { game.current.input.sx = 0; game.current.input.sy = 0; }
    setStick(null);
  };
  /* ---- обзор пальцем ---- */
  const lookDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' || lookId.current !== null) return;
    lookId.current = e.pointerId;
    lookPos.current = { x: e.clientX, y: e.clientY };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const lookMove = (e: React.PointerEvent) => {
    if (e.pointerId !== lookId.current || !game.current) return;
    const sensitivity = controlPrefsRef.current.sensitivity;
    game.current.input.lookX += (e.clientX - lookPos.current.x) * sensitivity;
    game.current.input.lookY += (e.clientY - lookPos.current.y) * sensitivity;
    lookPos.current = { x: e.clientX, y: e.clientY };
  };
  const lookUp = (e: React.PointerEvent) => { if (e.pointerId === lookId.current) lookId.current = null; };

  const hpPct = hud ? (hud.hp / hud.maxHp) * 100 : 100;
  const reloadReady = !hud || hud.reload >= 1;
  const moveZoneClass = `absolute ${controlPrefs.leftHanded ? 'bottom-0 right-0' : 'bottom-0 left-0'} z-10 h-[72%] w-[42%] touch-none`;
  const lookZoneClass = `absolute ${controlPrefs.leftHanded ? 'left-0' : 'right-0'} top-0 z-10 h-full w-[58%] touch-none`;
  const firePosition = touch ? (controlPrefs.leftHanded ? 'bottom-5 left-5' : 'bottom-5 right-5') : 'bottom-6 right-6';
  const repairPosition = touch
    ? (controlPrefs.leftHanded ? 'bottom-[7.8rem] left-8' : 'bottom-[7.8rem] right-8')
    : 'bottom-6 right-6';
  const flightSide = controlPrefs.leftHanded ? 'left-32' : 'right-32';
  const idleStickSide = controlPrefs.leftHanded ? 'right-10' : 'left-10';

  return (
    <div className="relative h-full w-full select-none bg-black" style={{ touchAction: 'none' }}>
      <canvas ref={cv} className="absolute inset-0 h-full w-full" />
      {err && <div className="absolute inset-0 z-50 flex items-center justify-center bg-black p-6 text-center text-white">{err}<button className="sk-btn ml-4 px-4 py-1" onClick={onExit}>Назад</button></div>}

      {/* виньетка урона */}
      <div key={'h' + hurt} className="hurt pointer-events-none absolute inset-0" style={{ boxShadow: 'inset 0 0 140px 40px rgba(220,0,0,0.75)', opacity: 0 }} />
      {hurt > 0 && hud && (
        <div key={'a' + hurt} className="hurt pointer-events-none absolute left-1/2 top-1/2" style={{ transform: `translate(-50%,-50%) rotate(${-hud.hurtAngle}rad) translateY(-130px)`, color: '#ff3b30', fontSize: 40, opacity: 0 }}>▲</div>
      )}

      {/* прицел */}
      <div className="pointer-events-none absolute left-1/2 top-1/2" style={{ transform: 'translate(-50%,-50%)' }}>
        <div className="relative h-14 w-14">
          <svg viewBox="0 0 56 56" className="absolute inset-0">
            <circle cx="28" cy="28" r="22" fill="none" stroke="rgba(0,0,0,0.5)" strokeWidth="4" />
            <circle cx="28" cy="28" r="22" fill="none" stroke={reloadReady ? '#6bff7a' : '#ffb347'} strokeWidth="2.4" strokeDasharray={`${(hud ? Math.min(1, hud.reload) : 1) * 138} 138`} transform="rotate(-90 28 28)" />
            <circle cx="28" cy="28" r="2" fill={reloadReady ? '#6bff7a' : '#ffb347'} />
            <path d="M28 2v10M28 44v10M2 28h10M44 28h10" stroke={reloadReady ? '#6bff7a' : '#ffb347'} strokeWidth="2" />
          </svg>
        </div>
      </div>
      {hit > 0 && <div key={'m' + hit} className="hitm pointer-events-none absolute left-1/2 top-1/2 text-4xl font-black text-red-500" style={{ textShadow: '0 0 6px #000' }}>✕</div>}
      {rich > 0 && <div key={'r' + rich} className="hitm pointer-events-none absolute left-1/2 top-1/2 translate-y-8 text-xl font-black text-sky-300">⟲</div>}

      {/* сообщение */}
      {hud?.msg && <div className="pointer-events-none absolute left-1/2 top-[22%] -translate-x-1/2 rounded bg-black/60 px-4 py-1 text-center text-lg text-white">{hud.msg}</div>}

      {/* верхняя панель */}
      <div className="battle-hud-panel pointer-events-none absolute left-1/2 top-2 flex -translate-x-1/2 items-center gap-3 rounded-xl px-4 py-1 text-white">
        <span className="font-marker text-xl text-emerald-300">{hud?.allies ?? '-'}</span>
        <span className="font-mono text-sm opacity-80">{hud ? `${Math.floor(hud.time / 60)}:${String(Math.floor(hud.time % 60)).padStart(2, '0')}` : '0:00'}</span>
        <span className="font-marker text-xl text-rose-300">{hud?.enemies ?? '-'}</span>
      </div>
      {touch && showTouchHint && (
        <button type="button" className="touch-hint battle-hud-panel absolute left-1/2 top-[4.1rem] z-20 flex -translate-x-1/2 items-center gap-2 rounded-full px-3 py-1.5 text-[10px] font-semibold text-white/90" onClick={() => setShowTouchHint(false)} aria-label="Скрыть подсказку управления">
          <span>{controlPrefs.leftHanded ? 'СЛЕВА — ОБЗОР · СПРАВА — ДВИЖЕНИЕ' : 'СЛЕВА — ДВИЖЕНИЕ · СПРАВА — ОБЗОР'}</span>
          <span className="text-teal-300">· ОГОНЬ</span>
          <span className="ml-1 text-white/50">×</span>
        </button>
      )}
      {hud?.spotted && (
        <div className="pulse6 pointer-events-none absolute left-1/2 top-12 flex -translate-x-1/2 flex-col items-center" title="Шестое чувство">
          <IcBulb size={38} />
          <div className="text-[10px] font-bold text-yellow-300" style={{ textShadow: '0 1px 4px #000' }}>ВАС ОБНАРУЖИЛИ</div>
        </div>
      )}

      {/* кнопки верхние */}
      <div className="absolute left-2 top-2 z-40 flex flex-col gap-2">
        <button className="sk-btn flex h-11 w-11 items-center justify-center" onClick={() => setP(true)} aria-label="Пауза"><IcMenu size={22} /></button>
        <button className="sk-btn flex h-11 w-11 items-center justify-center" onClick={() => { const m = !muted; setMuted(m); game.current?.mute(m); }} aria-label="Звук">{muted ? <IcSoundOff size={21} /> : <IcSoundOn size={21} />}</button>
      </div>
      <canvas ref={mm} width={132} height={132} className="pointer-events-none absolute left-16 top-2 rounded border-2 border-white/60" style={{ width: 120, height: 120 }} />

      {/* лента убийств */}
      <div className="pointer-events-none absolute right-2 top-2 flex max-w-[48vw] flex-col items-end gap-1">
        {hud?.feed.map((f) => (
          <div key={f.id} className="rounded bg-black/55 px-2 py-0.5 text-xs sm:text-sm" style={{ color: f.color }}>{f.text}</div>
        ))}
      </div>

      {/* прочность */}
      <div className="pointer-events-none absolute bottom-3 left-1/2 w-[min(46vw,420px)] -translate-x-1/2 text-white">
        <div className="mb-0.5 flex justify-between text-xs sm:text-sm" style={{ textShadow: '0 0 4px #000' }}>
          <span>{hud?.tankName}</span>
          <span><b>{Math.round(hud?.hp ?? 0)}</b> / {Math.round(hud?.maxHp ?? 0)}</span>
          <span>{Math.round(hud?.speed ?? 0)} км/ч{hud?.fly ? ` · H ${Math.round(hud.altitude ?? 0)}м` : ''}</span>
        </div>
        <div className="h-4 overflow-hidden rounded border-2 border-black bg-black/60">
          <div className="h-full transition-[width] duration-100" style={{ width: hpPct + '%', background: hpPct > 50 ? '#3fd35a' : hpPct > 25 ? '#f2c230' : '#e8412f' }} />
        </div>
        <div className="mt-1 flex justify-between text-xs opacity-90" style={{ textShadow: '0 0 4px #000' }}>
          <span className="flex items-center gap-1"><IcCrosshair size={13} /> Фраги: {hud?.frags ?? 0}</span>
          <span className="flex items-center gap-1"><IcBoom size={13} /> Урон: {hud?.damage ?? 0}</span>
        </div>
      </div>

      {/* подсказка ПК */}
      {!touch && (
        <div className="fadeout pointer-events-none absolute bottom-20 left-1/2 max-w-[92vw] -translate-x-1/2 rounded bg-black/55 px-3 py-1 text-center text-xs text-white sm:text-sm">
          WASD — езда · мышь — обзор · ЛКМ / Пробел — огонь · R — ремонт{cfg.tank.extra?.fly ? ' · E / Q — высота' : ''} · Esc — пауза
        </div>
      )}

      {/* кнопки высоты для летающих модов */}
      {cfg.tank.extra?.fly && (
        <div className={`absolute bottom-6 ${flightSide} z-30 flex flex-col gap-2`}>
          {([['▲', 1], ['▼', -1]] as const).map(([lbl, dir]) => (
            <button
              key={lbl}
              className="sk-btn flex h-12 w-12 items-center justify-center text-lg"
              style={{ borderRadius: '50%', touchAction: 'none' }}
              onPointerDown={(e) => { e.stopPropagation(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); if (game.current) game.current.input.fly = dir; }}
              onPointerUp={(e) => { e.stopPropagation(); if (game.current) game.current.input.fly = 0; }}
              onPointerCancel={() => { if (game.current) game.current.input.fly = 0; }}
            >{lbl}</button>
          ))}
        </div>
      )}

      {/* зоны касания */}
      {touch && (
        <>
          <div className={moveZoneClass} onPointerDown={stickDown} onPointerMove={stickMove} onPointerUp={stickUp} onPointerCancel={stickUp} />
          <div className={lookZoneClass} onPointerDown={lookDown} onPointerMove={lookMove} onPointerUp={lookUp} onPointerCancel={lookUp} />
          {stick ? (
            <>
              <div className="pointer-events-none fixed z-20 rounded-full border-[3px] border-white/70 bg-white/10" style={{ left: stick.ox - R, top: stick.oy - R, width: R * 2, height: R * 2 }} />
              <div className="pointer-events-none fixed z-20 rounded-full border-[3px] border-black bg-white/80" style={{ left: stick.x - 26, top: stick.y - 26, width: 52, height: 52 }} />
            </>
          ) : (
            <div className={`pointer-events-none absolute bottom-10 ${idleStickSide} z-0 flex h-28 w-28 items-center justify-center rounded-full border border-dashed border-white/40 bg-slate-950/15 text-[10px] font-bold uppercase tracking-[0.14em] text-white/55`}>ДВИЖЕНИЕ</div>
          )}
          <button
            className={`sk-btn fire-button absolute ${firePosition} z-30 flex h-[4.5rem] w-[4.5rem] items-center justify-center text-sm sm:h-20 sm:w-20 sm:text-base`}
            style={{ borderRadius: '50%', touchAction: 'none', opacity: reloadReady ? 1 : 0.72 }}
            onPointerDown={(e) => { e.stopPropagation(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); game.current?.sfx.init(); if (game.current) game.current.input.fire = true; }}
            onPointerUp={(e) => { e.stopPropagation(); if (game.current) game.current.input.fire = false; }}
            onPointerCancel={() => { if (game.current) game.current.input.fire = false; }}
            onLostPointerCapture={() => { if (game.current) game.current.input.fire = false; }}
          >ОГОНЬ</button>
        </>
      )}
      <button
        className={`sk-btn absolute ${repairPosition} z-30 flex h-12 w-12 flex-col items-center justify-center leading-none sm:h-14 sm:w-14`}
        style={{ borderRadius: '50%', opacity: hud && (hud.repairs <= 0 || hud.repairCd > 0) ? 0.5 : 1 }}
        title="Ремкомплект (+35% HP) [R]"
        aria-label="Использовать ремкомплект"
        onPointerDown={(e) => { e.stopPropagation(); if (game.current) game.current.input.repair = true; }}
      >
        <IcWrench size={20} /><span className="mt-0.5 text-[10px] font-bold">{hud?.repairCd ? Math.ceil(hud.repairCd) + 'с' : `×${hud?.repairs ?? 0}`}</span>
      </button>

      {/* пауза и настройки сенсорного управления */}
      {paused && (
        <div className="modal-backdrop absolute inset-0 z-50 flex items-center justify-center overflow-y-auto p-3">
          <div className="sk-card pause-panel pop flex w-full max-w-md flex-col gap-3 p-4 text-center sm:p-5">
            {!showControlSettings ? (
              <>
                <div className="pause-kicker">TUNK BLAZE · БОЕВОЙ ВЫЛЕТ</div>
                <div className="font-marker text-3xl">ПАУЗА</div>
                <button className="sk-btn primary-action py-2.5 text-lg" onClick={() => { setShowControlSettings(false); setP(false); }}>ПРОДОЛЖИТЬ</button>
                {touch && <button className="sk-btn py-2 text-sm" onClick={() => setShowControlSettings(true)}>НАСТРОИТЬ УПРАВЛЕНИЕ</button>}
                <button className="sk-btn py-2 text-sm text-rose-200" onClick={onExit}>ВЫЙТИ ИЗ БОЯ</button>
              </>
            ) : (
              <>
                <div className="flex items-center gap-3 text-left">
                  <button className="sk-btn h-10 w-10 shrink-0" onClick={() => setShowControlSettings(false)} aria-label="Назад">←</button>
                  <div>
                    <div className="pause-kicker">СЕНСОРНОЕ УПРАВЛЕНИЕ</div>
                    <div className="font-marker text-xl">Настройки</div>
                  </div>
                </div>
                <div className="control-setting text-left">
                  <div className="mb-1 flex items-center justify-between gap-3 text-sm font-semibold">
                    <label htmlFor="look-sensitivity">Чувствительность обзора</label>
                    <span className="rounded-full bg-teal-300/10 px-2 py-0.5 text-xs text-teal-200">{controlPrefs.sensitivity.toFixed(1)}×</span>
                  </div>
                  <input
                    id="look-sensitivity"
                    className="control-slider w-full"
                    type="range"
                    min="0.5"
                    max="2.5"
                    step="0.1"
                    value={controlPrefs.sensitivity}
                    onChange={(e) => setControlPrefs((p) => ({ ...p, sensitivity: Number(e.target.value) }))}
                  />
                  <div className="flex justify-between text-[10px] text-slate-400"><span>Точнее</span><span>Быстрее</span></div>
                </div>
                <button
                  className={'sk-btn flex items-center justify-between gap-3 px-3 py-2.5 text-left ' + (controlPrefs.leftHanded ? 'on' : '')}
                  onClick={() => setControlPrefs((p) => ({ ...p, leftHanded: !p.leftHanded }))}
                >
                  <span><span className="block text-sm font-bold">Режим для левши</span><span className="block text-xs font-normal opacity-70">Поменять местами движение и обзор</span></span>
                  <span className="text-sm font-bold">{controlPrefs.leftHanded ? 'ВКЛ' : 'ВЫКЛ'}</span>
                </button>
                <p className="m-0 text-left text-xs leading-relaxed text-slate-300/70">Палец слева — обзор, справа — движение. Кнопки огня и ремонта переместятся вместе с управлением.</p>
              </>
            )}
          </div>
        </div>
      )}
      {hud?.dead && !paused && <div className="pointer-events-none absolute left-1/2 top-1/3 -translate-x-1/2 font-marker text-4xl text-red-500" style={{ textShadow: '0 0 8px #000' }}>ТАНК УНИЧТОЖЕН</div>}
    </div>
  );
}
