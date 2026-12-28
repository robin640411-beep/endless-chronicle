import { useState } from 'react';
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

  const [townTab, setTownTab] = useState<'npcs' | 'market' | 'bounties' | 'services'>('npcs');
  const [heirloomName, setHeirloomName] = useState('');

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
    const combatSpells = hero.knownSpells.filter((id) => ARCANE_SPELLS[id].combatOnly);
    const availableMiracles = world.mythos.deities.filter(
      (d) => (hero.reputation.deityDevotion[d.id] ?? 0) >= 15,
    );

    return (
      <section className="w-full lg:w-[420px] shrink-0 h-full parchment-panel border-y-0 border-x-0 lg:border-l flex flex-col overflow-hidden">
        <div className="p-3.5 bg-gradient-to-r from-rose-950/70 to-stone-950 border-b border-rose-500/35">
          <div className="flex items-center justify-between text-[11px] text-rose-300 font-bold mb-2">
            <span className="inline-flex items-center gap-1.5">
              <Swords className="w-4 h-4" /> 致命戰術對決・第 {combat.turn} 回合
            </span>
            <span className="font-numeric">Tier {enemy.tier}</span>
          </div>

          <div className="flex items-start gap-3">
            <EnemyEmblem category={enemy.category} tier={enemy.tier} size={56} />
            <div className="min-w-0 flex-1">
              <div className="font-chronicle font-bold text-lg text-amber-100 leading-tight">
                {enemy.name}
              </div>
              {enemy.title && <div className="text-[11px] text-rose-300/90">{enemy.title}</div>}
              <div className="mt-1.5">
                <div className="flex justify-between text-[11px] font-numeric text-stone-300 mb-0.5">
                  <span>HP {enemy.hp}/{enemy.maxHp}</span>
                  <span>護甲 {enemy.armor}</span>
                </div>
                <div className="h-2 bg-stone-950 rounded-full overflow-hidden border border-rose-500/30">
                  <div
                    className="h-full bg-gradient-to-r from-rose-700 to-amber-500 transition-all"
                    style={{ width: `${Math.round((enemy.hp / Math.max(1, enemy.maxHp)) * 100)}%` }}
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 mt-1.5 text-[10px]">
                {enemy.bleeding > 0 && <span className="px-1.5 py-0.5 rounded bg-rose-900/60 text-rose-200">流血 {enemy.bleeding}</span>}
                {enemy.poisoned > 0 && <span className="px-1.5 py-0.5 rounded bg-emerald-900/60 text-emerald-200">劇毒 {enemy.poisoned}</span>}
                {enemy.burning > 0 && <span className="px-1.5 py-0.5 rounded bg-orange-900/60 text-orange-200">灼燒 {enemy.burning}</span>}
                {enemy.vulnerableTurns > 0 && <span className="px-1.5 py-0.5 rounded bg-amber-900/60 text-amber-200">易傷 {enemy.vulnerableTurns}</span>}
                {bestiaryEntry?.weaknessKnown && enemy.weakness ? (
                  <span className="px-1.5 py-0.5 rounded bg-yellow-500/20 border border-yellow-400/50 text-yellow-200 font-bold">
                    弱點：{DAMAGE_TAG_LABELS[enemy.weakness]} (1.75x)
                  </span>
                ) : (
                  <span className="px-1.5 py-0.5 rounded bg-stone-800 text-stone-400">弱點尚未探明</span>
                )}
              </div>
            </div>
          </div>

          {/* Telegraphed Intent Box */}
          <div className="mt-3 bg-rose-950/55 border border-rose-500/45 rounded-lg p-2.5 text-xs">
            <div className="flex items-center justify-between text-rose-200 font-bold">
              <span className="inline-flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-400" /> 敵方下回合意圖：【{enemy.intent.label}】
              </span>
              <span className="font-numeric text-rose-300">預計傷害 ~{enemy.intent.damage}</span>
            </div>
            <p className="text-[11px] text-rose-200/80 mt-0.5">{enemy.intent.description}</p>
          </div>
        </div>

        {/* Combat Actions */}
        <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
          {/* Weapon Skills */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-amber-300">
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
                    className="w-full text-left p-2.5 rounded-lg bg-stone-900/90 border border-amber-500/30 hover:border-amber-400 hover:bg-stone-800/90 disabled:opacity-40 cursor-pointer transition"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-amber-100">{sk.name}</span>
                      <span className="text-[10px] font-numeric text-amber-300">
                        {sk.staminaCost === 0 ? '耐力 +1' : `耗耐 ${sk.staminaCost}`}
                        {sk.corruptionCost ? `・腐化 +${sk.corruptionCost}` : ''}
                      </span>
                    </div>
                    <div className="text-[10px] text-stone-400 mt-0.5">{sk.description}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Class Art + Guard + Flee */}
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              disabled={combat.classArtCooldown > 0 || hero.stamina < cls.art.staminaCost}
              onClick={() => combatAction({ type: 'class_art' })}
              className="p-2 rounded-lg bg-amber-950/45 border border-amber-400/50 hover:bg-amber-900/45 disabled:opacity-40 text-left cursor-pointer"
              title={cls.art.description}
            >
              <div className="text-[10px] text-amber-400">職業奧義</div>
              <div className="font-bold text-amber-100 truncate">{cls.art.name}</div>
              <div className="text-[10px] font-numeric text-stone-300">
                {combat.classArtCooldown > 0 ? `冷卻 ${combat.classArtCooldown}` : `耗耐 ${cls.art.staminaCost}`}
              </div>
            </button>

            <button
              type="button"
              onClick={() => combatAction({ type: 'guard' })}
              className="p-2 rounded-lg bg-stone-900 border border-sky-500/35 hover:border-sky-400 text-left cursor-pointer"
            >
              <div className="text-[10px] text-sky-400 inline-flex items-center gap-0.5">
                <Shield className="w-3 h-3" /> 守勢
              </div>
              <div className="font-bold text-sky-100">防禦架勢</div>
              <div className="text-[10px] text-stone-400">減傷55%＋回耐</div>
            </button>

            <button
              type="button"
              onClick={() => combatAction({ type: 'flee' })}
              className="p-2 rounded-lg bg-stone-900 border border-stone-700 hover:border-stone-500 text-left cursor-pointer"
            >
              <div className="text-[10px] text-stone-400">2d6 敏銳</div>
              <div className="font-bold text-stone-200">嘗試撤退</div>
              <div className="text-[10px] text-stone-400">失敗將挨打</div>
            </button>
          </div>

          {/* Arcane Spells & Divine Miracles */}
          {(combatSpells.length > 0 || availableMiracles.length > 0) && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-purple-300 flex items-center gap-1">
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
                      className="p-2 rounded-lg bg-purple-950/40 border border-purple-500/40 hover:border-purple-300 disabled:opacity-40 text-left cursor-pointer"
                      title={sp.description}
                    >
                      <div className="font-bold text-purple-100">{sp.name}</div>
                      <div className="text-[10px] text-purple-300/90 font-numeric">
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
                      className="p-2 rounded-lg bg-sky-950/45 border border-sky-400/50 hover:border-sky-300 text-left cursor-pointer"
                      title={d.miracleDescription}
                    >
                      <div className="text-[10px] text-sky-300">{d.name}奇蹟</div>
                      <div className="font-bold text-sky-100">{d.miracleName}</div>
                    </button>
                  ))}
              </div>
            </div>
          )}

          {/* Combat Consumables & Lightning Scroll */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-amber-300">戰術道具（燃燒瓶破巨獸／煙霧彈 100% 逃命）</div>
            <div className="flex flex-wrap gap-1.5">
              {(['bandage', 'elixir', 'firebomb', 'venom', 'smoke_bomb'] as ConsumableId[]).map((cid) => {
                const qty = hero.consumables[cid] ?? 0;
                return (
                  <button
                    key={cid}
                    type="button"
                    disabled={qty <= 0}
                    onClick={() => combatAction({ type: 'consumable', id: cid })}
                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] disabled:opacity-35 cursor-pointer ${
                      cid === 'smoke_bomb'
                        ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200 hover:border-emerald-300'
                        : cid === 'firebomb'
                          ? 'bg-orange-950/50 border-orange-500/40 text-orange-200 hover:border-orange-300'
                          : 'bg-stone-900 border-stone-700 text-stone-200 hover:border-amber-400'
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
                  className="px-2.5 py-1.5 rounded-lg bg-purple-950/50 border border-purple-400/45 text-purple-200 text-[11px] cursor-pointer"
                >
                  雷殛卷軸 ×{hero.scrolls.lightning_scroll}
                </button>
              )}
            </div>
          </div>

          {/* Combat Log */}
          <div className="bg-stone-950/85 border border-stone-800 rounded-lg p-2.5 space-y-1 max-h-40 overflow-y-auto">
            {combat.log
              .slice()
              .reverse()
              .map((line, idx) => (
                <div key={idx} className="text-[11px] text-stone-300 leading-relaxed border-b border-stone-900 pb-1">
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
      <section className="w-full lg:w-[420px] shrink-0 h-full parchment-panel border-y-0 border-x-0 lg:border-l flex flex-col overflow-hidden">
        <div className="p-4 bg-gradient-to-r from-orange-950/60 to-stone-950 border-b border-amber-500/30 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-orange-300 uppercase">多層遺跡深潛（Push Your Luck）</span>
            <span className="font-numeric text-xs px-2 py-0.5 rounded bg-stone-900 border border-amber-500/35 text-amber-200">
              第 {delve.depth} / {delve.maxDepth} 層
            </span>
          </div>
          <h2 className="font-chronicle font-bold text-xl text-amber-100">{delve.siteName}</h2>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className={delve.darkPenalty ? 'text-rose-400 font-bold' : 'text-amber-300'}>
              <Flame className="w-3.5 h-3.5 inline mr-1" />
              火把剩餘：{hero.consumables.torch} {delve.darkPenalty && '【黑暗懲罰 -2！】'}
            </span>
            <span className="text-amber-200 font-numeric">
              已收刮：{delve.lootGold} 金・{delve.lootItems.length} 裝
            </span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="bg-stone-950/80 border border-amber-500/25 rounded-xl p-4 space-y-2">
            <div className="font-chronicle font-bold text-base text-amber-200">{room.title}</div>
            <p className="text-xs text-stone-300 leading-relaxed">{room.description}</p>

            {!room.resolved ? (
              <div className="pt-2 space-y-2">
                {room.type === 'guardian' || room.type === 'boss_vault' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => delveAction('engage')}
                      className="w-full py-2.5 rounded-lg bg-rose-900/60 border border-rose-500/60 text-rose-100 font-bold text-xs hover:bg-rose-800/70 cursor-pointer"
                    >
                      拔出武器正面迎戰守衛！
                    </button>
                    {room.type !== 'boss_vault' && (
                      <button
                        type="button"
                        onClick={() => delveAction('bypass')}
                        className="w-full py-2 rounded-lg bg-stone-900 border border-stone-700 text-stone-300 text-xs hover:border-amber-400 cursor-pointer"
                      >
                        屏息貼牆潛行繞過（2d6 敏銳檢定）
                      </button>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => delveAction('careful')}
                    className="w-full py-2.5 rounded-lg bg-amber-600/30 border border-amber-400/60 text-amber-100 font-bold text-xs hover:bg-amber-600/45 cursor-pointer"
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
                    className="py-2.5 px-3 rounded-lg bg-orange-950/60 border border-orange-400/60 text-orange-100 font-bold text-xs hover:bg-orange-900/70 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ArrowDownCircle className="w-4 h-4" />
                    下潛第 {delve.depth + 1} 層（耗 1 火把）
                  </button>
                )}
                <button
                  type="button"
                  onClick={delveExtract}
                  className={`py-2.5 px-3 rounded-lg bg-emerald-950/60 border border-emerald-400/60 text-emerald-100 font-bold text-xs hover:bg-emerald-900/70 flex items-center justify-center gap-1.5 cursor-pointer ${
                    delve.depth >= delve.maxDepth ? 'col-span-2' : ''
                  }`}
                >
                  <DoorOpen className="w-4 h-4" />
                  見好就收：帶戰利品撤回地面
                </button>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-stone-400">深潛記錄</div>
            {delve.log
              .slice()
              .reverse()
              .map((line, i) => (
                <div
                  key={i}
                  className="text-xs text-stone-300 bg-stone-950/60 border border-stone-800/80 rounded p-2"
                >
                  {line}
                </div>
              ))}
          </div>
        </div>
      </section>
    );
  }

  // ================= MODE 3: 2D6 ENCOUNTER MODAL CARD =================
  if (world.activeEncounter) {
    const enc = world.activeEncounter;
    return (
      <section className="w-full lg:w-[420px] shrink-0 h-full parchment-panel border-y-0 border-x-0 lg:border-l flex flex-col overflow-hidden">
        <div className="p-4 border-b border-amber-500/25 bg-amber-950/20">
          <div className="text-[11px] text-amber-400 font-bold uppercase">冒險遭遇與抉擇</div>
          <h2 className="font-chronicle font-bold text-xl text-amber-100 mt-1">{enc.title}</h2>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <p className="text-sm text-stone-200 leading-relaxed whitespace-pre-line">{enc.description}</p>

          {enc.rollSummary && (
            <div className="bg-amber-950/40 border border-amber-400/40 rounded-lg px-3 py-2 text-xs font-numeric text-amber-200">
              🎲 {enc.rollSummary}
            </div>
          )}

          {enc.finished ? (
            <div className="space-y-3">
              <div className="bg-stone-950/80 border border-amber-500/30 rounded-lg p-3.5 text-sm text-amber-100 leading-relaxed">
                {enc.resolvedText}
              </div>
              <button
                type="button"
                onClick={() => encounterChoose('leave')}
                className="w-full py-2.5 rounded-lg bg-amber-600/30 border border-amber-400 text-amber-100 font-bold text-sm cursor-pointer"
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
                  className="w-full text-left p-3 rounded-lg bg-stone-950/80 border border-amber-500/25 hover:border-amber-400 hover:bg-stone-900 transition cursor-pointer"
                >
                  <div className="font-bold text-sm text-amber-100">{ch.label}</div>
                  <div className="text-[11px] text-stone-400 mt-0.5">{ch.hint}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>
    );
  }

  // ================= MODE 4: LIVING PERSISTENT NPC 5-ACTION CHAT =================
  const site = tile.site;
  const isSettlement = Boolean(site && SITE_TYPE_LABELS[site.type].category === 'settlement');
  const siteNpcs = site && isSettlement ? getSiteNpcs(world, site) : [];
  const activeNpc = world.activeNpcId
    ? siteNpcs.find((n) => n.id === world.activeNpcId) ?? world.notableNpcs[world.activeNpcId]
    : null;

  if (activeNpc) {
    return (
      <section className="w-full lg:w-[420px] shrink-0 h-full parchment-panel border-y-0 border-x-0 lg:border-l flex flex-col overflow-hidden">
        <div className="p-4 border-b border-amber-500/25 bg-stone-950/80 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <RaceCrest race={activeNpc.race} size={50} />
            <div>
              <h2 className="font-chronicle font-bold text-lg text-amber-100">{activeNpc.name}</h2>
              <div className="text-xs text-stone-400">
                {RACES[activeNpc.race].name}・{activeNpc.roleLabel}・{activeNpc.age} 歲
              </div>
              <div className="text-[11px] text-amber-300/90 mt-0.5">
                性格：{activeNpc.personality} ｜ 態度：{activeNpc.attitude}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={closeNpcChat}
            className="px-2.5 py-1 rounded border border-stone-700 text-xs text-stone-300 hover:border-amber-400 cursor-pointer"
          >
            返回聚落
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => runNpcAction(activeNpc.id, 'ask_unknown')}
              className="col-span-2 p-2.5 rounded-lg bg-amber-950/45 border border-amber-400/55 hover:bg-amber-900/50 text-left cursor-pointer"
            >
              <div className="font-bold text-amber-100">打聽你不知道的秘密情報（知識不對稱過濾）</div>
              <div className="text-[10px] text-amber-200/80 mt-0.5">
                只吐露你尚未得知的真實地點座標、失落聖物下落或遺忘巨獸弱點！
              </div>
            </button>

            <button
              type="button"
              onClick={() => runNpcAction(activeNpc.id, 'ask_history')}
              className="p-2.5 rounded-lg bg-stone-900 border border-stone-700 hover:border-amber-400 text-left cursor-pointer"
            >
              <div className="font-bold text-stone-100">談論世局與前代往事</div>
              <div className="text-[10px] text-stone-400">戰報／長壽者跨世代回憶</div>
            </button>

            <button
              type="button"
              onClick={() => runNpcAction(activeNpc.id, 'personal_favor')}
              className="p-2.5 rounded-lg bg-stone-900 border border-stone-700 hover:border-amber-400 text-left cursor-pointer"
            >
              <div className="font-bold text-stone-100">詢問私人請託</div>
              <div className="text-[10px] text-stone-400">接取專屬個人任務</div>
            </button>

            <button
              type="button"
              onClick={() => runNpcAction(activeNpc.id, 'persuade')}
              className="p-2 rounded-lg bg-stone-900 border border-sky-500/35 hover:border-sky-400 text-left cursor-pointer"
            >
              <div className="font-bold text-sky-200">2d6 魅力說服</div>
              <div className="text-[10px] text-stone-400">提升好感與榮耀</div>
            </button>

            <button
              type="button"
              onClick={() => runNpcAction(activeNpc.id, 'bribe')}
              className="p-2 rounded-lg bg-stone-900 border border-amber-500/35 hover:border-amber-400 text-left cursor-pointer"
            >
              <div className="font-bold text-amber-200">賄賂打點（15 金）</div>
              <div className="text-[10px] text-stone-400">立刻鬆口吐露情報</div>
            </button>

            <button
              type="button"
              onClick={() => runNpcAction(activeNpc.id, 'intimidate')}
              className="p-2 rounded-lg bg-stone-900 border border-rose-500/35 hover:border-rose-400 text-left cursor-pointer"
            >
              <div className="font-bold text-rose-200">2d6 武勇威嚇</div>
              <div className="text-[10px] text-stone-400">逼出情報但 +6 惡名</div>
            </button>

            <button
              type="button"
              onClick={() => runNpcAction(activeNpc.id, 'recruit')}
              className="p-2 rounded-lg bg-emerald-950/40 border border-emerald-500/40 hover:border-emerald-300 text-left cursor-pointer"
            >
              <div className="font-bold text-emerald-200">延攬成為隨從</div>
              <div className="text-[10px] text-stone-400">
                {activeNpc.recruitable ? '有機會招募同行' : '試探同行意願'}
              </div>
            </button>
          </div>

          <div className="gold-divider" />
          <div className="space-y-2">
            <div className="text-[11px] font-bold text-stone-400">最近對話與情報紀錄</div>
            {world.logs.slice(0, 6).map((l) => (
              <div key={l.id} className="bg-stone-950/75 border border-stone-800 rounded-lg p-2.5 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-amber-200">{l.headline}</span>
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-stone-900 text-stone-400">
                    {l.source === 'ai' ? 'Gemini AI' : '程序化'}
                  </span>
                </div>
                {l.dialogue && (
                  <p className="text-amber-100/95 italic border-l-2 border-amber-500/50 pl-2">
                    {l.dialogue}
                  </p>
                )}
                <p className="text-[11px] text-stone-400">{l.text}</p>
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
    <section className="w-full lg:w-[420px] shrink-0 h-full parchment-panel border-y-0 border-x-0 lg:border-l flex flex-col overflow-hidden">
      {/* Contextual Top Interactive Area */}
      {site && isSettlement && marketCtx ? (
        <div className="border-b border-amber-500/25 flex flex-col max-h-[64%] lg:max-h-[58%]">
          <div className="p-3 bg-gradient-to-r from-amber-950/40 to-stone-950 border-b border-amber-500/20">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-amber-400">
                活體聚落・{SITE_TYPE_LABELS[site.type].name}
              </span>
              {marketCtx.underSiege && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-600/30 border border-rose-400 text-rose-200 font-bold">
                  圍城中！物價暴漲
                </span>
              )}
            </div>
            <h2 className="font-chronicle font-bold text-lg text-amber-100">{site.name}</h2>
            <div className="text-[11px] text-stone-400 mt-0.5">{marketCtx.priceTagSummary}</div>
          </div>

          <div className="grid grid-cols-4 border-b border-amber-500/20 text-[11px]">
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
                    ? 'bg-amber-500/15 text-amber-200 font-bold border-b-2 border-amber-400'
                    : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                <Icon className="w-3 h-3" /> {label}
              </button>
            ))}
          </div>

          <div className="overflow-y-auto p-3 space-y-2 text-xs">
            {townTab === 'npcs' && (
              <div className="space-y-2">
                <div className="text-[11px] text-stone-400">
                  每位居民都掌握不同視角的未知情報，長壽種族更會跨世代記住你！
                </div>
                {siteNpcs.map((npc) => (
                  <button
                    key={npc.id}
                    type="button"
                    onClick={() => openNpcChat(npc.id)}
                    className="w-full p-2.5 rounded-lg bg-stone-950/75 border border-amber-500/20 hover:border-amber-400 flex items-center gap-2.5 text-left cursor-pointer transition"
                  >
                    <RaceCrest race={npc.race} size={36} />
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-amber-100">
                        {npc.name}{' '}
                        <span className="text-[10px] font-normal text-amber-400/90">
                          [{npc.roleLabel}]
                        </span>
                      </div>
                      <div className="text-[10px] text-stone-400">
                        {RACES[npc.race].name}・{npc.age} 歲・{npc.personality}
                      </div>
                    </div>
                    <span className="text-[10px] text-amber-300 shrink-0">交談 →</span>
                  </button>
                ))}
              </div>
            )}

            {townTab === 'market' && (
              <div className="space-y-2.5">
                {marketCtx.blackMarketOpen && (
                  <div className="bg-purple-950/35 border border-purple-500/40 rounded px-2.5 py-1.5 text-[11px] text-purple-200">
                    ★ 暗巷黑市已向你敞開（因高惡名或異族門路，可購入秘法卷軸與高價轉售星核！）
                  </div>
                )}
                <div className="text-[11px] font-bold text-amber-300">探險求生與戰術消耗品</div>
                <div className="space-y-1">
                  {(Object.keys(CONSUMABLES) as ConsumableId[]).map((cid) => {
                    const buy = getConsumableBuyPrice(cid, marketCtx);
                    const sell = getConsumableSellPrice(cid, marketCtx);
                    const owned = hero.consumables[cid] ?? 0;
                    return (
                      <div
                        key={cid}
                        className="flex items-center justify-between bg-stone-950/70 border border-stone-800 rounded px-2 py-1.5"
                      >
                        <div>
                          <span className="text-stone-200 font-bold">{CONSUMABLES[cid].name}</span>
                          <span className="text-[10px] text-stone-400 ml-1.5">持有 {owned}</span>
                        </div>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => buyConsumable(site, cid)}
                            className="px-2 py-0.5 rounded bg-amber-600/25 border border-amber-500/40 text-amber-200 font-numeric text-[10px] cursor-pointer"
                          >
                            買 {buy}金
                          </button>
                          {owned > 0 && (
                            <button
                              type="button"
                              onClick={() => sellConsumable(site, cid)}
                              className="px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 font-numeric text-[10px] cursor-pointer"
                            >
                              賣 {sell}金
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="text-[11px] font-bold text-purple-300 pt-1">秘法卷軸</div>
                <div className="space-y-1">
                  {(Object.keys(SCROLLS) as ScrollId[]).map((sid) => {
                    const buy = getScrollBuyPrice(sid, marketCtx);
                    return (
                      <div
                        key={sid}
                        className="flex items-center justify-between bg-stone-950/70 border border-purple-500/20 rounded px-2 py-1.5"
                      >
                        <span className="text-purple-200">{SCROLLS[sid].name}</span>
                        <button
                          type="button"
                          onClick={() => buyScroll(site, sid)}
                          className="px-2 py-0.5 rounded bg-purple-600/30 border border-purple-400/45 text-purple-100 font-numeric text-[10px] cursor-pointer"
                        >
                          買 {buy}金
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div className="text-[11px] font-bold text-amber-300 pt-1">區域特產與戰利素材貿易</div>
                <div className="space-y-1">
                  {(Object.keys(TRADE_GOODS) as TradeGoodId[]).map((gid) => {
                    const { buy, sell, demandLabel } = getTradeGoodPrices(gid, marketCtx);
                    const owned = hero.tradeGoods[gid] ?? 0;
                    return (
                      <div
                        key={gid}
                        className="flex items-center justify-between bg-stone-950/70 border border-stone-800 rounded px-2 py-1.5"
                      >
                        <div>
                          <div className="text-stone-200">
                            {TRADE_GOODS[gid].name} <span className="text-[10px] text-amber-400">({demandLabel})</span>
                          </div>
                          <div className="text-[10px] text-stone-500">持有 {owned}</div>
                        </div>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => buyTradeGood(site, gid)}
                            className="px-2 py-0.5 rounded bg-stone-800 border border-stone-600 text-stone-200 font-numeric text-[10px] cursor-pointer"
                          >
                            買 {buy}
                          </button>
                          {owned > 0 && (
                            <button
                              type="button"
                              onClick={() => sellTradeGood(site, gid)}
                              className="px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 font-numeric text-[10px] cursor-pointer"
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
                    <div className="text-[11px] font-bold text-stone-400">出售行囊多餘裝備</div>
                    {hero.inventory.map((it) => (
                      <div
                        key={it.id}
                        className="flex items-center justify-between bg-stone-950/70 border border-stone-800 rounded px-2 py-1"
                      >
                        <span className="text-stone-300 truncate">{it.name}</span>
                        <button
                          type="button"
                          onClick={() => sellInventoryItem(site, it.id)}
                          className="px-2 py-0.5 rounded bg-amber-950/50 border border-amber-500/35 text-amber-200 text-[10px] cursor-pointer"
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
                  className="w-full p-2.5 rounded-lg bg-emerald-950/45 border border-emerald-500/45 hover:bg-emerald-900/50 text-left flex items-center justify-between cursor-pointer"
                >
                  <div>
                    <div className="font-bold text-emerald-200 inline-flex items-center gap-1.5">
                      <Users className="w-4 h-4" /> 在酒館招募具名冒險隨從
                    </div>
                    <div className="text-[10px] text-emerald-300/80">
                      招募 1 名異質種族隨從（最多 2 人；傭兵隊長享 7 折＋忠誠加成）
                    </div>
                  </div>
                  <span className="text-xs font-bold text-emerald-200">招募</span>
                </button>

                <div className="text-[11px] font-bold text-amber-300">據點懸賞板（掛鉤活體戰爭與地城）</div>
                {bounties.map((b) => {
                  const accepted = world.quests.some((q) => q.id === b.id);
                  return (
                    <div
                      key={b.id}
                      className="bg-stone-950/75 border border-amber-500/20 rounded-lg p-2.5 space-y-1"
                    >
                      <div className="font-bold text-amber-100">{b.title}</div>
                      <p className="text-[11px] text-stone-400">{b.description}</p>
                      <div className="flex items-center justify-between pt-1">
                        <span className="font-numeric text-[11px] text-amber-300">
                          賞金 {b.rewardGold} 金・名望 +{b.rewardRenown}
                        </span>
                        <button
                          type="button"
                          disabled={accepted}
                          onClick={() => acceptTownBounty(b)}
                          className="px-2.5 py-1 rounded bg-amber-600/30 border border-amber-400/55 text-amber-100 text-[11px] font-bold disabled:opacity-40 cursor-pointer"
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
                  className="w-full p-2.5 rounded-lg bg-stone-900 border border-amber-500/35 hover:border-amber-400 flex items-center justify-between cursor-pointer"
                >
                  <div className="text-left">
                    <div className="font-bold text-amber-100">旅店整補療傷（2 日）</div>
                    <div className="text-[10px] text-stone-400">全隊生命與耐力全滿、止血解毒、隨從忠誠 +6</div>
                  </div>
                  <span className="font-numeric text-amber-300 font-bold">
                    {site.type === 'village' ? 12 : 18} 金
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => buyScoutIntel(site)}
                  className="w-full p-2.5 rounded-lg bg-stone-900 border border-sky-500/35 hover:border-sky-400 flex items-center justify-between cursor-pointer"
                >
                  <div className="text-left">
                    <div className="font-bold text-sky-200">向斥候購買邊境星圖</div>
                    <div className="text-[10px] text-stone-400">立刻驅散周圍半徑 5 格戰爭迷霧</div>
                  </div>
                  <span className="font-numeric text-sky-300 font-bold">20 金</span>
                </button>

                {site.type === 'citadel' && (
                  <div className="bg-amber-950/30 border border-amber-500/40 rounded-lg p-3 space-y-2">
                    <div className="font-bold text-amber-200 flex items-center gap-1.5">
                      <Hammer className="w-4 h-4" /> 主城鍛爐：鑄造世代傳家寶
                    </div>
                    <p className="text-[11px] text-stone-300">
                      耗費 85 金幣 ＋ 1 份「深坑秘銀礦」或「巨獸畸變鱗骨」，將主手武器重鑄為可跨世代銘記的傳家神兵！
                    </p>
                    <div className="flex gap-1.5">
                      <input
                        value={heirloomName}
                        onChange={(e) => setHeirloomName(e.target.value)}
                        placeholder="親手為傳家寶命名（如：碎龍誓刃）"
                        className="flex-1 bg-stone-950 border border-amber-500/30 rounded px-2.5 py-1.5 text-xs text-amber-100"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          forgeHeirloomAtCitadel(site, heirloomName);
                          setHeirloomName('');
                        }}
                        className="px-3 py-1.5 rounded bg-amber-600/40 border border-amber-400 text-amber-100 font-bold text-xs cursor-pointer"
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
        /* Non-settlement tile interactive action banner */
        (site || tile.activeWar || tile.activeThreat) && (
          <div className="p-3.5 bg-gradient-to-r from-amber-950/45 to-stone-950 border-b border-amber-500/30 space-y-2">
            <div className="text-[11px] font-bold text-amber-400">
              {site
                ? `${SITE_TYPE_LABELS[site.type].name}・異化階級 ${site.frontierTier}`
                : tile.activeWar
                  ? '活體戰火前線'
                  : '世界危機據點'}
            </div>
            <div className="font-chronicle font-bold text-lg text-amber-100">
              {site?.name ?? tile.activeWar?.name ?? tile.activeThreat?.name}
            </div>
            <p className="text-xs text-stone-300 leading-relaxed">
              {site?.loreSummary ?? tile.activeThreat?.description ?? '戰鼓震天，兩族軍陣正於此對峙！'}
            </p>
            <button
              type="button"
              onClick={interactCurrentSite}
              className="w-full py-2.5 rounded-lg bg-gradient-to-r from-amber-600 to-yellow-600 text-stone-950 font-chronicle font-bold text-sm hover:brightness-110 cursor-pointer"
            >
              {site && SITE_TYPE_LABELS[site.type].category === 'dungeon'
                ? `點燃火把・深入「${site.name}」多層地城（最深 ${site.maxDepth ?? 3} 層）`
                : `探索／介入「${site?.name ?? tile.activeWar?.name ?? '此處事件'}」 →`}
            </button>
          </div>
        )
      )}

      {/* Living Adventure Chronicle Stream */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <div className="px-3.5 py-2 border-b border-amber-500/15 flex items-center justify-between text-[11px] text-stone-400">
          <span className="inline-flex items-center gap-1.5 font-bold text-amber-300/90">
            <BookOpen className="w-3.5 h-3.5" /> 冒險日誌與動態記事
          </span>
          <span className="inline-flex items-center gap-1 font-numeric">
            <Coins className="w-3 h-3 text-amber-400" /> 遺產庫 {world.legacyVaultGold}金
          </span>
        </div>
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {world.logs.map((entry) => (
            <div
              key={entry.id}
              className={`rounded-lg p-2.5 border text-xs space-y-1 ${
                entry.tone === 'legacy'
                  ? 'bg-amber-950/25 border-amber-500/35'
                  : entry.tone === 'combat'
                    ? 'bg-rose-950/20 border-rose-500/25'
                    : entry.tone === 'npc'
                      ? 'bg-sky-950/20 border-sky-500/25'
                      : 'bg-stone-950/70 border-stone-800/90'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-amber-100">{entry.headline}</span>
                <span className="text-[10px] font-numeric text-stone-500 shrink-0">
                  Y{entry.year}・D{entry.day} {entry.source === 'ai' ? '✨AI' : ''}
                </span>
              </div>
              {entry.dialogue && (
                <p className="text-amber-200/95 italic border-l-2 border-amber-500/50 pl-2 leading-relaxed">
                  {entry.dialogue}
                </p>
              )}
              <p className="text-stone-300 leading-relaxed">{entry.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
