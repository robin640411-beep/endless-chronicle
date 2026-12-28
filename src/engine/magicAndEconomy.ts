import { CONSUMABLES, SCROLLS, TRADE_GOODS, appendProvenance } from './items';
import type {
  ConsumableId,
  DamageTag,
  Faction,
  Hero,
  Item,
  ScrollId,
  SiteDefinition,
  SiteState,
  SpellId,
  TradeGoodId,
  WorldState,
} from './types';

export interface SpellDefinition {
  id: SpellId;
  name: string;
  description: string;
  staminaCost: number;
  corruptionCost: number;
  basePower: number;
  tag: DamageTag;
  combatOnly: boolean;
  exploreOnly?: boolean;
}

export const ARCANE_SPELLS: Record<SpellId, SpellDefinition> = {
  rift_bolt: {
    id: 'rift_bolt',
    name: '裂隙穿刺術',
    description: '撕裂空間射出無視護甲的秘法雷矛，造成高額秘法傷害。',
    staminaCost: 2,
    corruptionCost: 4,
    basePower: 14,
    tag: 'arcane',
    combatOnly: true,
  },
  abyssal_nova: {
    id: 'abyssal_nova',
    name: '焚星爆裂咒',
    description: '引爆烈焰與虛空衝擊，造成巨量烈焰傷害並附加 3 回合灼燒，但腐化大增。',
    staminaCost: 3,
    corruptionCost: 8,
    basePower: 22,
    tag: 'fire',
    combatOnly: true,
  },
  bone_ward: {
    id: 'bone_ward',
    name: '白骨星盾',
    description: '喚起古墓骸骨與星光織成護盾（吸收 16 點傷害）並回復 6 點生命。',
    staminaCost: 2,
    corruptionCost: 5,
    basePower: 16,
    tag: 'arcane',
    combatOnly: true,
  },
  soul_siphon: {
    id: 'soul_siphon',
    name: '噬魂汲取',
    description: '掠奪敵人精氣造成劇毒／秘法傷害，並將傷害的 60% 轉化為自身生命！',
    staminaCost: 3,
    corruptionCost: 7,
    basePower: 16,
    tag: 'poison',
    combatOnly: true,
  },
  astral_sight: {
    id: 'astral_sight',
    name: '星界窺視',
    description: '探索時透視半徑 3 格內的迷霧與所有隱藏地點，代價是承受深淵凝視（+5 腐化）。',
    staminaCost: 2,
    corruptionCost: 5,
    basePower: 0,
    tag: 'arcane',
    combatOnly: false,
    exploreOnly: true,
  },
};

export const SPELL_LIST: SpellDefinition[] = Object.values(ARCANE_SPELLS);

export function getEffectiveSpellCorruption(
  hero: Hero,
  world: WorldState,
  baseCost: number,
): number {
  let mod = world.era.corruptionMod;
  if (hero.classId === 'arcanist') mod *= 0.7;
  if (hero.race === 'ashborn') mod *= 0.5;
  return Math.max(1, Math.round(baseCost * mod));
}

export function getEffectiveSpellPower(
  hero: Hero,
  world: WorldState,
  basePower: number,
): number {
  const arcanaScale = 1 + hero.stats.arcana * 0.1;
  const classMod = hero.classId === 'arcanist' ? 1.25 : 1.0;
  return Math.round(basePower * arcanaScale * classMod * world.era.magicPowerMod);
}

// ---------- LIVING REGIONAL & WARTIME ECONOMY ----------

export interface MarketPriceContext {
  site: SiteDefinition;
  siteState?: SiteState;
  faction?: Faction;
  underSiege: boolean;
  nearWarFront: boolean;
  highThreat: boolean;
  blackMarketOpen: boolean;
  buyMultiplier: number;
  sellMultiplier: number;
  priceTagSummary: string;
}

