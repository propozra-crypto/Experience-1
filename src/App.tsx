import { useMemo, useState } from 'react';
import { Menu, PlayModal } from './components/Menu';
import { Hangar } from './components/Hangar';
import { Mods } from './components/Mods';
import { Battle } from './components/Battle';
import { TankViewer } from './components/TankViewer';
import { TANKS, TANK_BY_ID } from './game/tanks';
import { Mode, Result } from './game/engine';
import {
  Mod, Profile, allMaps, allTanks, boostFor, loadMods, loadProfile, loadSelectedTank, saveMods, saveProfile,
  saveSelectedTank, scriptsFor, winrate,
} from './game/store';

type Screen = 'menu' | 'hangar' | 'mods' | 'battle' | 'results' | 'exit';

function Results({ r, onMenu, onAgain, profile }: { r: Result; onMenu: () => void; onAgain: () => void; profile: Profile }) {
  const mm = Math.floor(r.time / 60), ss = String(Math.floor(r.time % 60)).padStart(2, '0');
  return (
    <div className="paper flex h-full w-full items-center justify-center p-4 text-black">
      <div className="sk-card pop w-full max-w-lg p-6 text-center">
        <div className={'font-marker text-4xl sm:text-6xl ' + (r.victory ? 'text-emerald-300' : 'text-rose-400')}>
          {r.victory ? 'ПОБЕДА!' : 'ПОРАЖЕНИЕ'}
        </div>
        <div className="mt-1 opacity-70">{r.tankName} · {r.mapName}</div>
        <div className="mt-4 grid grid-cols-3 gap-3">
          {[['Фраги', r.frags], ['Урон', r.damage], ['Время', `${mm}:${ss}`]].map(([k, v]) => (
            <div key={k as string} className="rounded-lg border-[3px] border-black bg-white py-2">
              <div className="font-marker text-3xl">{v}</div>
              <div className="text-sm opacity-70">{k}</div>
            </div>
          ))}
        </div>
        <div className="mt-3 text-sm">Всего: {profile.wins} побед · {profile.deaths} смертей · {profile.frags} фрагов · WR {winrate(profile)}%</div>
        <div className="mt-5 flex justify-center gap-3">
          <button className="sk-btn px-6 py-2 text-2xl" onClick={onAgain}>ЕЩЁ БОЙ</button>
          <button className="sk-btn px-6 py-2 text-2xl" onClick={onMenu}>МЕНЮ</button>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const q = new URLSearchParams(location.search);
  const shot = q.get('shot');
  const [screen, setScreen] = useState<Screen>('menu');
  const [profile, setProfileState] = useState<Profile>(loadProfile);
  const [mods, setModsState] = useState<Mod[]>(loadMods);
  const [tankId, setTankId] = useState(loadSelectedTank);
  const [playOpen, setPlayOpen] = useState(false);
  const [battle, setBattle] = useState<{ mode: Mode; mapId: string; key: number } | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  const tanks = useMemo(() => allTanks(mods), [mods]);
  const maps = useMemo(() => allMaps(mods), [mods]);
  const tank = tanks.find((t) => t.id === tankId) ?? TANK_BY_ID.t3485;

  const setProfile = (p: Profile) => { setProfileState(p); saveProfile(p); };
  const setMods = (upd: Mod[] | ((prev: Mod[]) => Mod[])) => {
    setModsState((prev) => {
      const next = typeof upd === 'function' ? upd(prev) : upd;
      saveMods(next);
      return next;
    });
  };
  const selectTank = (id: string) => { setTankId(id); saveSelectedTank(id); };

  if (shot) {
    const def = TANK_BY_ID[shot] ?? TANKS[0];
    return (
      <div style={{ width: '100vw', height: '100vh', background: '#667' }}>
        <TankViewer className="h-full w-full" def={def} fixed={{ az: parseFloat(q.get('az') ?? '0.7'), el: parseFloat(q.get('el') ?? '0.25'), dist: q.get('d') ? parseFloat(q.get('d')!) : undefined }} onInfo={(i) => console.log('TRIS ' + def.id + ' ' + i.tris)} />
      </div>
    );
  }

  const startBattle = (mode: Mode, mapId: string) => {
    setPlayOpen(false);
    setBattle({ mode, mapId, key: Date.now() });
    setScreen('battle');
  };

  const onEnd = (r: Result) => {
    const p = loadProfile();
    const np: Profile = {
      ...p, battles: p.battles + 1, wins: p.wins + (r.victory ? 1 : 0), deaths: p.deaths + (r.victory ? 0 : 1),
      frags: p.frags + r.frags, damage: p.damage + r.damage,
    };
    setProfile(np);
    setResult(r);
    setScreen('results');
  };

  if (screen === 'exit') {
    return (
      <div className="paper flex h-full w-full flex-col items-center justify-center gap-4 text-black">
        <div className="font-marker text-5xl">Спасибо за игру!</div>
        <div className="opacity-70">Закройте вкладку или вернитесь в меню</div>
        <button className="sk-btn px-8 py-2 text-3xl" onClick={() => setScreen('menu')}>В МЕНЮ</button>
      </div>
    );
  }
  if (screen === 'hangar') return <Hangar tanks={tanks} selected={tank.id} onSelect={selectTank} onBack={() => setScreen('menu')} />;
  if (screen === 'mods') return <Mods mods={mods} setMods={setMods} onBack={() => setScreen('menu')} />;
  if (screen === 'results' && result) {
    return <Results r={result} profile={profile} onMenu={() => setScreen('menu')} onAgain={() => battle && startBattle(battle.mode, battle.mapId)} />;
  }
  if (screen === 'battle' && battle) {
    const map = maps.find((m) => m.id === battle.mapId) ?? maps[0];
    return (
      <Battle
        key={battle.key}
        cfg={{ tank, map, mode: battle.mode, nick: profile.nick, boost: boostFor(mods), scripts: scriptsFor(mods) }}
        onEnd={onEnd}
        onExit={() => setScreen('menu')}
      />
    );
  }
  return (
    <>
      <Menu
        profile={profile} setProfile={setProfile} tank={tank}
        onPlay={() => setPlayOpen(true)} onTank={() => setScreen('hangar')} onMods={() => setScreen('mods')}
        onExit={() => { try { window.close(); } catch { /* ignore */ } setScreen('exit'); }}
      />
      {playOpen && <PlayModal maps={maps} onStart={startBattle} onClose={() => setPlayOpen(false)} />}
    </>
  );
}
