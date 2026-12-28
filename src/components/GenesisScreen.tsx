import { useState, type ChangeEvent } from 'react';
import { BookOpen, Dices, Flame, Shield, Sparkles, Upload } from 'lucide-react';
import { WEAPON_FAMILY_LABELS, WEAPON_SKILLS } from '../engine/items';
import { CLASS_LIST, RACE_LIST } from '../engine/racesAndClasses';
import type { ClassId, RaceId, WeaponFamily } from '../engine/types';
import { createNewWorld } from '../engine/worldGen';
import { useGameStore } from '../store/gameStore';
import { RaceCrest } from './RaceCrest';

const SAMPLE_SEEDS = [
  'ASH-CROWN-2026',
  'DWARF-STARFALL-88',
  'KENKU-CRYPT-404',
  'LIZARD-MIRE-777',
  'HOLLOW-OATH-99',
];

export function GenesisScreen() {
  const startNewWorld = useGameStore((s) => s.startNewWorld);
  const importWorldJson = useGameStore((s) => s.importWorldJson);

  const [seed, setSeed] = useState(SAMPLE_SEEDS[0]);
  const [preHistoryYears, setPreHistoryYears] = useState<number>(200);
  const [heroName, setHeroName] = useState('');
  const [race, setRace] = useState<RaceId>('dwarf');
  const [classId, setClassId] = useState<ClassId>('vanguard');
  const [weaponFamily, setWeaponFamily] = useState<WeaponFamily>('axe');
  const [previewWorld, setPreviewWorld] = useState<ReturnType<typeof createNewWorld> | null>(null);

  const selectedRace = RACE_LIST.find((r) => r.id === race)!;
  const selectedClass = CLASS_LIST.find((c) => c.id === classId)!;

  const handleRunGenesis = () => {
    const generated = createNewWorld({
      seed,
      preHistoryYears,
      heroName,
      race,
      classId,
      weaponFamily,
    });
    setPreviewWorld(generated);
  };

  const handleEnterWorld = () => {
    startNewWorld({
      seed,
      preHistoryYears,
      heroName,
      race,
      classId,
      weaponFamily,
    });
  };

  const handleImport = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        importWorldJson(reader.result);
      }
    };
    reader.readAsText(file);
  };

  if (previewWorld) {
    return (
      <div className="h-[100dvh] w-screen overflow-y-auto bg-[#0b0a0e] px-3 sm:px-4 py-5 pb-safe flex items-start sm:items-center justify-center">
        <div className="parchment-panel max-w-4xl w-full rounded-xl p-6 md:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-amber-500/25 pb-4">
            <div>
              <div className="text-xs tracking-[0.25em] text-amber-400/80 uppercase">
                World Genesis Complete ・ 遠古預模擬 {previewWorld.preHistoryYears} 年
              </div>
              <h1 className="font-chronicle text-3xl md:text-4xl font-bold text-amber-100 mt-1">
                《{previewWorld.mythos.worldName}》已然誕生
              </h1>
              <p className="text-sm text-stone-400 mt-1">
                當前紀年：紀元 {previewWorld.year} 年（第 {previewWorld.era.number} 紀元・{previewWorld.era.name}）｜種子：
                <span className="font-numeric text-amber-300/90">{previewWorld.seed}</span>
              </p>
            </div>
            <div className="flex items-center gap-3 bg-stone-950/70 border border-amber-500/20 rounded-lg px-4 py-2.5">
              <RaceCrest race={previewWorld.hero.race} size={46} />
              <div>
                <div className="text-xs text-amber-400">第 1 世代冒險者</div>
                <div className="font-chronicle font-bold text-amber-100">{previewWorld.hero.name}</div>
                <div className="text-xs text-stone-400">
                  {selectedRace.name}・{selectedClass.name}・{WEAPON_FAMILY_LABELS[weaponFamily].name}
                </div>
              </div>
            </div>
          </div>

          {/* Creation Myth & Pantheon */}
          <div className="grid md:grid-cols-2 gap-4">
            <div className="bg-stone-950/60 border border-amber-500/20 rounded-lg p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-amber-300 font-chronicle font-bold">
                <Sparkles className="w-4 h-4" />
                創世神話與原初四神
              </div>
              <p className="text-sm leading-relaxed text-stone-300">{previewWorld.mythos.creationMyth}</p>
              <div className="grid grid-cols-2 gap-2 pt-2">
                {previewWorld.mythos.deities.map((d) => (
                  <div
                    key={d.id}
                    className="bg-stone-900/80 border border-amber-500/15 rounded px-2.5 py-2 text-xs"
                  >
                    <div className="font-bold text-amber-200">
                      {d.name} <span className="text-amber-500">[{d.domain}]</span>
                    </div>
                    <div className="text-stone-400 mt-0.5">象徵：{d.symbol}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-stone-950/60 border border-amber-500/20 rounded-lg p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-rose-300 font-chronicle font-bold">
                <Flame className="w-4 h-4" />
                {previewWorld.preHistoryYears} 年遠古大事記（真實刻於地圖）
              </div>
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1 text-xs leading-relaxed text-stone-300">
                {previewWorld.preHistoryHighlights.map((line, i) => (
                  <div
                    key={i}
                    className="border-l-2 border-amber-500/40 pl-2.5 py-0.5 bg-stone-900/40 rounded-r"
                  >
                    {line}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-amber-950/25 border border-amber-500/30 rounded-lg p-3.5 text-sm text-amber-100/90 flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-amber-400 font-bold">你的個人命願：</span>
              {previewWorld.hero.personalVow.title} —{' '}
              <span className="text-stone-300">{previewWorld.hero.personalVow.description}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              onClick={() => setPreviewWorld(null)}
              className="px-4 py-2.5 rounded-lg border border-stone-600/70 text-stone-300 hover:bg-stone-800/80 text-sm cursor-pointer"
            >
              返回調整種子與角色
            </button>
            <button
              onClick={handleEnterWorld}
              className="px-7 py-3 rounded-lg bg-gradient-to-r from-amber-600 via-amber-500 to-yellow-600 text-stone-950 font-chronicle font-bold text-base shadow-lg shadow-amber-900/40 hover:brightness-110 transition cursor-pointer"
            >
              踏入《{previewWorld.mythos.worldName}》展開第 1 世代冒險 →
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-[100dvh] w-screen overflow-y-auto bg-[#0b0a0e] px-3 sm:px-4 py-5 pb-safe">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Masthead */}
        <div className="parchment-panel rounded-xl p-5 md:p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs tracking-[0.28em] text-amber-400/85 uppercase">
              Endless Chronicle ・ 暗黑奇幻古地圖 × 活體神話冒險 RPG
            </div>
            <h1 className="font-chronicle text-3xl md:text-4xl font-black text-amber-100 mt-1">
              無盡編年史
            </h1>
            <p className="text-sm text-stone-400 mt-1 max-w-2xl">
              世界自創世神話與兩百年異質勢力戰火起步、向無限遠方延伸。生命必然凋零，你的遺骸與傳家寶會永遠刻在地圖上；你亦可隨時封筆進入「傳說模式」細讀整座世界的歷史。
            </p>
          </div>
          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-amber-500/35 bg-stone-900/80 hover:bg-stone-800 text-amber-200 text-sm cursor-pointer transition">
            <Upload className="w-4 h-4" />
            匯入既有世界存檔 (JSON)
            <input type="file" accept=".json" onChange={handleImport} className="hidden" />
          </label>
        </div>

        <div className="grid lg:grid-cols-12 gap-5">
          {/* Left: World Seed & Race Picker */}
          <div className="lg:col-span-7 parchment-panel rounded-xl p-5 space-y-4">
            <div className="grid sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs text-amber-300/90 mb-1">世界創世種子（相同種子重現相同遠古史）</label>
                <div className="flex gap-2">
                  <input
                    value={seed}
                    onChange={(e) => setSeed(e.target.value)}
                    className="flex-1 bg-stone-950/90 border border-amber-500/30 rounded-lg px-3 py-2 text-sm font-numeric text-amber-100 focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setSeed(`ERA-${Math.random().toString(36).slice(2, 7).toUpperCase()}-${Math.floor(Math.random() * 90 + 10)}`)
                    }
                    className="px-3 py-2 rounded-lg border border-amber-500/30 bg-stone-900 hover:bg-stone-800 text-amber-300 cursor-pointer"
                    title="隨機種子"
                  >
                    <Dices className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs text-amber-300/90 mb-1">遠古歷史預模擬年數</label>
                <div className="grid grid-cols-3 gap-1">
                  {[100, 200, 500].map((y) => (
                    <button
                      key={y}
                      type="button"
                      onClick={() => setPreHistoryYears(y)}
                      className={`py-2 rounded-lg text-xs font-numeric border cursor-pointer transition ${
                        preHistoryYears === y
                          ? 'bg-amber-600/30 border-amber-400 text-amber-100 font-bold'
                          : 'bg-stone-950/70 border-stone-700 text-stone-400 hover:border-amber-500/40'
                      }`}
                    >
                      {y}年
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs text-amber-300/90 mb-2">
                選擇第 1 世代冒險者種族（8 大《矮人要塞》異質種族，決定壽命、腐化抗性與視野）
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {RACE_LIST.map((r) => {
                  const active = race === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setRace(r.id)}
                      className={`text-left p-2.5 rounded-lg border transition cursor-pointer flex flex-col gap-1.5 ${
                        active
                          ? 'bg-amber-950/45 border-amber-400 shadow-md shadow-amber-950/50'
                          : 'bg-stone-950/60 border-stone-800 hover:border-amber-500/35'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <RaceCrest race={r.id} size={32} />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-amber-100 truncate">{r.name}</div>
                          <div className="text-[10px] text-stone-400">
                            {r.lifespan ? `壽命 ~${r.lifespan}歲` : '永不衰老'}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="mt-2.5 bg-stone-950/70 border border-amber-500/20 rounded-lg p-3 text-xs text-stone-300 flex items-start gap-3">
                <RaceCrest race={selectedRace.id} size={44} />
                <div className="space-y-1">
                  <div className="font-bold text-amber-200">
                    {selectedRace.name}・{selectedRace.epithet}
                  </div>
                  <p className="leading-relaxed">{selectedRace.description}</p>
                  <div className="text-[11px] text-amber-400/90 font-numeric">
                    視野半徑 {selectedRace.visionRadius} 格 ｜ 天生護甲 +{selectedRace.naturalArmor} ｜ 腐化抗性{' '}
                    {Math.round(selectedRace.corruptionResist * 100)}% ｜ 抗傷疤{' '}
                    {Math.round(Math.max(0, selectedRace.scarResist) * 100)}%
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Class, Weapon Family & Hero Name */}
          <div className="lg:col-span-5 parchment-panel rounded-xl p-5 space-y-4 flex flex-col justify-between">
            <div className="space-y-4">
              <div>
                <label className="block text-xs text-amber-300/90 mb-1">英雄姓名（留空則依種族語系自動生成）</label>
                <input
                  value={heroName}
                  onChange={(e) => setHeroName(e.target.value)}
                  placeholder="例如：索林・鐵砧（留空自動命名）"
                  className="w-full bg-stone-950/90 border border-amber-500/30 rounded-lg px-3 py-2 text-sm text-amber-100 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs text-amber-300/90 mb-1.5">
                  選擇職業（6 大核心職業，賦予被動天賦＋核心奧義）
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {CLASS_LIST.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setClassId(c.id)}
                      className={`p-2.5 rounded-lg border text-left cursor-pointer transition ${
                        classId === c.id
                          ? 'bg-amber-950/45 border-amber-400'
                          : 'bg-stone-950/60 border-stone-800 hover:border-amber-500/35'
                      }`}
                    >
                      <div className="text-xs font-bold text-amber-100">{c.name}</div>
                      <div className="text-[10px] text-amber-400/80 mt-0.5">奧義：{c.art.name}</div>
                    </button>
                  ))}
                </div>
                <div className="mt-2 bg-stone-950/65 border border-stone-800 rounded-lg p-2.5 text-xs text-stone-300">
                  <span className="text-amber-300 font-bold">被動「{selectedClass.passiveName}」：</span>
                  {selectedClass.passiveDescription}
                </div>
              </div>

              <div>
                <label className="block text-xs text-amber-300/90 mb-1.5">
                  選擇起始武器流派（武器決定戰鬥 3 招，可自由與任何種族職業混搭！）
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {(Object.keys(WEAPON_FAMILY_LABELS) as WeaponFamily[]).map((wf) => (
                    <button
                      key={wf}
                      type="button"
                      onClick={() => setWeaponFamily(wf)}
                      className={`py-2 px-1 rounded-lg border text-center text-[11px] cursor-pointer transition ${
                        weaponFamily === wf
                          ? 'bg-amber-600/30 border-amber-400 text-amber-100 font-bold'
                          : 'bg-stone-950/60 border-stone-800 text-stone-400 hover:border-amber-500/35'
                      }`}
                    >
                      {WEAPON_FAMILY_LABELS[wf].name.replace('系', '')}
                    </button>
                  ))}
                </div>
                <div className="mt-1.5 text-[11px] text-stone-400 flex flex-wrap gap-1.5">
                  {WEAPON_SKILLS[weaponFamily].map((sk) => (
                    <span
                      key={sk.id}
                      className="px-2 py-0.5 rounded bg-stone-900 border border-amber-500/20 text-amber-200/90"
                    >
                      {sk.name}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleRunGenesis}
              className="w-full py-3.5 rounded-lg bg-gradient-to-r from-amber-600 via-amber-500 to-yellow-600 text-stone-950 font-chronicle font-black text-base tracking-wide shadow-lg shadow-amber-900/40 hover:brightness-110 transition cursor-pointer flex items-center justify-center gap-2"
            >
              <BookOpen className="w-5 h-5" />
              演算創世神話與 {preHistoryYears} 年遠古歷史 →
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-6 text-xs text-stone-500 pb-2">
          <span className="inline-flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-amber-500/70" /> 100% 離線可玩（支援選配 Gemini API 動態潤飾）
          </span>
          <span>・</span>
          <span>無限 16×16 區域板塊串流</span>
          <span>・</span>
          <span>隨時可封筆進入傳說模式並匯出編年史</span>
        </div>
      </div>
    </div>
  );
}
