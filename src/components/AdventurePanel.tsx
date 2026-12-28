import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownCircle,
  BookOpen,
  Coins,
  DoorOpen,
  Flame,
  Hammer,
  MessageSquare,
  ScrollText,
  Shield,
  Sparkles,
  Store,
  Swords,
  Users,
} from 'lucide-react';
import { QudSegmentedBar } from '../art/pixelSprites';
import {
  CONSUMABLES,
  DAMAGE_TAG_LABELS,
  SCROLLS,
  TRADE_GOODS,
  WEAPON_SKILLS,
} from '../engine/items';
import {
  ARCANE_SPELLS,
  getConsumableBuyPrice,
  getConsumableSellPrice,
  getMarketContext,
  getScrollBuyPrice,
  getTradeGoodPrices,
} from '../engine/magicAndEconomy';
import { getSiteNpcs } from '../engine/npcs';
import { CLASSES, RACES } from '../engine/racesAndClasses';
import { SITE_TYPE_LABELS } from '../engine/regions';
import type { ConsumableId, ScrollId, TradeGoodId } from '../engine/types';
import { getHexTile } from '../engine/worldGen';
import { generateTownBounties, useGameStore } from '../store/gameStore';
import { EnemyEmblem, RaceCrest } from './RaceCrest';

