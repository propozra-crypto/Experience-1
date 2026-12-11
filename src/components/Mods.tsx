import { useMemo, useRef, useState } from 'react';
import { PART_PRESETS } from '../game/modParts';
import {
  Mod, ModKind, SAMPLE_MODS, TEMPLATES, importModFile, normalizeMod, removeModAsset,
} from '../game/store';
import { IcDownload, IcEdit, IcTrash } from './Icons';

const TABS: { id: ModKind; name: string; hint: string }[] = [
  {
    id: 'map',
    name: 'Карты',
    hint: 'Поля: mapSize, ground, sky, timeOfDay ("day"|"sunset"|"night"), gravity, noBounds, snow, desert, autoTrees, terrain { amp, scale, bump, seed, hills[], flats[] }, water { level, color, opacity }, blocks[{x,z,w,d,h,y?,rot?,color?,mat?}], ramps[{x,z,w,d,h,y?,rot?,color?}], trees[{x,z,s?,kind?}], spawns.',
  },
  {
    id: 'tank',
    name: 'Танки',
    hint: 'Поля: base (ms1..t14 или "none"), hideBase, vehicleType (tank|car|truck|boat|mech|drone|helicopter|custom), fly ("on"|"off"), color, turretColor, scale, muzzlePos [x,y,z], turretPos [x,y,z], shellSpeed, shellColor, splash, burst, recoilForce, suspension { travel, stiffness, damping }, stats { hp, damage, reload, speed, turn, turretSpeed, maxPitch, minPitch }, parts[]. Можно также грузить .glb/.gltf!',
  },
  {
    id: 'boost',
    name: 'Усиления',
    hint: 'Поля: hpMul, damageMul, speedMul, reloadMul, turretSpeedMul, shellSpeedMul, gravityMul, repairBonus, regen (HP/с), vampirism (0..0.8), splash (м), bounceBonus (0..0.5).',
  },
  {
    id: 'script',
    name: 'Скрипты',
    hint: 'События TB.on: start, tick(dt), fire({unit,shell}), hit({attacker,victim,dmg}), kill({killer,victim}), repair({unit}), land({unit,impact}), key(code). Хелперы: TB.say, TB.THREE, TB.addObject, TB.setTimeout, TB.setInterval, TB.onCleanup. Объект TB.game: player, units, shells, scene, world, time, gravity, setGravity, setWind, setSky, heightAt, heal, damage, teleport, shake, explode, spawnBot, addBlock, addRamp.',
  },
];

type SideTab = 'samples' | 'parts' | 'help';

function download(file: string, content: unknown) {
  const text = typeof content === 'string' ? content : JSON.stringify(content, null, 2);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function modToText(m: Mod): string {
  if (m.kind === 'script') return m.code ?? '';
  return JSON.stringify(m.data, null, 2);
}

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9а-яё_-]+/gi, '_').slice(0, 32) || 'mod';
}

