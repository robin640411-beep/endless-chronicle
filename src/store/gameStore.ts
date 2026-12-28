import { create } from 'zustand';
import { sfx } from '../audio/sfx';
import { spawnBiomeEnemy } from '../engine/bestiary';
import { executeCombatTurn, startCombat, type CombatAction } from '../engine/combat';
import { descendDelve, extractFromDelve, resolveDelveRoom, startDelve } from '../engine/delve';
import { buildTileEncounter, resolveEncounterChoice } from '../engine/encounters';
import { coordKey, hexDistance } from '../engine/hexMath';
import { CONSUMABLES, SCROLLS, TRADE_GOODS } from '../engine/items';
import {
  concludeHeroJourney,
  enterLegendsMode,
  exportChronicleMarkdown,
  resumeAdventureFromLegends,
  selectHeirAndContinue,
} from '../engine/legacy';
import {
  ARCANE_SPELLS,
  forgeHeirloomWeapon,
  getConsumableBuyPrice,
  getConsumableSellPrice,
  getEffectiveSpellCorruption,
  getMarketContext,
  getScrollBuyPrice,
  getTradeGoodPrices,
} from '../engine/magicAndEconomy';
import { getSiteNpcs, performNpcAction, type NpcActionKind } from '../engine/npcs';
import { RACES } from '../engine/racesAndClasses';
import { BIOME_INFO, SITE_TYPE_LABELS } from '../engine/regions';
import { createRng } from '../engine/rng';
import { advanceWorldTime, generateTownBounties, pushLog } from '../engine/simulation';
import type {
  ConsumableId,
  HexCoord,
  Item,
  NarrativeSettings,
  Quest,
  ScrollId,
  SiteDefinition,
  TradeGoodId,
  WorldState,
} from '../engine/types';
import {
  createNewWorld,
  generateCompanion,
  getHexTile,
  revealAround,
  type CreateWorldOptions,
} from '../engine/worldGen';
import { enhanceNarrativeWithAi } from '../narrative/narrativeService';
import { buildTravelSnapshot } from '../narrative/offlineNarrator';
import {
  clearSavedWorld,
  downloadTextFile,
  loadSettings,
  loadWorldFromDb,
  parseImportedWorldJson,
  saveSettings,
  saveWorldToDb,
} from './persistence';

function cloneWorld(w: WorldState): WorldState {
  return structuredClone(w);
}

interface GameStoreState {
  world: WorldState | null;
  hydrated: boolean;
  cameraTarget: HexCoord | null;
  cameraRequestNonce: number;
  settings: NarrativeSettings;
  showSettings: boolean;
  showLegendsOverlay: boolean;
  showGenesisModal: boolean;
  lastToast: string | null;

  hydrate: () => Promise<void>;
  startNewWorld: (opts: CreateWorldOptions) => void;
  resetToGenesis: () => void;
  focusCameraOn: (hex: HexCoord) => void;
  setShowSettings: (v: boolean) => void;
  setShowLegendsOverlay: (v: boolean) => void;
  updateSettings: (patch: Partial<NarrativeSettings>) => void;
  clearToast: () => void;

  // Core exploration
  moveToHex: (target: HexCoord) => void;
  campAndRest: () => void;
  useExploreConsumable: (id: ConsumableId) => void;
  useExploreScroll: (id: ScrollId) => void;
  castExploreSpell: () => void;
  equipItem: (itemId: string) => void;
  setCompanionTactic: (compId: string, tactic: 'assist' | 'guard' | 'support') => void;
  dismissCompanion: (compId: string) => void;

  // Sites, Town, Economy, NPCs
  interactCurrentSite: () => void;
  openNpcChat: (npcId: string) => void;
  closeNpcChat: () => void;
  runNpcAction: (npcId: string, action: NpcActionKind) => void;
  buyConsumable: (site: SiteDefinition, id: ConsumableId) => void;
  sellConsumable: (site: SiteDefinition, id: ConsumableId) => void;
  buyScroll: (site: SiteDefinition, id: ScrollId) => void;
  buyTradeGood: (site: SiteDefinition, id: TradeGoodId) => void;
  sellTradeGood: (site: SiteDefinition, id: TradeGoodId) => void;
  sellInventoryItem: (site: SiteDefinition, itemId: string) => void;
  restAtTownInn: (site: SiteDefinition) => void;
  recruitTavernCompanion: (site: SiteDefinition) => void;
  acceptTownBounty: (quest: Quest) => void;
  forgeHeirloomAtCitadel: (site: SiteDefinition, customName: string) => void;
  buyScoutIntel: (site: SiteDefinition) => void;

