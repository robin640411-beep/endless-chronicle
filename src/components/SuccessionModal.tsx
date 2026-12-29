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
    <div className="fixed inset-0 z-50 bg-[#061317]/95 backdrop-blur-sm overflow-y-auto p-3 pt-safe pb-safe flex items-start justify-center">
      <div className="qud-panel border-teal-400/55 max-w-[540px] w-full p-4 space-y-5 my-auto">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-teal-500/35 pb-4">
          <div className="flex items-start gap-3.5">
            <RaceCrest race={succ.fallenHero.race} size={58} />
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold tracking-widest text-rose-400">
                {succ.fallenHero.status === 'retired' ? (
                  <>
                    <Crown className="w-4 h-4 text-lime-400" /> 功成鑄碑・世代交替
                  </>
                ) : (
                  <>
                    <Skull className="w-4 h-4" /> 必然之死・史詩落幕
                  </>
                )}
              </div>
              <h1 className="font-chronicle text-xl font-black text-[#e2f0ec] mt-1">
                第 {succ.fallenHero.generation} 世代「{succ.fallenHero.name}」的終章
              </h1>
              <p className="text-sm text-teal-100/85 mt-1.5 leading-relaxed">{succ.elegy}</p>
            </div>
          </div>
        </div>

        <div className="qud-inset p-3.5 space-y-2">
          <div className="flex items-center gap-2 text-[#f4a261] font-bold text-sm">
            <Clock className="w-4 h-4" />
            歲月長河推進 {succ.yearsSkipped} 年（紀元 {succ.fromYear} 年 → 紀元 {succ.toYear} 年）
          </div>
          <div className="grid grid-cols-1 gap-2 text-xs text-teal-100/85">
            {succ.worldChanges.map((ch, idx) => (
              <div key={idx} className="border-l-2 border-teal-400 pl-2.5 py-1 bg-[#091b21]/70">
                {ch}
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex flex-col gap-2">
            <div className="font-bold text-sm text-lime-300 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" />
              挑選第 {succ.fallenHero.generation + 1} 世代繼承者（重返同一座活體世界）
            </div>
            <input
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="自訂新世代姓名（留空用預設）"
              className="bg-[#040d11] border border-teal-500/45 px-3 py-2 text-xs text-[#e2f0ec] w-full"
            />
          </div>

          <div className="grid grid-cols-1 gap-3">
            {succ.candidates.map((cand) => {
              const selected = activeCandidateId === cand.id;
              return (
                <button
                  key={cand.id}
                  type="button"
                  onClick={() => setSelectedId(cand.id)}
                  className={`text-left p-4 border transition cursor-pointer flex flex-col justify-between gap-3 ${
                    selected
                      ? 'bg-teal-950/75 border-lime-400 shadow-lg shadow-teal-950/60'
                      : 'qud-inset hover:border-teal-400/60'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center gap-2.5">
                      <RaceCrest race={cand.race} size={46} />
                      <div className="min-w-0">
                        <div className="text-[10px] font-numeric font-bold text-[#f4a261]">{cand.originTitle}</div>
                        <div className="font-chronicle font-bold text-base text-[#e2f0ec] truncate">
                          {cand.name}
                        </div>
                        <div className="text-[11px] font-numeric text-teal-400">
                          {RACES[cand.race].name}・{CLASSES[cand.classId].name}
                        </div>
                      </div>
                    </div>
                    <p className="text-xs text-teal-100/80 leading-relaxed">{cand.originNote}</p>
                  </div>
                  <div className="border-t border-teal-900 pt-2 text-[11px] font-numeric text-teal-300 space-y-0.5">
                    <div>
                      武器：{WEAPON_FAMILY_LABELS[cand.weaponFamily].name} ｜ 起步金 +{cand.startingGoldBonus}
                    </div>
                    {cand.inheritedItem && (
                      <div className="text-lime-300">★ 繼承傳家寶：【{cand.inheritedItem.name}】</div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-2.5 pt-2 border-t border-teal-500/30">
          <button
            type="button"
            onClick={() => chooseHeir(activeCandidateId, customName)}
            className="w-full px-5 py-3.5 bg-teal-400 text-[#051115] border-2 border-lime-300 font-black text-base hover:bg-lime-300 cursor-pointer"
          >
            派遣第 {succ.fallenHero.generation + 1} 世代踏入紀元 {succ.toYear} 年 →
          </button>

          <button
            type="button"
            onClick={endGameIntoLegends}
            className="w-full px-4 py-3 bg-[#040d11] border border-fuchsia-400/60 text-fuchsia-300 hover:bg-fuchsia-950/45 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
            就此封筆完卷・進入「傳說模式」細讀完整世界史
          </button>
        </div>
      </div>
    </div>
  );
}
