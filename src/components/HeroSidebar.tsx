import { useState } from 'react';
import {
  Backpack,
  Coins,
  Compass,
  Flame,
  Heart,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Tent,
  Users,
  Zap,
} from 'lucide-react';
import { CONSUMABLES, SCROLLS, TRADE_GOODS, WEAPON_FAMILY_LABELS } from '../engine/items';
import { ARCANE_SPELLS, getHeroTitleDisplay } from '../engine/magicAndEconomy';
import { CLASSES, RACES, getHeroAgeStage } from '../engine/racesAndClasses';
import type { ConsumableId, ScrollId, TradeGoodId } from '../engine/types';
import { useGameStore } from '../store/gameStore';
import { RaceCrest } from './RaceCrest';

export function HeroSidebar() {
  const world = useGameStore((s) => s.world);
  const campAndRest = useGameStore((s) => s.campAndRest);
  const retireHeroNow = useGameStore((s) => s.retireHeroNow);
  const focusCameraOn = useGameStore((s) => s.focusCameraOn);
  const equipItem = useGameStore((s) => s.equipItem);
  const useExploreConsumable = useGameStore((s) => s.useExploreConsumable);
  const useExploreScroll = useGameStore((s) => s.useExploreScroll);
  const castExploreSpell = useGameStore((s) => s.castExploreSpell);
  const setCompanionTactic = useGameStore((s) => s.setCompanionTactic);

  const [tab, setTab] = useState<'overview' | 'gear'>('overview');

  if (!world) return null;
  const hero = world.hero;
  const race = RACES[hero.race];
  const cls = CLASSES[hero.classId];
  const hpPct = Math.round((hero.hp / Math.max(1, hero.maxHp)) * 100);
  const stamPct = Math.round((hero.stamina / Math.max(1, hero.maxStamina)) * 100);
  const corrPct = Math.min(100, hero.corruption);
  const busy = Boolean(world.activeCombat || world.activeDelve || world.activeEncounter);
  const activeComps = hero.companions.filter((c) => c.alive && !c.deserted);

  return (
    <aside className="w-full lg:w-80 shrink-0 h-full parchment-panel border-y-0 border-x-0 lg:border-r flex flex-col overflow-hidden">
      {/* Hero Header */}
      <div className="p-3.5 border-b border-amber-500/20 space-y-2.5">
        <div className="flex items-start gap-3">
          <RaceCrest race={hero.race} size={50} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 font-bold">
                第 {hero.generation} 世代
              </span>
              <span className="text-[10px] font-numeric text-stone-400">Lv.{hero.level}</span>
            </div>
            <h2 className="font-chronicle font-bold text-lg text-amber-100 truncate mt-0.5">
              {hero.name}
            </h2>
            <div className="text-[11px] text-stone-400 truncate">
              {race.name}・{cls.name}・<span className="text-amber-300/90">{getHeroTitleDisplay(hero)}</span>
            </div>
          </div>
        </div>

        {/* Bars: HP / Stamina / Corruption */}
        <div className="space-y-1.5 text-[11px] font-numeric">
          <div>
            <div className="flex justify-between text-stone-300 mb-0.5">
              <span className="inline-flex items-center gap-1 text-rose-300">
                <Heart className="w-3 h-3" /> 生命
              </span>
              <span>
                {hero.hp}/{hero.maxHp}
                {(hero.bleeding ?? 0) > 0 && <span className="text-rose-400 ml-1">[流血]</span>}
                {(hero.poisoned ?? 0) > 0 && <span className="text-emerald-400 ml-1">[劇毒]</span>}
              </span>
            </div>
            <div className="h-1.5 bg-stone-900 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-rose-700 to-rose-400 transition-all"
                style={{ width: `${hpPct}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <div className="flex justify-between text-stone-300 mb-0.5">
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <Zap className="w-3 h-3" /> 耐力
                </span>
                <span>
                  {hero.stamina}/{hero.maxStamina}
                </span>
              </div>
              <div className="h-1.5 bg-stone-900 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-600 to-yellow-400"
                  style={{ width: `${stamPct}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-stone-300 mb-0.5">
                <span className="inline-flex items-center gap-1 text-purple-300">
                  <Flame className="w-3 h-3" /> 腐化
                </span>
                <span className={corrPct >= 70 ? 'text-purple-300 font-bold animate-pulse' : ''}>
                  {corrPct}/100
                </span>
              </div>
              <div className="h-1.5 bg-stone-900 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-purple-700 to-fuchsia-400"
                  style={{ width: `${corrPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Key Stats + Gold + Age */}
        <div className="grid grid-cols-4 gap-1 text-center bg-stone-950/75 rounded-lg p-1.5 border border-amber-500/15 text-[11px]">
          <div>
            <div className="text-[10px] text-stone-500">武勇</div>
            <div className="font-numeric font-bold text-amber-100">{hero.stats.might}</div>
          </div>
          <div>
            <div className="text-[10px] text-stone-500">敏銳</div>
            <div className="font-numeric font-bold text-amber-100">{hero.stats.agility}</div>
          </div>
          <div>
            <div className="text-[10px] text-stone-500">秘識</div>
            <div className="font-numeric font-bold text-amber-100">{hero.stats.arcana}</div>
          </div>
          <div>
            <div className="text-[10px] text-stone-500">魅力</div>
            <div className="font-numeric font-bold text-amber-100">{hero.stats.charm}</div>
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] text-stone-300">
          <span className="inline-flex items-center gap-1 text-amber-300 font-numeric font-bold">
            <Coins className="w-3.5 h-3.5" /> {hero.gold} 金幣
          </span>
          <span>
            {hero.age}歲・{getHeroAgeStage(hero.age, hero.lifespan)}
          </span>
        </div>

        <div className="flex items-center justify-between text-[10px] text-stone-400">
          <span>名望 {hero.reputation.renown}</span>
          <span className="text-sky-300">榮耀 {hero.reputation.honor}</span>
          <span className="text-rose-300">惡名 {hero.reputation.dread}</span>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="grid grid-cols-2 border-b border-amber-500/20 text-xs">
        <button
          type="button"
          onClick={() => setTab('overview')}
          className={`py-2 font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
            tab === 'overview'
              ? 'bg-amber-500/15 text-amber-200 border-b-2 border-amber-400'
              : 'text-stone-400 hover:text-stone-200'
          }`}
        >
          <Compass className="w-3.5 h-3.5" /> 命願・隨從・委託
        </button>
        <button
          type="button"
          onClick={() => setTab('gear')}
          className={`py-2 font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
            tab === 'gear'
              ? 'bg-amber-500/15 text-amber-200 border-b-2 border-amber-400'
              : 'text-stone-400 hover:text-stone-200'
          }`}
        >
          <Backpack className="w-3.5 h-3.5" /> 武具・道具・秘法
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
        {tab === 'overview' ? (
          <>
            {/* Personal Vow */}
            <div className="bg-amber-950/25 border border-amber-500/30 rounded-lg p-2.5 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-amber-400 uppercase">個人命願</span>
                {hero.personalVow.completed ? (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                    已達成！
                  </span>
                ) : (
                  hero.personalVow.targetHex && (
                    <button
                      type="button"
                      onClick={() => focusCameraOn(hero.personalVow.targetHex!)}
                      className="text-[10px] text-amber-300 underline cursor-pointer"
                    >
                      定位 ({hero.personalVow.targetHex.q},{hero.personalVow.targetHex.r})
                    </button>
                  )
                )}
              </div>
              <div className="font-bold text-amber-100">{hero.personalVow.title}</div>
              <p className="text-[11px] text-stone-300 leading-relaxed">{hero.personalVow.description}</p>
            </div>

            {/* Scars Warning */}
            {hero.scars.length > 0 && (
              <div className="bg-rose-950/25 border border-rose-500/30 rounded-lg p-2.5 space-y-1">
                <div className="text-[10px] font-bold text-rose-300 flex items-center gap-1">
                  <Skull className="w-3 h-3" /> 永久傷疤（{hero.scars.length}）
                </div>
                {hero.scars.map((sc) => (
                  <div key={sc.id} className="text-[11px] text-rose-200/90">
                    • <span className="font-bold">{sc.name}</span>：{sc.description}
                  </div>
                ))}
              </div>
            )}

            {/* Named Companions (max 2) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-amber-300">
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3.5 h-3.5" /> 具名隨從（{activeComps.length}/2）
                </span>
              </div>
              {activeComps.length === 0 ? (
                <div className="bg-stone-950/60 border border-stone-800 rounded-lg p-2.5 text-[11px] text-stone-400">
                  目前孤身一人。可在活體城鎮酒館或與具名居民交談招募隨從並肩作戰！
                </div>
              ) : (
                activeComps.map((c) => (
                  <div
                    key={c.id}
                    className="bg-stone-950/75 border border-amber-500/20 rounded-lg p-2 space-y-1.5"
                  >
                    <div className="flex items-center gap-2">
                      <RaceCrest race={c.race} size={30} />
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-amber-100 truncate">
                          {c.name}{' '}
                          <span className="text-[10px] font-normal text-stone-400">
                            ({RACES[c.race].name}・{c.roleLabel})
                          </span>
                        </div>
                        <div className="text-[10px] font-numeric text-stone-400 flex gap-2">
                          <span className="text-rose-300">HP {c.hp}/{c.maxHp}</span>
                          <span className={c.loyalty < 35 ? 'text-rose-400 font-bold' : 'text-amber-300'}>
                            忠誠 {c.loyalty}
                          </span>
                          <span>{c.trait}</span>
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          ['assist', '協同攻擊'],
                          ['guard', '護主擋刀'],
                          ['support', '包紮援護'],
                        ] as const
                      ).map(([tid, label]) => (
                        <button
                          key={tid}
                          type="button"
                          onClick={() => setCompanionTactic(c.id, tid)}
                          className={`py-1 rounded text-[10px] border cursor-pointer ${
                            c.tactic === tid
                              ? 'bg-amber-600/30 border-amber-400 text-amber-100 font-bold'
                              : 'bg-stone-900 border-stone-800 text-stone-400'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Active Quests & Bounties */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-amber-300">活躍委託與懸賞</div>
              {world.quests.filter((q) => !q.completed).length === 0 ? (
                <div className="text-[11px] text-stone-500">尚無進行中委託，請造訪城鎮懸賞板或與居民交談。</div>
              ) : (
                world.quests
                  .filter((q) => !q.completed)
                  .slice(0, 5)
                  .map((q) => (
                    <div
                      key={q.id}
                      className="bg-stone-950/65 border border-stone-800 rounded-lg p-2 space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-stone-200 truncate">{q.title}</span>
                        <button
                          type="button"
                          onClick={() => focusCameraOn(q.targetHex)}
                          className="text-[10px] text-amber-400 shrink-0 underline cursor-pointer"
                        >
                          ({q.targetHex.q},{q.targetHex.r})
                        </button>
                      </div>
                      <p className="text-[10px] text-stone-400 leading-snug">{q.description}</p>
                      <div className="text-[10px] text-amber-300/80 font-numeric">
                        賞金 {q.rewardGold} 金・名望 +{q.rewardRenown}
                      </div>
                    </div>
                  ))
              )}
            </div>
          </>
        ) : (
          <>
            {/* Equipped Gear */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-amber-300 flex items-center gap-1">
                <Swords className="w-3.5 h-3.5" /> 當前武具
              </div>
              <div className="bg-stone-950/75 border border-amber-500/25 rounded-lg p-2.5 space-y-1">
                <div className="flex justify-between">
                  <span className="font-bold text-amber-100">
                    【{hero.weapon.name}】
                  </span>
                  <span className="font-numeric text-amber-300">攻 +{hero.weapon.attackBonus}</span>
                </div>
                <div className="text-[10px] text-stone-400">
                  {hero.weapon.weaponFamily ? WEAPON_FAMILY_LABELS[hero.weapon.weaponFamily].name : ''}
                  {hero.weapon.isArtifact ? '・創世聖物' : hero.weapon.isHeirloom ? '・世代傳家寶' : ''}
                </div>
                {hero.weapon.specialPower && (
                  <div className="text-[10px] text-emerald-300">{hero.weapon.specialPower}</div>
                )}
                {hero.weapon.curseDescription && (
                  <div className="text-[10px] text-purple-300">{hero.weapon.curseDescription}</div>
                )}
              </div>

              <div className="bg-stone-950/65 border border-stone-800 rounded-lg p-2 flex justify-between items-center">
                <div>
                  <div className="text-stone-200 font-bold flex items-center gap-1">
                    <Shield className="w-3 h-3 text-stone-400" /> {hero.armor.name}
                  </div>
                  <div className="text-[10px] text-stone-400">
                    防 +{hero.armor.defenseBonus} ｜ 閃避 {hero.armor.evasionBonus >= 0 ? '+' : ''}
                    {hero.armor.evasionBonus}%
                  </div>
                </div>
              </div>

              {hero.talisman && (
                <div className="bg-stone-950/65 border border-sky-500/25 rounded-lg p-2">
                  <div className="text-sky-200 font-bold">護符：{hero.talisman.name}</div>
                </div>
              )}
            </div>

            {/* 7 Survival Consumables */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-amber-300">7 種探險求生與戰術道具</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(CONSUMABLES) as ConsumableId[]).map((cid) => {
                  const info = CONSUMABLES[cid];
                  const qty = hero.consumables[cid] ?? 0;
                  return (
                    <div
                      key={cid}
                      className="bg-stone-950/70 border border-stone-800 rounded p-1.5 flex items-center justify-between"
                      title={info.description}
                    >
                      <div>
                        <div className="text-[11px] text-stone-200">{info.name}</div>
                        <div className="text-[10px] font-numeric text-amber-300">× {qty}</div>
                      </div>
                      {info.exploreUsable && qty > 0 && !busy && (
                        <button
                          type="button"
                          onClick={() => useExploreConsumable(cid)}
                          className="px-1.5 py-0.5 rounded bg-amber-600/25 border border-amber-500/40 text-[10px] text-amber-200 hover:bg-amber-600/40 cursor-pointer"
                        >
                          使用
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Scrolls & Arcane Spells */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-purple-300 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" /> 秘法卷軸與已習得禁咒
              </div>
              <div className="space-y-1">
                {(Object.keys(SCROLLS) as ScrollId[]).map((sid) => {
                  const qty = hero.scrolls[sid] ?? 0;
                  if (qty <= 0) return null;
                  return (
                    <div
                      key={sid}
                      className="bg-stone-950/70 border border-purple-500/25 rounded px-2 py-1.5 flex items-center justify-between"
                    >
                      <span className="text-[11px] text-purple-200">
                        {SCROLLS[sid].name} ×{qty}
                      </span>
                      {SCROLLS[sid].exploreUsable && !busy && (
                        <button
                          type="button"
                          onClick={() => useExploreScroll(sid)}
                          className="px-2 py-0.5 rounded bg-purple-600/30 border border-purple-400/50 text-[10px] text-purple-100 cursor-pointer"
                        >
                          施展
                        </button>
                      )}
                    </div>
                  );
                })}
                {hero.knownSpells.map((spId) => {
                  const sp = ARCANE_SPELLS[spId];
                  return (
                    <div
                      key={spId}
                      className="bg-purple-950/25 border border-purple-500/25 rounded px-2 py-1.5 flex items-center justify-between"
                    >
                      <div>
                        <div className="text-[11px] text-purple-200 font-bold">{sp.name}</div>
                        <div className="text-[10px] text-stone-400">
                          耐力 {sp.staminaCost}・腐化 +{sp.corruptionCost}
                        </div>
                      </div>
                      {sp.exploreOnly && !busy && (
                        <button
                          type="button"
                          onClick={castExploreSpell}
                          className="px-2 py-0.5 rounded bg-purple-600/30 border border-purple-400/50 text-[10px] text-purple-100 cursor-pointer"
                        >
                          窺視
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Trade Goods & Boss Materials */}
            {Object.values(hero.tradeGoods).some((v) => v > 0) && (
              <div className="space-y-1">
                <div className="text-[11px] font-bold text-amber-300">貿易貨品與鍛造素材</div>
                {(Object.keys(TRADE_GOODS) as TradeGoodId[]).map((gid) => {
                  const qty = hero.tradeGoods[gid] ?? 0;
                  if (qty <= 0) return null;
                  return (
                    <div
                      key={gid}
                      className="flex justify-between text-[11px] bg-stone-950/60 px-2 py-1 rounded border border-stone-800"
                    >
                      <span className="text-stone-200">{TRADE_GOODS[gid].name}</span>
                      <span className="font-numeric text-amber-300">× {qty}</span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Bag Inventory */}
            {hero.inventory.length > 0 && (
              <div className="space-y-1">
                <div className="text-[11px] font-bold text-amber-300">備用武具行囊（{hero.inventory.length}）</div>
                {hero.inventory.map((it) => (
                  <div
                    key={it.id}
                    className="bg-stone-950/70 border border-stone-800 rounded p-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] text-amber-100 font-bold truncate">{it.name}</div>
                      <div className="text-[10px] text-stone-400">
                        攻+{it.attackBonus} 防+{it.defenseBonus}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => equipItem(it.id)}
                      className="px-2 py-1 rounded bg-amber-600/25 border border-amber-500/40 text-[10px] text-amber-200 shrink-0 cursor-pointer"
                    >
                      裝備
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Footer Quick Actions */}
      <div className="p-2.5 border-t border-amber-500/20 grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={campAndRest}
          className="py-2 px-2 rounded-lg bg-stone-900 border border-amber-500/30 text-amber-200 text-xs font-bold hover:bg-stone-800 disabled:opacity-40 flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Tent className="w-3.5 h-3.5" /> 紮營休整
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={retireHeroNow}
          className="py-2 px-2 rounded-lg bg-stone-900 border border-purple-500/35 text-purple-200 text-xs font-bold hover:bg-purple-950/40 disabled:opacity-40 cursor-pointer"
          title="讓當前英雄功成引退鑄碑，世界跳躍數十年進入下一世代"
        >
          鑄碑引退
        </button>
      </div>
    </aside>
  );
}
