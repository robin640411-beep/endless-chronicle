import { create } from 'zustand';
import { sfx } from '../audio/sfx';
import {
  revealBestiaryWeakness,
  spawnBiomeEnemy,
  spawnCorruptedHeroEnemy,
  spawnDungeonGuardian,
  spawnForgottenBeastEnemy,
  spawnSquadAllies,
  spawnThreatNemesisEnemy,
} from '../engine/bestiary';
import {
  executeCombatTurn,
  selectCombatTarget as selectCombatTargetInWorld,
  startCombat,
  type CombatAction,
} from '../engine/combat';
import { descendDelve, extractFromDelve, resolveDelveRoom, startDelve } from '../engine/delve';
import { buildTileEncounter, resolveEncounterChoice } from '../engine/encounters';
import { coordKey, hexDistance, hexEquals } from '../engine/hexMath';
import {
  CONSUMABLES,
  SCROLLS,
  TRADE_GOODS,
  appendProvenance,
  generateProceduralItem,
} from '../engine/items';
import {
  concludeHeroJourney,
  enterLegendsMode,
  exportChronicleMarkdown,
  resumeAdventureFromLegends,
  selectHeirAndContinue,
} from '../engine/legacy';
import {
  ARCANE_SPELLS,
  SPELL_LIST,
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
import { travelHours } from '../engine/travel';
import { SITE_TYPE_LABELS } from '../engine/regions';
import { createRng, roll2d6 } from '../engine/rng';
import { addChronicle, advanceWorldHours, advanceWorldTime, generateTownBounties, pushLog } from '../engine/simulation';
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
  ZoneActor,
} from '../engine/types';
import {
  chartKnownContinent,
  createNewWorld,
  generateCompanion,
  getHexTile,
  revealAround,
  type CreateWorldOptions,
} from '../engine/worldGen';
import { computeZoneFov, generateLocalZone, stepLocalZoneTurn } from '../engine/zoneGen';
import { enhanceNarrativeWithAi } from '../narrative/narrativeService';
import { buildTravelSnapshot } from '../narrative/offlineNarrator';
import {
  APP_BUILD_ID,
  clearSavedWorld,
  downloadTextFile,
  loadSettings,
  loadVersionedWorld,
  parseImportedWorldJson,
  saveSettings,
  saveWorldToDb,
} from './persistence';

function cloneWorld(w: WorldState): WorldState {
  return structuredClone(w);
}

function upgradeLegacySave(w: WorldState): WorldState {
  const copy = cloneWorld(w);
  if (!copy.clearedZoneActorIds) copy.clearedZoneActorIds = {};
  if (!copy.usedZonePropIds) copy.usedZonePropIds = {};
  if (!copy.viewMode) copy.viewMode = 'local';
  if (typeof copy.hourOfDay !== 'number') copy.hourOfDay = 8;
  // Upgrade old tiny 13-tile overworld saves to the grand charted continent automatically!
  if (Object.keys(copy.discovered).length < 100) {
    copy.discovered = chartKnownContinent(
      copy.discovered,
      copy.hero.hex,
      RACES[copy.hero.race].visionRadius,
      copy.factions,
    );
  }
  if (!copy.localZone) {
    copy.localZone = generateLocalZone(copy, copy.hero.hex, 0);
  } else if (!copy.localZone.buildings) {
    copy.localZone.buildings = [];
  }
  return copy;
}

export type TownTabId = 'npcs' | 'market' | 'bounties' | 'services';

interface GameStoreState {
  world: WorldState | null;
  hydrated: boolean;
  cameraTarget: HexCoord | null;
  cameraRequestNonce: number;
  settings: NarrativeSettings;
  showSettings: boolean;
  showLegendsOverlay: boolean;
  requestedTownTab: TownTabId | null;
  townTabNonce: number;
  lastToast: string | null;
  updateResetNotice: string | null;

  hydrate: () => Promise<void>;
  dismissUpdateResetNotice: () => void;
  startNewWorld: (opts: CreateWorldOptions) => void;
  resetToGenesis: () => void;
  focusCameraOn: (hex: HexCoord) => void;
  setShowSettings: (v: boolean) => void;
  setShowLegendsOverlay: (v: boolean) => void;
  updateSettings: (patch: Partial<NarrativeSettings>) => void;
  clearToast: () => void;