  // Delve, Combat, Encounter
  delveAction: (action: 'engage' | 'careful' | 'bypass') => void;
  delveDescend: () => void;
  delveExtract: () => void;
  combatAction: (action: CombatAction) => void;
  encounterChoose: (choiceId: string) => void;

  // Mortality, Succession & End-Anytime Legends Mode
  retireHeroNow: () => void;
  chooseHeir: (candidateId: string, customName?: string) => void;
  endGameIntoLegends: () => void;
  resumeFromLegends: () => void;
  exportWorldJson: () => void;
  exportChronicleMd: () => void;
  importWorldJson: (raw: string) => boolean;
}

export const useGameStore = create<GameStoreState>((set, get) => {
  const commit = (next: WorldState, toast?: string) => {
    set({
      world: next,
      lastToast: toast ?? get().lastToast,
    });
    saveWorldToDb(next).catch(() => {});
  };

  return {
    world: null,
    hydrated: false,
    cameraTarget: null,
    cameraRequestNonce: 0,
    settings: loadSettings(),
    showSettings: false,
    showLegendsOverlay: false,
    showGenesisModal: false,
    lastToast: null,

    hydrate: async () => {
      const settings = loadSettings();
      sfx.enabled = settings.soundEnabled;
      const saved = await loadWorldFromDb();
      set({
        world: saved,
        settings,
        hydrated: true,
        cameraTarget: saved ? { ...saved.hero.hex } : null,
      });
    },

    startNewWorld: (opts) => {
      const next = createNewWorld(opts);
      sfx.toll();
      set({
        world: next,
        showGenesisModal: false,
        showLegendsOverlay: false,
        cameraTarget: { ...next.hero.hex },
        cameraRequestNonce: get().cameraRequestNonce + 1,
        lastToast: `創世完成！歡迎踏入「${next.mythos.worldName}」`,
      });
      saveWorldToDb(next).catch(() => {});
    },

    resetToGenesis: () => {
      clearSavedWorld().catch(() => {});
      set({ world: null, showSettings: false, showLegendsOverlay: false });
    },

    focusCameraOn: (hex) => {
      set({
        cameraTarget: { ...hex },
        cameraRequestNonce: get().cameraRequestNonce + 1,
      });
    },

    setShowSettings: (v) => set({ showSettings: v }),
    setShowLegendsOverlay: (v) => set({ showLegendsOverlay: v }),

    updateSettings: (patch) => {
      const next = { ...get().settings, ...patch };
      sfx.enabled = next.soundEnabled;
      saveSettings(next);
      set({ settings: next });
    },

    clearToast: () => set({ lastToast: null }),

    moveToHex: (target) => {
      const current = get().world;
      if (!current || current.worldMode !== 'adventuring') return;
      if (current.activeCombat || current.activeDelve || current.activeEncounter) return;
      if (hexDistance(current.hero.hex, target) !== 1) return;

      const world = cloneWorld(current);
      world.activeNpcId = null;
      world.hero.hex = { ...target };

      const tile = getHexTile(world, target.q, target.r);
      const biome = BIOME_INFO[tile.biome];
      const travelDays = tile.isRoad ? 1 : biome.travelDays;
      world.discovered = revealAround(
        world.discovered,
        target,
        RACES[world.hero.race].visionRadius,
      );

      // Complete scouting quests if arrived
      for (const q of world.quests) {
        if (
          !q.completed &&
          (q.kind === 'scout_frontier' || q.kind === 'personal_favor') &&
          hexDistance(q.targetHex, target) <= 1
        ) {
          q.completed = true;
          world.hero.gold += q.rewardGold;
          world.hero.reputation.renown += q.rewardRenown;
          pushLog(world, `委託達成：${q.title}`, `完成勘查並獲得 ${q.rewardGold} 金幣與 ${q.rewardRenown} 名望！`, 'legacy');
        }
      }

      const tick = advanceWorldTime(world, travelDays, true);
      for (const n of tick.worldNews) {
        pushLog(world, '世界動態', n, 'lore');
      }

      if (tick.diedOfOldAge) {
        sfx.toll();
        concludeHeroJourney(world, 'aged', `享年 ${world.hero.age} 歲，於跋涉荒野時壽終正寢`);
        commit(world, '英雄已壽終正寢，進入世代交接。');
        return;
      }
      if (tick.diedOfStarvation) {
        sfx.toll();
        concludeHeroJourney(world, 'fallen', '於荒野斷糧飢餓而死');
        commit(world, '斷糧倒臥荒野，進入世代交接。');
        return;
      }
      if (tick.diedOfCorruption) {
        sfx.toll();
        concludeHeroJourney(world, 'corrupted');
        commit(world, '深淵腐化破百！你化為後世的墮落魔頭……');
        return;
      }

      sfx.step();
      const snapshot = buildTravelSnapshot(world, tile);
      const logId = pushLog(world, snapshot.baseHeadline, snapshot.baseProse, tile.site ? 'lore' : 'info');

      // Check immediate encounter or wilderness ambush (not on safe settlements!)
      const isSettlement = tile.site && SITE_TYPE_LABELS[tile.site.type].category === 'settlement';
      if (!isSettlement) {
        const rng = createRng(`${world.seed}::step::${tile.key}::${world.totalDaysElapsed}`);
        if (tile.activeWar || tile.activeThreat || tile.site?.type === 'titan_lair' || tile.site?.type === 'corrupted_citadel') {
          const enc = buildTileEncounter(world, tile);
          if (enc) {
            world.activeEncounter = enc;
            sfx.discover();
          }
        } else if (!tile.site) {
          const ambushChance = tile.isRoad ? 0.14 : 0.24 + biome.dangerBase * 0.03;
          if (rng.chance(ambushChance)) {
            const faction = world.factions.find((f) => f.id === tile.controllingFactionId);
            const { enemy, description } = spawnBiomeEnemy(
              world,
              tile.biome,
              tile.frontierTier,
              rng,
              faction,
            );
            startCombat(world, enemy, description, 'wilderness');
            sfx.hit();
          } else if (rng.chance(0.16)) {
            const enc = buildTileEncounter(world, tile);
            if (enc) {
              world.activeEncounter = enc;
              sfx.discover();
            }
          }
        }
      }

      commit(world);
      set({ cameraTarget: { ...target }, cameraRequestNonce: get().cameraRequestNonce + 1 });

      // Optional async Gemini AI narrative upgrade (non-blocking!)
      const settings = get().settings;
      if (settings.mode === 'ai') {
        enhanceNarrativeWithAi(snapshot, settings).then((res) => {
          if (res.source !== 'ai') return;
          const latest = get().world;
          if (!latest) return;
          const updated = cloneWorld(latest);
          const entry = updated.logs.find((l) => l.id === logId);
          if (entry) {
            entry.headline = res.headline;
            entry.text = res.prose;
            if (res.dialogue) entry.dialogue = res.dialogue;
            entry.source = 'ai';
            commit(updated);
          }
        });
      }
    },

    campAndRest: () => {
      const current = get().world;
      if (!current || current.worldMode !== 'adventuring') return;
      if (current.activeCombat || current.activeDelve || current.activeEncounter) return;
      const world = cloneWorld(current);
      const hero = world.hero;
      const raceDef = RACES[hero.race];

      if (!raceDef.needsArcaneRepair) {
        if (hero.consumables.rations <= 0) {
          set({ lastToast: '沒有乾糧無法紮營回復，請前往聚落補給！' });
          return;
        }
        hero.consumables.rations -= 1;
        const heal = raceDef.id === 'lizardfolk' ? 18 : 12;
        hero.hp = Math.min(hero.maxHp, hero.hp + heal);
      } else {
        // Hollowforged cannot heal HP with rations, only stamina & slight meditation
        hero.stamina = hero.maxStamina;
      }

      hero.stamina = hero.maxStamina;
      hero.bleeding = 0;
      if (hero.classId === 'templar') {
        hero.corruption = Math.max(0, hero.corruption - 6);
      }
      for (const c of hero.companions) {
        if (c.alive && !c.deserted) c.hp = Math.min(c.maxHp, c.hp + 10);
      }

      const tick = advanceWorldTime(world, 2, false);
      if (tick.diedOfOldAge) {
        concludeHeroJourney(world, 'aged');
        commit(world, '英雄於營火旁安詳離世。');
        return;
      }

      const msg = raceDef.needsArcaneRepair
        ? '不眠鑄骸無法藉乾糧自癒（請使用「淨化藥劑」或造訪「神壇」修補石骸）；耐力已回滿。'
        : `消耗 1 份乾糧紮營休整 2 日：回復生命與耐力${hero.classId === 'templar' ? '，聖殿苦行額外淨化 6 點腐化' : ''}。`;
      pushLog(world, '荒野紮營休整', msg, 'info');
      sfx.discover();
      commit(world, msg);
    },

    useExploreConsumable: (id) => {
      const current = get().world;
      if (!current || current.activeCombat) return;
      const world = cloneWorld(current);
      const hero = world.hero;
      if ((hero.consumables[id] ?? 0) <= 0) return;

      if (id === 'bandage') {
        hero.consumables.bandage -= 1;
        hero.bleeding = 0;
        hero.hp = Math.min(hero.maxHp, hero.hp + 12);
        pushLog(world, '使用止血繃帶', '包紮傷口止血並回復 12 點生命。', 'info');
      } else if (id === 'elixir') {
        hero.consumables.elixir -= 1;
        hero.poisoned = 0;
        hero.corruption = Math.max(0, hero.corruption - 14);
        if (RACES[hero.race].needsArcaneRepair) {
          hero.hp = Math.min(hero.maxHp, hero.hp + 14);
        }
        pushLog(world, '使用淨化藥劑', '驅散劇毒並淨化 14 點深淵腐化！', 'info');
      } else if (id === 'rations') {
        if (RACES[hero.race].needsArcaneRepair) {
          set({ lastToast: '不眠鑄骸無法進食普通乾糧！請使用淨化藥劑或造訪神壇。' });
          return;
        }
        hero.consumables.rations -= 1;
        hero.hp = Math.min(hero.maxHp, hero.hp + 6);
        hero.stamina = hero.maxStamina;
        pushLog(world, '享用乾糧', '補充體力（生命 +6，耐力全滿）。', 'info');
      }
      sfx.discover();
      commit(world);
    },

    useExploreScroll: (id) => {
      const current = get().world;
      if (!current || current.activeCombat || current.activeDelve) return;
      const world = cloneWorld(current);
      const hero = world.hero;
      if ((hero.scrolls[id] ?? 0) <= 0) return;

      if (id === 'scrying_scroll') {
        hero.scrolls.scrying_scroll -= 1;
        world.discovered = revealAround(world.discovered, hero.hex, 4);
        pushLog(world, '展開星圖探視卷軸', '星光驅散了周圍半徑 4 格的所有戰爭迷霧！', 'lore');
        sfx.discover();
        commit(world, '星圖卷軸揭露周圍 4 格迷霧！');
      } else if (id === 'recall_scroll') {
        hero.scrolls.recall_scroll -= 1;
        hero.hex = { q: 0, r: 0 };
        world.discovered = revealAround(world.discovered, hero.hex, RACES[hero.race].visionRadius);
        pushLog(world, '施展歸途空間卷軸', '空間折疊將你瞬間傳送回核心首都 (0, 0)！', 'lore');
        sfx.discover();
        commit(world, '瞬間傳送回核心古都！');
        set({ cameraTarget: { q: 0, r: 0 }, cameraRequestNonce: get().cameraRequestNonce + 1 });
      }
    },

    castExploreSpell: () => {
      const current = get().world;
      if (!current || current.activeCombat) return;
      if (!current.hero.knownSpells.includes('astral_sight')) return;
      const world = cloneWorld(current);
      const spell = ARCANE_SPELLS.astral_sight;
      if (world.hero.stamina < spell.staminaCost) {
        set({ lastToast: '耐力不足！' });
        return;
      }
      world.hero.stamina -= spell.staminaCost;
      const cCost = getEffectiveSpellCorruption(world.hero, world, spell.corruptionCost);
      world.hero.corruption = Math.min(100, world.hero.corruption + cCost);
      world.discovered = revealAround(world.discovered, world.hero.hex, 3);
      pushLog(world, '詠唱【星界窺視】', `透視周圍半徑 3 格迷霧（深淵腐化 +${cCost}）。`, 'lore');
      if (world.hero.corruption >= 100) {
        concludeHeroJourney(world, 'corrupted');
      }
      sfx.discover();
      commit(world);
    },

    equipItem: (itemId) => {
      const current = get().world;
      if (!current) return;
      const world = cloneWorld(current);
      const idx = world.hero.inventory.findIndex((i) => i.id === itemId);
      if (idx === -1) return;
      const item = world.hero.inventory[idx];
      world.hero.inventory.splice(idx, 1);
      if (item.slot === 'weapon') {
        world.hero.inventory.push(world.hero.weapon);
        world.hero.weapon = item;
      } else if (item.slot === 'armor') {
        world.hero.inventory.push(world.hero.armor);
        world.hero.armor = item;
      } else {
        if (world.hero.talisman) world.hero.inventory.push(world.hero.talisman);
        world.hero.talisman = item;
      }
      sfx.coin();
      commit(world, `已裝備【${item.name}】`);
    },

    setCompanionTactic: (compId, tactic) => {
      const current = get().world;
      if (!current) return;
      const world = cloneWorld(current);
      const comp = world.hero.companions.find((c) => c.id === compId);
      if (comp) {
        comp.tactic = tactic;
        commit(world);
      }
    },

    dismissCompanion: (compId) => {
      const current = get().world;
      if (!current) return;
      const world = cloneWorld(current);
      world.hero.companions = world.hero.companions.filter((c) => c.id !== compId);
      commit(world, '已遣散隨從。');
    },

    interactCurrentSite: () => {
      const current = get().world;
      if (!current || current.activeCombat || current.activeDelve || current.activeEncounter) return;
      const world = cloneWorld(current);
      const tile = getHexTile(world, world.hero.hex.q, world.hero.hex.r);
      const site = tile.site;

      if (site && SITE_TYPE_LABELS[site.type].category === 'dungeon') {
        startDelve(world, site);
        sfx.discover();
        commit(world);
        return;
      }

      const enc = buildTileEncounter(world, tile);
      if (enc) {
        world.activeEncounter = enc;
        sfx.discover();
        commit(world);
      }
    },

    openNpcChat: (npcId) => {
      const current = get().world;
      if (!current) return;
      const world = cloneWorld(current);
      world.activeNpcId = npcId;
      commit(world);
    },

    closeNpcChat: () => {
      const current = get().world;
      if (!current) return;
      const world = cloneWorld(current);
      world.activeNpcId = null;
      commit(world);
    },

    runNpcAction: (npcId, action) => {
      const current = get().world;
      if (!current) return;
      const world = cloneWorld(current);
      const tile = getHexTile(world, world.hero.hex.q, world.hero.hex.r);
      if (!tile.site) return;
      const npcs = getSiteNpcs(world, tile.site);
      const npc = npcs.find((n) => n.id === npcId) ?? world.notableNpcs[npcId];
      if (!npc) return;

      const res = performNpcAction(world, npc, action);
      if (res.rollSummary) sfx.dice();
      else sfx.discover();
      const logId = pushLog(
        world,
        res.headline,
        `${res.systemNote}${res.rollSummary ? `（${res.rollSummary}）` : ''}`,
        'npc',
        res.dialogue,
      );
      commit(world, res.headline);

      // Optional Gemini AI flavor polish for NPC dialogue
      const settings = get().settings;
      if (settings.mode === 'ai' && res.revealedFact) {
        enhanceNarrativeWithAi(
          {
            kind: 'npc_exchange',
            worldName: world.mythos.worldName,
            year: world.year,
            season: '當季',
            eraName: world.era.name,
            heroName: world.hero.name,
            heroRace: RACES[world.hero.race].name,
            heroClass: world.hero.classId,
            generation: world.hero.generation,
            deityNames: world.mythos.deities.map((d) => d.name),
            npcName: npc.name,
            npcRace: RACES[npc.race].name,
            npcRole: npc.roleLabel,
            npcPersonality: npc.personality,
            factSummary: res.revealedFact.detail,
            baseHeadline: res.headline,
            baseProse: res.systemNote,
            baseDialogue: res.dialogue,
          },
          settings,
        ).then((aiRes) => {
          if (aiRes.source !== 'ai') return;
          const latest = get().world;
          if (!latest) return;
          const u = cloneWorld(latest);
          const entry = u.logs.find((l) => l.id === logId);
          if (entry && aiRes.dialogue) {
            entry.dialogue = aiRes.dialogue;
            entry.source = 'ai';
            commit(u);
          }
        });
      }
    },

    buyConsumable: (site, id) => {
      const current = get().world;
      if (!current) return;
      const world = cloneWorld(current);
      const ctx = getMarketContext(world, site, world.siteStates[site.id]);
      const price = getConsumableBuyPrice(id, ctx);
      if (world.hero.gold < price) {
        set({ lastToast: `金幣不足（需要 ${price} 金）` });
        return;
      }
      world.hero.gold -= price;
      world.hero.consumables[id] = (world.hero.consumables[id] ?? 0) + 1;
      sfx.coin();
      commit(world, `購入「${CONSUMABLES[id].name}」(-${price} 金)`);
    },

    sellConsumable: (site, id) => {
      const current = get().world;
      if (!current) return;
      const world = cloneWorld(current);
      if ((world.hero.consumables[id] ?? 0) <= 0) return;
      const ctx = getMarketContext(world, site, world.siteStates[site.id]);
      const price = getConsumableSellPrice(id, ctx);
      world.hero.consumables[id] -= 1;
      world.hero.gold += price;
      sfx.coin();
      commit(world, `售出「${CONSUMABLES[id].name}」(+${price} 金)`);
    },

    buyScroll: (site, id) => {
      const current = get().world;
      if (!current) return;
      const world = cloneWorld(current);
      const ctx = getMarketContext(world, site, world.siteStates[site.id]);
      const price = getScrollBuyPrice(id, ctx);
      if (world.hero.gold < price) {
        set({ lastToast: `金幣不足（需要 ${price} 金）` });
        return;
      }
      world.hero.gold -= price;
      world.hero.scrolls[id] = (world.hero.scrolls[id] ?? 0) + 1;
      sfx.coin();
      commit(world, `購入「${SCROLLS[id].name}」(-${price} 金)`);
    },

    buyTradeGood: (site, id) => {
      const current = get().world;
      if (!current) return;
      const world = cloneWorld(current);
      const ctx = getMarketContext(world, site, world.siteStates[site.id]);
      const { buy } = getTradeGoodPrices(id, ctx);
      if (world.hero.gold < buy) {
        set({ lastToast: `金幣不足（需要 ${buy} 金）` });
        return;
      }
      world.hero.gold -= buy;
      world.hero.tradeGoods[id] = (world.hero.tradeGoods[id] ?? 0) + 1;
      sfx.coin();
      commit(world, `購入貨品「${TRADE_GOODS[id].name}」(-${buy} 金)`);
    },

    sellTradeGood: (site, id) => {
      const current = get().world;
      if (!current) return;
      const world = cloneWorld(current);
      if ((world.hero.tradeGoods[id] ?? 0) <= 0) return;
      const ctx = getMarketContext(world, site, world.siteStates[site.id]);
      const { sell } = getTradeGoodPrices(id, ctx);
      world.hero.tradeGoods[id] -= 1;
      world.hero.gold += sell;
      sfx.coin();
      commit(world, `售出「${TRADE_GOODS[id].name}」(+${sell} 金)`);
    },

    sellInventoryItem: (site, itemId) => {
      const current = get().world;
      if (!current) return;
      const world = cloneWorld(current);
      const idx = world.hero.inventory.findIndex((i) => i.id === itemId);
      if (idx === -1) return;
      const item: Item = world.hero.inventory[idx];
      const ctx = getMarketContext(world, site, world.siteStates[site.id]);
      const gain = Math.max(8, Math.round(item.value * ctx.sellMultiplier));
      world.hero.inventory.splice(idx, 1);
      world.hero.gold += gain;
      sfx.coin();
      commit(world, `售出【${item.name}】(+${gain} 金)`);
    },

    restAtTownInn: (site) => {
      const current = get().world;
      if (!current) return;
      const world = cloneWorld(current);
      const cost = site.type === 'village' ? 12 : 18;
      if (world.hero.gold < cost) {
        set({ lastToast: `旅店投宿需要 ${cost} 金幣` });
        return;
      }
      world.hero.gold -= cost;
      world.hero.hp = world.hero.maxHp;
      world.hero.stamina = world.hero.maxStamina;
      world.hero.bleeding = 0;
      world.hero.poisoned = 0;
      for (const c of world.hero.companions) {
        if (c.alive && !c.deserted) {
          c.hp = c.maxHp;
          c.loyalty = Math.min(100, c.loyalty + 6);
        }
      }
      advanceWorldTime(world, 2, false);
      pushLog(
        world,
        `於「${site.name}」旅店整補`,
        `花費 ${cost} 金幣飽餐暢飲並徹底療傷，全員恢復至巔峰狀態（隨從忠誠 +6）。`,
        'info',
      );
      sfx.discover();
      commit(world, '全員生命與耐力已回滿！');
    },

    recruitTavernCompanion: (site) => {
      const current = get().world;
      if (!current) return;
      const world = cloneWorld(current);
      const active = world.hero.companions.filter((c) => c.alive && !c.deserted);
      if (active.length >= 2) {
        set({ lastToast: '隨從已滿（最多 2 名存活隨從）' });
        return;
      }
      const faction = world.factions.find((f) => f.id === site.factionId);
      const rng = createRng(`${world.seed}::tavern_comp::${site.id}::${world.totalDaysElapsed}::${active.length}`);
      const comp = generateCompanion(
        rng,
        faction && rng.chance(0.5) ? faction.primaryRace : undefined,
        faction?.id,
        Math.max(1, site.frontierTier + 1),
        world.hero.classId === 'sellsword',
      );
      if (world.hero.classId === 'sellsword') {
        comp.loyalty = Math.min(100, comp.loyalty + 15);
      }
      if (world.hero.gold < comp.hireCost) {
        set({ lastToast: `招募「${comp.name}」需要 ${comp.hireCost} 金幣` });
        return;
      }
      world.hero.gold -= comp.hireCost;
      comp.upkeepPaidDay = world.totalDaysElapsed;
      world.hero.companions.push(comp);
      pushLog(
        world,
        `酒館招募隨從：${comp.name}`,
        `花費 ${comp.hireCost} 金幣招募${RACES[comp.race].name}${comp.roleLabel}「${comp.name}」（忠誠 ${comp.loyalty}，特質：${comp.trait}）。`,
        'npc',
      );
      sfx.coin();
      commit(world, `隨從「${comp.name}」加入冒險！`);
    },

    acceptTownBounty: (quest) => {
      const current = get().world;
      if (!current) return;
      const world = cloneWorld(current);
      if (world.quests.some((q) => q.id === quest.id)) {
        set({ lastToast: '你已經接取過此懸賞委託！' });
        return;
      }
      world.quests.push({ ...quest });
      world.markedHexes[coordKey(quest.targetHex)] = `委託：${quest.targetName}`;
      pushLog(world, `接取懸賞：${quest.title}`, quest.description, 'lore');
      sfx.discover();
      commit(world, `已接取「${quest.title}」並標記地圖座標！`);
    },

    forgeHeirloomAtCitadel: (site, customName) => {
      const current = get().world;
      if (!current) return;
      const world = cloneWorld(current);
      const res = forgeHeirloomWeapon(world.hero, customName, world.year, site.name);
      if (!res.ok || !res.updatedWeapon || !res.usedMaterial) {
        set({ lastToast: res.message });
        return;
      }
      world.hero.gold -= res.goldSpent;
      world.hero.tradeGoods[res.usedMaterial] -= 1;
      world.hero.weapon = res.updatedWeapon;
      world.artifacts[res.updatedWeapon.id] = res.updatedWeapon;
      pushLog(world, `鑄成世代傳家寶：【${res.updatedWeapon.name}】`, res.message, 'legacy');
      sfx.toll();
      commit(world, res.message);
    },

    buyScoutIntel: (site) => {
      const current = get().world;
      if (!current) return;
      const world = cloneWorld(current);
      const cost = 20;
      if (world.hero.gold < cost) {
        set({ lastToast: `向斥候購買地圖情報需要 ${cost} 金幣` });
        return;
      }
      world.hero.gold -= cost;
      world.discovered = revealAround(world.discovered, site.hex, 5);
      pushLog(world, '購入邊境斥候星圖', `斥候替你標繪了「${site.name}」周圍半徑 5 格的完整地形與據點！`, 'lore');
      sfx.discover();
      commit(world, '已揭露周圍 5 格戰爭迷霧！');
    },

    delveAction: (action) => {
      const current = get().world;
      if (!current || !current.activeDelve) return;
      const world = cloneWorld(current);
      const res = resolveDelveRoom(world, action);
      if (res.triggeredCombat) sfx.hit();
      else sfx.dice();
      if (world.hero.corruption >= 100) {
        concludeHeroJourney(world, 'corrupted');
      }
      commit(world, res.message);
    },

    delveDescend: () => {
      const current = get().world;
      if (!current || !current.activeDelve) return;
      const world = cloneWorld(current);
      const res = descendDelve(world);
      if (res.ok) sfx.step();
      commit(world, res.message);
    },

    delveExtract: () => {
      const current = get().world;
      if (!current || !current.activeDelve) return;
      const world = cloneWorld(current);
      const msg = extractFromDelve(world);
      advanceWorldTime(world, 2, true);
      sfx.discover();
      commit(world, msg);
    },

    combatAction: (action) => {
      const current = get().world;
      if (!current || !current.activeCombat) return;
      const world = cloneWorld(current);
      const outcome = executeCombatTurn(world, action);
      sfx.hit();

      if (outcome.result === 'hero_fallen') {
        sfx.toll();
        concludeHeroJourney(world, 'fallen', outcome.summary);
        commit(world, `悲劇落幕：${outcome.summary}`);
        return;
      }
      if (outcome.result === 'hero_corrupted') {
        sfx.toll();
        concludeHeroJourney(world, 'corrupted', outcome.summary);
        commit(world, '深淵吞噬理智，你化為後世的墮落魔頭！');
        return;
      }
      if (outcome.result === 'victory') {
        sfx.discover();
      }
      commit(world);
    },

    encounterChoose: (choiceId) => {
      const current = get().world;
      if (!current || !current.activeEncounter) return;
      const world = cloneWorld(current);
      const res = resolveEncounterChoice(world, choiceId);
      if (res.triggeredCombat) sfx.hit();
      else sfx.dice();
      if (world.hero.corruption >= 100) {
        concludeHeroJourney(world, 'corrupted');
      }
      commit(world, res.message);
    },

    retireHeroNow: () => {
      const current = get().world;
      if (!current || current.hero.status !== 'active') return;
      const world = cloneWorld(current);
      concludeHeroJourney(world, 'retired');
      sfx.toll();
      commit(world, '功成引退！世界將跳躍數十年演化並開啟下一世代。');
    },

    chooseHeir: (candidateId, customName) => {
      const current = get().world;
      if (!current) return;
      const world = cloneWorld(current);
      const heir = selectHeirAndContinue(world, candidateId, customName);
      sfx.toll();
      commit(world, `第 ${heir.generation} 世代「${heir.name}」踏入活體世界！`);
      set({ cameraTarget: { ...heir.hex }, cameraRequestNonce: get().cameraRequestNonce + 1 });
    },

    endGameIntoLegends: () => {
      const current = get().world;
      if (!current) return;
      const world = cloneWorld(current);
      enterLegendsMode(world);
      sfx.toll();
      commit(world, '已封筆進入「傳說模式（Legends Mode）」——可隨時細讀史冊或再度重返此世。');
    },

    resumeFromLegends: () => {
      const current = get().world;
      if (!current) return;
      const world = cloneWorld(current);
      resumeAdventureFromLegends(world);
      commit(world);
    },

    exportWorldJson: () => {
      const w = get().world;
      if (!w) return;
      downloadTextFile(
        `endless-chronicle-${w.seed}-y${w.year}.json`,
        JSON.stringify(w, null, 2),
        'application/json;charset=utf-8',
      );
      set({ lastToast: '已匯出完整世界存檔 JSON！' });
    },

    exportChronicleMd: () => {
      const w = get().world;
      if (!w) return;
      const md = exportChronicleMarkdown(w);
      downloadTextFile(
        `${w.mythos.worldName}-無盡編年史-紀元${w.year}年.md`,
        md,
        'text/markdown;charset=utf-8',
      );
      set({ lastToast: '已匯出《世界編年史》Markdown 典藏書！' });
    },

    importWorldJson: (raw) => {
      const parsed = parseImportedWorldJson(raw);
      if (!parsed) {
        set({ lastToast: '存檔格式無效，請確認為《無盡編年史》匯出的 JSON。' });
        return false;
      }
      commit(parsed, `已載入世界「${parsed.mythos.worldName}」（紀元 ${parsed.year} 年）！`);
      set({
        cameraTarget: { ...parsed.hero.hex },
        cameraRequestNonce: get().cameraRequestNonce + 1,
        showSettings: false,
      });
      return true;
    },
  };
});

export { generateTownBounties };
