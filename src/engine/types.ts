export interface HexCoord {
  q: number;
  r: number;
}

export type BiomeType =
  | 'verdant_wilds'
  | 'ancient_forest'
  | 'highland_crags'
  | 'mist_marsh'
  | 'ashen_waste'
  | 'crystal_rift'
  | 'megastructure_ruins'
  | 'star_sea';

export type SiteType =
  | 'citadel'
  | 'town'
  | 'village'
  | 'outpost'
  | 'catacomb'
  | 'abandoned_mine'
  | 'ruined_keep'
  | 'arcane_spire'
  | 'rift_cavern'
  | 'shrine'
  | 'titan_lair'
  | 'battlefield'
  | 'ancestor_tomb'
  | 'hero_monument'
  | 'corrupted_citadel'
  | 'ruined_waystation'
  | 'bandit_camp'
  | 'oasis_spring'
  | 'monolith_ring'
  | 'caravan_wreck'
  | 'beast_den';

export type RaceId =
  | 'human'
  | 'dwarf'
  | 'elf'
  | 'goblin'
  | 'lizardfolk'
  | 'kenku'
  | 'ashborn'
  | 'hollowforged';

export type ClassId =
  | 'vanguard'
  | 'ranger'
  | 'delver'
  | 'arcanist'
  | 'templar'
  | 'sellsword';

export type WeaponFamily = 'sword' | 'axe' | 'bow' | 'dagger' | 'staff';

export type DamageTag = 'physical' | 'fire' | 'poison' | 'holy' | 'arcane' | 'sunder';

export type ConsumableId =
  | 'rations'
  | 'torch'
  | 'bandage'
  | 'elixir'
  | 'firebomb'
  | 'venom'
  | 'smoke_bomb';

export type ScrollId = 'lightning_scroll' | 'scrying_scroll' | 'recall_scroll';

export type TradeGoodId =
  | 'ancient_relic'
  | 'mithril_ore'
  | 'beast_scales'
  | 'rare_spice'
  | 'arcane_core'
  | 'war_provisions';

export type DeityDomain =
  | '烈焰'
  | '深海'
  | '時序'
  | '亡魂'
  | '星骸'
  | '豐饒'
  | '戰爭'
  | '秘法';

export type SpellId =
  | 'rift_bolt'
  | 'abyssal_nova'
  | 'bone_ward'
  | 'soul_siphon'
  | 'astral_sight';

export type AttributeKey = 'might' | 'agility' | 'arcana' | 'charm';

export interface Attributes {
  might: number;
  agility: number;
  arcana: number;
  charm: number;
}

export interface WeaponSkill {
  id: string;
  name: string;
  description: string;
  staminaCost: number;
  corruptionCost?: number;
  damageMultiplier: number;
  tag: DamageTag;
  targetScope?: 'single' | 'cleave' | 'all' | 'ranged';
  effect?:
    | 'parry_riposte'
    | 'multi_strike'
    | 'sunder_armor'
    | 'intimidate'
    | 'bleed'
    | 'backstab'
    | 'evade_shot'
    | 'arcane_shield';
}

export interface Item {
  id: string;
  name: string;
  slot: 'weapon' | 'armor' | 'talisman';
  rarity: 'common' | 'rare' | 'epic' | 'artifact' | 'heirloom';
  weaponFamily?: WeaponFamily;
  armorClass?: 'light' | 'medium' | 'heavy';
  attackBonus: number;
  defenseBonus: number;
  evasionBonus: number;
  statBonus?: Partial<Attributes>;
  damageTag?: DamageTag;
  value: number;
  isArtifact?: boolean;
  isHeirloom?: boolean;
  deityId?: string;
  specialPower?: string;
  curseDescription?: string;
  corruptionPerCombat?: number;
  lifesteal?: number;
  creatorName: string;
  createdYear: number;
  provenance: string[];
}

export interface HeroScar {
  id: string;
  name: string;
  description: string;
  year: number;
  statPenalty?: Partial<Attributes>;
  maxHpPenalty?: number;
}

export interface ReputationProfile {
  renown: number;
  honor: number;
  dread: number;
  titles: string[];
  deityDevotion: Record<string, number>;
}

export interface PersonalVow {
  id: string;
  title: string;
  description: string;
  kind: 'recover_artifact' | 'slay_beast' | 'reclaim_ancestor' | 'resolve_crisis';
  targetHex?: HexCoord;
  targetId?: string;
  targetName: string;
  completed: boolean;
}

