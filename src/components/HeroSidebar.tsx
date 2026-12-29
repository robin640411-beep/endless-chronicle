import { useState } from 'react';
import {
  Backpack,
  Coins,
  Compass,
  Flame,
  Heart,
  Landmark,
  MapPin,
  ScrollText,
  Shield,
  Skull,
  Sparkles,
  Star,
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
import './journeyPanels.css';

const gauges = {
  life: { Icon: Heart, label: '生命' },
  stamina: { Icon: Zap, label: '耐力' },
  corruption: { Icon: Flame, label: '腐化' },
};

function HeroGauge({ kind, value, max }: { kind: keyof typeof gauges; value: number; max: number }) {
  const { Icon, label } = gauges[kind];
  const current = Math.max(0, Math.min(max, value));
  const warning = kind === 'life' ? value < max * 0.35 : kind === 'corruption' && value >= 70;
  return (
    <div className={`hero-gauge ${kind}${warning ? ' warning' : ''}`}>
      <span><Icon size={14} />{label}</span>
      <div role="meter" aria-label={label} aria-valuenow={current} aria-valuemin={0} aria-valuemax={max}>
        <i style={{ width: `${(current / Math.max(1, max)) * 100}%` }} />
      </div>
      <strong>{value}<small>{kind === 'corruption' ? '%' : `/${max}`}</small></strong>
    </div>
  );
}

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
    <aside className="journey-panel hero-panel">
      <div className="hero-summary">
        <div className="hero-identity">
          <div className="journey-portrait">
            <RaceCrest race={hero.race} size={68} />
          </div>
          <div className="min-w-0">
            <div className="hero-lineage">
              <span>第 {hero.generation} 世代</span>
              <b>等級 {hero.level}</b>
            </div>
            <h2 className="font-chronicle truncate" title={hero.name}>{hero.name}</h2>
            <p>{race.name} <span className="whitespace-nowrap">{cls.name}</span></p>
          </div>
        </div>
        <div className="hero-title">
          <span>{getHeroTitleDisplay(hero)}</span>
          <span>{hero.age} 歲・{getHeroAgeStage(hero.age, hero.lifespan)}</span>
        </div>
        <div className="hero-gauges">
          <HeroGauge kind="life" value={hero.hp} max={hero.maxHp} />
          <HeroGauge kind="stamina" value={hero.stamina} max={hero.maxStamina} />
          <HeroGauge kind="corruption" value={corrPct} max={100} />
          {((hero.bleeding ?? 0) > 0 || (hero.poisoned ?? 0) > 0) && (
            <div className="flex gap-3 font-bold">
              {(hero.bleeding ?? 0) > 0 && <span className="text-rose-300">流血</span>}
              {(hero.poisoned ?? 0) > 0 && <span className="text-emerald-300">劇毒</span>}
            </div>
          )}
        </div>
        <dl className="hero-traits">
          {([['might', '武勇'], ['agility', '敏銳'], ['arcana', '秘識'], ['charm', '魅力']] as const).map(([id, label]) => (
            <div key={id}>
              <dt>{label}</dt>
              <dd>{hero.stats[id]}</dd>
            </div>
          ))}
        </dl>
        <div className="hero-reputation">
          <strong title="金幣"><Coins size={15} />{hero.gold}</strong>
          <span>名望 {hero.reputation.renown}</span>
          <span>榮耀 {hero.reputation.honor}</span>
          <span>惡名 {hero.reputation.dread}</span>
        </div>
      </div>

      <div className="journey-tabs" aria-label="英雄資訊">
        <button type="button" onClick={() => setTab('overview')} aria-pressed={tab === 'overview'}>
          <Compass size={15} /> 冒險目標
        </button>
        <button type="button" onClick={() => setTab('gear')} aria-pressed={tab === 'gear'}>
          <Backpack size={15} /> 裝備行囊
        </button>
      </div>

      <div key={tab} className="hero-pages overflow-y-auto p-3.5 space-y-4 text-xs">
        {tab === 'overview' ? (
          <>
            <section className="hero-vow">
              <div className="flex items-center justify-between gap-1">
                <h3 className="journey-heading"><Star size={15} /> 個人命願</h3>
                {hero.personalVow.completed ? (
                  <span className="text-teal-300 font-bold">已達成</span>
                ) : (
                  hero.personalVow.targetHex && (
                    <button
                      type="button"
                      onClick={() => focusCameraOn(hero.personalVow.targetHex!)}
                      className="journey-pin"
                      title="在大地圖定位命願"
                    >
                      <MapPin size={13} /> {hero.personalVow.targetHex.q}, {hero.personalVow.targetHex.r}
                    </button>
                  )
                )}
              </div>
              <h4 className="font-chronicle">{hero.personalVow.title}</h4>
              <p>{hero.personalVow.description}</p>
            </section>

            {hero.scars.length > 0 && (
              <div className="bg-rose-950/35 border border-rose-500/50 p-2.5 space-y-1">
                <div className="text-[11px] font-bold text-rose-300 flex items-center gap-1">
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
              <h3 className="journey-heading"><Users size={15} /> 隨行夥伴 <small>{activeComps.length} / 2</small></h3>
              {activeComps.length === 0 ? (
                <p className="journey-hint">在酒館招募隨從，或邀請居民同行。</p>
              ) : (
                activeComps.map((c) => (
                  <div key={c.id} className="qud-inset p-2 space-y-1.5">
                    <div className="flex items-center gap-2">
                      <RaceCrest race={c.race} size={34} />
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-[#f2ead5] truncate">
                          {c.name}{' '}
                          <span className="text-[11px] font-normal text-teal-400">
                            ({RACES[c.race].name}・{c.roleLabel})
                          </span>
                        </div>
                        <div className="text-[11px] text-teal-300/85 flex flex-wrap gap-x-2">
                          <span className="text-lime-400">生命 {c.hp}/{c.maxHp}</span>
                          <span className={c.loyalty < 35 ? 'text-rose-400 font-bold' : 'text-[#efc477]'}>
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
                          className={`py-1 text-[11px] border cursor-pointer ${
                            c.tactic === tid
                              ? 'bg-teal-400/20 border-lime-400 text-lime-300 font-bold'
                              : 'bg-[#0d1723] border-teal-900 text-teal-400/75'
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
              <h3 className="journey-heading"><ScrollText size={15} /> 委託與懸賞</h3>
              {world.quests.filter((q) => !q.completed).length === 0 ? (
                <p className="journey-hint">到城鎮查看懸賞板，或向居民打聽委託。</p>
              ) : (
                world.quests
                  .filter((q) => !q.completed)
                  .slice(0, 5)
                  .map((q) => (
                    <div key={q.id} className="journey-quest">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-[#f2ead5] truncate">{q.title}</span>
                        <button
                          type="button"
                          onClick={() => focusCameraOn(q.targetHex)}
                          className="journey-pin"
                          title={`在大地圖定位「${q.title}」`}
                        >
                          <MapPin size={13} /> {q.targetHex.q}, {q.targetHex.r}
                        </button>
                      </div>
                      <p className="journey-hint">{q.description}</p>
                      <div className="text-[11px] text-[#efc477]">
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
              <h3 className="journey-heading"><Swords size={15} /> 當前武具</h3>
              <div className="qud-inset border-teal-400/45 p-2.5 space-y-1">
                <div className="flex justify-between">
                  <span className="font-bold text-lime-300">【{hero.weapon.name}】</span>
                  <span className="text-[#efc477]">攻 +{hero.weapon.attackBonus}</span>
                </div>
                <div className="text-[11px] text-teal-400">
                  {hero.weapon.weaponFamily ? WEAPON_FAMILY_LABELS[hero.weapon.weaponFamily].name : ''}
                  {hero.weapon.isArtifact ? '・創世聖物' : hero.weapon.isHeirloom ? '・世代傳家寶' : ''}
                </div>
                {hero.weapon.specialPower && (
                  <div className="text-[11px] text-lime-300">{hero.weapon.specialPower}</div>
                )}
                {hero.weapon.curseDescription && (
                  <div className="text-[11px] text-fuchsia-300">{hero.weapon.curseDescription}</div>
                )}
              </div>

              <div className="qud-inset p-2 flex justify-between items-center">
                <div>
                  <div className="text-[#f2ead5] font-bold flex items-center gap-1">
                    <Shield className="w-3 h-3 text-teal-400" /> {hero.armor.name}
                  </div>
                  <div className="text-[11px] text-teal-300/80">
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
              <h3 className="journey-heading"><Backpack size={15} /> 隨身道具</h3>
              <div className="hero-supplies">
                {(Object.keys(CONSUMABLES) as ConsumableId[]).map((cid) => {
                  const info = CONSUMABLES[cid];
                  const qty = hero.consumables[cid] ?? 0;
                  return (
                    <div
                      key={cid}
                      className="flex items-center justify-between"
                      title={info.description}
                    >
                      <span>{info.name} <b className="text-lime-400">× {qty}</b></span>
                      {info.exploreUsable && qty > 0 && !busy && (
                        <button
                          type="button"
                          onClick={() => useExploreConsumable(cid)}
                          className="px-1.5 py-0.5 bg-teal-400/20 border border-teal-400/50 text-[11px] text-lime-200 hover:bg-teal-400/35 cursor-pointer"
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
              <div className="text-[11px] font-bold text-fuchsia-300 flex items-center gap-1">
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
                          className="px-2 py-0.5 bg-fuchsia-500/25 border border-fuchsia-400/60 text-[11px] text-fuchsia-100 cursor-pointer"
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
                        <div className="text-[11px] text-teal-300/80">
                          耐 {sp.staminaCost}・腐化 +{sp.corruptionCost}
                        </div>
                      </div>
                      {sp.exploreOnly && !busy && (
                        <button
                          type="button"
                          onClick={castExploreSpell}
                          className="px-2 py-0.5 bg-fuchsia-500/25 border border-fuchsia-400/60 text-[11px] text-fuchsia-100 cursor-pointer"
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
                <div className="text-[11px] font-bold text-[#efc477]">貿易貨品與鍛造素材</div>
                {(Object.keys(TRADE_GOODS) as TradeGoodId[]).map((gid) => {
                  const qty = hero.tradeGoods[gid] ?? 0;
                  if (qty <= 0) return null;
                  return (
                    <div key={gid} className="flex justify-between text-[11px] qud-inset px-2 py-1">
                      <span className="text-[#f2ead5]">{TRADE_GOODS[gid].name}</span>
                      <span className="text-[#efc477]">× {qty}</span>
                    </div>
                  );
                })}
              </div>
            )}

            {hero.inventory.length > 0 && (
              <div className="space-y-1">
                <div className="text-[11px] font-bold text-teal-300">備用武具行囊 ({hero.inventory.length})</div>
                {hero.inventory.map((it) => (
                  <div key={it.id} className="qud-inset p-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] text-[#f2ead5] font-bold truncate">{it.name}</div>
                      <div className="text-[11px] text-teal-400">
                        攻+{it.attackBonus} 防+{it.defenseBonus}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => equipItem(it.id)}
                      className="px-2 py-1 bg-teal-400/20 border border-teal-400/50 text-[11px] text-lime-300 shrink-0 cursor-pointer"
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

      <div className="hero-actions">
        <button type="button" disabled={busy} onClick={campAndRest}>
          <Tent size={16} /> 紮營休整
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={retireHeroNow}
          title="讓當前英雄功成引退鑄碑，世界跳躍數十年進入下一世代"
        >
          <Landmark size={15} /> 鑄碑引退
        </button>
      </div>
    </aside>
  );
}
