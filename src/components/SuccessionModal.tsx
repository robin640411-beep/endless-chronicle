import { useState } from 'react';
import { BookOpen, Clock, Crown, Skull, Sparkles } from 'lucide-react';
import { WEAPON_FAMILY_LABELS } from '../engine/items';
import { CLASSES, RACES } from '../engine/racesAndClasses';
import { useGameStore } from '../store/gameStore';
import { RaceCrest } from './RaceCrest';

export function SuccessionModal() {
  const world = useGameStore((s) => s.world);
  const chooseHeir = useGameStore((s) => s.chooseHeir);
  const endGameIntoLegends = useGameStore((s) => s.endGameIntoLegends);

  const [selectedId, setSelectedId] = useState<string>('');
  const [customName, setCustomName] = useState('');

  if (!world || world.worldMode !== 'succession' || !world.succession) return null;

  const succ = world.succession;
  const activeCandidateId = selectedId || succ.candidates[0]?.id || '';

  return (
    <div className="fixed inset-0 z-50 bg-[#0b0a0e]/95 backdrop-blur-sm overflow-y-auto p-3 sm:p-6 md:p-8 pt-safe pb-safe flex items-start sm:items-center justify-center">
      <div className="parchment-panel max-w-5xl w-full rounded-xl p-4 sm:p-6 md:p-8 space-y-5 sm:space-y-6 my-auto">
        {/* Fallen / Retired Hero Epitaph */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-amber-500/25 pb-5">
          <div className="flex items-start gap-4">
            <RaceCrest race={succ.fallenHero.race} size={64} />
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-rose-300">
                {succ.fallenHero.status === 'retired' ? (
                  <>
                    <Crown className="w-4 h-4 text-amber-400" /> 功成鑄碑・世代交替
                  </>
                ) : (
                  <>
                    <Skull className="w-4 h-4" /> 必然之死・史詩落幕
                  </>
                )}
              </div>
              <h1 className="font-chronicle text-2xl md:text-3xl font-black text-amber-100 mt-1">
                第 {succ.fallenHero.generation} 世代「{succ.fallenHero.name}」的終章
              </h1>
              <p className="text-sm text-stone-300 mt-1.5 max-w-2xl leading-relaxed">{succ.elegy}</p>
            </div>
          </div>
        </div>

        {/* Time-Skip World Changes */}
        <div className="bg-stone-950/75 border border-amber-500/25 rounded-xl p-4 space-y-2">
          <div className="flex items-center gap-2 text-amber-300 font-chronicle font-bold text-sm">
            <Clock className="w-4 h-4" />
            歲月長河推進 {succ.yearsSkipped} 年（紀元 {succ.fromYear} 年 → 紀元 {succ.toYear} 年）
          </div>
          <div className="grid md:grid-cols-2 gap-2 text-xs text-stone-300">
            {succ.worldChanges.map((ch, idx) => (
              <div
                key={idx}
                className="border-l-2 border-amber-500/45 pl-2.5 py-1 bg-stone-900/50 rounded-r"
              >
                {ch}
              </div>
            ))}
          </div>
        </div>

        {/* Choose Next Generation Heir (3 options, incl. Surviving Companion!) */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-chronicle font-bold text-base text-amber-200 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-400" />
              挑選第 {succ.fallenHero.generation + 1} 世代繼承者（3 選 1，重返同一座活體世界）
            </div>
            <input
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="自訂新世代姓名（留空用預設名）"
              className="bg-stone-950 border border-amber-500/30 rounded-lg px-3 py-1.5 text-xs text-amber-100 w-64"
            />
          </div>

          <div className="grid md:grid-cols-3 gap-3">
            {succ.candidates.map((cand) => {
              const selected = activeCandidateId === cand.id;
              return (
                <button
                  key={cand.id}
                  type="button"
                  onClick={() => setSelectedId(cand.id)}
                  className={`text-left p-4 rounded-xl border transition cursor-pointer flex flex-col justify-between gap-3 ${
                    selected
                      ? 'bg-amber-950/45 border-amber-400 shadow-lg shadow-amber-950/50'
                      : 'bg-stone-950/70 border-stone-800 hover:border-amber-500/40'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center gap-2.5">
                      <RaceCrest race={cand.race} size={44} />
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold text-amber-400">{cand.originTitle}</div>
                        <div className="font-chronicle font-bold text-base text-amber-100 truncate">
                          {cand.name}
                        </div>
                        <div className="text-[11px] text-stone-400">
                          {RACES[cand.race].name}・{CLASSES[cand.classId].name}
                        </div>
                      </div>
                    </div>
                    <p className="text-xs text-stone-300 leading-relaxed">{cand.originNote}</p>
                  </div>
                  <div className="border-t border-stone-800 pt-2 text-[11px] text-amber-300/90 space-y-0.5">
                    <div>
                      武器：{WEAPON_FAMILY_LABELS[cand.weaponFamily].name} ｜ 起步金 +{cand.startingGoldBonus}
                    </div>
                    {cand.inheritedItem && (
                      <div className="text-emerald-300">★ 繼承傳家寶：【{cand.inheritedItem.name}】</div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Dual Choice: Continue Next Generation OR End Game into Legends Mode! */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-amber-500/20">
          <button
            type="button"
            onClick={endGameIntoLegends}
            className="px-5 py-3 rounded-lg bg-stone-900 border border-purple-400/50 text-purple-200 hover:bg-purple-950/45 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
            就此封筆結束本局・進入「傳說模式」細讀完整世界史
          </button>

          <button
            type="button"
            onClick={() => chooseHeir(activeCandidateId, customName)}
            className="px-7 py-3 rounded-lg bg-gradient-to-r from-amber-600 via-amber-500 to-yellow-600 text-stone-950 font-chronicle font-black text-base shadow-lg shadow-amber-900/40 hover:brightness-110 cursor-pointer"
          >
            派遣第 {succ.fallenHero.generation + 1} 世代踏入紀元 {succ.toYear} 年 →
          </button>
        </div>
      </div>
    </div>
  );
}