export interface Companion {
  id: string;
  name: string;
  race: RaceId;
  role: 'guard' | 'scout' | 'herbalist' | 'arcanist' | 'sellsword';
  roleLabel: string;
  factionId?: string;
  trait: string;
  hp: number;
  maxHp: number;
  attack: number;
  defense: number;
  loyalty: number; // 0..100
  hireCost: number;
  upkeepPaidDay: number;
  scars: string[];
  historyNote: string;
  alive: boolean;
  deserted?: boolean;
  tactic: 'assist' | 'guard' | 'support';
}

export interface Hero {
  id: string;
  name: string;
  generation: number;
  race: RaceId;
  classId: ClassId;
  originNote: string;
  age: number;
  lifespan: number | null; // null for Hollowforged (ageless)
  hex: HexCoord;
  level: number;
  xp: number;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  corruption: number; // 0..100 -> 100 transforms into Corrupted Fallen Hero!
  gold: number;
  stats: Attributes;
  weapon: Item;
  armor: Item;
  talisman: Item | null;
  inventory: Item[];
  consumables: Record<ConsumableId, number>;
  scrolls: Record<ScrollId, number>;
  tradeGoods: Record<TradeGoodId, number>;
  knownSpells: SpellId[];
  scars: HeroScar[];
  reputation: ReputationProfile;
  personalVow: PersonalVow;
  companions: Companion[];
  kills: number;
  dungeonsCleared: number;
  deeds: string[];
  status: 'active' | 'retired' | 'fallen' | 'corrupted' | 'aged';
  deathCause?: string;
  deathYear?: number;
  deathHex?: HexCoord;
  slainBy?: string;
  bleeding?: number;
  poisoned?: number;
}

export interface Deity {
  id: string;
  name: string;
  title: string;
  domain: DeityDomain;
  symbol: string;
  temperament: string;
  dogma: string;
  rivalDeityId?: string;
  sacredBiome: BiomeType;
  miracleName: string;
  miracleDescription: string;
  miracleTag: DamageTag;
}

export interface ForgottenBeastBlueprint {
  id: string;
  name: string;
  epithet: string;
  material: string;
  form: string;
  abilityName: string;
  abilityDesc: string;
  weakness: DamageTag;
  weaknessLabel: string;
  originMyth: string;
  hex: HexCoord;
  powerTier: number;
  status: 'slumbering' | 'roaming' | 'slain';
  slainByHeroName?: string;
  slainYear?: number;
  killCount: number;
  victims: string[];
}

export interface Mythos {
  worldName: string;
  cosmogonyEraName: string;
  creationMyth: string;
  deities: Deity[];
  titans: ForgottenBeastBlueprint[];
  artifactIds: string[];
}

export interface Faction {
  id: string;
  name: string;
  primaryRace: RaceId;
  patronDeityId: string;
  ethos: 'expansionist' | 'zealot' | 'mercantile' | 'isolationist' | 'raider';
  ethosLabel: string;
  color: string;
  capitalHex: HexCoord;
  settlementKeys: string[];
  rulerName: string;
  foundedYear: number;
  extinctYear?: number;
  isExtinct: boolean;
  parentFactionId?: string;
  power: number; // 10..100
  stability: number; // 0..100
  relations: Record<string, number>; // -100..100
  playerReputation: number; // -100..100
  historyHighlights: string[];
}

export interface ActiveWar {
  id: string;
  name: string;
  attackerId: string;
  defenderId: string;
  startedYear: number;
  targetHex: HexCoord;
  targetSiteName: string;
  frontHex: HexCoord;
  warScore: number; // -100 (defender winning) to +100 (attacker winning)
  casualties: number;
  status: 'active' | 'concluded';
  outcomeSummary?: string;
}

export interface WorldThreat {
  id: string;
  name: string;
  archetype: 'warlord' | 'rift_cult' | 'forgotten_beast' | 'plague_blight' | 'corrupted_hero';
  nemesisName: string;
  factionId?: string;
  beastId?: string;
  hex: HexCoord;
  clock: number;
  maxClock: number;
  severity: number; // 1..5
  rootCauseChronicleId?: string;
  status: 'active' | 'resolved' | 'erupted';
  description: string;
}

export interface Quest {
  id: string;
  title: string;
  description: string;
  kind:
    | 'bounty_hunt'
    | 'delve_relic'
    | 'war_front'
    | 'purge_rift'
    | 'scout_frontier'
    | 'personal_favor';
  factionId?: string;
  giverNpcId?: string;
  targetHex: HexCoord;
  targetName: string;
  rewardGold: number;
  rewardRenown: number;
  completed: boolean;
  failed?: boolean;
  issuedYear: number;
}

