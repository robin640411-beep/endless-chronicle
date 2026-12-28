import { useState } from 'react';
import {
  BookMarked,
  Crown,
  Download,
  Flame,
  MapPin,
  RotateCcw,
  ScrollText,
  Shield,
  Skull,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import { DAMAGE_TAG_LABELS } from '../engine/items';
import { CLASSES, RACES } from '../engine/racesAndClasses';
import { useGameStore } from '../store/gameStore';
import { EnemyEmblem, RaceCrest } from './RaceCrest';

type LegendsTab = 'mythos' | 'chronicle' | 'factions' | 'artifacts' | 'lineage' | 'bestiary';

export function LegendsModal({ fullScreen = false }: { fullScreen?: boolean }) {
  const world = useGameStore((s) => s.world);
  const setShowLegendsOverlay = useGameStore((s) => s.setShowLegendsOverlay);
  const resumeFromLegends = useGameStore((s) => s.resumeFromLegends);
  const exportChronicleMd = useGameStore((s) => s.exportChronicleMd);
  const exportWorldJson = useGameStore((s) => s.exportWorldJson);
  const resetToGenesis = useGameStore((s) => s.resetToGenesis);
  const focusCameraOn = useGameStore((s) => s.focusCameraOn);

  const [tab, setTab] = useState<LegendsTab>('mythos');
  const [chronFilter, setChronFilter] = useState<string>('all');

  if (!world) return null;

  const allHeroes = [
    ...world.ancestors,
    ...(world.hero.status === 'active' ? [world.hero] : []),
  ].reverse();

  const filteredChronicle = world.chronicle
    .slice()
    .reverse()
    .filter((c) => chronFilter === 'all' || c.category === chronFilter);

  const flyTo = (hex: { q: number; r: number }) => {
    focusCameraOn(hex);
    if (!fullScreen) setShowLegendsOverlay(false);
  };

  return (
    <div
      className={
        fullScreen
          ? 'fixed inset-0 z-50 bg-[#061317] flex flex-col p-2 sm:p-4 md:p-6 pt-safe pb-safe'
          : 'fixed inset-0 z-40 bg-black/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4'
      }
    >
      <div
        className={`qud-panel border-teal-400/55 flex flex-col overflow-hidden ${
          fullScreen ? 'w-full h-full max-w-6xl mx-auto' : 'w-full max-w-5xl h-[92dvh] sm:h-[86vh]'
        }`}
      >
        {/* Header */}
        <div className="p-4 md:p-5 border-b border-teal-500/35 bg-[#071b22] flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-numeric text-[11px] tracking-[0.22em] text-lime-400 uppercase font-bold">
              {fullScreen ? '// 封筆完卷 ・ 傳說模式（Legends Mode）' : '// 世界史冊與怪物圖鑑'}
            </div>
            <h2 className="font-chronicle text-2xl font-black text-[#e2f0ec] mt-0.5">
              《{world.mythos.worldName}》無盡編年史
            </h2>
            <p className="text-xs font-numeric text-teal-300/80 mt-0.5">
              Y{world.year}（第 {world.era.number} 紀元・{world.era.name}）｜記事 {world.chronicle.length}｜歷代 {allHeroes.length}｜SEED {world.seed}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={exportChronicleMd}
              className="px-3 py-2 bg-teal-400 text-[#051115] border border-lime-300 text-xs font-numeric font-black hover:bg-lime-300 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> 匯出 Markdown 典藏書
            </button>
            <button
              type="button"
              onClick={exportWorldJson}
              className="px-3 py-2 bg-[#040d11] border border-teal-500/45 text-teal-200 text-xs font-numeric hover:border-lime-400 cursor-pointer"
            >
              匯出 JSON
            </button>
            {fullScreen ? (
              <>
                <button
                  type="button"
                  onClick={resumeFromLegends}
                  className="px-3.5 py-2 bg-lime-950/60 border border-lime-400 text-lime-200 text-xs font-numeric font-bold hover:bg-lime-900/60 cursor-pointer"
                >
                  再度投身此世 →
                </button>
                <button
                  type="button"
                  onClick={resetToGenesis}
                  className="px-3 py-2 bg-[#040d11] border border-rose-500/50 text-rose-300 text-xs font-numeric hover:bg-rose-950/40 inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> 新世界
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setShowLegendsOverlay(false)}
                className="p-2 bg-[#040d11] border border-teal-500/45 text-teal-200 hover:border-lime-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* 6 Tabs */}
        <div className="grid grid-cols-3 md:grid-cols-6 border-b border-teal-500/30 text-xs font-numeric bg-[#040d11]">
          {(
            [
              ['mythos', '神話與巨獸', Sparkles],
              ['chronicle', '歷史年表', ScrollText],
              ['factions', '勢力與戰爭', Swords],
              ['artifacts', '聖物流轉譜', Crown],
              ['lineage', '歷代英雄', BookMarked],
              ['bestiary', '怪物圖鑑', Skull],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`py-2.5 flex items-center justify-center gap-1.5 cursor-pointer transition ${
                tab === id
                  ? 'bg-teal-400/15 text-lime-300 font-bold border-b-2 border-lime-400'
                  : 'text-teal-400/75 hover:text-teal-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4">
          {tab === 'mythos' && (
            <div className="space-y-5">
              <div className="qud-inset border-teal-400/45 p-4 space-y-2">
                <div className="font-chronicle font-bold text-lg text-lime-300">
                  {world.mythos.cosmogonyEraName}・創世神話
                </div>
                <p className="text-sm text-[#d6e8e4] leading-relaxed">{world.mythos.creationMyth}</p>
              </div>

              <div className="grid md:grid-cols-2 gap-3">
                {world.mythos.deities.map((d) => {
                  const rival = world.mythos.deities.find((x) => x.id === d.rivalDeityId);
                  const devotion = world.hero.reputation.deityDevotion[d.id] ?? 0;
                  return (
                    <div key={d.id} className="qud-inset p-4 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-chronicle font-bold text-base text-[#e2f0ec]">
                          {d.name}・{d.title}
                        </span>
                        <span className="text-xs font-numeric px-2 py-0.5 bg-teal-400/15 border border-teal-400/40 text-lime-300">
                          {d.domain}
                        </span>
                      </div>
                      <div className="text-xs font-numeric text-teal-400">
                        象徵：{d.symbol} ｜ 性情：{d.temperament} {rival ? `｜ 宿敵：${rival.name}` : ''}
                      </div>
                      <p className="text-xs text-[#cfe3df] italic">「{d.dogma}」</p>
                      <div className="text-xs text-fuchsia-300 pt-1">
                        神祇奇蹟【{d.miracleName}】：{d.miracleDescription}（寵愛：{devotion}/15）
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-2">
                <div className="font-numeric font-bold text-base text-rose-400 flex items-center gap-1.5">
                  <Flame className="w-4 h-4" /> 遠古泰坦與程序化「遺忘巨獸」（{world.mythos.titans.length}）
                </div>
                <div className="grid md:grid-cols-2 gap-3">
                  {world.mythos.titans.map((t) => {
                    const b = world.bestiary[t.id];
                    return (
                      <div
                        key={t.id}
                        className="bg-[#1a0b12] border border-rose-500/45 p-3.5 flex items-start gap-3 text-xs"
                      >
                        <EnemyEmblem category="forgotten_beast" tier={4} size={48} materialHint={t.material} />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-chronicle font-bold text-sm text-rose-200">
                              {t.name}（{t.epithet}）
                            </span>
                            <span
                              className={`px-1.5 py-0.5 text-[10px] font-numeric font-bold ${
                                t.status === 'slain'
                                  ? 'bg-lime-900/60 text-lime-300'
                                  : 'bg-rose-900/70 text-rose-200'
                              }`}
                            >
                              {t.status === 'slain' ? `Y${t.slainYear}斬殺` : `[${t.hex.q},${t.hex.r}]`}
                            </span>
                          </div>
                          <div className="text-teal-100/85">
                            軀殼：{t.material} ｜ 形態：{t.form}
                          </div>
                          <div className="text-lime-300">
                            弱點：{b?.weaknessKnown ? t.weaknessLabel : '尚未探明（向斥候／學者打聽或解讀古碑！）'}
                          </div>
                          <div className="text-teal-400 font-numeric">
                            累計殺戮：{t.killCount} {t.victims.length > 0 ? `｜ 死者：${t.victims.slice(-2).join('、')}` : ''}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'chronicle' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {[
                  ['all', '全部歷史'],
                  ['myth', '神話'],
                  ['prehistory', '遠古立國'],
                  ['war', '勢力戰爭'],
                  ['beast', '巨獸災厄'],
                  ['hero', '英雄事蹟'],
                  ['death', '殞落與墮落'],
                  ['artifact', '聖物'],
                  ['era', '紀元演替'],
                ].map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setChronFilter(k)}
                    className={`px-2.5 py-1 text-xs font-numeric border cursor-pointer ${
                      chronFilter === k
                        ? 'bg-teal-400/20 border-lime-400 text-lime-300 font-bold'
                        : 'bg-[#040d11] border-teal-900 text-teal-400'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="space-y-2">
                {filteredChronicle.map((c) => (
                  <div key={c.id} className="qud-inset p-3 flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-numeric px-1.5 py-0.5 bg-teal-400/15 text-lime-300 font-bold">
                          Y{c.year}
                        </span>
                        <span className="text-teal-500 font-numeric">{c.eraName}</span>
                        <span className="font-bold text-[#e2f0ec] text-sm">{c.title}</span>
                      </div>
                      <p className="text-xs text-teal-100/80 leading-relaxed">{c.summary}</p>
                    </div>
                    {c.hex && !fullScreen && (
                      <button
                        type="button"
                        onClick={() => flyTo(c.hex!)}
                        className="shrink-0 px-2 py-1 bg-[#091b21] border border-teal-400/45 text-[11px] font-numeric text-lime-300 hover:border-lime-400 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <MapPin className="w-3 h-3" /> [{c.hex.q},{c.hex.r}]
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'factions' && (
            <div className="space-y-5">
              <div className="space-y-2">
                <div className="font-numeric font-bold text-base text-[#f4a261]">
                  // 世界危機進度鐘（PROGRESS CLOCKS）
                </div>
                <div className="grid md:grid-cols-2 gap-3">
                  {world.threats
                    .filter((t) => t.status === 'active')
                    .map((t) => (
                      <div key={t.id} className="bg-[#1b1111] border border-[#e87a5d]/60 p-3.5 space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[#e2f0ec]">{t.name}</span>
                          <span className="font-numeric text-rose-400 font-bold">
                            CLOCK {t.clock}/{t.maxClock}
                          </span>
                        </div>
                        <div className="flex gap-1">
                          {Array.from({ length: t.maxClock }).map((_, i) => (
                            <div
                              key={i}
                              className={`h-2 flex-1 ${i < t.clock ? 'bg-rose-500' : 'bg-[#040d11]'}`}
                            />
                          ))}
                        </div>
                        <p className="text-teal-100/80">{t.description}</p>
                      </div>
                    ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="font-numeric font-bold text-base text-rose-400">
                  // 活體戰爭與歷史戰役 ({world.wars.length})
                </div>
                {world.wars.length === 0 ? (
                  <div className="text-xs text-teal-400 qud-inset p-3">
                    目前各大異質勢力處於脆弱休戰期，隨時間推進與神祇宿怨，新戰火隨時爆發！
                  </div>
                ) : (
                  <div className="grid md:grid-cols-2 gap-3">
                    {world.wars
                      .slice()
                      .reverse()
                      .map((w) => (
                        <div key={w.id} className="qud-inset border-rose-500/45 p-3.5 text-xs space-y-1">
                          <div className="flex justify-between font-bold text-rose-300">
                            <span>{w.name}</span>
                            <span className="font-numeric">{w.status === 'active' ? '激戰中' : '已落幕'}</span>
                          </div>
                          <div className="text-teal-400 font-numeric">
                            Y{w.startedYear} ｜ 戰線 [{w.frontHex.q},{w.frontHex.r}] → {w.targetSiteName} ｜ 傷亡 ~{w.casualties}
                          </div>
                          {w.outcomeSummary && <p className="text-lime-300">{w.outcomeSummary}</p>}
                        </div>
                      ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="font-numeric font-bold text-base text-teal-300">
                  // 異質種族勢力譜系（含失落王朝）
                </div>
                <div className="grid md:grid-cols-2 gap-3">
                  {world.factions.map((f) => {
                    const deity = world.mythos.deities.find((d) => d.id === f.patronDeityId);
                    return (
                      <div
                        key={f.id}
                        className={`p-3.5 border text-xs flex items-start gap-3 ${
                          f.isExtinct ? 'bg-[#040d11]/60 border-teal-950 opacity-70' : 'qud-inset'
                        }`}
                      >
                        <RaceCrest race={f.primaryRace} size={44} />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-sm" style={{ color: f.color }}>
                              {f.name}
                            </span>
                            <span className="text-[10px] font-numeric px-1.5 py-0.5 bg-[#091b21] text-teal-200">
                              {f.isExtinct ? `滅亡 Y${f.extinctYear}` : `國力 ${f.power}`}
                            </span>
                          </div>
                          <div className="text-teal-400">
                            {RACES[f.primaryRace].name}・{f.ethosLabel}・信奉 {deity?.name ?? '古神'}・{f.rulerName}
                          </div>
                          <div className="text-[#e2f0ec] font-numeric">
                            聲望：{f.playerReputation >= 0 ? `+${f.playerReputation}` : f.playerReputation}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'artifacts' && (
            <div className="grid md:grid-cols-2 gap-3">
              {Object.values(world.artifacts).map((art) => (
                <div key={art.id} className="qud-inset border-fuchsia-400/50 p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-chronicle font-bold text-base text-fuchsia-300">【{art.name}】</span>
                    <span className="font-numeric text-[#f4a261]">
                      攻+{art.attackBonus} 防+{art.defenseBonus}
                    </span>
                  </div>
                  <div className="text-teal-400 font-numeric">
                    鍛造：{art.creatorName}（Y{art.createdYear}）
                  </div>
                  {art.specialPower && <div className="text-lime-300">異能：{art.specialPower}</div>}
                  {art.curseDescription && <div className="text-fuchsia-300">代價：{art.curseDescription}</div>}
                  <div className="border-t border-teal-900 pt-2 space-y-1">
                    <div className="text-[10px] font-numeric text-teal-400 uppercase font-bold">// PROVENANCE 流轉履歷</div>
                    {art.provenance.map((p, idx) => (
                      <div key={idx} className="text-teal-100/85">
                        • {p}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'lineage' && (
            <div className="space-y-3">
              {allHeroes.map((h) => (
                <div key={h.id} className="qud-inset p-4 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <RaceCrest race={h.race} size={54} />
                    <div className="space-y-1 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 bg-teal-400/20 text-lime-300 font-numeric font-bold">
                          GEN-{h.generation}
                        </span>
                        <span className="font-chronicle font-bold text-base text-[#e2f0ec]">{h.name}</span>
                        <span className="text-teal-400 font-numeric">
                          {RACES[h.race].name}・{CLASSES[h.classId].name}・LV.{h.level}
                        </span>
                      </div>
                      <div className={h.status === 'active' ? 'text-lime-300' : 'text-rose-300'}>
                        {h.status === 'active'
                          ? `現役冒險中（${h.age} 歲）`
                          : `Y${h.deathYear} 結局：${h.deathCause}（享年 ${h.age} 歲）`}
                      </div>
                      <div className="text-teal-200/85 font-numeric">
                        斬敵 {h.kills} ｜ 地城 {h.dungeonsCleared} ｜ 名望 {h.reputation.renown} ｜ 【{h.weapon.name}】
                      </div>
                      {h.scars.length > 0 && (
                        <div className="text-rose-300">傷疤：{h.scars.map((s) => s.name).join('、')}</div>
                      )}
                      {h.deeds.length > 0 && (
                        <div className="text-[#f4a261]">事蹟：{h.deeds.join('；')}</div>
                      )}
                    </div>
                  </div>
                  {h.deathHex && !fullScreen && (
                    <button
                      type="button"
                      onClick={() => flyTo(h.deathHex!)}
                      className="shrink-0 px-2.5 py-1.5 bg-fuchsia-950/50 border border-fuchsia-400/50 text-fuchsia-200 text-xs font-numeric inline-flex items-center gap-1 cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5" /> 定位遺跡
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {tab === 'bestiary' && (
            <div className="grid md:grid-cols-2 gap-3">
              {Object.values(world.bestiary)
                .sort((a, b) => b.tier - a.tier)
                .map((b) => {
                  const titanRef = world.mythos.titans.find((t) => t.id === b.id);
                  return (
                    <div key={b.id} className="qud-inset p-3.5 flex items-start gap-3 text-xs">
                      <EnemyEmblem
                        category={b.category}
                        tier={b.tier}
                        size={48}
                        materialHint={titanRef?.material}
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#e2f0ec] text-sm">{b.name}</span>
                          <span className="font-numeric text-[10px] px-1.5 py-0.5 bg-[#091b21] border border-teal-500/35 text-[#f4a261]">
                            Tier {b.tier}
                          </span>
                        </div>
                        <p className="text-teal-100/80 leading-relaxed">{b.description}</p>
                        <div className="flex flex-wrap gap-2 font-numeric text-[11px] text-teal-400">
                          <span>遭遇 {b.encounters}</span>
                          <span>擊殺 {b.kills}</span>
                          <span className={b.weaknessKnown ? 'text-lime-300 font-bold' : 'text-teal-600'}>
                            <Shield className="w-3 h-3 inline mr-0.5" />
                            弱點：{b.weaknessKnown && b.weakness ? DAMAGE_TAG_LABELS[b.weakness] : '未探明'}
                          </span>
                        </div>
                        {b.heroesSlain.length > 0 && (
                          <div className="text-rose-400 font-bold">噬主紀錄：{b.heroesSlain.join('、')}</div>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
