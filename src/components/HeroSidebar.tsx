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
import { QudSegmentedBar } from '../art/pixelSprites';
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
  const corrPct = Math.min(100, hero.corruption);
  const busy = Boolean(world.activeCombat || world.activeDelve || world.activeEncounter);
  const activeComps = hero.companions.filter((c) => c.alive && !c.deserted);

  return (
    <aside className="w-full lg:w-80 shrink-0 h-full qud-panel border-y-0 border-x-0 lg:border-r flex flex-col overflow-hidden">
      {/* Hero Terminal Header */}
      <div className="p-3.5 border-b border-teal-500/30 space-y-2.5 bg-[#07181e]">
        <div className="flex items-start gap-3">
          <RaceCrest race={hero.race} size={54} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 font-numeric">
              <span className="text-[10px] px-1.5 py-0.5 bg-teal-400/15 border border-teal-400/50 text-lime-300 font-bold">
                GEN-{hero.generation}
              </span>
              <span className="text-[10px] text-[#f4a261] font-bold">LV.{hero.level}</span>
            </div>
            <h2 className="font-chronicle font-bold text-lg text-[#e2f0ec] truncate mt-0.5">
              {hero.name}
            </h2>
            <div className="text-[11px] text-teal-300/85 truncate">
              {race.name}・{cls.name}・<span className="text-[#e87a5d]">{getHeroTitleDisplay(hero)}</span>
            </div>
          </div>
        </div>

        {/* Caves of Qud Segmented Block Meters! */}
        <div className="space-y-2 text-[11px] font-numeric">
          <div className="space-y-0.5">
            <div className="flex justify-between">
              <span className="inline-flex items-center gap-1 text-lime-400 font-bold">
                <Heart className="w-3 h-3" /> HP
              </span>
              <span className="text-[#e2f0ec]">
                {hero.hp}/{hero.maxHp}
                {(hero.bleeding ?? 0) > 0 && <span className="text-rose-400 ml-1">[流血]</span>}
                {(hero.poisoned ?? 0) > 0 && <span className="text-lime-400 ml-1">[劇毒]</span>}
              </span>
            </div>
            <QudSegmentedBar
              value={hero.hp}
              max={hero.maxHp}
              segments={14}
              fillClass={hero.hp < hero.maxHp * 0.35 ? 'bg-rose-500' : 'bg-lime-400'}
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-0.5">
              <div className="flex justify-between">
                <span className="inline-flex items-center gap-1 text-teal-300">
                  <Zap className="w-3 h-3" /> 耐力
                </span>
                <span className="text-[#e2f0ec]">
                  {hero.stamina}/{hero.maxStamina}
                </span>
              </div>
              <QudSegmentedBar value={hero.stamina} max={hero.maxStamina} segments={8} fillClass="bg-teal-400" />
            </div>

            <div className="space-y-0.5">
              <div className="flex justify-between">
                <span className="inline-flex items-center gap-1 text-fuchsia-400">
                  <Flame className="w-3 h-3" /> 腐化
                </span>
                <span className={corrPct >= 70 ? 'text-fuchsia-300 font-bold animate-pulse' : 'text-[#e2f0ec]'}>
                  {corrPct}%
                </span>
              </div>
              <QudSegmentedBar value={corrPct} max={100} segments={8} fillClass="bg-fuchsia-400" />
            </div>
          </div>
        </div>

        {/* Stat Matrix */}
        <div className="grid grid-cols-4 gap-1 text-center qud-inset p-1.5 text-[11px]">
          <div>
            <div className="text-[10px] text-teal-400/75">武勇</div>
            <div className="font-numeric font-bold text-[#e2f0ec]">{hero.stats.might}</div>
          </div>
          <div>
            <div className="text-[10px] text-teal-400/75">敏銳</div>
            <div className="font-numeric font-bold text-[#e2f0ec]">{hero.stats.agility}</div>
          </div>
          <div>
            <div className="text-[10px] text-teal-400/75">秘識</div>
            <div className="font-numeric font-bold text-[#e2f0ec]">{hero.stats.arcana}</div>
          </div>
          <div>
            <div className="text-[10px] text-teal-400/75">魅力</div>
            <div className="font-numeric font-bold text-[#e2f0ec]">{hero.stats.charm}</div>
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] font-numeric">
          <span className="inline-flex items-center gap-1 text-[#f4a261] font-bold">
            <Coins className="w-3.5 h-3.5" /> {hero.gold} 金
          </span>
          <span className="text-teal-200/85">
            {hero.age}歲・{getHeroAgeStage(hero.age, hero.lifespan)}
          </span>
        </div>

        <div className="flex items-center justify-between text-[10px] font-numeric text-teal-400/85">
          <span>名望 {hero.reputation.renown}</span>
          <span className="text-teal-300">榮耀 {hero.reputation.honor}</span>
          <span className="text-[#e87a5d]">惡名 {hero.reputation.dread}</span>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="grid grid-cols-2 border-b border-teal-500/30 text-xs bg-[#040d11]">
        <button
          type="button"
          onClick={() => setTab('overview')}
          className={`py-2.5 font-numeric font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
            tab === 'overview'
              ? 'bg-teal-400/15 text-lime-300 border-b-2 border-lime-400'
              : 'text-teal-400/70 hover:text-teal-200'
          }`}
        >
          <Compass className="w-3.5 h-3.5" /> 命願・隨從・委託
        </button>
        <button
          type="button"
          onClick={() => setTab('gear')}
          className={`py-2.5 font-numeric font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
            tab === 'gear'
              ? 'bg-teal-400/15 text-lime-300 border-b-2 border-lime-400'
              : 'text-teal-400/70 hover:text-teal-200'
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
            <div className="bg-[#0c242b] border border-lime-400/40 p-2.5 space-y-1">
              <div className="flex items-center justify-between font-numeric">
                <span className="text-[10px] font-bold text-lime-400 uppercase">[個人命願]</span>
                {hero.personalVow.completed ? (
                  <span className="text-[10px] px-1.5 py-0.5 bg-lime-400/20 text-lime-300 font-bold">
                    已達成
                  </span>
                ) : (
                  hero.personalVow.targetHex && (
                    <button
                      type="button"
                      onClick={() => focusCameraOn(hero.personalVow.targetHex!)}
                      className="text-[10px] text-teal-300 underline cursor-pointer"
                    >
                      定位 [{hero.personalVow.targetHex.q},{hero.personalVow.targetHex.r}]
                    </button>
                  )
                )}
              </div>
              <div className="font-bold text-[#e2f0ec]">{hero.personalVow.title}</div>
              <p className="text-[11px] text-teal-100/80 leading-relaxed">{hero.personalVow.description}</p>
            </div>

            {hero.scars.length > 0 && (
              <div className="bg-rose-950/35 border border-rose-500/50 p-2.5 space-y-1">
                <div className="text-[10px] font-numeric font-bold text-rose-300 flex items-center gap-1">
                  <Skull className="w-3 h-3" /> [永久傷疤 ×{hero.scars.length}]
                </div>
                {hero.scars.map((sc) => (
                  <div key={sc.id} className="text-[11px] text-rose-200">
                    • <span className="font-bold">{sc.name}</span>：{sc.description}
                  </div>
                ))}
              </div>
            )}

            {/* Named Companions */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-numeric font-bold text-teal-300">
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-lime-400" /> 具名隨從 ({activeComps.length}/2)
                </span>
              </div>
              {activeComps.length === 0 ? (
                <div className="qud-inset p-2.5 text-[11px] text-teal-300/70">
                  目前孤身一人。可在活體聚落酒館或與具名居民交談招募隨從並肩作戰！
                </div>
              ) : (
                activeComps.map((c) => (
                  <div key={c.id} className="qud-inset p-2 space-y-1.5">
                    <div className="flex items-center gap-2">
                      <RaceCrest race={c.race} size={34} />
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-[#e2f0ec] truncate">
                          {c.name}{' '}
                          <span className="text-[10px] font-normal text-teal-400">
                            ({RACES[c.race].name}・{c.roleLabel})
                          </span>
                        </div>
                        <div className="text-[10px] font-numeric text-teal-300/85 flex gap-2">
                          <span className="text-lime-400">HP {c.hp}/{c.maxHp}</span>
                          <span className={c.loyalty < 35 ? 'text-rose-400 font-bold' : 'text-[#f4a261]'}>
                            忠誠 {c.loyalty}
                          </span>
                          <span>{c.trait}</span>
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          ['assist', '協攻'],
                          ['guard', '護主'],
                          ['support', '援護'],
                        ] as const
                      ).map(([tid, label]) => (
                        <button
                          key={tid}
                          type="button"
                          onClick={() => setCompanionTactic(c.id, tid)}
                          className={`py-1 text-[10px] font-numeric border cursor-pointer ${
                            c.tactic === tid
                              ? 'bg-teal-400/20 border-lime-400 text-lime-300 font-bold'
                              : 'bg-[#061317] border-teal-900 text-teal-400/75'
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

            {/* Active Quests */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-numeric font-bold text-teal-300">活躍委託與懸賞</div>
              {world.quests.filter((q) => !q.completed).length === 0 ? (
                <div className="text-[11px] text-teal-500">尚無進行中委託，請造訪城鎮懸賞板或居民交談。</div>
              ) : (
                world.quests
                  .filter((q) => !q.completed)
                  .slice(0, 5)
                  .map((q) => (
                    <div key={q.id} className="qud-inset p-2 space-y-0.5">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-[#e2f0ec] truncate">{q.title}</span>
                        <button
                          type="button"
                          onClick={() => focusCameraOn(q.targetHex)}
                          className="text-[10px] font-numeric text-lime-400 shrink-0 underline cursor-pointer"
                        >
                          [{q.targetHex.q},{q.targetHex.r}]
                        </button>
                      </div>
                      <p className="text-[10px] text-teal-200/75 leading-snug">{q.description}</p>
                      <div className="text-[10px] text-[#f4a261] font-numeric">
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
              <div className="text-[11px] font-numeric font-bold text-teal-300 flex items-center gap-1">
                <Swords className="w-3.5 h-3.5 text-[#e87a5d]" /> 當前武具
              </div>
              <div className="qud-inset border-teal-400/45 p-2.5 space-y-1">
                <div className="flex justify-between">
                  <span className="font-bold text-lime-300">【{hero.weapon.name}】</span>
                  <span className="font-numeric text-[#f4a261]">攻 +{hero.weapon.attackBonus}</span>
                </div>
                <div className="text-[10px] text-teal-400">
                  {hero.weapon.weaponFamily ? WEAPON_FAMILY_LABELS[hero.weapon.weaponFamily].name : ''}
                  {hero.weapon.isArtifact ? '・創世聖物' : hero.weapon.isHeirloom ? '・世代傳家寶' : ''}
                </div>
                {hero.weapon.specialPower && (
                  <div className="text-[10px] text-lime-300">{hero.weapon.specialPower}</div>
                )}
                {hero.weapon.curseDescription && (
                  <div className="text-[10px] text-fuchsia-300">{hero.weapon.curseDescription}</div>
                )}
              </div>

              <div className="qud-inset p-2 flex justify-between items-center">
                <div>
                  <div className="text-[#e2f0ec] font-bold flex items-center gap-1">
                    <Shield className="w-3 h-3 text-teal-400" /> {hero.armor.name}
                  </div>
                  <div className="text-[10px] font-numeric text-teal-300/80">
                    防 +{hero.armor.defenseBonus} ｜ 閃避 {hero.armor.evasionBonus >= 0 ? '+' : ''}
                    {hero.armor.evasionBonus}%
                  </div>
                </div>
              </div>

              {hero.talisman && (
                <div className="qud-inset border-fuchsia-400/40 p-2">
                  <div className="text-fuchsia-300 font-bold">護符：{hero.talisman.name}</div>
                </div>
              )}
            </div>

            {/* 7 Survival Consumables */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-numeric font-bold text-teal-300">7 種探險求生與戰術道具</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(CONSUMABLES) as ConsumableId[]).map((cid) => {
                  const info = CONSUMABLES[cid];
                  const qty = hero.consumables[cid] ?? 0;
                  return (
                    <div
                      key={cid}
                      className="qud-inset p-1.5 flex items-center justify-between"
                      title={info.description}
                    >
                      <div>
                        <div className="text-[11px] text-[#e2f0ec]">{info.name}</div>
                        <div className="text-[10px] font-numeric text-lime-400">× {qty}</div>
                      </div>
                      {info.exploreUsable && qty > 0 && !busy && (
                        <button
                          type="button"
                          onClick={() => useExploreConsumable(cid)}
                          className="px-1.5 py-0.5 bg-teal-400/20 border border-teal-400/50 text-[10px] text-lime-200 hover:bg-teal-400/35 cursor-pointer"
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
              <div className="text-[11px] font-numeric font-bold text-fuchsia-300 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" /> 秘法卷軸與已習得禁咒
              </div>
              <div className="space-y-1">
                {(Object.keys(SCROLLS) as ScrollId[]).map((sid) => {
                  const qty = hero.scrolls[sid] ?? 0;
                  if (qty <= 0) return null;
                  return (
                    <div
                      key={sid}
                      className="qud-inset border-fuchsia-400/35 px-2 py-1.5 flex items-center justify-between"
                    >
                      <span className="text-[11px] text-fuchsia-200">
                        {SCROLLS[sid].name} ×{qty}
                      </span>
                      {SCROLLS[sid].exploreUsable && !busy && (
                        <button
                          type="button"
                          onClick={() => useExploreScroll(sid)}
                          className="px-2 py-0.5 bg-fuchsia-500/25 border border-fuchsia-400/60 text-[10px] text-fuchsia-100 cursor-pointer"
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
                      className="bg-fuchsia-950/30 border border-fuchsia-400/40 px-2 py-1.5 flex items-center justify-between"
                    >
                      <div>
                        <div className="text-[11px] text-fuchsia-200 font-bold">{sp.name}</div>
                        <div className="text-[10px] font-numeric text-teal-300/80">
                          耐 {sp.staminaCost}・腐化 +{sp.corruptionCost}
                        </div>
                      </div>
                      {sp.exploreOnly && !busy && (
                        <button
                          type="button"
                          onClick={castExploreSpell}
                          className="px-2 py-0.5 bg-fuchsia-500/25 border border-fuchsia-400/60 text-[10px] text-fuchsia-100 cursor-pointer"
                        >
                          窺視
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {Object.values(hero.tradeGoods).some((v) => v > 0) && (
              <div className="space-y-1">
                <div className="text-[11px] font-numeric font-bold text-[#f4a261]">貿易貨品與鍛造素材</div>
                {(Object.keys(TRADE_GOODS) as TradeGoodId[]).map((gid) => {
                  const qty = hero.tradeGoods[gid] ?? 0;
                  if (qty <= 0) return null;
                  return (
                    <div key={gid} className="flex justify-between text-[11px] qud-inset px-2 py-1">
                      <span className="text-[#e2f0ec]">{TRADE_GOODS[gid].name}</span>
                      <span className="font-numeric text-[#f4a261]">× {qty}</span>
                    </div>
                  );
                })}
              </div>
            )}

            {hero.inventory.length > 0 && (
              <div className="space-y-1">
                <div className="text-[11px] font-numeric font-bold text-teal-300">備用武具行囊 ({hero.inventory.length})</div>
                {hero.inventory.map((it) => (
                  <div key={it.id} className="qud-inset p-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] text-[#e2f0ec] font-bold truncate">{it.name}</div>
                      <div className="text-[10px] font-numeric text-teal-400">
                        攻+{it.attackBonus} 防+{it.defenseBonus}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => equipItem(it.id)}
                      className="px-2 py-1 bg-teal-400/20 border border-teal-400/50 text-[10px] text-lime-300 shrink-0 cursor-pointer"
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
      <div className="p-2.5 border-t border-teal-500/30 grid grid-cols-2 gap-2 bg-[#040d11]">
        <button
          type="button"
          disabled={busy}
          onClick={campAndRest}
          className="py-2 px-2 bg-[#091b21] border border-teal-400/45 text-lime-300 text-xs font-numeric font-bold hover:border-lime-400 disabled:opacity-40 flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Tent className="w-3.5 h-3.5" /> 紮營休整
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={retireHeroNow}
          className="py-2 px-2 bg-[#091b21] border border-fuchsia-400/45 text-fuchsia-300 text-xs font-numeric font-bold hover:border-fuchsia-300 disabled:opacity-40 cursor-pointer"
          title="讓當前英雄功成引退鑄碑，世界跳躍數十年進入下一世代"
        >
          鑄碑引退
        </button>
      </div>
    </aside>
  );
}