export type FactKind =
  | 'site_location'
  | 'artifact_clue'
  | 'beast_weakness'
  | 'war_intel'
  | 'ancestor_lore'
  | 'faction_secret';

export interface WorldFact {
  id: string;
  kind: FactKind;
  title: string;
  detail: string;
  hex?: HexCoord;
  beastId?: string;
  artifactId?: string;
  factionId?: string;
  requiredRoles?: NpcRole[];
  regionKey?: string;
  yearCreated: number;
}

export type NpcRole =
  | 'innkeeper'
  | 'smith'
  | 'scout'
  | 'scholar'
  | 'priest'
  | 'lord'
  | 'merchant'
  | 'smuggler';

export interface NotableNpc {
  id: string;
  name: string;
  race: RaceId;
  role: NpcRole;
  roleLabel: string;
  personality: string;
  siteId: string;
  siteName: string;
  hex: HexCoord;
  factionId?: string;
  age: number;
  lifespan: number | null;
  alive: boolean;
  attitude: number; // -50..100
  metGenerations: number[];
  rememberedHeroNames: string[];
  sharedFactIds: string[];
  recruitable: boolean;
  bribed?: boolean;
  personalFavorIssued?: boolean;
}

export interface SiteDefinition {
  id: string;
  name: string;
  type: SiteType;
  hex: HexCoord;
  regionKey: string;
  factionId?: string;
  deityId?: string;
  frontierTier: number;
  maxDepth?: number;
  artifactId?: string;
  beastId?: string;
  heroId?: string;
  parentSiteId?: string;
  loreSummary: string;
}

export interface SiteState {
  siteId: string;
  cleared?: boolean;
  razed?: boolean;
  underSiegeByFactionId?: string;
  capturedByFactionId?: string;
  warScarred?: string; // Permanent war damage/ruins marker left after a war!
  artifactLooted?: boolean;
  visitCount: number;
  lastVisitedYear?: number;
  customNote?: string;
}

export interface RegionChunk {
  regionKey: string;
  rx: number;
  ry: number;
  name: string;
  frontierTier: number;
  controllingFactionId?: string;
  primaryRace: RaceId;
  microHistory: string;
  sites: SiteDefinition[];
  roadKeys: string[];
}

export interface TileMutation {
  hexKey: string;
  biomeOverride?: BiomeType;
  siteOverride?: SiteDefinition;
  chronicleIds: string[];
  scarredLabel?: string;
  warScarred?: boolean;
}

// ==================== WALKABLE LOCAL ZONE (CAVES OF QUD 32x22) ====================
export type ZoneTileKind =
  | 'floor_stone'
  | 'floor_wood'
  | 'floor_grass'
  | 'floor_road'
  | 'floor_dungeon'
  | 'floor_ash'
  | 'floor_rift'
  | 'wall_stone'
  | 'wall_wood'
  | 'wall_ruined'
  | 'wall_chrome'
  | 'door_closed'
  | 'door_open'
  | 'water'
  | 'tree'
  | 'crater'
  | 'rubble'
  | 'war_banner'
  | 'bones'
  | 'campfire'
  | 'stairs_down'
  | 'stairs_up';

export type ZonePropKind =
  | 'chest'
  | 'lore_tablet'
  | 'forge'
  | 'market_stall'
  | 'bounty_board'
  | 'inn_bed'
  | 'shrine_altar'
  | 'sarcophagus'
  | 'monument_pillar'
  | 'trap'
  | 'war_cache'
  | 'spring_well'
  | 'caravan_crate';

export type ZoneRoofKind = 'roof_stone' | 'roof_wood' | 'roof_chrome' | 'roof_ruined';

export interface ZoneBuilding {
  id: string;
  name: string;
  tag: string;
  x: number;
  y: number;
  w: number;
  h: number;
  roof: ZoneRoofKind;
  doorX: number;
  doorY: number;
}

export interface ZoneProp {
  id: string;
  kind: ZonePropKind;
  x: number;
  y: number;
  label: string;
  used: boolean;
  artifactId?: string;
  deityId?: string;
  ancestorHeroId?: string;
}

export interface ZoneActor {
  id: string;
  kind: 'npc' | 'enemy' | 'companion';
  name: string;
  x: number;
  y: number;
  race?: RaceId;
  npcId?: string;
  companionId?: string;
  enemyCategory?: BestiaryEntry['category'];
  enemyTier?: 1 | 2 | 3 | 4;
  enemyMaterial?: string;
  beastId?: string;
  threatId?: string;
  warId?: string;
  fallenHeroId?: string;
  isBoss?: boolean;
  homeX: number;
  homeY: number;
  wanderRadius: number;
  alive: boolean;
}

