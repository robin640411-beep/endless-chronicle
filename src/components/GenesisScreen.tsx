import { useState, type ChangeEvent } from 'react';
import { BookOpen, Dices, Flame, Shield, Sparkles, Upload } from 'lucide-react';
import { WEAPON_FAMILY_LABELS, WEAPON_SKILLS } from '../engine/items';
import { CLASS_LIST, RACE_LIST } from '../engine/racesAndClasses';
import type { ClassId, RaceId, WeaponFamily } from '../engine/types';
import { createNewWorld } from '../engine/worldGen';
import { useGameStore } from '../store/gameStore';
import { APP_BUILD_ID } from '../store/persistence';
import { RaceCrest } from './RaceCrest';

const SEED_PREFIXES = ['SALT', 'QUD', 'ASH', 'BRONZE', 'SPORE', 'RIFT', 'IRON', 'STAR'];

function createRandomSeed(): string {
  const prefix = SEED_PREFIXES[Math.floor(Math.random() * SEED_PREFIXES.length)];
  const token = Math.random().toString(36).slice(2, 6).toUpperCase();
  const num = Math.floor(Math.random() * 90 + 10);
  return `${prefix}-${token}-${num}`;
}

export function GenesisScreen() {
  const startNewWorld = useGameStore((s) => s.startNewWorld);
  const importWorldJson = useGameStore((s) => s.importWorldJson);
  const updateResetNotice = useGameStore((s) => s.updateResetNotice);
  const dismissUpdateResetNotice = useGameStore((s) => s.dismissUpdateResetNotice);

  const [seed, setSeed] = useState(() => createRandomSeed());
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
      <div className="h-[100dvh] w-screen overflow-y-auto bg-[#061317] px-3 sm:px-4 py-5 pb-safe flex items-start sm:items-center justify-center">
        <div className="qud-panel max-w-4xl w-full p-5 md:p-7 space-y-5 relative">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-teal-500/30 pb-4">
            <div>
              <div className="font-numeric text-xs tracking-[0.22em] text-lime-400 uppercase">
                // WORLD GENESIS COMPLETE ・ 遠古預模擬 {previewWorld.preHistoryYears} 年
              </div>
              <h1 className="font-chronicle text-2xl sm:text-4xl font-bold text-[#e2f0ec] mt-1">
                《{previewWorld.mythos.worldName}》已然誕生
              </h1>
              <p className="text-xs sm:text-sm text-teal-300/80 mt-1 font-numeric">
                紀元 {previewWorld.year} 年（第 {previewWorld.era.number} 紀元・{previewWorld.era.name}）｜SEED:{' '}
                <span className="text-[#f4a261]">{previewWorld.seed}</span>
              </p>
            </div>
            <div className="flex items-center gap-3 qud-inset px-3.5 py-2.5">
              <RaceCrest race={previewWorld.hero.race} size={50} />
              <div>
                <div className="text-[10px] font-numeric text-lime-400">[GEN-01 冒險者]</div>
                <div className="font-chronicle font-bold text-[#e2f0ec]">{previewWorld.hero.name}</div>
                <div className="text-xs text-teal-300/80">
                  {selectedRace.name}・{selectedClass.name}・{WEAPON_FAMILY_LABELS[weaponFamily].name}
                </div>
              </div>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="qud-inset p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-teal-300 font-numeric font-bold text-sm">
                <Sparkles className="w-4 h-4 text-fuchsia-400" />
                ┌ 創世神話與原初四神 ┐
              </div>
              <p className="text-xs sm:text-sm leading-relaxed text-[#d6e8e4]">{previewWorld.mythos.creationMyth}</p>
              <div className="grid grid-cols-2 gap-2 pt-2">
                {previewWorld.mythos.deities.map((d) => (
                  <div
                    key={d.id}
                    className="bg-[#091b21] border border-teal-500/30 px-2.5 py-2 text-xs"
                  >
                    <div className="font-bold text-teal-200">
                      {d.name} <span className="text-lime-400 font-numeric">[{d.domain}]</span>
                    </div>
                    <div className="text-teal-400/75 mt-0.5">象徵：{d.symbol}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="qud-inset p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-[#e87a5d] font-numeric font-bold text-sm">
                <Flame className="w-4 h-4" />
                ┌ {previewWorld.preHistoryYears} 年遠古大事記 ┐
              </div>
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1 text-xs leading-relaxed text-[#cfe3df]">
                {previewWorld.preHistoryHighlights.map((line, i) => (
                  <div
                    key={i}
                    className="border-l-2 border-[#e87a5d] pl-2.5 py-0.5 bg-[#091b21]/70"
                  >
                    {line}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-[#0d252d] border border-lime-400/45 p-3.5 text-xs sm:text-sm text-[#e2f0ec]">
            <span className="text-lime-400 font-numeric font-bold">[個人命願] </span>
            <span className="font-bold">{previewWorld.hero.personalVow.title}</span> —{' '}
            <span className="text-teal-200/85">{previewWorld.hero.personalVow.description}</span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              onClick={() => setPreviewWorld(null)}
              className="px-4 py-2.5 border border-teal-500/40 text-teal-200 hover:bg-teal-950/60 text-sm font-numeric cursor-pointer"
            >
              ← 返回調整種子與角色
            </button>
            <button
              onClick={handleEnterWorld}
              className="px-7 py-3 bg-teal-400 text-[#051115] border-2 border-lime-300 font-numeric font-black text-sm sm:text-base hover:bg-lime-300 transition cursor-pointer"
            >
              踏入《{previewWorld.mythos.worldName}》展開第 1 世代冒險 →
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-[100dvh] w-screen overflow-y-auto bg-[#061317] px-3 sm:px-4 py-5 pb-safe">
      <div className="max-w-6xl mx-auto space-y-4">
        {updateResetNotice && (
          <div className="qud-panel px-4 py-3 border-lime-400/80 bg-[#0c261d]/95 flex items-center justify-between gap-3">
            <div className="text-xs sm:text-sm font-numeric text-lime-200 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-lime-400 shrink-0" />
              <span>{updateResetNotice}</span>
            </div>
            <button
              type="button"
              onClick={dismissUpdateResetNotice}
              className="px-2.5 py-1 border border-lime-400/50 text-[11px] font-numeric text-lime-300 hover:bg-lime-400/20 cursor-pointer shrink-0"
            >
              知道了
            </button>
          </div>
        )}

        {/* Caves of Qud Chrome Terminal Masthead */}
        <div className="qud-panel p-4 sm:p-6 flex flex-wrap items-center justify-between gap-4 border-teal-400/50">
          <div>
            <div className="font-numeric text-[11px] tracking-[0.25em] text-lime-400 uppercase">
              ╔══ ENDLESS CHRONICLE // 鹽海青銅 × 生化異界活體神話 RPG ══╗
            </div>
            <h1 className="font-chronicle text-3xl md:text-4xl font-black text-[#e2f0ec] mt-1 flex flex-wrap items-center gap-2.5">
              無盡編年史
              <span className="text-xs font-numeric font-normal px-2 py-0.5 bg-[#040d11] border border-fuchsia-400/50 text-fuchsia-300">
                16×16 PIXEL ATLAS
              </span>
              <span className="text-[11px] font-numeric font-normal px-2 py-0.5 bg-[#040d11] border border-teal-400/50 text-teal-300">
                BUILD {APP_BUILD_ID}
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-teal-200/75 mt-1.5 max-w-2xl leading-relaxed">
              世界自創世神話與兩百年異質王朝戰火起步、向無限板塊延伸。生命必然凋零，你的遺骸與傳家神兵將永刻地圖；你亦可隨時封筆進入「傳說模式」細讀整座世界的歷史。
            </p>
          </div>
          <label className="inline-flex items-center gap-2 px-4 py-2 border border-teal-400/50 bg-[#040d11] hover:border-lime-400 text-teal-200 hover:text-lime-300 text-xs sm:text-sm font-numeric cursor-pointer transition">
            <Upload className="w-4 h-4" />
            匯入既有世界存檔 (.JSON)
            <input type="file" accept=".json" onChange={handleImport} className="hidden" />
          </label>
        </div>

        <div className="grid lg:grid-cols-12 gap-4">
          {/* Left: World Seed & 8 Exotic Pixel Races */}
          <div className="lg:col-span-7 qud-panel p-4 sm:p-5 space-y-4">
            <div className="grid sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-numeric text-teal-300 mb-1">
                  [WORLD SEED] 世界創世種子
                </label>
                <div className="flex gap-2">
                  <input
                    value={seed}
                    onChange={(e) => setSeed(e.target.value)}
                    className="flex-1 bg-[#040d11] border border-teal-500/40 px-3 py-2 text-sm font-numeric text-lime-300 focus:outline-none focus:border-lime-400"
                  />
                  <button
                    type="button"
                    onClick={() => setSeed(createRandomSeed())}
                    className="px-3 py-2 border border-teal-500/40 bg-[#040d11] hover:border-lime-400 text-teal-300 hover:text-lime-300 cursor-pointer"
                    title="隨機種子"
                  >
                    <Dices className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-numeric text-teal-300 mb-1">
                  [PRE-HISTORY] 預模擬
                </label>
                <div className="grid grid-cols-3 gap-1">
                  {[100, 200, 500].map((y) => (
                    <button
                      key={y}
                      type="button"
                      onClick={() => setPreHistoryYears(y)}
                      className={`py-2 text-xs font-numeric border cursor-pointer transition ${
                        preHistoryYears === y
                          ? 'bg-teal-400/20 border-lime-400 text-lime-300 font-bold'
                          : 'bg-[#040d11] border-teal-900 text-teal-400/75 hover:border-teal-400/50'
                      }`}
                    >
                      {y}年
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-numeric text-teal-300 mb-2">
                [KIN / RACE] 選擇 8 大異質種族（決定壽命、腐化抗性與像素外觀）
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {RACE_LIST.map((r) => {
                  const active = race === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setRace(r.id)}
                      className={`text-left p-2 border transition cursor-pointer flex items-center gap-2 ${
                        active
                          ? 'bg-teal-950/75 border-lime-400 shadow-md shadow-teal-950/60'
                          : 'bg-[#040d11]/90 border-teal-900/90 hover:border-teal-400/60'
                      }`}
                    >
                      <RaceCrest race={r.id} size={36} />
                      <div className="min-w-0">
                        <div className={`text-xs font-bold truncate ${active ? 'text-lime-300' : 'text-[#e2f0ec]'}`}>
                          {r.name}
                        </div>
                        <div className="text-[10px] font-numeric text-teal-400/80">
                          {r.lifespan ? `~${r.lifespan}歲` : '不朽石骸'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="mt-2.5 qud-inset p-3 text-xs text-[#d6e8e4] flex items-start gap-3">
                <RaceCrest race={selectedRace.id} size={52} />
                <div className="space-y-1">
                  <div className="font-bold text-lime-300">
                    {selectedRace.name}・<span className="text-[#e87a5d]">{selectedRace.epithet}</span>
                  </div>
                  <p className="leading-relaxed text-teal-100/85">{selectedRace.description}</p>
                  <div className="text-[11px] text-teal-300 font-numeric">
                    視野 {selectedRace.visionRadius} 格 ｜ 天生護甲 +{selectedRace.naturalArmor} ｜ 腐化抗性{' '}
                    {Math.round(selectedRace.corruptionResist * 100)}% ｜ 抗疤{' '}
                    {Math.round(Math.max(0, selectedRace.scarResist) * 100)}%
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Class, Weapon Family & Hero Name */}
          <div className="lg:col-span-5 qud-panel p-4 sm:p-5 space-y-4 flex flex-col justify-between">
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-numeric text-teal-300 mb-1">
                  [CALLING NAME] 英雄姓名（留空自動命名）
                </label>
                <input
                  value={heroName}
                  onChange={(e) => setHeroName(e.target.value)}
                  placeholder="例如：索林・鐵砧（留空自動生成）"
                  className="w-full bg-[#040d11] border border-teal-500/40 px-3 py-2 text-sm text-[#e2f0ec] focus:outline-none focus:border-lime-400"
                />
              </div>

              <div>
                <label className="block text-xs font-numeric text-teal-300 mb-1.5">
                  [VOCATION] 6 大職業（被動天賦＋核心奧義）
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {CLASS_LIST.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setClassId(c.id)}
                      className={`p-2.5 border text-left cursor-pointer transition ${
                        classId === c.id
                          ? 'bg-teal-950/75 border-lime-400'
                          : 'bg-[#040d11]/90 border-teal-900/90 hover:border-teal-400/50'
                      }`}
                    >
                      <div className={`text-xs font-bold ${classId === c.id ? 'text-lime-300' : 'text-[#e2f0ec]'}`}>
                        {c.name}
                      </div>
                      <div className="text-[10px] text-[#e87a5d] font-numeric mt-0.5">奧義：{c.art.name}</div>
                    </button>
                  ))}
                </div>
                <div className="mt-2 qud-inset p-2.5 text-xs text-teal-100/85">
                  <span className="text-lime-400 font-bold">被動「{selectedClass.passiveName}」：</span>
                  {selectedClass.passiveDescription}
                </div>
              </div>

              <div>
                <label className="block text-xs font-numeric text-teal-300 mb-1.5">
                  [ARSENAL] 5 大武器流派（武器決定戰鬥 3 招，自由混搭！）
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {(Object.keys(WEAPON_FAMILY_LABELS) as WeaponFamily[]).map((wf) => (
                    <button
                      key={wf}
                      type="button"
                      onClick={() => setWeaponFamily(wf)}
                      className={`py-2 px-1 border text-center text-[11px] cursor-pointer transition ${
                        weaponFamily === wf
                          ? 'bg-teal-400/20 border-lime-400 text-lime-300 font-bold'
                          : 'bg-[#040d11] border-teal-900 text-teal-300/70 hover:border-teal-400/50'
                      }`}
                    >
                      {WEAPON_FAMILY_LABELS[wf].name.replace('系', '')}
                    </button>
                  ))}
                </div>
                <div className="mt-1.5 text-[11px] flex flex-wrap gap-1.5">
                  {WEAPON_SKILLS[weaponFamily].map((sk) => (
                    <span
                      key={sk.id}
                      className="px-2 py-0.5 bg-[#040d11] border border-teal-500/35 text-[#f4a261] font-numeric"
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
              className="w-full py-3.5 bg-teal-400 text-[#051115] border-2 border-lime-300 font-numeric font-black text-sm sm:text-base tracking-wide hover:bg-lime-300 transition cursor-pointer flex items-center justify-center gap-2"
            >
              <BookOpen className="w-5 h-5" />
              演算創世神話與 {preHistoryYears} 年遠古歷史 →
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] font-numeric text-teal-400/70 pb-2">
          <span className="inline-flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-lime-400" /> 100% 離線可玩（支援選配 Gemini API）
          </span>
          <span>//</span>
          <span>16×16 像素圖塊無限串流</span>
          <span>//</span>
          <span>隨時封筆進入傳說模式</span>
        </div>
      </div>
    </div>
  );
}
