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
          ? 'fixed inset-0 z-50 bg-[#0b0a0e] flex flex-col p-2 sm:p-4 md:p-6 pt-safe pb-safe'
          : 'fixed inset-0 z-40 bg-black/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4'
      }
    >
      <div
        className={`parchment-panel rounded-xl flex flex-col overflow-hidden ${
          fullScreen ? 'w-full h-full max-w-6xl mx-auto' : 'w-full max-w-5xl h-[92dvh] sm:h-[86vh]'
        }`}
      >
        {/* Header */}
        <div className="p-4 md:p-5 border-b border-amber-500/25 bg-gradient-to-r from-amber-950/45 via-stone-950 to-purple-950/35 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] tracking-[0.22em] text-amber-400 uppercase font-bold">
              {fullScreen ? '封筆完卷 ・ 傳說模式（Legends Mode）' : '活體世界史冊與傳說總覽'}
            </div>
            <h2 className="font-chronicle text-2xl font-black text-amber-100 mt-0.5">
              《{world.mythos.worldName}》無盡編年史
            </h2>
            <p className="text-xs text-stone-400 mt-0.5">
              紀元 {world.year} 年（第 {world.era.number} 紀元・{world.era.name}）｜總歷史事件 {world.chronicle.length} 筆｜歷代英雄 {allHeroes.length} 位｜種子 {world.seed}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={exportChronicleMd}
              className="px-3 py-2 rounded-lg bg-amber-600/30 border border-amber-400 text-amber-100 text-xs font-bold hover:bg-amber-600/45 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> 匯出 Markdown 典藏書
            </button>
            <button
              type="button"
              onClick={exportWorldJson}
              className="px-3 py-2 rounded-lg bg-stone-900 border border-amber-500/35 text-amber-200 text-xs hover:bg-stone-800 cursor-pointer"
            >
              匯出存檔 JSON
            </button>
            {fullScreen ? (
              <>
                <button
                  type="button"
                  onClick={resumeFromLegends}
                  className="px-3.5 py-2 rounded-lg bg-emerald-700/40 border border-emerald-400 text-emerald-100 text-xs font-bold hover:bg-emerald-700/60 cursor-pointer"
                >
                  再度投身此世繼續冒險 →
                </button>
                <button
                  type="button"
                  onClick={resetToGenesis}
                  className="px-3 py-2 rounded-lg bg-stone-900 border border-rose-500/40 text-rose-200 text-xs hover:bg-rose-950/40 inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> 創世新世界
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setShowLegendsOverlay(false)}
                className="p-2 rounded-lg bg-stone-900 border border-stone-700 text-stone-300 hover:text-amber-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* 6 Tabs */}
        <div className="grid grid-cols-3 md:grid-cols-6 border-b border-amber-500/20 text-xs bg-stone-950/60">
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
                  ? 'bg-amber-500/15 text-amber-200 font-bold border-b-2 border-amber-400'
                  : 'text-stone-400 hover:text-stone-200'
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
              <div className="bg-stone-950/75 border border-amber-500/25 rounded-xl p-4 space-y-2">
                <div className="font-chronicle font-bold text-lg text-amber-200">
                  {world.mythos.cosmogonyEraName}・創世神話
                </div>
                <p className="text-sm text-stone-300 leading-relaxed">{world.mythos.creationMyth}</p>
              </div>

              <div className="grid md:grid-cols-2 gap-3">
                {world.mythos.deities.map((d) => {
                  const rival = world.mythos.deities.find((x) => x.id === d.rivalDeityId);
                  const devotion = world.hero.reputation.deityDevotion[d.id] ?? 0;
                  return (
                    <div
                      key={d.id}
                      className="bg-stone-950/75 border border-amber-500/20 rounded-xl p-4 space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-chronicle font-bold text-base text-amber-100">
                          {d.name}・{d.title}
                        </span>
                        <span className="text-xs px-2 py-0.5 rounded bg-amber-500/20 text-amber-300">
                          權柄：{d.domain}
                        </span>
                      </div>
                      <div className="text-xs text-stone-400">
                        象徵：{d.symbol} ｜ 性情：{d.temperament} {rival ? `｜ 宿敵神：${rival.name}` : ''}
                      </div>
                      <p className="text-xs text-stone-300 italic">「{d.dogma}」</p>
                      <div className="text-xs text-sky-300 pt-1">
                        神祇奇蹟【{d.miracleName}】：{d.miracleDescription}（目前寵愛：{devotion}/15）
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-2">
                <div className="font-chronicle font-bold text-base text-rose-300 flex items-center gap-1.5">
                  <Flame className="w-4 h-4" /> 遠古泰坦與程序化「遺忘巨獸」（{world.mythos.titans.length} 頭）
                </div>
                <div className="grid md:grid-cols-2 gap-3">
                  {world.mythos.titans.map((t) => {
                    const b = world.bestiary[t.id];
                    return (
                      <div
                        key={t.id}
                        className="bg-rose-950/20 border border-rose-500/30 rounded-xl p-3.5 space-y-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-chronicle font-bold text-sm text-rose-200">
                            {t.name}（{t.epithet}）
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              t.status === 'slain'
                                ? 'bg-emerald-900/60 text-emerald-200'
                                : 'bg-rose-900/60 text-rose-200'
                            }`}
                          >
                            {t.status === 'slain' ? `紀元 ${t.slainYear} 年遭斬殺` : `活躍於 (${t.hex.q},${t.hex.r})`}
                          </span>
                        </div>
                        <div className="text-stone-300">
                          軀殼：{t.material} ｜ 形態：{t.form} ｜ 絕技：{t.abilityName}
                        </div>
                        <div className="text-amber-300">
                          弱點：{b?.weaknessKnown ? t.weaknessLabel : '尚未探明（請向斥候／學者打聽或解讀古碑！）'}
                        </div>
                        <div className="text-stone-400">
                          累計殺戮：{t.killCount} {t.victims.length > 0 ? `｜ 著名死者：${t.victims.slice(-3).join('、')}` : ''}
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
                    className={`px-2.5 py-1 rounded text-xs border cursor-pointer ${
                      chronFilter === k
                        ? 'bg-amber-600/30 border-amber-400 text-amber-100 font-bold'
                        : 'bg-stone-950 border-stone-800 text-stone-400'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="space-y-2">
                {filteredChronicle.map((c) => (
                  <div
                    key={c.id}
                    className="bg-stone-950/75 border border-stone-800 rounded-lg p-3 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-numeric px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 font-bold">
                          紀元 {c.year} 年
                        </span>
                        <span className="text-stone-500">{c.eraName}</span>
                        <span className="font-bold text-amber-100 text-sm">{c.title}</span>
                      </div>
                      <p className="text-xs text-stone-300 leading-relaxed">{c.summary}</p>
                    </div>
                    {c.hex && !fullScreen && (
                      <button
                        type="button"
                        onClick={() => flyTo(c.hex!)}
                        className="shrink-0 px-2 py-1 rounded bg-stone-900 border border-amber-500/30 text-[11px] text-amber-300 hover:border-amber-400 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <MapPin className="w-3 h-3" /> ({c.hex.q},{c.hex.r})
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'factions' && (
            <div className="space-y-5">
              {/* Active World Threat Progress Clocks */}
              <div className="space-y-2">
                <div className="font-chronicle font-bold text-base text-amber-300">
                  世界危機進度鐘（Progress Clocks — 滿格將改寫地貌！）
                </div>
                <div className="grid md:grid-cols-2 gap-3">
                  {world.threats
                    .filter((t) => t.status === 'active')
                    .map((t) => (
                      <div
                        key={t.id}
                        className="bg-amber-950/20 border border-amber-500/30 rounded-xl p-3.5 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-amber-100">{t.name}</span>
                          <span className="font-numeric text-rose-300 font-bold">
                            進度鐘 {t.clock}/{t.maxClock}
                          </span>
                        </div>
                        <div className="flex gap-1">
                          {Array.from({ length: t.maxClock }).map((_, i) => (
                            <div
                              key={i}
                              className={`h-2 flex-1 rounded-sm ${
                                i < t.clock ? 'bg-rose-500' : 'bg-stone-800'
                              }`}
                            />
                          ))}
                        </div>
                        <p className="text-stone-300">{t.description}</p>
                      </div>
                    ))}
                </div>
              </div>

              {/* Active Wars */}
              <div className="space-y-2">
                <div className="font-chronicle font-bold text-base text-rose-300">
                  活體戰爭與歷史戰役（{world.wars.length} 場）
                </div>
                {world.wars.length === 0 ? (
                  <div className="text-xs text-stone-400 bg-stone-950/60 border border-stone-800 rounded-lg p-3">
                    目前各大異質勢力正處於脆弱休戰期，隨時間推進與神祇宿怨，新戰爭隨時可能爆發！
                  </div>
                ) : (
                  <div className="grid md:grid-cols-2 gap-3">
                    {world.wars
                      .slice()
                      .reverse()
                      .map((w) => (
                        <div
                          key={w.id}
                          className="bg-stone-950/75 border border-rose-500/30 rounded-xl p-3.5 text-xs space-y-1"
                        >
                          <div className="flex justify-between font-bold text-rose-200">
                            <span>{w.name}</span>
                            <span>{w.status === 'active' ? '激戰中！' : '已落幕'}</span>
                          </div>
                          <div className="text-stone-400 font-numeric">
                            開戰：紀元 {w.startedYear} 年 ｜ 戰線 ({w.frontHex.q},{w.frontHex.r}) → 目標「{w.targetSiteName}」｜ 傷亡 ~{w.casualties}
                          </div>
                          {w.outcomeSummary && <p className="text-amber-200">{w.outcomeSummary}</p>}
                        </div>
                      ))}
                  </div>
                )}
              </div>

              {/* Exotic Race Factions (Living + Extinct Lost Dynasties!) */}
              <div className="space-y-2">
                <div className="font-chronicle font-bold text-base text-amber-200">
                  異質種族勢力譜系（含已滅亡之失落王朝）
                </div>
                <div className="grid md:grid-cols-2 gap-3">
                  {world.factions.map((f) => {
                    const deity = world.mythos.deities.find((d) => d.id === f.patronDeityId);
                    return (
                      <div
                        key={f.id}
                        className={`rounded-xl p-3.5 border text-xs flex items-start gap-3 ${
                          f.isExtinct
                            ? 'bg-stone-950/40 border-stone-800 opacity-75'
                            : 'bg-stone-950/80 border-amber-500/20'
                        }`}
                      >
                        <RaceCrest race={f.primaryRace} size={42} />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-sm" style={{ color: f.color }}>
                              {f.name}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-stone-900 text-stone-300">
                              {f.isExtinct ? `滅亡於 ${f.extinctYear} 年` : `國力 ${f.power}`}
                            </span>
                          </div>
                          <div className="text-stone-400">
                            {RACES[f.primaryRace].name}・{f.ethosLabel}・信奉 {deity?.name ?? '古神'}・領袖 {f.rulerName}
                          </div>
                          <div className="text-stone-300 font-numeric">
                            對你的聲望：{f.playerReputation >= 0 ? `+${f.playerReputation}` : f.playerReputation}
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
                <div
                  key={art.id}
                  className="bg-stone-950/80 border border-amber-500/35 rounded-xl p-4 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-chronicle font-bold text-base text-amber-200">
                      【{art.name}】
                    </span>
                    <span className="font-numeric text-amber-400">
                      攻+{art.attackBonus} 防+{art.defenseBonus}
                    </span>
                  </div>
                  <div className="text-stone-400">
                    鍛造者：{art.creatorName}（紀元 {art.createdYear} 年）
                  </div>
                  {art.specialPower && <div className="text-emerald-300">異能：{art.specialPower}</div>}
                  {art.curseDescription && <div className="text-purple-300">代價：{art.curseDescription}</div>}
                  <div className="border-t border-stone-800 pt-2 space-y-1">
                    <div className="text-[10px] text-amber-400 uppercase font-bold">流轉履歷 Provenance</div>
                    {art.provenance.map((p, idx) => (
                      <div key={idx} className="text-stone-300">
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
                <div
                  key={h.id}
                  className="bg-stone-950/80 border border-amber-500/25 rounded-xl p-4 flex items-start justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5">
                    <RaceCrest race={h.race} size={52} />
                    <div className="space-y-1 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold">
                          第 {h.generation} 世代
                        </span>
                        <span className="font-chronicle font-bold text-base text-amber-100">{h.name}</span>
                        <span className="text-stone-400">
                          {RACES[h.race].name}・{CLASSES[h.classId].name}・Lv.{h.level}
                        </span>
                      </div>
                      <div className={h.status === 'active' ? 'text-emerald-300' : 'text-rose-300'}>
                        {h.status === 'active'
                          ? `現役冒險中（${h.age} 歲）`
                          : `紀元 ${h.deathYear} 年結局：${h.deathCause}（享年 ${h.age} 歲）`}
                      </div>
                      <div className="text-stone-300 font-numeric">
                        斬敵 {h.kills} ｜ 征服地下城 {h.dungeonsCleared} ｜ 名望 {h.reputation.renown} ｜ 配兵【{h.weapon.name}】
                      </div>
                      {h.scars.length > 0 && (
                        <div className="text-rose-300/85">傷疤：{h.scars.map((s) => s.name).join('、')}</div>
                      )}
                      {h.deeds.length > 0 && (
                        <div className="text-amber-200/85">事蹟：{h.deeds.join('；')}</div>
                      )}
                    </div>
                  </div>
                  {h.deathHex && !fullScreen && (
                    <button
                      type="button"
                      onClick={() => flyTo(h.deathHex!)}
                      className="shrink-0 px-2.5 py-1.5 rounded-lg bg-purple-950/50 border border-purple-400/45 text-purple-200 text-xs inline-flex items-center gap-1 cursor-pointer"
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
                .map((b) => (
                  <div
                    key={b.id}
                    className="bg-stone-950/80 border border-amber-500/20 rounded-xl p-3.5 flex items-start gap-3 text-xs"
                  >
                    <EnemyEmblem category={b.category} tier={b.tier} size={46} />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-amber-100 text-sm">{b.name}</span>
                        <span className="font-numeric text-[10px] px-1.5 py-0.5 rounded bg-stone-900 text-amber-300">
                          Tier {b.tier}
                        </span>
                      </div>
                      <p className="text-stone-300 leading-relaxed">{b.description}</p>
                      <div className="flex flex-wrap gap-2 font-numeric text-[11px] text-stone-400">
                        <span>遭遇 {b.encounters}</span>
                        <span>擊殺 {b.kills}</span>
                        <span className={b.weaknessKnown ? 'text-yellow-300 font-bold' : 'text-stone-500'}>
                          <Shield className="w-3 h-3 inline mr-0.5" />
                          弱點：{b.weaknessKnown && b.weakness ? DAMAGE_TAG_LABELS[b.weakness] : '未探明'}
                        </span>
                      </div>
                      {b.heroesSlain.length > 0 && (
                        <div className="text-rose-300 font-bold">
                          噬主紀錄：{b.heroesSlain.join('、')}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