export interface LocalZoneState {
  zoneKey: string; // e.g. "0,0:d0"
  worldHex: HexCoord;
  title: string;
  subtitle: string;
  siteId?: string;
  siteType?: SiteType;
  depth: number; // 0 = surface/interior, 1..N = dungeon floors
  maxDepth: number;
  width: number;
  height: number;
  tiles: ZoneTileKind[]; // row-major length = width * height
  explored: boolean[]; // local FOV memory
  playerX: number;
  playerY: number;
  props: ZoneProp[];
  actors: ZoneActor[];
  buildings: ZoneBuilding[];
  isIndoor: boolean;
  hasWarScars: boolean;
  underSiege: boolean;
  turnCount: number;
}

export interface ResolvedHexTile {
  q: number;
  r: number;
  key: string;
  biome: BiomeType;
  elevation: number;
  moisture: number;
  anomaly: number;
  frontierTier: number;
  regionKey: string;
  regionName: string;
  isRoad: boolean;
  controllingFactionId?: string;
  site?: SiteDefinition;
  siteState?: SiteState;
  mutation?: TileMutation;
  activeWar?: ActiveWar;
  activeThreat?: WorldThreat;
}

export interface BestiaryEntry {
  id: string;
  name: string;
  tier: 1 | 2 | 3 | 4;
  category: 'biome' | 'faction' | 'dungeon' | 'nemesis' | 'fallen_hero' | 'forgotten_beast';
  description: string;
  weakness?: DamageTag;
  weaknessKnown: boolean;
  encounters: number;
  kills: number;
  heroesSlain: string[];
  firstSeenYear: number;
  signatureIntent: string;
}

export type EnemyIntentType =
  | 'heavy_strike'
  | 'bleed_rend'
  | 'poison_spit'
  | 'armor_break'
  | 'abyssal_curse'
  | 'guard_counter'
  | 'fire_breath';

export interface EnemyIntent {
  type: EnemyIntentType;
  label: string;
  damage: number;
  description: string;
}

export interface EnemyInstance {
  id: string;
  bestiaryId: string;
  name: string;
  title?: string;
  tier: 1 | 2 | 3 | 4;
  category: BestiaryEntry['category'];
  race?: RaceId;
  row?: 'front' | 'back';
  roleLabel?: string;
  staggeredTurns?: number;
  hp: number;
  maxHp: number;
  armor: number;
  baseArmor: number;
  attack: number;
  weakness?: DamageTag;
  beastId?: string;
  threatId?: string;
  warId?: string;
  fallenHeroId?: string;
  intent: EnemyIntent;
  bleeding: number;
  poisoned: number;
  burning: number;
  vulnerableTurns: number;
  guarding: boolean;
  lootGold: number;
  lootItem?: Item;
  lootTradeGood?: TradeGoodId;
  isNemesis?: boolean;
}

export interface CombatEffectBadge {
  targetId: string;
  text: string;
  tone: 'dmg' | 'weak' | 'stagger' | 'heal' | 'shield' | 'miss';
}

export interface CombatState {
  id: string;
  /** Currently focused living enemy (kept synced with targetEnemyId for compatibility) */
  enemy: EnemyInstance;
  /** Full enemy squad (1-4 enemies split across frontline & backline!) */
  enemies: EnemyInstance[];
  targetEnemyId: string;
  turn: number;
  momentum: number; // 0..100 -> unleash free full-squad finisher!
  heroGuarding: boolean;
  heroShield: number;
  heroVenomActive: boolean;
  heroEvading: boolean;
  classArtCooldown: number;
  miracleUsed: boolean;
  log: string[];
  lastEffects?: CombatEffectBadge[];
  source: 'wilderness' | 'delve' | 'war' | 'titan' | 'nemesis' | 'ambush';
  siteId?: string;
  questId?: string;
  zoneActorId?: string;
}

export type DelveRoomType =
  | 'trap'
  | 'lore_tablet'
  | 'guardian'
  | 'treasure'
  | 'ancestor_shrine'
  | 'boss_vault';

export interface DelveRoom {
  id: string;
  type: DelveRoomType;
  title: string;
  description: string;
  resolved: boolean;
  checkStat?: AttributeKey;
  checkDifficulty?: number;
}