  // Two-Scale Caves of Qud Navigation
  stepLocal: (dx: number, dy: number) => void;
  toggleViewMode: () => void;
  enterCurrentZone: () => void;
  descendLocalStairs: () => void;
  ascendLocalStairs: () => void;
  moveToHex: (target: HexCoord) => void;

  // Core Exploration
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
  selectCombatTarget: (enemyId: string) => void;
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

function launchZoneEnemyCombat(world: WorldState, actor: ZoneActor) {
  const tile = getHexTile(world, world.hero.hex.q, world.hero.hex.r);
  const zone = world.localZone;
  const rng = createRng(`${world.seed}::zcombat::${actor.id}::${world.totalDaysElapsed}`);

  if (actor.beastId) {
    const beast = world.mythos.titans.find((t) => t.id === actor.beastId);
    if (beast) {
      const { enemy, description } = spawnForgottenBeastEnemy(world, beast, rng);
      const allies = spawnSquadAllies(world, enemy, 'titan', rng);
      startCombat(world, enemy, description, 'titan', { siteId: zone?.siteId, zoneActorId: actor.id, allies });
      return;
    }
  }
  if (actor.fallenHeroId) {
    const fallen = world.ancestors.find((a) => a.id === actor.fallenHeroId);
    if (fallen) {
      const { enemy, description } = spawnCorruptedHeroEnemy(world, fallen, rng);
      const allies = spawnSquadAllies(world, enemy, 'nemesis', rng);
      startCombat(world, enemy, description, 'nemesis', { siteId: zone?.siteId, zoneActorId: actor.id, allies });
      return;
    }
  }
  if (actor.threatId) {
    const threat = world.threats.find((t) => t.id === actor.threatId);
    if (threat) {
      const { enemy, description } = spawnThreatNemesisEnemy(world, threat, rng);
      const allies = spawnSquadAllies(world, enemy, 'nemesis', rng);
      startCombat(world, enemy, description, 'nemesis', { siteId: zone?.siteId, zoneActorId: actor.id, allies });
      return;
    }
  }
  if (zone && (zone.depth >= 1 || actor.enemyCategory === 'dungeon' || actor.isBoss)) {
    const { enemy, description } = spawnDungeonGuardian(
      world,
      zone.siteType ?? 'catacomb',
      Math.max(1, zone.depth),
      tile.frontierTier,
      rng,
      Boolean(actor.isBoss),
    );
    if (actor.isBoss && tile.site?.artifactId && !world.siteStates[tile.site.id]?.artifactLooted) {
      const art = world.artifacts[tile.site.artifactId];
      if (art) {
        enemy.lootItem = appendProvenance(
          art,
          `紀元 ${world.year} 年：由第 ${world.hero.generation} 世代「${world.hero.name}」於「${zone.title}」斬殺深層霸主奪回！`,
        );
      }
    }
    const allies = spawnSquadAllies(world, enemy, 'delve', rng);
    startCombat(world, enemy, description, 'delve', { siteId: zone.siteId, zoneActorId: actor.id, allies });
    return;
  }

  const faction = world.factions.find((f) => f.id === tile.controllingFactionId);
  const { enemy, description } = spawnBiomeEnemy(
    world,
    tile.biome,
    tile.frontierTier,
    rng,
    faction,
  );
  if (actor.warId) {
    enemy.warId = actor.warId;
    enemy.name = actor.name;
  }
  const source = actor.warId ? 'war' : 'wilderness';
  const allies = spawnSquadAllies(world, enemy, source, rng);
  startCombat(world, enemy, description, source, {
    siteId: zone?.siteId,
    zoneActorId: actor.id,
    allies,
  });
}

function addCompanionActorToLocalZone(world: WorldState, compId: string) {
  const zone = world.localZone;
  const comp = world.hero.companions.find((c) => c.id === compId);
  if (!zone || !comp) return;
  if (zone.actors.some((a) => a.companionId === compId)) return;
  zone.actors.push({
    id: `actor_comp_${comp.id}`,
    kind: 'companion',
    name: comp.name,
    x: Math.max(1, zone.playerX - 1),
    y: zone.playerY,
    race: comp.race,
    companionId: comp.id,
    homeX: zone.playerX,
    homeY: zone.playerY,
    wanderRadius: 0,
    alive: true,
  });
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
    requestedTownTab: null,
    townTabNonce: 0,
    lastToast: null,
    updateResetNotice: null,

    dismissUpdateResetNotice: () => set({ updateResetNotice: null }),

    hydrate: async () => {
      const settings = loadSettings();
      sfx.enabled = settings.soundEnabled;
      const { world: saved, resetByUpdate } = await loadVersionedWorld();
      const upgraded = saved ? upgradeLegacySave(saved) : null;
      set({
        world: upgraded,
        settings,
        hydrated: true,
        cameraTarget: upgraded ? { ...upgraded.hero.hex } : null,
        updateResetNotice: resetByUpdate
          ? `偵測到版本更新（BUILD ${APP_BUILD_ID}），已自動清除舊版存檔，請直接展開全新冒險！`
          : null,
      });
    },

    startNewWorld: (opts) => {
      const next = createNewWorld(opts);
      sfx.toll();
      set({
        world: next,
        showLegendsOverlay: false,
        updateResetNotice: null,
        cameraTarget: { ...next.hero.hex },
        cameraRequestNonce: get().cameraRequestNonce + 1,
        lastToast: null,
      });
      saveWorldToDb(next).catch(() => {});
    },

    resetToGenesis: () => {
      clearSavedWorld().catch(() => {});
      set({ world: null, showSettings: false, showLegendsOverlay: false });
    },

    focusCameraOn: (hex) => {
      const current = get().world;
      if (!current || current.activeCombat || current.activeDelve || current.activeEncounter) return;
      if (current.viewMode === 'local') {
        if (current.localZone?.depth) {
          set({lastToast:'請先回到地面，再查看大世界地圖。'});
          return;
        }
        const next = cloneWorld(current);
        next.viewMode = 'overworld';
        next.activeNpcId = null;
        commit(next);
        set({ lastToast: null });
      }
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

    // ==================== LOCAL WALKABLE ZONE MOVEMENT ====================
    stepLocal: (dx, dy) => {
      const current = get().world;
      if (!current || current.worldMode !== 'adventuring') return;
      if (current.activeCombat || current.activeDelve || current.activeEncounter) return;

      // If currently viewing Overworld, 4-way movement moves 1 square on the Overworld!
      if (current.viewMode === 'overworld') {
        get().moveToHex({ q: current.hero.hex.q + dx, r: current.hero.hex.r + dy });
        return;
      }

      const world = cloneWorld(current);
      if (!world.localZone) {
        world.localZone = generateLocalZone(world, world.hero.hex, 0);
      }
      world.activeNpcId = null;

      const out = stepLocalZoneTurn(world, dx, dy);

      // 1. Crossed outdoor zone border -> seamlessly walk into adjacent square world zone!
      if (out.crossedEdge) {
        const delta: Record<'n' | 's' | 'e' | 'w', HexCoord> = {
          n: { q: 0, r: -1 },
          s: { q: 0, r: 1 },
          e: { q: 1, r: 0 },
          w: { q: -1, r: 0 },
        };
        const opp: Record<'n' | 's' | 'e' | 'w', 'n' | 's' | 'e' | 'w'> = {
          n: 's',
          s: 'n',
          e: 'w',
          w: 'e',
        };
        const d = delta[out.crossedEdge];
        const nextHex = { q: world.hero.hex.q + d.q, r: world.hero.hex.r + d.r };
        world.hero.hex = nextHex;
        const tile = getHexTile(world, nextHex.q, nextHex.r);
        world.discovered = revealAround(
          world.discovered,
          nextHex,
          RACES[world.hero.race].visionRadius,
        );

        const hoursSpent = travelHours(tile);
        const tick = advanceWorldHours(world, hoursSpent, true);
        for (const n of tick.worldNews) {
          pushLog(world, '世界動態', n, 'lore');
        }
        if (tick.diedOfOldAge) {
          sfx.toll();
          concludeHeroJourney(world, 'aged', `享年 ${world.hero.age} 歲，於漫長旅途中壽終正寢`);
          commit(world, '英雄壽終正寢，進入世代交接。');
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

        // Complete scouting/favor quests upon entering target zone
        for (const q of world.quests) {
          if (
            !q.completed &&
            (q.kind === 'scout_frontier' || q.kind === 'personal_favor') &&
            hexDistance(q.targetHex, nextHex) <= 1
          ) {
            q.completed = true;
            world.hero.gold += q.rewardGold;
            world.hero.reputation.renown += q.rewardRenown;
            pushLog(world, `委託達成：${q.title}`, `完成勘查並獲得 ${q.rewardGold} 金幣與 ${q.rewardRenown} 名望！`, 'legacy');
          }
        }

        world.localZone = generateLocalZone(world, nextHex, 0, opp[out.crossedEdge]);
        const snap = buildTravelSnapshot(world, tile);
        pushLog(world, snap.baseHeadline, snap.baseProse, tile.site ? 'lore' : 'info');
        sfx.discover();
        commit(world, `跨入區域：${world.localZone.title}`);
        set({ cameraTarget: { ...nextHex }, cameraRequestNonce: get().cameraRequestNonce + 1 });
        return;
      }

      // 2. Opened closed door
      if (out.openedDoor) {
        sfx.step();
        commit(world, '推開了門扉。');
        return;
      }

      // 3. Bumped into a wandering Named NPC -> Open 5-action NPC Chat!
      if (out.bumpedNpcId) {
        world.activeNpcId = out.bumpedNpcId;
        sfx.discover();
        commit(world);
        return;
      }

      // 4. Bumped into an Enemy (or ambushed by patrolling enemy) -> Enter Tactical Combat Screen!
      if (out.bumpedEnemy) {
        launchZoneEnemyCombat(world, out.bumpedEnemy);
        sfx.hit();
        commit(world, `遭遇「${out.bumpedEnemy.name}」，切入戰術戰鬥畫面！`);
        return;
      }

      // 5. Bumped into an interactive Prop (Chest, War Cache, Tablet, Trap, Forge, Market, Bounty, Inn, Shrine, Sarcophagus!)
      if (out.bumpedProp) {
        const prop = out.bumpedProp;
        const rng = createRng(`${world.seed}::prop::${prop.id}::${world.totalDaysElapsed}`);

        if (prop.kind === 'forge') {
          set({ requestedTownTab: 'services', townTabNonce: get().townTabNonce + 1 });
          commit(world, '走近主城鍛爐（已於右側開啟工坊鍛造介面）！');
          return;
        }
        if (prop.kind === 'market_stall') {
          set({ requestedTownTab: 'market', townTabNonce: get().townTabNonce + 1 });
          commit(world, '走近市集貨攤（已於右側開啟戰時貿易市集）！');
          return;
        }
        if (prop.kind === 'bounty_board') {
          set({ requestedTownTab: 'bounties', townTabNonce: get().townTabNonce + 1 });
          commit(world, '檢視懸賞公告欄（已於右側開啟懸賞與招募）！');
          return;
        }
        if (prop.kind === 'inn_bed') {
          set({ requestedTownTab: 'services', townTabNonce: get().townTabNonce + 1 });
          commit(world, '走近旅店休整處（已於右側開啟旅店療傷）！');
          return;
        }
        if (prop.kind === 'shrine_altar' || prop.kind === 'sarcophagus' || prop.kind === 'monument_pillar') {
          const tile = getHexTile(world, world.hero.hex.q, world.hero.hex.r);
          const enc = buildTileEncounter(world, tile);
          if (enc) {
            world.activeEncounter = enc;
            sfx.discover();
            commit(world);
            return;
          }
        }
        if (prop.kind === 'spring_well') {
          prop.used = true;
          world.usedZonePropIds[prop.id] = true;
          const heal = Math.max(18, Math.round(world.hero.maxHp * 0.65));
          world.hero.hp = Math.min(world.hero.maxHp, world.hero.hp + heal);
          world.hero.stamina = world.hero.maxStamina;
          world.hero.bleeding = 0;
          world.hero.poisoned = 0;
          world.hero.corruption = Math.max(0, world.hero.corruption - 12);
          for (const c of world.hero.companions) {
            if (c.alive && !c.deserted) c.hp = Math.min(c.maxHp, c.hp + 15);
          }
          const msg = `暢飲清冽聖泉：生命回復 ${heal} 點、耐力全滿、驅散流血劇毒並淨化 12 點腐化！`;
          pushLog(world, '聖泉休整淨化', msg, 'lore');
          sfx.discover();
          commit(world, msg);
          return;
        }
        if (prop.kind === 'caravan_crate') {
          prop.used = true;
          world.usedZonePropIds[prop.id] = true;
          const gold = Math.round((26 + rng.int(8, 22)) * RACES[world.hero.race].lootBonus);
          world.hero.gold += gold;
          world.hero.consumables.rations += 2;
          const goodsPool: TradeGoodId[] = ['rare_spice', 'mithril_ore', 'ancient_relic', 'war_provisions'];
          const pickedGood = rng.pick(goodsPool);
          world.hero.tradeGoods[pickedGood] = (world.hero.tradeGoods[pickedGood] ?? 0) + 1;
          const msg = `開啟「${prop.label}」：獲得 ${gold} 金幣、2 份乾糧與 1 箱「${TRADE_GOODS[pickedGood].name}」！`;
          pushLog(world, '搜刮商隊遺貨', msg, 'lore');
          sfx.coin();
          commit(world, msg);
          return;
        }
        if (prop.kind === 'chest' || prop.kind === 'war_cache') {
          prop.used = true;
          world.usedZonePropIds[prop.id] = true;
          const lootScale = RACES[world.hero.race].lootBonus * world.era.lootMod;
          const gold = Math.round((24 + (world.localZone.depth + 1) * 14) * lootScale);
          world.hero.gold += gold;

          if (prop.artifactId && world.artifacts[prop.artifactId]) {
            const art = appendProvenance(
              world.artifacts[prop.artifactId],
              `紀元 ${world.year} 年：由第 ${world.hero.generation} 世代「${world.hero.name}」自「${world.localZone.title}」秘寶箱親手尋獲！`,
            );
            world.artifacts[prop.artifactId] = art;
            world.hero.inventory.push(art);
            if (world.localZone.siteId) {
              world.siteStates[world.localZone.siteId] = {
                ...(world.siteStates[world.localZone.siteId] ?? { siteId: world.localZone.siteId, visitCount: 1 }),
                artifactLooted: true,
                cleared: true,
              };
            }
            if (world.hero.personalVow.kind === 'recover_artifact' && world.hero.personalVow.targetId === art.id) {
              world.hero.personalVow.completed = true;
              world.hero.reputation.renown += 35;
              world.hero.reputation.honor += 15;
            }
            const msg = `開啟秘寶箱！你尋獲失落百年的創世聖物【${art.name}】與 ${gold} 金幣！`;
            pushLog(world, `尋獲創世聖物：【${art.name}】`, msg, 'legacy');
            addChronicle(world, {
              category: 'artifact',
              title: `聖物重現：${world.hero.name}尋獲【${art.name}】`,
              summary: msg,
              hex: world.hero.hex,
              heroId: world.hero.id,
            });
            sfx.toll();
            commit(world, msg);
            return;
          }

          if (prop.kind === 'war_cache') {
            world.hero.tradeGoods.war_provisions += 1;
            world.hero.consumables.bandage += 1;
            const item = rng.chance(0.55)
              ? generateProceduralItem(rng, 2, world.year, '戰場遺留軍械')
              : null;
            if (item) world.hero.inventory.push(item);
            const msg = `翻找戰後軍資箱：取得 ${gold} 金幣、1 箱軍糧械具、1 捲繃帶${item ? `與【${item.name}】` : ''}！`;
            pushLog(world, '戰後遺跡拾荒', msg, 'lore');
            sfx.coin();
            commit(world, msg);
            return;
          }

          const item = generateProceduralItem(rng, Math.max(1, world.localZone.depth + 1), world.year, `${world.localZone.title}遺藏`);
          world.hero.inventory.push(item);
          if (world.localZone.siteType === 'abandoned_mine') {
            world.hero.tradeGoods.mithril_ore += 1;
          } else {
            world.hero.tradeGoods.ancient_relic += 1;
          }
          const msg = `打開「${prop.label}」：獲得 ${gold} 金幣、裝備【${item.name}】與 1 份珍稀古物素材！`;
          pushLog(world, `開啟寶箱：${prop.label}`, msg, 'lore');
          sfx.coin();
          commit(world, msg);
          return;
        }
        if (prop.kind === 'lore_tablet') {
          prop.used = true;
          world.usedZonePropIds[prop.id] = true;
          const roll = roll2d6(rng);
          const total = roll.total + Math.floor(world.hero.stats.arcana / 2) + (world.hero.classId === 'arcanist' ? 2 : 0);
          const rewards: string[] = [];
          const xpGain = 16 + world.localZone.depth * 6;
          world.hero.xp += xpGain;
          rewards.push(`經驗 +${xpGain}`);

          const unknownBeast = Object.values(world.bestiary).find((b) => b.weakness && !b.weaknessKnown);
          if (unknownBeast && total >= 7) {
            revealBestiaryWeakness(world, unknownBeast.id);
            rewards.push(`怪物圖鑑解鎖「${unknownBeast.name}」弱點！`);
          }
          const unlearned = SPELL_LIST.filter((s) => !world.hero.knownSpells.includes(s.id));
          if (unlearned.length > 0 && total >= 9) {
            const sp = rng.pick(unlearned);
            world.hero.knownSpells.push(sp.id);
            rewards.push(`領悟禁咒【${sp.name}】`);
          }
          const msg = `解讀遠古石碑 (2d6+秘識=${total})：${rewards.join('；')}。`;
          pushLog(world, '解讀遠古歷史石碑', msg, 'lore');
          sfx.dice();
          commit(world, msg);
          return;
        }
        if (prop.kind === 'trap') {
          prop.used = true;
          world.usedZonePropIds[prop.id] = true;
          const roll = roll2d6(rng);
          const total = roll.total + Math.floor(world.hero.stats.agility / 2) + (world.hero.classId === 'delver' ? 2 : 0);
          if (total >= 8) {
            world.hero.gold += 18;
            const msg = `成功拆解機關 (${total})！從暗格取出 18 金幣。`;
            pushLog(world, '拆解地下城機關', msg, 'info');
            sfx.dice();
            commit(world, msg);
          } else {
            const dmg = 6 + world.localZone.depth * 2;
            world.hero.hp = Math.max(1, world.hero.hp - dmg);
            if (!RACES[world.hero.race].immuneBleedPoison) {
              world.hero.bleeding = (world.hero.bleeding ?? 0) + 2;
            }
            const msg = `觸發古老機關 (${total})！遭受 ${dmg} 點傷害！`;
            pushLog(world, '誤觸機關', msg, 'danger');
            sfx.hit();
            commit(world, msg);
          }
          return;
        }
      }

      if (out.moved) {
        sfx.step();
        const hint =
          out.steppedStairs === 'down'
            ? '腳下是通往更深一層的階梯 [>]，點擊下方「下潛階梯」或按 Enter 深入！'
            : out.steppedStairs === 'up'
              ? '腳下是向上返程階梯 [<]，點擊下方「返回上層」或按 Enter 離開！'
              : undefined;
        commit(world, hint);
      }
    },

    toggleViewMode: () => {
      const current = get().world;
      if (!current || current.worldMode !== 'adventuring') return;
      if (current.activeCombat || current.activeDelve || current.activeEncounter) return;
      if (current.viewMode === 'overworld') {
        get().enterCurrentZone();
        return;
      }
      if (current.localZone && current.localZone.depth >= 1) {
        set({lastToast: '請先沿樓梯回到地面，再查看大世界地圖。'});
        return;
      }
      sfx.discover();
      get().focusCameraOn(current.hero.hex);
    },

    enterCurrentZone: () => {
      const current = get().world;
      if (!current || current.worldMode !== 'adventuring' || current.viewMode !== 'overworld' ||
          current.activeCombat || current.activeDelve || current.activeEncounter) return;
      const world = cloneWorld(current);
      world.viewMode = 'local';
      // Looking at the atlas should not reset opened doors, locations or fog.
      // Travel already creates the destination zone when the traveller arrives.
      if (!world.localZone || !hexEquals(world.localZone.worldHex, world.hero.hex)) {
        world.localZone = generateLocalZone(world, world.hero.hex, 0);
      }
      sfx.discover();
      commit(world, `踏入「${world.localZone.title}」`);
    },

    descendLocalStairs: () => {
      const current = get().world;
      if (!current || !current.localZone || current.viewMode !== 'local') return;
      const world = cloneWorld(current);
      const z = world.localZone!;
      const nextDepth = z.depth + 1;
      const maxD = Math.max(2, z.maxDepth || 3);
      if (nextDepth > maxD) {
        set({ lastToast: '已抵達最深層！' });
        return;
      }

      let torchNote = '';
      if (world.hero.consumables.torch > 0) {
        world.hero.consumables.torch -= 1;
        torchNote = `（點燃 1 支火把，剩餘 ${world.hero.consumables.torch} 支）`;
      } else {
        torchNote = '（沒有火把！地底視野大幅縮減！）';
      }

      world.localZone = generateLocalZone(world, z.worldHex, nextDepth);
      pushLog(world, `深入地底：${world.localZone.title}`, `踏下潮濕石階深入第 ${nextDepth} 層${torchNote}。`, 'lore');
      sfx.step();
      commit(world, `抵達第 ${nextDepth} 層${torchNote}`);
    },

    ascendLocalStairs: () => {
      const current = get().world;
      if (!current || !current.localZone || current.viewMode !== 'local') return;
      const world = cloneWorld(current);
      const z = world.localZone!;
      if (z.depth <= 0) {
        get().toggleViewMode();
        return;
      }
      const prevDepth = z.depth - 1;
      // Complete delve quests if returning from depth >= 2!
      if (z.depth >= 2) {
        for (const q of world.quests) {
          if (
            !q.completed &&
            q.kind === 'delve_relic' &&
            q.targetHex.q === z.worldHex.q &&
            q.targetHex.r === z.worldHex.r
          ) {
            q.completed = true;
            world.hero.gold += q.rewardGold;
            world.hero.reputation.renown += q.rewardRenown;
            pushLog(world, `委託達成：${q.title}`, `成功深入並生還返回，獲得 ${q.rewardGold} 金幣與 ${q.rewardRenown} 名望！`, 'legacy');
          }
        }
        if (prevDepth === 0 && z.siteId) {
          world.hero.dungeonsCleared += 1;
          world.siteStates[z.siteId] = {
            ...(world.siteStates[z.siteId] ?? { siteId: z.siteId, visitCount: 0 }),
            visitCount: (world.siteStates[z.siteId]?.visitCount ?? 0) + 1,
            cleared: true,
          };
        }
      }
      world.localZone = generateLocalZone(world, z.worldHex, prevDepth);
      sfx.discover();
      commit(world, prevDepth === 0 ? `平安重返地面：「${world.localZone.title}」` : `返回地下第 ${prevDepth} 層`);
    },

    // ==================== OVERWORLD SQUARE MOVEMENT ====================
    moveToHex: (target) => {
      const current = get().world;
      if (!current || current.worldMode !== 'adventuring') return;
      if (current.activeCombat || current.activeDelve || current.activeEncounter) return;
      if (hexDistance(current.hero.hex, target) !== 1) return;

      const world = cloneWorld(current);
      world.activeNpcId = null;
      world.hero.hex = { ...target };

      const tile = getHexTile(world, target.q, target.r);
      const hoursSpent = travelHours(tile);
      world.discovered = revealAround(
        world.discovered,
        target,
        RACES[world.hero.race].visionRadius,
      );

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

      const tick = advanceWorldHours(world, hoursSpent, true);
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
      world.localZone = generateLocalZone(world, target, 0);
      const snapshot = buildTravelSnapshot(world, tile);
      const logId = pushLog(world, snapshot.baseHeadline, snapshot.baseProse, tile.site ? 'lore' : 'info');

      commit(world);
      set({ cameraTarget: { ...target }, cameraRequestNonce: get().cameraRequestNonce + 1 });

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

      const tick = advanceWorldHours(world, 12, false);
      if (tick.diedOfOldAge) {
        concludeHeroJourney(world, 'aged');
        commit(world, '英雄於營火旁安詳離世。');
        return;
      }

      const msg = raceDef.needsArcaneRepair
        ? '不眠鑄骸無法藉乾糧自癒（請使用「淨化藥劑」或造訪「神壇」修補石骸）；耐力已回滿。'
        : `消耗 1 份乾糧紮營休整 2 日：回復生命與耐力${hero.classId === 'templar' ? '，聖殿苦行額外淨化 6 點腐化' : ''}。`;
      pushLog(world, '紮營休整', msg, 'info');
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
        if (world.localZone) {
          world.localZone.explored = world.localZone.explored.map(() => true);
        }
        pushLog(world, '展開星圖探視卷軸', '星光驅散了整個區域與周圍 4 格大世界的戰爭迷霧！', 'lore');
        sfx.discover();
        commit(world, '星圖卷軸照亮全區域與周圍大世界！');
      } else if (id === 'recall_scroll') {
        hero.scrolls.recall_scroll -= 1;
        hero.hex = { q: 0, r: 0 };
        world.discovered = revealAround(world.discovered, hero.hex, RACES[hero.race].visionRadius);
        world.localZone = generateLocalZone(world, { q: 0, r: 0 }, 0);
        world.viewMode = 'local';
        pushLog(world, '施展歸途空間卷軸', '空間折疊將你瞬間傳送回核心首都城堡內部！', 'lore');
        sfx.discover();
        commit(world, '瞬間傳送回核心城堡內部！');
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
      if (world.localZone) {
        world.localZone.explored = world.localZone.explored.map(() => true);
      }
      pushLog(world, '詠唱【星界窺視】', `透視全區域建築與周圍大世界迷霧（深淵腐化 +${cCost}）。`, 'lore');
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
      if (world.localZone) {
        world.localZone.actors = world.localZone.actors.filter((a) => a.companionId !== compId);
      }
      commit(world, '已遣散隨從。');
    },

    interactCurrentSite: () => {
      const current = get().world;
      if (!current || current.activeCombat || current.activeDelve || current.activeEncounter) return;
      if (current.viewMode === 'overworld') {
        get().enterCurrentZone();
        return;
      }
      const world = cloneWorld(current);
      const tile = getHexTile(world, world.hero.hex.q, world.hero.hex.r);
      const site = tile.site;
      if (site && SITE_TYPE_LABELS[site.type].category === 'dungeon') {
        // Descend directly into playable dungeon Floor 1!
        world.localZone = generateLocalZone(world, world.hero.hex, 1);
        if (world.hero.consumables.torch > 0) world.hero.consumables.torch -= 1;
        sfx.discover();
        commit(world, `已踏入「${site.name}」地下第 1 層！`);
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

      const prevCompCount = world.hero.companions.length;
      const res = performNpcAction(world, npc, action);
      if (world.hero.companions.length > prevCompCount) {
        const newest = world.hero.companions[world.hero.companions.length - 1];
        addCompanionActorToLocalZone(world, newest.id);
      }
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
      if (id === 'torch' && world.localZone) {
        world.localZone.explored = computeZoneFov(world.localZone, world.hero.consumables.torch);
      }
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
      advanceWorldHours(world, 10, false);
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
      addCompanionActorToLocalZone(world, comp.id);
      pushLog(
        world,
        `酒館招募隨從：${comp.name}`,
        `花費 ${comp.hireCost} 金幣招募${RACES[comp.race].name}${comp.roleLabel}「${comp.name}」——他現在已跟隨在你身旁移動！`,
        'npc',
      );
      sfx.coin();
      commit(world, `隨從「${comp.name}」加入並開始跟隨你移動！`);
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
      commit(world, `已接取「${quest.title}」並標記大世界座標！`);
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
      commit(world, '已揭露大世界周圍 5 格戰爭迷霧！');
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
      advanceWorldHours(world, 6, true);
      sfx.discover();
      commit(world, msg);
    },

    selectCombatTarget: (enemyId) => {
      const current = get().world;
      if (!current || !current.activeCombat) return;
      const world = cloneWorld(current);
      if (selectCombatTargetInWorld(world, enemyId)) {
        sfx.step();
        set({ world });
      }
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
      const upgraded = upgradeLegacySave(parsed);
      commit(upgraded, `已載入世界「${upgraded.mythos.worldName}」（紀元 ${upgraded.year} 年）！`);
      set({
        cameraTarget: { ...upgraded.hero.hex },
        cameraRequestNonce: get().cameraRequestNonce + 1,
        showSettings: false,
      });
      return true;
    },
  };
});

export { generateTownBounties, startDelve };