export function AdventurePanel() {
  const world = useGameStore((s) => s.world);
  const interactCurrentSite = useGameStore((s) => s.interactCurrentSite);
  const openNpcChat = useGameStore((s) => s.openNpcChat);
  const closeNpcChat = useGameStore((s) => s.closeNpcChat);
  const runNpcAction = useGameStore((s) => s.runNpcAction);
  const buyConsumable = useGameStore((s) => s.buyConsumable);
  const sellConsumable = useGameStore((s) => s.sellConsumable);
  const buyScroll = useGameStore((s) => s.buyScroll);
  const buyTradeGood = useGameStore((s) => s.buyTradeGood);
  const sellTradeGood = useGameStore((s) => s.sellTradeGood);
  const sellInventoryItem = useGameStore((s) => s.sellInventoryItem);
  const restAtTownInn = useGameStore((s) => s.restAtTownInn);
  const recruitTavernCompanion = useGameStore((s) => s.recruitTavernCompanion);
  const acceptTownBounty = useGameStore((s) => s.acceptTownBounty);
  const forgeHeirloomAtCitadel = useGameStore((s) => s.forgeHeirloomAtCitadel);
  const buyScoutIntel = useGameStore((s) => s.buyScoutIntel);
  const delveAction = useGameStore((s) => s.delveAction);
  const delveDescend = useGameStore((s) => s.delveDescend);
  const delveExtract = useGameStore((s) => s.delveExtract);
  const combatAction = useGameStore((s) => s.combatAction);
  const encounterChoose = useGameStore((s) => s.encounterChoose);

  const requestedTownTab = useGameStore((s) => s.requestedTownTab);
  const townTabNonce = useGameStore((s) => s.townTabNonce);

  const [townTab, setTownTab] = useState<'npcs' | 'market' | 'bounties' | 'services'>('npcs');
  const [heirloomName, setHeirloomName] = useState('');

  useEffect(() => {
    if (requestedTownTab) {
      setTownTab(requestedTownTab);
    }
  }, [requestedTownTab, townTabNonce]);

  if (!world) return null;

  const hero = world.hero;
  const tile = getHexTile(world, hero.hex.q, hero.hex.r);

  // ================= MODE 1: LETHAL TELEGRAPHED-INTENT COMBAT =================
  if (world.activeCombat) {
    const combat = world.activeCombat;
    const enemy = combat.enemy;
    const family = hero.weapon.weaponFamily ?? 'sword';
    const skills = WEAPON_SKILLS[family];
    const cls = CLASSES[hero.classId];
    const bestiaryEntry = world.bestiary[enemy.bestiaryId];
    const titanRef = enemy.beastId ? world.mythos.titans.find((t) => t.id === enemy.beastId) : undefined;
    const combatSpells = hero.knownSpells.filter((id) => ARCANE_SPELLS[id].combatOnly);
    const availableMiracles = world.mythos.deities.filter(
      (d) => (hero.reputation.deityDevotion[d.id] ?? 0) >= 15,
    );

    return (
      <section className="w-full lg:w-[420px] shrink-0 h-full qud-panel border-y-0 border-x-0 lg:border-l flex flex-col overflow-hidden">
        <div className="p-3.5 bg-[#1b0b12] border-b border-rose-500/45">
          <div className="flex items-center justify-between text-[11px] font-numeric text-rose-400 font-bold mb-2">
            <span className="inline-flex items-center gap-1.5">
              <Swords className="w-4 h-4" /> [COMBAT // TURN {combat.turn}]
            </span>
            <span>TIER {enemy.tier}</span>
          </div>

          <div className="flex items-start gap-3">
            <EnemyEmblem
              category={enemy.category}
              tier={enemy.tier}
              size={60}
              materialHint={titanRef?.material}
            />
            <div className="min-w-0 flex-1">
              <div className="font-chronicle font-bold text-lg text-[#e2f0ec] leading-tight">
                {enemy.name}
              </div>
              {enemy.title && <div className="text-[11px] text-[#e87a5d]">{enemy.title}</div>}
              <div className="mt-1.5 space-y-1">
                <div className="flex justify-between text-[11px] font-numeric text-teal-200">
                  <span>HP {enemy.hp}/{enemy.maxHp}</span>
                  <span>護甲 {enemy.armor}</span>
                </div>
                <QudSegmentedBar value={enemy.hp} max={enemy.maxHp} segments={14} fillClass="bg-rose-500" emptyClass="bg-rose-950/80" />
              </div>
              <div className="flex flex-wrap gap-1.5 mt-1.5 text-[10px] font-numeric">
                {enemy.bleeding > 0 && <span className="px-1.5 py-0.5 bg-rose-900/70 text-rose-200">流血 {enemy.bleeding}</span>}
                {enemy.poisoned > 0 && <span className="px-1.5 py-0.5 bg-lime-900/70 text-lime-200">劇毒 {enemy.poisoned}</span>}
                {enemy.burning > 0 && <span className="px-1.5 py-0.5 bg-orange-900/70 text-orange-200">灼燒 {enemy.burning}</span>}
                {enemy.vulnerableTurns > 0 && <span className="px-1.5 py-0.5 bg-teal-900/70 text-teal-200">易傷 {enemy.vulnerableTurns}</span>}
                {bestiaryEntry?.weaknessKnown && enemy.weakness ? (
                  <span className="px-1.5 py-0.5 bg-lime-400/20 border border-lime-400 text-lime-300 font-bold">
                    弱點：{DAMAGE_TAG_LABELS[enemy.weakness]} 1.75×
                  </span>
                ) : (
                  <span className="px-1.5 py-0.5 bg-[#040d11] border border-teal-800 text-teal-400">弱點未探明</span>
                )}
              </div>
            </div>
          </div>

          {/* Telegraphed Intent Terminal */}
          <div className="mt-3 bg-[#0c060a] border border-rose-500/60 p-2.5 text-xs">
            <div className="flex items-center justify-between text-rose-300 font-numeric font-bold">
              <span className="inline-flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-400" /> 下回合意圖：【{enemy.intent.label}】
              </span>
              <span className="text-[#f4a261]">DMG ~{enemy.intent.damage}</span>
            </div>
            <p className="text-[11px] text-rose-200/85 mt-0.5">{enemy.intent.description}</p>
          </div>
        </div>

        {/* Combat Actions */}
        <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
          <div className="space-y-1.5">
            <div className="text-[11px] font-numeric font-bold text-teal-300">
              主手武器招式【{hero.weapon.name}】（耐力 {hero.stamina}/{hero.maxStamina}）
            </div>
            <div className="space-y-1.5">
              {skills.map((sk) => {
                const disabled = hero.stamina < sk.staminaCost;
                return (
                  <button
                    key={sk.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => combatAction({ type: 'weapon_skill', skillId: sk.id })}
                    className="w-full text-left p-2.5 qud-card hover:border-lime-400 disabled:opacity-40 cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#e2f0ec]">{sk.name}</span>
                      <span className="text-[10px] font-numeric text-lime-300">
                        {sk.staminaCost === 0 ? '耐力 +1' : `耗耐 ${sk.staminaCost}`}
                        {sk.corruptionCost ? `・腐化 +${sk.corruptionCost}` : ''}
                      </span>
                    </div>
                    <div className="text-[10px] text-teal-300/75 mt-0.5">{sk.description}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              disabled={combat.classArtCooldown > 0 || hero.stamina < cls.art.staminaCost}
              onClick={() => combatAction({ type: 'class_art' })}
              className="p-2 bg-[#1a1510] border border-[#e87a5d] hover:border-lime-300 disabled:opacity-40 text-left cursor-pointer"
              title={cls.art.description}
            >
              <div className="text-[10px] font-numeric text-[#e87a5d]">職業奧義</div>
              <div className="font-bold text-[#e2f0ec] truncate">{cls.art.name}</div>
              <div className="text-[10px] font-numeric text-teal-300">
                {combat.classArtCooldown > 0 ? `CD ${combat.classArtCooldown}` : `耐 ${cls.art.staminaCost}`}
              </div>
            </button>

            <button
              type="button"
              onClick={() => combatAction({ type: 'guard' })}
              className="p-2 qud-inset border-teal-400/50 hover:border-lime-400 text-left cursor-pointer"
            >
              <div className="text-[10px] text-teal-300 inline-flex items-center gap-0.5 font-numeric">
                <Shield className="w-3 h-3" /> 守勢
              </div>
              <div className="font-bold text-[#e2f0ec]">防禦架勢</div>
              <div className="text-[10px] text-teal-400">減傷55%+回耐</div>
            </button>

            <button
              type="button"
              onClick={() => combatAction({ type: 'flee' })}
              className="p-2 qud-inset border-teal-800 hover:border-[#e87a5d] text-left cursor-pointer"
            >
              <div className="text-[10px] font-numeric text-teal-400">2d6 敏銳</div>
              <div className="font-bold text-[#e2f0ec]">嘗試撤退</div>
              <div className="text-[10px] text-teal-500">失敗將挨打</div>
            </button>
          </div>

          {(combatSpells.length > 0 || availableMiracles.length > 0) && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-numeric font-bold text-fuchsia-300 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" /> 秘法禁咒與神祇奇蹟
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {combatSpells.map((spId) => {
                  const sp = ARCANE_SPELLS[spId];
                  return (
                    <button
                      key={spId}
                      type="button"
                      disabled={hero.stamina < sp.staminaCost}
                      onClick={() => combatAction({ type: 'spell', spellId: spId })}
                      className="p-2 bg-fuchsia-950/35 border border-fuchsia-400/55 hover:border-fuchsia-200 disabled:opacity-40 text-left cursor-pointer"
                      title={sp.description}
                    >
                      <div className="font-bold text-fuchsia-100">{sp.name}</div>
                      <div className="text-[10px] text-fuchsia-300 font-numeric">
                        耐 {sp.staminaCost}・腐化 +{sp.corruptionCost}
                      </div>
                    </button>
                  );
                })}
                {!combat.miracleUsed &&
                  availableMiracles.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => combatAction({ type: 'miracle', deityId: d.id })}
                      className="p-2 bg-teal-950/55 border border-teal-300/60 hover:border-lime-300 text-left cursor-pointer"
                      title={d.miracleDescription}
                    >
                      <div className="text-[10px] text-teal-300">{d.name}奇蹟</div>
                      <div className="font-bold text-[#e2f0ec]">{d.miracleName}</div>
                    </button>
                  ))}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <div className="text-[11px] font-numeric font-bold text-[#f4a261]">戰術道具（燃燒瓶破巨獸 / 煙霧彈逃命）</div>
            <div className="flex flex-wrap gap-1.5">
              {(['bandage', 'elixir', 'firebomb', 'venom', 'smoke_bomb'] as ConsumableId[]).map((cid) => {
                const qty = hero.consumables[cid] ?? 0;
                return (
                  <button
                    key={cid}
                    type="button"
                    disabled={qty <= 0}
                    onClick={() => combatAction({ type: 'consumable', id: cid })}
                    className={`px-2.5 py-1.5 border text-[11px] font-numeric disabled:opacity-35 cursor-pointer ${
                      cid === 'smoke_bomb'
                        ? 'bg-lime-950/55 border-lime-400/60 text-lime-200'
                        : cid === 'firebomb'
                          ? 'bg-orange-950/60 border-[#e87a5d] text-orange-200'
                          : 'bg-[#040d11] border-teal-700 text-teal-100 hover:border-teal-400'
                    }`}
                    title={CONSUMABLES[cid].description}
                  >
                    {CONSUMABLES[cid].name} ×{qty}
                  </button>
                );
              })}
              {hero.scrolls.lightning_scroll > 0 && (
                <button
                  type="button"
                  onClick={() => combatAction({ type: 'scroll', id: 'lightning_scroll' })}
                  className="px-2.5 py-1.5 bg-fuchsia-950/50 border border-fuchsia-400/60 text-fuchsia-200 text-[11px] font-numeric cursor-pointer"
                >
                  雷殛卷軸 ×{hero.scrolls.lightning_scroll}
                </button>
              )}
            </div>
          </div>

          <div className="qud-inset p-2.5 space-y-1 max-h-40 overflow-y-auto">
            {combat.log
              .slice()
              .reverse()
              .map((line, idx) => (
                <div key={idx} className="text-[11px] text-teal-100/90 leading-relaxed border-b border-teal-950 pb-1">
                  {line}
                </div>
              ))}
          </div>
        </div>
      </section>
    );
  }

  // ================= MODE 2: MULTI-LAYER DUNGEON DELVE =================
  if (world.activeDelve) {
    const delve = world.activeDelve;
    const room = delve.currentRoom;
    return (
      <section className="w-full lg:w-[420px] shrink-0 h-full qud-panel border-y-0 border-x-0 lg:border-l flex flex-col overflow-hidden">
        <div className="p-4 bg-[#1a1210] border-b border-[#e87a5d]/55 space-y-2">
          <div className="flex items-center justify-between font-numeric">
            <span className="text-xs font-bold text-[#e87a5d] uppercase">// DELVE DEPTH</span>
            <span className="text-xs px-2 py-0.5 bg-[#040d11] border border-[#f4a261] text-[#f4a261]">
              STRATA {delve.depth} / {delve.maxDepth}
            </span>
          </div>
          <h2 className="font-chronicle font-bold text-xl text-[#e2f0ec]">{delve.siteName}</h2>
          <div className="flex flex-wrap items-center gap-3 text-xs font-numeric">
            <span className={delve.darkPenalty ? 'text-rose-400 font-bold' : 'text-[#f4a261]'}>
              <Flame className="w-3.5 h-3.5 inline mr-1" />
              火把：{hero.consumables.torch} {delve.darkPenalty && '[黑暗 -2!]'}
            </span>
            <span className="text-lime-300">
              戰利品：{delve.lootGold} 金・{delve.lootItems.length} 裝
            </span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="qud-inset border-teal-400/40 p-4 space-y-2.5">
            <div className="font-chronicle font-bold text-base text-teal-200">{room.title}</div>
            <p className="text-xs text-teal-100/85 leading-relaxed">{room.description}</p>

            {!room.resolved ? (
              <div className="pt-2 space-y-2">
                {room.type === 'guardian' || room.type === 'boss_vault' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => delveAction('engage')}
                      className="w-full py-2.5 bg-rose-900/65 border border-rose-400 text-rose-100 font-numeric font-bold text-xs hover:bg-rose-800/80 cursor-pointer"
                    >
                      拔出武器正面迎戰守衛！
                    </button>
                    {room.type !== 'boss_vault' && (
                      <button
                        type="button"
                        onClick={() => delveAction('bypass')}
                        className="w-full py-2 qud-card text-teal-200 text-xs font-numeric cursor-pointer"
                      >
                        屏息貼牆潛行繞過（2d6 敏銳檢定）
                      </button>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => delveAction('careful')}
                    className="w-full py-2.5 bg-teal-400 text-[#051115] border border-lime-300 font-numeric font-black text-xs hover:bg-lime-300 cursor-pointer"
                  >
                    {room.type === 'trap'
                      ? '謹慎拆解機關（2d6 敏銳）'
                      : room.type === 'lore_tablet'
                        ? '解讀遠古歷史與禁忌碑文（2d6 秘識）'
                        : '開箱搜刮陪葬財寶（2d6 敏銳）'}
                  </button>
                )}
              </div>
            ) : (
              <div className="pt-2 grid grid-cols-2 gap-2">
                {delve.depth < delve.maxDepth && (
                  <button
                    type="button"
                    onClick={delveDescend}
                    className="py-2.5 px-3 bg-[#24130f] border border-[#e87a5d] text-[#f4a261] font-numeric font-bold text-xs hover:bg-[#331a14] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ArrowDownCircle className="w-4 h-4" />
                    下潛第 {delve.depth + 1} 層
                  </button>
                )}
                <button
                  type="button"
                  onClick={delveExtract}
                  className={`py-2.5 px-3 bg-teal-400/20 border border-lime-400 text-lime-300 font-numeric font-bold text-xs hover:bg-teal-400/35 flex items-center justify-center gap-1.5 cursor-pointer ${
                    delve.depth >= delve.maxDepth ? 'col-span-2' : ''
                  }`}
                >
                  <DoorOpen className="w-4 h-4" />
                  見好就收：帶戰利品撤離
                </button>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-numeric font-bold text-teal-400">深潛記錄</div>
            {delve.log
              .slice()
              .reverse()
              .map((line, i) => (
                <div key={i} className="text-xs text-teal-100/85 qud-inset p-2">
                  {line}
                </div>
              ))}
          </div>
        </div>
      </section>
    );
  }

  // ================= MODE 3: 2D6 ENCOUNTER CARD =================
  if (world.activeEncounter) {
    const enc = world.activeEncounter;
    return (
      <section className="w-full lg:w-[420px] shrink-0 h-full qud-panel border-y-0 border-x-0 lg:border-l flex flex-col overflow-hidden">
        <div className="p-4 border-b border-teal-500/35 bg-[#0b232a]">
          <div className="text-[11px] font-numeric text-lime-400 font-bold uppercase">// ENCOUNTER</div>
          <h2 className="font-chronicle font-bold text-xl text-[#e2f0ec] mt-1">{enc.title}</h2>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <p className="text-sm text-[#d6e8e4] leading-relaxed whitespace-pre-line">{enc.description}</p>

          {enc.rollSummary && (
            <div className="bg-[#040d11] border border-lime-400/60 px-3 py-2 text-xs font-numeric text-lime-300">
              🎲 {enc.rollSummary}
            </div>
          )}

          {enc.finished ? (
            <div className="space-y-3">
              <div className="qud-inset border-teal-400/50 p-3.5 text-sm text-[#e2f0ec] leading-relaxed">
                {enc.resolvedText}
              </div>
              <button
                type="button"
                onClick={() => encounterChoose('leave')}
                className="w-full py-2.5 bg-teal-400 text-[#051115] border border-lime-300 font-numeric font-black text-sm cursor-pointer"
              >
                繼續冒險 →
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {enc.choices.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => encounterChoose(ch.id)}
                  className="w-full text-left p-3 qud-card hover:border-lime-400 cursor-pointer"
                >
                  <div className="font-bold text-sm text-[#e2f0ec]">{ch.label}</div>
                  <div className="text-[11px] text-teal-300/80 mt-0.5">{ch.hint}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>
    );
  }

  // ================= MODE 4: LIVING PERSISTENT NPC CHAT =================
  const site = tile.site;
  const isSettlement = Boolean(site && SITE_TYPE_LABELS[site.type].category === 'settlement');
  const siteNpcs = site && isSettlement ? getSiteNpcs(world, site) : [];
  const activeNpc = world.activeNpcId
    ? siteNpcs.find((n) => n.id === world.activeNpcId) ?? world.notableNpcs[world.activeNpcId]
    : null;

  if (activeNpc) {
    return (
      <section className="w-full lg:w-[420px] shrink-0 h-full qud-panel border-y-0 border-x-0 lg:border-l flex flex-col overflow-hidden">
        <div className="p-4 border-b border-teal-500/35 bg-[#07181e] flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <RaceCrest race={activeNpc.race} size={52} />
            <div>
              <h2 className="font-chronicle font-bold text-lg text-[#e2f0ec]">{activeNpc.name}</h2>
              <div className="text-xs text-teal-300 font-numeric">
                {RACES[activeNpc.race].name}・{activeNpc.roleLabel}・{activeNpc.age} 歲
              </div>
              <div className="text-[11px] text-[#f4a261] mt-0.5 font-numeric">
                性格：{activeNpc.personality} ｜ 態度：{activeNpc.attitude}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={closeNpcChat}
            className="px-2.5 py-1 border border-teal-500/45 text-xs font-numeric text-teal-200 hover:border-lime-400 cursor-pointer"
          >
            返回聚落
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => runNpcAction(activeNpc.id, 'ask_unknown')}
              className="col-span-2 p-2.5 bg-teal-400/15 border border-lime-400/70 hover:bg-teal-400/25 text-left cursor-pointer"
            >
              <div className="font-bold text-lime-300">打聽你不知道的秘密情報（知識不對稱過濾）</div>
              <div className="text-[10px] text-teal-100/85 mt-0.5">
                只吐露你尚未得知的真實地點座標、失落聖物下落或遺忘巨獸弱點！
              </div>
            </button>

            <button
              type="button"
              onClick={() => runNpcAction(activeNpc.id, 'ask_history')}
              className="p-2.5 qud-card text-left cursor-pointer"
            >
              <div className="font-bold text-[#e2f0ec]">談論世局與前代往事</div>
              <div className="text-[10px] text-teal-400">戰報／長壽者跨世代回憶</div>
            </button>

            <button
              type="button"
              onClick={() => runNpcAction(activeNpc.id, 'personal_favor')}
              className="p-2.5 qud-card text-left cursor-pointer"
            >
              <div className="font-bold text-[#e2f0ec]">詢問私人請託</div>
              <div className="text-[10px] text-teal-400">接取專屬個人任務</div>
            </button>

            <button
              type="button"
              onClick={() => runNpcAction(activeNpc.id, 'persuade')}
              className="p-2 qud-inset border-teal-400/45 hover:border-teal-300 text-left cursor-pointer"
            >
              <div className="font-bold text-teal-300">2d6 魅力說服</div>
              <div className="text-[10px] text-teal-400/80">提升好感與榮耀</div>
            </button>

            <button
              type="button"
              onClick={() => runNpcAction(activeNpc.id, 'bribe')}
              className="p-2 qud-inset border-[#f4a261]/50 hover:border-[#f4a261] text-left cursor-pointer"
            >
              <div className="font-bold text-[#f4a261]">賄賂打點（15 金）</div>
              <div className="text-[10px] text-teal-400/80">立刻鬆口吐露情報</div>
            </button>

            <button
              type="button"
              onClick={() => runNpcAction(activeNpc.id, 'intimidate')}
              className="p-2 qud-inset border-rose-500/50 hover:border-rose-400 text-left cursor-pointer"
            >
              <div className="font-bold text-rose-300">2d6 武勇威嚇</div>
              <div className="text-[10px] text-teal-400/80">逼出情報但 +6 惡名</div>
            </button>

            <button
              type="button"
              onClick={() => runNpcAction(activeNpc.id, 'recruit')}
              className="p-2 qud-inset border-lime-400/50 hover:border-lime-300 text-left cursor-pointer"
            >
              <div className="font-bold text-lime-300">延攬成為隨從</div>
              <div className="text-[10px] text-teal-400/80">
                {activeNpc.recruitable ? '有機會招募同行' : '試探同行意願'}
              </div>
            </button>
          </div>

          <div className="qud-divider" />
          <div className="space-y-2">
            <div className="text-[11px] font-numeric font-bold text-teal-400">最近對話與情報紀錄</div>
            {world.logs.slice(0, 6).map((l) => (
              <div key={l.id} className="qud-inset p-2.5 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-teal-200">{l.headline}</span>
                  <span className="text-[9px] font-numeric px-1.5 py-0.5 bg-[#091b21] text-teal-400">
                    {l.source === 'ai' ? 'AI' : 'LOCAL'}
                  </span>
                </div>
                {l.dialogue && (
                  <p className="text-lime-200/95 italic border-l-2 border-lime-400 pl-2">
                    {l.dialogue}
                  </p>
                )}
                <p className="text-[11px] text-teal-200/75">{l.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  // ================= MODE 5: SETTLEMENT HUB OR WILDERNESS EXPLORATION + LOG =================
  const marketCtx = site && isSettlement ? getMarketContext(world, site, tile.siteState) : null;
  const bounties = site && isSettlement ? generateTownBounties(world, site) : [];

  return (
    <section className="w-full lg:w-[420px] shrink-0 h-full qud-panel border-y-0 border-x-0 lg:border-l flex flex-col overflow-hidden">
      {site && isSettlement && marketCtx ? (
        <div className="border-b border-teal-500/35 flex flex-col max-h-[64%] lg:max-h-[58%]">
          <div className="p-3 bg-[#081f26] border-b border-teal-500/30">
            <div className="flex items-center justify-between font-numeric">
              <span className="text-[10px] font-bold text-lime-400">
                // 活體聚落・{SITE_TYPE_LABELS[site.type].name}
              </span>
              {marketCtx.underSiege && (
                <span className="text-[10px] px-1.5 py-0.5 bg-rose-600/35 border border-rose-400 text-rose-200 font-bold">
                  圍城中！物價暴漲
                </span>
              )}
            </div>
            <h2 className="font-chronicle font-bold text-lg text-[#e2f0ec]">{site.name}</h2>
            <div className="text-[11px] text-[#f4a261] mt-0.5 font-numeric">{marketCtx.priceTagSummary}</div>
          </div>

          <div className="grid grid-cols-4 border-b border-teal-500/30 text-[11px] font-numeric bg-[#040d11]">
            {(
              [
                ['npcs', '住民交談', MessageSquare],
                ['market', '戰時市集', Store],
                ['bounties', '懸賞酒館', ScrollText],
                ['services', '工坊旅店', Hammer],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTownTab(id)}
                className={`py-2 flex items-center justify-center gap-1 cursor-pointer ${
                  townTab === id
                    ? 'bg-teal-400/15 text-lime-300 font-bold border-b-2 border-lime-400'
                    : 'text-teal-400/75 hover:text-teal-200'
                }`}
              >
                <Icon className="w-3 h-3" /> {label}
              </button>
            ))}
          </div>

          <div className="overflow-y-auto p-3 space-y-2 text-xs">
            {townTab === 'npcs' && (
              <div className="space-y-2">
                <div className="text-[11px] text-teal-300/75">
                  每位居民掌握不同視角的未知情報，長壽種族更會跨世代記得你！
                </div>
                {siteNpcs.map((npc) => (
                  <button
                    key={npc.id}
                    type="button"
                    onClick={() => openNpcChat(npc.id)}
                    className="w-full p-2.5 qud-card flex items-center gap-2.5 text-left cursor-pointer"
                  >
                    <RaceCrest race={npc.race} size={38} />
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-[#e2f0ec]">
                        {npc.name}{' '}
                        <span className="text-[10px] font-numeric font-normal text-[#f4a261]">
                          [{npc.roleLabel}]
                        </span>
                      </div>
                      <div className="text-[10px] text-teal-300/75 font-numeric">
                        {RACES[npc.race].name}・{npc.age}歲・{npc.personality}
                      </div>
                    </div>
                    <span className="text-[10px] font-numeric text-lime-400 shrink-0">交談 →</span>
                  </button>
                ))}
              </div>
            )}

            {townTab === 'market' && (
              <div className="space-y-2.5">
                {marketCtx.blackMarketOpen && (
                  <div className="bg-fuchsia-950/40 border border-fuchsia-400/60 px-2.5 py-1.5 text-[11px] text-fuchsia-200">
                    ★ 暗巷黑市已敞開（因高惡名或異族門路，星核與卷軸高價流通！）
                  </div>
                )}
                <div className="text-[11px] font-numeric font-bold text-teal-300">7 種探險與戰術消耗品</div>
                <div className="space-y-1">
                  {(Object.keys(CONSUMABLES) as ConsumableId[]).map((cid) => {
                    const buy = getConsumableBuyPrice(cid, marketCtx);
                    const sell = getConsumableSellPrice(cid, marketCtx);
                    const owned = hero.consumables[cid] ?? 0;
                    return (
                      <div key={cid} className="flex items-center justify-between qud-inset px-2 py-1.5">
                        <div>
                          <span className="text-[#e2f0ec] font-bold">{CONSUMABLES[cid].name}</span>
                          <span className="text-[10px] font-numeric text-teal-400 ml-1.5">持有 {owned}</span>
                        </div>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => buyConsumable(site, cid)}
                            className="px-2 py-0.5 bg-teal-400/20 border border-teal-400/50 text-lime-300 font-numeric text-[10px] cursor-pointer"
                          >
                            買 {buy}金
                          </button>
                          {owned > 0 && (
                            <button
                              type="button"
                              onClick={() => sellConsumable(site, cid)}
                              className="px-2 py-0.5 bg-[#221610] border border-[#f4a261]/60 text-[#f4a261] font-numeric text-[10px] cursor-pointer"
                            >
                              賣 {sell}金
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="text-[11px] font-numeric font-bold text-fuchsia-300 pt-1">秘法卷軸</div>
                <div className="space-y-1">
                  {(Object.keys(SCROLLS) as ScrollId[]).map((sid) => {
                    const buy = getScrollBuyPrice(sid, marketCtx);
                    return (
                      <div
                        key={sid}
                        className="flex items-center justify-between qud-inset border-fuchsia-400/30 px-2 py-1.5"
                      >
                        <span className="text-fuchsia-200">{SCROLLS[sid].name}</span>
                        <button
                          type="button"
                          onClick={() => buyScroll(site, sid)}
                          className="px-2 py-0.5 bg-fuchsia-500/25 border border-fuchsia-400/55 text-fuchsia-100 font-numeric text-[10px] cursor-pointer"
                        >
                          買 {buy}金
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div className="text-[11px] font-numeric font-bold text-[#f4a261] pt-1">區域特產與戰利素材貿易</div>
                <div className="space-y-1">
                  {(Object.keys(TRADE_GOODS) as TradeGoodId[]).map((gid) => {
                    const { buy, sell, demandLabel } = getTradeGoodPrices(gid, marketCtx);
                    const owned = hero.tradeGoods[gid] ?? 0;
                    return (
                      <div key={gid} className="flex items-center justify-between qud-inset px-2 py-1.5">
                        <div>
                          <div className="text-[#e2f0ec]">
                            {TRADE_GOODS[gid].name} <span className="text-[10px] text-lime-400">({demandLabel})</span>
                          </div>
                          <div className="text-[10px] font-numeric text-teal-500">持有 {owned}</div>
                        </div>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => buyTradeGood(site, gid)}
                            className="px-2 py-0.5 bg-[#091b21] border border-teal-700 text-teal-200 font-numeric text-[10px] cursor-pointer"
                          >
                            買 {buy}
                          </button>
                          {owned > 0 && (
                            <button
                              type="button"
                              onClick={() => sellTradeGood(site, gid)}
                              className="px-2 py-0.5 bg-lime-950/60 border border-lime-400/60 text-lime-300 font-numeric text-[10px] cursor-pointer"
                            >
                              賣 {sell}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {hero.inventory.length > 0 && (
                  <div className="space-y-1 pt-1">
                    <div className="text-[11px] font-numeric font-bold text-teal-400">出售行囊多餘裝備</div>
                    {hero.inventory.map((it) => (
                      <div key={it.id} className="flex items-center justify-between qud-inset px-2 py-1">
                        <span className="text-teal-100 truncate">{it.name}</span>
                        <button
                          type="button"
                          onClick={() => sellInventoryItem(site, it.id)}
                          className="px-2 py-0.5 bg-[#221610] border border-[#f4a261]/55 text-[#f4a261] font-numeric text-[10px] cursor-pointer"
                        >
                          售出
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {townTab === 'bounties' && (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => recruitTavernCompanion(site)}
                  className="w-full p-2.5 bg-lime-950/40 border border-lime-400/60 hover:bg-lime-900/45 text-left flex items-center justify-between cursor-pointer"
                >
                  <div>
                    <div className="font-bold text-lime-300 inline-flex items-center gap-1.5">
                      <Users className="w-4 h-4" /> 在酒館招募具名冒險隨從
                    </div>
                    <div className="text-[10px] text-teal-200/80">
                      招募 1 名異質種族隨從（最多 2 人；傭兵隊長享 7 折＋忠誠加成）
                    </div>
                  </div>
                  <span className="text-xs font-numeric font-bold text-lime-300">招募</span>
                </button>

                <div className="text-[11px] font-numeric font-bold text-teal-300">據點懸賞板</div>
                {bounties.map((b) => {
                  const accepted = world.quests.some((q) => q.id === b.id);
                  return (
                    <div key={b.id} className="qud-inset p-2.5 space-y-1">
                      <div className="font-bold text-[#e2f0ec]">{b.title}</div>
                      <p className="text-[11px] text-teal-200/75">{b.description}</p>
                      <div className="flex items-center justify-between pt-1">
                        <span className="font-numeric text-[11px] text-[#f4a261]">
                          賞金 {b.rewardGold} 金・名望 +{b.rewardRenown}
                        </span>
                        <button
                          type="button"
                          disabled={accepted}
                          onClick={() => acceptTownBounty(b)}
                          className="px-2.5 py-1 bg-teal-400/20 border border-lime-400/60 text-lime-300 text-[11px] font-numeric font-bold disabled:opacity-40 cursor-pointer"
                        >
                          {accepted ? '已接取' : '揭榜接單'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {townTab === 'services' && (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => restAtTownInn(site)}
                  className="w-full p-2.5 qud-card flex items-center justify-between cursor-pointer"
                >
                  <div className="text-left">
                    <div className="font-bold text-[#e2f0ec]">旅店整補療傷（2 日）</div>
                    <div className="text-[10px] text-teal-300/75">全隊生命與耐力全滿、止血解毒、隨從忠誠 +6</div>
                  </div>
                  <span className="font-numeric text-[#f4a261] font-bold">
                    {site.type === 'village' ? 12 : 18} 金
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => buyScoutIntel(site)}
                  className="w-full p-2.5 qud-card flex items-center justify-between cursor-pointer"
                >
                  <div className="text-left">
                    <div className="font-bold text-teal-200">向斥候購買邊境星圖</div>
                    <div className="text-[10px] text-teal-300/75">立刻驅散周圍半徑 5 格戰爭迷霧</div>
                  </div>
                  <span className="font-numeric text-lime-300 font-bold">20 金</span>
                </button>

                {site.type === 'citadel' && (
                  <div className="bg-[#1b120e] border border-[#e87a5d]/60 p-3 space-y-2">
                    <div className="font-bold text-[#f4a261] flex items-center gap-1.5 font-numeric">
                      <Hammer className="w-4 h-4" /> 主城鍛爐：鑄造世代傳家寶
                    </div>
                    <p className="text-[11px] text-teal-100/85">
                      耗費 85 金幣 ＋ 1 份「深坑秘銀礦」或「巨獸畸變鱗骨」，將主手武器重鑄並親手銘名，留傳百世！
                    </p>
                    <div className="flex gap-1.5">
                      <input
                        value={heirloomName}
                        onChange={(e) => setHeirloomName(e.target.value)}
                        placeholder="親手命名（如：碎星誓刃）"
                        className="flex-1 bg-[#040d11] border border-[#e87a5d]/50 px-2.5 py-1.5 text-xs text-[#e2f0ec]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          forgeHeirloomAtCitadel(site, heirloomName);
                          setHeirloomName('');
                        }}
                        className="px-3 py-1.5 bg-[#e87a5d] text-[#051115] font-numeric font-black text-xs cursor-pointer"
                      >
                        重鑄
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        (site || tile.activeWar || tile.activeThreat) && (
          <div className="p-3.5 bg-[#0c2229] border-b border-lime-400/40 space-y-2">
            <div className="text-[11px] font-numeric font-bold text-[#f4a261]">
              {site
                ? `// ${SITE_TYPE_LABELS[site.type].name}・TIER ${site.frontierTier}`
                : tile.activeWar
                  ? '// 活體戰火前線'
                  : '// 世界危機據點'}
            </div>
            <div className="font-chronicle font-bold text-lg text-[#e2f0ec]">
              {site?.name ?? tile.activeWar?.name ?? tile.activeThreat?.name}
            </div>
            <p className="text-xs text-teal-100/85 leading-relaxed">
              {site?.loreSummary ?? tile.activeThreat?.description ?? '戰鼓震天，兩族軍陣正於此對峙！'}
            </p>
            <button
              type="button"
              onClick={interactCurrentSite}
              className="w-full py-2.5 bg-teal-400 text-[#051115] border-2 border-lime-300 font-numeric font-black text-sm hover:bg-lime-300 cursor-pointer"
            >
              {site && SITE_TYPE_LABELS[site.type].category === 'dungeon'
                ? `點燃火把・深入「${site.name}」（最深 ${site.maxDepth ?? 3} 層）`
                : `探索／介入「${site?.name ?? tile.activeWar?.name ?? '此處事件'}」 →`}
            </button>
          </div>
        )
      )}

      {/* Living Chronicle Stream */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <div className="px-3.5 py-2 border-b border-teal-500/20 flex items-center justify-between text-[11px] font-numeric bg-[#040d11]">
          <span className="inline-flex items-center gap-1.5 font-bold text-teal-300">
            <BookOpen className="w-3.5 h-3.5 text-lime-400" /> 冒險終端日誌
          </span>
          <span className="inline-flex items-center gap-1 text-[#f4a261]">
            <Coins className="w-3 h-3" /> 遺產庫 {world.legacyVaultGold}金
          </span>
        </div>
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {world.logs.map((entry) => (
            <div
              key={entry.id}
              className={`p-2.5 border text-xs space-y-1 ${
                entry.tone === 'legacy'
                  ? 'bg-teal-950/45 border-lime-400/50'
                  : entry.tone === 'combat'
                    ? 'bg-rose-950/30 border-rose-500/45'
                    : entry.tone === 'npc'
                      ? 'bg-fuchsia-950/25 border-fuchsia-400/40'
                      : 'qud-inset'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#e2f0ec]">{entry.headline}</span>
                <span className="text-[10px] font-numeric text-teal-400 shrink-0">
                  Y{entry.year}・D{entry.day} {entry.source === 'ai' ? '✨AI' : ''}
                </span>
              </div>
              {entry.dialogue && (
                <p className="text-lime-200/95 italic border-l-2 border-lime-400 pl-2 leading-relaxed">
                  {entry.dialogue}
                </p>
              )}
              <p className="text-teal-100/80 leading-relaxed">{entry.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