export interface DelveState {
  siteId: string;
  siteName: string;
  siteType: SiteType;
  hex: HexCoord;
  depth: number;
  maxDepth: number;
  torchesBurned: number;
  darkPenalty: boolean;
  currentRoom: DelveRoom;
  lootGold: number;
  lootItems: Item[];
  lootGoods: Partial<Record<TradeGoodId, number>>;
  log: string[];
  artifactId?: string;
}

export interface EncounterChoice {
  id: string;
  label: string;
  hint: string;
  checkStat?: AttributeKey;
  difficulty?: number;
  goldCost?: number;
  consumableCost?: ConsumableId;
  requiresDread?: number;
  requiresHonor?: number;
}

export interface EncounterState {
  id: string;
  title: string;
  description: string;
  category: 'wilderness' | 'shrine' | 'ancestor_tomb' | 'war_camp' | 'traveler' | 'monument';
  hex: HexCoord;
  siteId?: string;
  deityId?: string;
  ancestorHeroId?: string;
  choices: EncounterChoice[];
  resolvedText?: string;
  rollSummary?: string;
  finished?: boolean;
}

export interface ChronicleEntry {
  id: string;
  year: number;
  eraName: string;
  generation: number; // 0 for pre-history
  category:
    | 'myth'
    | 'prehistory'
    | 'war'
    | 'crisis'
    | 'era'
    | 'hero'
    | 'death'
    | 'artifact'
    | 'beast'
    | 'faction';
  title: string;
  summary: string;
  hex?: HexCoord;
  heroId?: string;
  factionIds?: string[];
}

export interface LogEntry {
  id: string;
  year: number;
  day: number;
  headline: string;
  text: string;
  dialogue?: string;
  tone: 'info' | 'combat' | 'lore' | 'danger' | 'legacy' | 'npc';
  source: 'offline' | 'ai';
}

export interface WorldEra {
  number: number;
  name: string;
  startedYear: number;
  modifierLabel: string;
  magicPowerMod: number; // e.g. 1.0, 1.25, 0.8
  corruptionMod: number; // e.g. 1.0, 1.3, 0.8
  warFrequencyMod: number;
  lootMod: number;
}

export interface HeirCandidate {
  id: string;
  name: string;
  race: RaceId;
  classId: ClassId;
  weaponFamily: WeaponFamily;
  originTitle: string;
  originNote: string;
  isSurvivingCompanion?: boolean;
  sourceCompanionId?: string;
  inheritedItem?: Item;
  startingGoldBonus: number;
  startingHonor: number;
  startingDread: number;
  vowPreview: string;
}

export interface SuccessionSummary {
  fallenHero: Hero;
  yearsSkipped: number;
  fromYear: number;
  toYear: number;
  elegy: string;
  worldChanges: string[];
  candidates: HeirCandidate[];
}

export interface NarrativeSettings {
  mode: 'offline' | 'ai';
  apiKey: string;
  soundEnabled: boolean;
}

export interface WorldState {
  version: number;
  seed: string;
  preHistoryYears: number;
  worldMode: 'adventuring' | 'succession' | 'legends';
  viewMode: 'local' | 'overworld';
  localZone: LocalZoneState | null;
  clearedZoneActorIds: Record<string, boolean>;
  usedZonePropIds: Record<string, boolean>;
  year: number;
  dayOfYear: number; // 1..360 (4 seasons x 90 days)
  hourOfDay: number; // 0..23 (24-hour Shichen pacing; days advance only on 24h wrap!)
  totalDaysElapsed: number;
  era: WorldEra;
  eraTension: number;
  mythos: Mythos;
  hero: Hero;
  ancestors: Hero[];
  factions: Faction[];
  wars: ActiveWar[];
  threats: WorldThreat[];
  quests: Quest[];
  artifacts: Record<string, Item>;
  worldFacts: WorldFact[];
  playerKnowledge: Record<string, boolean>;
  markedHexes: Record<string, string>; // hexKey -> label revealed by NPC/rumors
  notableNpcs: Record<string, NotableNpc>;
  bestiary: Record<string, BestiaryEntry>;
  siteStates: Record<string, SiteState>;
  mutations: Record<string, TileMutation>;
  discovered: Record<string, boolean>;
  chronicle: ChronicleEntry[];
  logs: LogEntry[];
  legacyVaultGold: number;
  activeCombat: CombatState | null;
  activeDelve: DelveState | null;
  activeEncounter: EncounterState | null;
  activeNpcId: string | null;
  succession: SuccessionSummary | null;
  preHistoryHighlights: string[];
}