export function getMarketContext(
  world: WorldState,
  site: SiteDefinition,
  siteState?: SiteState,
): MarketPriceContext {
  const faction = world.factions.find((f) => f.id === (siteState?.capturedByFactionId ?? site.factionId));
  const underSiege = Boolean(
    siteState?.underSiegeByFactionId ||
      world.wars.some(
        (w) =>
          w.status === 'active' &&
          w.targetHex.q === site.hex.q &&
          w.targetHex.r === site.hex.r,
      ),
  );
  const nearWarFront = world.wars.some(
    (w) =>
      w.status === 'active' &&
      (w.attackerId === faction?.id || w.defenderId === faction?.id),
  );
  const highThreat = world.threats.some(
    (t) => t.status === 'active' && t.clock >= Math.ceil(t.maxClock * 0.65),
  );

  let buyMult = 1.0;
  let sellMult = 0.62;
  const tags: string[] = [];

  if (site.type === 'outpost') {
    buyMult *= 1.32;
    tags.push('邊境哨站溢價');
  } else if (site.type === 'village') {
    buyMult *= 0.9;
    tags.push('村莊平價物資');
  } else if (site.type === 'citadel') {
    sellMult += 0.1;
    tags.push('主城高價收購');
  }

  if (underSiege) {
    buyMult *= 1.75;
    sellMult += 0.45; // Huge profit smuggling rations/bandages/war provisions into sieges!
    tags.push('圍城戰時暴漲 (+75%／走私收購暴利)');
  } else if (nearWarFront) {
    buyMult *= 1.25;
    sellMult += 0.18;
    tags.push('戰區物資吃緊');
  }

  if (highThreat) {
    buyMult *= 1.12;
    tags.push('危機陰霾');
  }

  const hero = world.hero;
  const charmDiscount = Math.min(0.18, hero.stats.charm * 0.025);
  const repMod = faction ? Math.max(-0.15, Math.min(0.18, faction.playerReputation / 250)) : 0;
  buyMult *= 1 - charmDiscount - repMod;

  if (hero.reputation.honor >= 30 && faction && faction.ethos !== 'raider') {
    buyMult *= 0.92;
    tags.push('榮耀名聲優待');
  }

  const blackMarketOpen =
    hero.reputation.dread >= 18 ||
    hero.race === 'goblin' ||
    hero.race === 'kenku' ||
    faction?.primaryRace === 'goblin' ||
    faction?.primaryRace === 'kenku' ||
    faction?.ethos === 'raider';

  return {
    site,
    siteState,
    faction,
    underSiege,
    nearWarFront,
    highThreat,
    blackMarketOpen,
    buyMultiplier: Math.max(0.65, Number(buyMult.toFixed(2))),
    sellMultiplier: Math.min(1.35, Number(sellMult.toFixed(2))),
    priceTagSummary: tags.length > 0 ? tags.join('・') : '平穩市價',
  };
}

export function getConsumableBuyPrice(id: ConsumableId, ctx: MarketPriceContext): number {
  let base = CONSUMABLES[id].basePrice;
  if (ctx.site.type === 'village' && (id === 'rations' || id === 'bandage')) {
    base *= 0.8;
  }
  if (ctx.underSiege && (id === 'rations' || id === 'bandage' || id === 'firebomb')) {
    base *= 1.25;
  }
  return Math.max(3, Math.round(base * ctx.buyMultiplier));
}

export function getConsumableSellPrice(id: ConsumableId, ctx: MarketPriceContext): number {
  let base = CONSUMABLES[id].basePrice;
  if (ctx.underSiege && (id === 'rations' || id === 'bandage' || id === 'firebomb')) {
    return Math.round(base * 1.85); // Smuggling profit!
  }
  return Math.max(2, Math.round(base * ctx.sellMultiplier));
}

export function getScrollBuyPrice(id: ScrollId, ctx: MarketPriceContext): number {
  return Math.max(15, Math.round(SCROLLS[id].basePrice * ctx.buyMultiplier));
}