export function Mods({ mods, setMods, onBack }: { mods: Mod[]; setMods: (m: Mod[] | ((prev: Mod[]) => Mod[])) => void; onBack: () => void }) {
  const [tab, setTab] = useState<ModKind>('map');
  const [side, setSide] = useState<SideTab>('samples');
  const [msg, setMsg] = useState('');
  const [editor, setEditor] = useState<{ id: string | null; kind: ModKind; name: string; text: string; err: string } | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const list = mods.filter((m) => m.kind === tab);
  const cur = TABS.find((t) => t.id === tab)!;

  const groupedPresets = useMemo(() => {
    const map = new Map<string, typeof PART_PRESETS>();
    for (const p of PART_PRESETS) {
      const arr = map.get(p.cat) ?? [];
      arr.push(p);
      map.set(p.cat, arr);
    }
    return Array.from(map.entries());
  }, []);

  const onFiles = async (files: FileList | null) => {
    if (!files) return;
    const added: Mod[] = [];
    const errs: string[] = [];
    for (const f of Array.from(files)) {
      try { added.push(...(await importModFile(f))); }
      catch (e) { errs.push(`${f.name}: ${(e as Error).message}`); }
    }
    if (added.length) { setMods((prev) => [...prev, ...added]); setTab(added[0].kind); }
    setMsg(errs.length ? 'Ошибка: ' + errs.join('; ') : `Загружено модов: ${added.length}`);
    if (file.current) file.current.value = '';
  };

  const openNew = () => {
    const tpl = TEMPLATES[tab];
    const text = typeof tpl.content === 'string' ? tpl.content : JSON.stringify(tpl.content, null, 2);
    const name = typeof tpl.content === 'object' && tpl.content && 'name' in tpl.content
      ? String((tpl.content as { name: string }).name)
      : `Мой мод (${cur.name})`;
    setEditor({ id: null, kind: tab, name, text, err: '' });
  };

  const openEdit = (m: Mod) => {
    setEditor({ id: m.id, kind: m.kind, name: m.name, text: modToText(m), err: '' });
  };

  const saveEditor = () => {
    if (!editor) return;
    const cleanName = editor.name.trim() || 'Новый мод';
    if (editor.kind === 'script') {
      try { new Function('TB', editor.text); }
      catch (e) { setEditor({ ...editor, err: 'Синтаксис JS: ' + (e as Error).message }); return; }
      if (editor.id) {
        setMods((prev) => prev.map((m) => (m.id === editor.id ? { ...m, name: cleanName, code: editor.text, size: editor.text.length } : m)));
        setMsg(`Сохранено: ${cleanName}`);
      } else {
        const created = normalizeMod({ type: 'script', name: cleanName }, cleanName + '.js', editor.text);
        setMods((prev) => [...prev, created]);
        setMsg(`Создан скрипт: ${cleanName}`);
      }
      setEditor(null);
      return;
    }
    let parsed: Record<string, unknown>;
    try {
      const raw = JSON.parse(editor.text);
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Нужен JSON-объект { ... }');
      parsed = raw as Record<string, unknown>;
    } catch (e) {
      setEditor({ ...editor, err: 'Ошибка JSON: ' + (e as Error).message });
      return;
    }
    parsed.name = cleanName;
    if (!parsed.type) parsed.type = editor.kind === 'boost' ? 'Strengthenings' : editor.kind;
    if (editor.id) {
      setMods((prev) => prev.map((m) => (m.id === editor.id ? { ...m, name: cleanName, data: parsed, size: JSON.stringify(parsed).length + (m.code?.length ?? 0) } : m)));
      setMsg(`Сохранено: ${cleanName}`);
    } else {
      const created = normalizeMod(parsed, cleanName + '.json');
      setMods((prev) => [...prev, created]);
      setTab(created.kind);
      setMsg(`Создан мод: ${cleanName}`);
    }
    setEditor(null);
  };

  const insertPreset = (presetId: string) => {
    if (!editor || editor.kind !== 'tank') return;
    try {
      const obj = JSON.parse(editor.text) as Record<string, unknown>;
      const parts = Array.isArray(obj.parts) ? obj.parts.slice() : [];
      parts.push({ preset: presetId, parent: 'turret', pos: [0, 0.7, 0] });
      obj.parts = parts;
      setEditor({ ...editor, text: JSON.stringify(obj, null, 2), err: '' });
    } catch {
      setEditor({ ...editor, err: 'Исправьте JSON перед вставкой детали' });
    }
  };

  const delMod = (m: Mod) => {
    void removeModAsset(m);
    setMods((prev) => prev.filter((x) => x.id !== m.id));
    setMsg(`Удалён мод: ${m.name}`);
  };

  const installSample = (idx: number) => {
    const s = SAMPLE_MODS[idx];
    const m = s.create();
    setMods((prev) => [...prev, m]);
    setTab(m.kind);
    setMsg(`Установлен пример: ${m.name}`);
  };

  const tagFor = (m: Mod) => {
    const bits: string[] = [`${(m.size / 1024).toFixed(1)} КБ`];
    if (m.kind === 'tank') {
      const vt = m.data.vehicleType ? String(m.data.vehicleType) : '';
      if (vt) bits.push(vt);
      if (m.data.fly === true || String(m.data.fly).toLowerCase() === 'on') bits.push('полёт');
      if (Array.isArray(m.data.parts) && m.data.parts.length) bits.push(`${m.data.parts.length} дет.`);
      if (m.glbKey || m.data.glbKey) bits.push('GLB');
    } else if (m.kind === 'map') {
      if (m.data.water) bits.push('вода');
      if (m.data.gravity && m.data.gravity !== 22) bits.push(`g=${m.data.gravity}`);
      if (m.data.timeOfDay && m.data.timeOfDay !== 'day') bits.push(String(m.data.timeOfDay));
    }
    bits.push(m.enabled ? 'вкл.' : 'выкл.');
    return bits.join(' · ');
  };

  return (
    <div className="paper relative flex h-full w-full flex-col text-black">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 pt-2">
        <button className="sk-btn px-4 py-1 text-lg sm:text-xl" onClick={onBack}>← НАЗАД</button>
        <h2 className="font-marker text-2xl sm:text-4xl">МОДЫ</h2>
        <div className="flex gap-2">
          <button className="sk-btn px-3 py-1 text-base sm:text-xl" onClick={openNew}>+ СОЗДАТЬ</button>
          <button className="sk-btn px-3 py-1 text-base sm:text-xl" onClick={() => file.current?.click()}>↑ ФАЙЛ</button>
        </div>
        <input ref={file} type="file" multiple accept=".json,.js,.zip,.glb,.gltf" className="hidden" onChange={(e) => onFiles(e.target.files)} />
      </div>

      <div className="flex flex-wrap items-center gap-2 px-3 pt-2">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={'sk-btn px-3 py-1 text-base sm:px-4 sm:text-lg ' + (tab === t.id ? 'on' : '')}>
            {t.name} ({mods.filter((m) => m.kind === t.id).length})
          </button>
        ))}
        {msg && <span className="ml-auto rounded border-2 border-black bg-white px-2 py-0.5 text-xs sm:text-sm">{msg}</span>}
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3 p-3 md:flex-row">
        {/* Список установленных модов */}
        <div className="sk-card scroll-y min-h-0 flex-1 p-3">
          {list.length === 0 && (
            <div className="py-8 text-center text-sm opacity-75 sm:text-base">
              В категории «{cur.name}» пока пусто.<br />
              Нажмите <b>«+ СОЗДАТЬ»</b>, загрузите <b>.json / .js / .zip / .glb</b> или выберите готовый пример справа.
            </div>
          )}
          <div className="flex flex-col gap-2">
            {list.map((m) => (
              <div key={m.id} className="flex items-center gap-2 rounded-lg border-[3px] border-black bg-white px-3 py-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold">{m.name}</div>
                  <div className="text-xs opacity-65">{tagFor(m)}</div>
                </div>
                <button
                  className={'sk-btn px-2.5 py-1 text-sm sm:px-3 sm:text-base ' + (m.enabled ? 'on' : '')}
                  onClick={() => setMods((prev) => prev.map((x) => (x.id === m.id ? { ...x, enabled: !x.enabled } : x)))}
                >
                  {m.enabled ? 'ВКЛ' : 'ВЫКЛ'}
                </button>
                <button className="sk-btn flex h-9 w-9 items-center justify-center" title="Редактировать" onClick={() => openEdit(m)}><IcEdit size={16} /></button>
                <button
                  className="sk-btn flex h-9 w-9 items-center justify-center"
                  title="Скачать файл"
                  onClick={() => download(`${slug(m.name)}.${m.kind === 'script' ? 'js' : 'json'}`, modToText(m))}
                >
                  <IcDownload size={16} />
                </button>
                <button className="sk-btn flex h-9 w-9 items-center justify-center" title="Удалить" onClick={() => delMod(m)}><IcTrash size={16} /></button>
              </div>
            ))}
          </div>
        </div>

        {/* Боковая панель: примеры / детали / справка */}
        <div className="sk-card flex min-h-0 w-full shrink-0 flex-col gap-2 p-3 text-sm md:w-96">
          <div className="grid grid-cols-3 gap-1.5">
            {([['samples', 'Примеры'], ['parts', `Детали (${PART_PRESETS.length})`], ['help', 'Справка']] as const).map(([id, label]) => (
              <button key={id} onClick={() => setSide(id)} className={'sk-btn py-1 text-xs sm:text-sm ' + (side === id ? 'on' : '')}>
                {label}
              </button>
            ))}
          </div>

          <div className="scroll-y min-h-0 flex-1 pr-1">
            {side === 'samples' && (
              <div className="flex flex-col gap-2">
                <div className="text-xs opacity-75">Установите готовый мод в один клик — потом его можно открыть в редакторе и переделать под себя:</div>
                {SAMPLE_MODS.map((s, idx) => (
                  <div key={s.key} className="rounded-lg border-2 border-black bg-white p-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold leading-tight">{s.title}</div>
                        <div className="text-[11px] opacity-65">{TABS.find((t) => t.id === s.kind)?.name}</div>
                      </div>
                      <button className="sk-btn shrink-0 px-2.5 py-0.5 text-xs" onClick={() => installSample(idx)}>
                        + ДОБАВИТЬ
                      </button>
                    </div>
                    <div className="mt-1 text-xs leading-snug opacity-80">{s.desc}</div>
                  </div>
                ))}
              </div>
            )}

            {side === 'parts' && (
              <div className="flex flex-col gap-2 text-xs">
                <div className="opacity-75">
                  Вставляйте в <code>parts[]</code> танка: <code>{`{"preset":"spin_radar","parent":"turret","pos":[0,0.8,0]}`}</code>.<br />
                  Формы: <b>box, cylinder, sphere, cone, torus, plane, wedge</b>.<br />
                  Материалы: <b>body, body2, steel, metal, dark, rubber, era, wood, rust, wool, fabric, glass, glow</b>.<br />
                  Анимации: <b>spin, oscillate, piston</b> (axis, speed, amp).
                </div>
                {groupedPresets.map(([cat, items]) => (
                  <div key={cat}>
                    <div className="font-bold">{cat}</div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {items.map((p) => (
                        <span key={p.id} className="rounded border border-black bg-white px-1.5 py-0.5 text-[11px]" title={p.label}>
                          <code>{p.id}</code> — {p.label}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {side === 'help' && (
              <div className="flex flex-col gap-2 text-xs">
                <div className="font-marker text-lg leading-tight">{cur.name}</div>
                <p className="m-0 leading-snug">{cur.hint}</p>
                <p className="m-0 leading-snug opacity-75">
                  Поддерживаются файлы <b>.json</b> (параметры в корне или внутри <code>"data"</code>), <b>.js</b>, <b>.glb / .gltf</b> (хранятся в IndexedDB без лимита localStorage) и <b>.zip</b> (json + js + glb).
                </p>
                <button className="sk-btn w-full py-1 text-sm" onClick={() => download(TEMPLATES[tab].file, TEMPLATES[tab].content)}>
                  Скачать шаблон ({TEMPLATES[tab].file})
                </button>
                <pre className="m-0 max-h-52 overflow-auto rounded border-2 border-black bg-white p-2 font-mono text-[10.5px] leading-snug">
                  {typeof TEMPLATES[tab].content === 'string' ? (TEMPLATES[tab].content as string) : JSON.stringify(TEMPLATES[tab].content, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Встроенный редактор JSON / JS */}
      {editor && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/65 p-2 sm:p-4">
          <div className="sk-card pop flex h-full max-h-[94vh] w-full max-w-4xl flex-col gap-2 p-3 sm:p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-marker text-xl">{editor.id ? 'Редактор мода' : 'Новый мод'}</span>
              <input
                className="sk-input min-w-0 flex-1 font-bold"
                value={editor.name}
                placeholder="Название мода"
                onChange={(e) => setEditor({ ...editor, name: e.target.value })}
              />
              <button className="sk-btn px-4 py-1 text-base on" onClick={saveEditor}>СОХРАНИТЬ</button>
              <button className="sk-btn px-3 py-1 text-base" onClick={() => setEditor(null)}>✖</button>
            </div>
            {editor.kind === 'tank' && (
              <div className="flex items-center gap-1 overflow-x-auto pb-1 text-xs" style={{ touchAction: 'pan-x' }}>
                <span className="shrink-0 font-bold">+ Деталь:</span>
                {PART_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="shrink-0 cursor-pointer rounded border-2 border-black bg-white px-2 py-0.5 text-[11px] hover:bg-black hover:text-white"
                    onClick={() => insertPreset(p.id)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            )}
            <textarea
              spellCheck={false}
              className="min-h-0 flex-1 resize-none rounded-lg border-[2.5px] border-black bg-white p-2.5 font-mono text-xs leading-relaxed outline-none"
              style={{ userSelect: 'text', WebkitUserSelect: 'text' }}
              value={editor.text}
              onChange={(e) => setEditor({ ...editor, text: e.target.value, err: '' })}
            />
            {editor.err && <div className="rounded border-2 border-red-700 bg-red-100 px-2.5 py-1 text-xs font-bold text-red-900">{editor.err}</div>}
          </div>
        </div>
      )}
    </div>
  );
}