export function getTradeGoodPrices(
  id: TradeGoodId,
  ctx: MarketPriceContext,
): { buy: number; sell: number; demandLabel: string } {
  const base = TRADE_GOODS[id].basePrice;
  let demandMod = 1.0;
  let demandLabel = '一般';

  if (id === 'war_provisions' && (ctx.underSiege || ctx.nearWarFront)) {
    demandMod = ctx.underSiege ? 2.1 : 1.45;
    demandLabel = ctx.underSiege ? '圍城急缺！' : '戰時高需求';
  } else if (id === 'war_provisions' && ctx.site.type === 'village') {
    demandMod = 0.72;
    demandLabel = '產地低價';
  } else if (id === 'mithril_ore' && (ctx.faction?.primaryRace === 'dwarf' || ctx.site.type === 'citadel')) {
    demandMod = 1.4;
    demandLabel = '工坊高價收購';
  } else if (id === 'beast_scales' && ctx.site.type === 'citadel') {
    demandMod = 1.5;
    demandLabel = '主城懸賞收購';
  } else if (id === 'ancient_relic' && (ctx.faction?.primaryRace === 'elf' || ctx.site.type === 'citadel')) {
    demandMod = 1.45;
    demandLabel = '學者高價收購';
  } else if (id === 'arcane_core' && (ctx.blackMarketOpen || ctx.faction?.ethos === 'zealot')) {
    demandMod = 1.4;
    demandLabel = '秘法急需';
  } else if (id === 'rare_spice' && ctx.site.type === 'town') {
    demandMod = 1.38;
    demandLabel = '商會熱門';
  }

  return {
    buy: Math.max(10, Math.round(base * ctx.buyMultiplier * (demandMod > 1.2 ? 1.15 : 0.95))),
    sell: Math.max(8, Math.round(base * ctx.sellMultiplier * demandMod)),
    demandLabel,
  };
}

// ---------- HEIRLOOM FORGING AT CITADELS ----------

export interface ForgeHeirloomResult {
  ok: boolean;
  message: string;
  updatedWeapon?: Item;
  goldSpent: number;
  usedMaterial?: TradeGoodId;
}

export function forgeHeirloomWeapon(
  hero: Hero,
  customName: string,
  year: number,
  siteName: string,
): ForgeHeirloomResult {
  const goldCost = 85;
  const hasScales = hero.tradeGoods.beast_scales > 0;
  const hasMithril = hero.tradeGoods.mithril_ore > 0;
  if (hero.gold < goldCost) {
    return { ok: false, message: `鍛造傳家寶需要 ${goldCost} 金幣。`, goldSpent: 0 };
  }
  if (!hasScales && !hasMithril) {
    return {
      ok: false,
      message: '需要至少 1 份「深坑秘銀礦」或「巨獸畸變鱗骨」作為鍛材！',
      goldSpent: 0,
    };
  }

  const usedMaterial: TradeGoodId = hasScales ? 'beast_scales' : 'mithril_ore';
  const cleanName = customName.trim().slice(0, 18) || `${hero.name}之誓刃`;
  const atkGain = hasScales ? 4 : 3;
  const defGain = hasScales ? 1 : 2;

  const forged: Item = appendProvenance(
    {
      ...hero.weapon,
      name: cleanName,
      rarity: 'heirloom',
      isHeirloom: true,
      attackBonus: hero.weapon.attackBonus + atkGain,
      defenseBonus: hero.weapon.defenseBonus + defGain,
      value: hero.weapon.value + 90,
      specialPower: hasScales
        ? '巨獸鱗鍛：攻擊附帶額外威壓，對巨獸傷害更強'
        : '秘銀重鑄：鋒利耐久且均衡防禦',
    },
    `紀元 ${year} 年：第 ${hero.generation} 世代「${hero.name}」於 ${siteName} 耗費${TRADE_GOODS[usedMaterial].name}重鑄並銘名為【${cleanName}】。`,
  );

  return {
    ok: true,
    message: `工坊爐火沖天！你的武器已重鑄為世代傳家寶【${cleanName}】（攻擊 +${atkGain}、防禦 +${defGain}）。`,
    updatedWeapon: forged,
    goldSpent: goldCost,
    usedMaterial,
  };
}

// ---------- REPUTATION & DYNAMIC TITLES ----------

export function evaluateDynamicTitles(hero: Hero): string[] {
  const titles = new Set(hero.reputation.titles);
  if (hero.kills >= 5) titles.add('荒野斬敵者');
  if (hero.dungeonsCleared >= 2) titles.add('古墓掘秘人');
  if (hero.reputation.renown >= 40) titles.add('名震邊境');
  if (hero.reputation.renown >= 90) titles.add('活著的傳奇');
  if (hero.reputation.honor >= 35) titles.add('守誓賢者');
  if (hero.reputation.dread >= 30) titles.add('令人聞風喪膽之徒');
  if (hero.corruption >= 55) titles.add('深淵行者');
  if (hero.scars.length >= 2) titles.add('百戰殘軀');
  return [...titles];
}

export function getHeroTitleDisplay(hero: Hero): string {
  const list = hero.reputation.titles;
  if (list.length === 0) return '無名旅人';
  return list[list.length - 1];
}
