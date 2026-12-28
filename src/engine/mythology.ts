import { createRng, type Rng } from './rng';
import type {
  BiomeType,
  DamageTag,
  Deity,
  DeityDomain,
  ForgottenBeastBlueprint,
  Item,
  Mythos,
  WeaponFamily,
} from './types';

const WORLD_PREFIXES = ['灰燼', '星骸', '裂界', '暮光', '赤銅', '遺忘', '深淵', '碎冠', '永夜', '玄霜'];
const WORLD_SUFFIXES = ['大陸', '諸境', '古界', '荒原', '星域', '群島', '焦土', '紀元海'];

const DEITY_NAMES = [
  '索拉里斯', '莫爾加斯', '伊瑟琳', '卡爾杜姆',
  '維拉諾斯', '奧克圖斯', '賽菲拉', '諾克提斯',
  '阿茲拉爾', '塔洛斯', '艾琳娜', '格魯姆',
];

const DEITY_TEMPLATES: Record<
  DeityDomain,
  {
    title: string;
    symbol: string;
    temperament: string;
    dogma: string;
    sacredBiome: BiomeType;
    miracleName: string;
    miracleDescription: string;
    miracleTag: DamageTag;
  }
> = {
  烈焰: {
    title: '餘火與鍛爐之主',
    symbol: '裂焰鐵砧',
    temperament: '熾烈嚴苛',
    dogma: '萬物皆須經烈火淬煉，懦弱者化作灰燼。',
    sacredBiome: 'ashen_waste',
    miracleName: '神火審判',
    miracleDescription: '降下創世餘火造成高額烈焰破甲傷害並施加灼燒，同時驅散寒意。',
    miracleTag: 'fire',
  },
  深海: {
    title: '沉淵與潮汐之母',
    symbol: '渦旋螺印',
    temperament: '深沉莫測',
    dogma: '所有帝國終將沉入黑潮，唯有順應者得以長存。',
    sacredBiome: 'mist_marsh',
    miracleName: '黑潮覆甲',
    miracleDescription: '喚起深海酸潮腐蝕敵人護甲並附加劇毒，同時賦予護盾。',
    miracleTag: 'poison',
  },
  時序: {
    title: '沙漏與輪迴編織者',
    symbol: '斷環沙漏',
    temperament: '冷漠公正',
    dogma: '生者必老，王朝必傾，唯有銘文永垂不朽。',
    sacredBiome: 'megastructure_ruins',
    miracleName: '時序回溯',
    miracleDescription: '短暫倒轉自身傷勢，回復 18 點生命與 3 點耐力並解除流血。',
    miracleTag: 'holy',
  },
  亡魂: {
    title: '白骨與低語守墓神',
    symbol: '雙瞳顱印',
    temperament: '陰鬱孤傲',
    dogma: '死者從未遠去，只是在地下等待下一次召喚。',
    sacredBiome: 'ashen_waste',
    miracleName: '亡魂號令',
    miracleDescription: '召喚前代戰死者之影撕裂敵手並吸取生命。',
    miracleTag: 'arcane',
  },
  星骸: {
    title: '墜星與裂隙凝視者',
    symbol: '碎裂星環',
    temperament: '狂氣異質',
    dogma: '天空之外皆是真理，凝視深淵者必得異能。',
    sacredBiome: 'star_sea',
    miracleName: '墜星裂擊',
    miracleDescription: '引動天外星骸砸碎敵人，造成毀滅性秘法與碎甲傷害。',
    miracleTag: 'arcane',
  },
  豐饒: {
    title: '古林與血肉之根',
    symbol: '盤根金穗',
    temperament: '狂熱野性',
    dogma: '文明是大地之癬，唯有古林與萬獸永恆繁衍。',
    sacredBiome: 'ancient_forest',
    miracleName: '生命潮湧',
    miracleDescription: '治癒自身與所有隨從大量生命，並淨化劇毒與 10 點腐化。',
    miracleTag: 'holy',
  },
  戰爭: {
    title: '鐵血與斷矛之神',
    symbol: '染血戰斧',
    temperament: '暴烈尚武',
    dogma: '和平不過是下一次征戰前的磨刀之時。',
    sacredBiome: 'highland_crags',
    miracleName: '戰神狂怒',
    miracleDescription: '劈出碎甲重擊並令全隊攻擊振奮，擊碎敵人防禦！',
    miracleTag: 'sunder',
  },
  秘法: {
    title: '禁典與晶核觀測者',
    symbol: '三眼菱晶',
    temperament: '求知無情',
    dogma: '任何代價皆可支付，只要能換取萬物的法則。',
    sacredBiome: 'crystal_rift',
    miracleName: '真理淨光',
    miracleDescription: '釋放神聖與秘法交織的光柱，無視護甲重創並使敵人易傷。',
    miracleTag: 'holy',
  },
};

const BEAST_NAME_PARTS_A = ['卡爾', '阿茲', '維爾', '格羅', '莫拉', '伊格', '索倫', '塔克', '烏爾', '薩拉'];
const BEAST_NAME_PARTS_B = ['薩洛斯', '莫格', '納克', '拉圖斯', '德拉克', '克圖', '維斯', '奧瑪', '澤爾', '骨嚎'];
const BEAST_MATERIALS = ['黑曜石鱗片', '熔融青銅', '腐蝕結晶', '慘白星骨', '滲血泥沼殼', '活體灰燼岩'];
const BEAST_FORMS = ['六翼毒蛾巨蟲', '雙首骨龍', '千眼深淵蠕蟲', '多臂巨石魔像', '無面巨鴉巨獸', '鐵甲裂顎巨蜥'];
const BEAST_ABILITIES: Array<{ name: string; desc: string }> = [
  { name: '焚燼酸霧吐息', desc: '噴吐能融化甲冑的高溫毒霧，造成重傷與持續流血。' },
  { name: '深淵凝視', desc: '直視其千眼將撕裂理智，引發劇烈深淵腐化與內傷。' },
  { name: '裂地碾壓', desc: '揮動巨軀震碎地面與盾牌，極易留下永久殘疾傷疤。' },
  { name: '腐血噴濺', desc: '受創時噴出劇毒黑血，沾染者持續劇毒流失生命。' },
];
const WEAKNESS_OPTIONS: Array<{ tag: DamageTag; label: string }> = [
  { tag: 'fire', label: '畏懼烈焰（燃燒瓶、火系秘法造成 1.75 倍傷害）' },
  { tag: 'sunder', label: '外殼脆點（重斧／碎甲重擊可打裂甲殼並造成 1.75 倍傷害）' },
  { tag: 'holy', label: '懼怕神聖（神祇奇蹟、聖火祝禱造成 1.75 倍傷害）' },
  { tag: 'poison', label: '畏懼劇毒（毒刃、腐毒塗膏造成 1.75 倍傷害）' },
  { tag: 'arcane', label: '抗魔紊亂（秘法禁咒、雷殛卷軸造成 1.75 倍傷害）' },
];

export function generateForgottenBeast(
  rng: Rng,
  index: number,
  hex: { q: number; r: number },
  powerTier: number,
  originMyth: string,
): ForgottenBeastBlueprint {
  const name = `${rng.pick(BEAST_NAME_PARTS_A)}${rng.pick(BEAST_NAME_PARTS_B)}`;
  const material = rng.pick(BEAST_MATERIALS);
  const form = rng.pick(BEAST_FORMS);
  const ability = rng.pick(BEAST_ABILITIES);
  const weak = rng.pick(WEAKNESS_OPTIONS);
  const epithets = ['吞城者', '遺忘災厄', '深淵畸變體', '紀元之噬', '古神棄造', '焦土之噩'];

  return {
    id: `beast_${index}_${rng.int(1000, 9999)}`,
    name,
    epithet: rng.pick(epithets),
    material,
    form,
    abilityName: ability.name,
    abilityDesc: ability.desc,
    weakness: weak.tag,
    weaknessLabel: weak.label,
    originMyth,
    hex,
    powerTier,
    status: 'roaming',
    killCount: 0,
    victims: [],
  };
}

export function generateMythos(seed: string): { mythos: Mythos; creationArtifacts: Item[] } {
  const rng = createRng(`${seed}::mythos`);
  const worldName = `${rng.pick(WORLD_PREFIXES)}${rng.pick(WORLD_SUFFIXES)}`;
  const cosmogonyEraName = `${rng.pick(['原初碎星', '灰燼黎明', '雙月裂界', '黑潮創世'])}神話紀`;

  const domains: DeityDomain[] = rng
    .shuffle(['烈焰', '深海', '時序', '亡魂', '星骸', '豐饒', '戰爭', '秘法'] as DeityDomain[])
    .slice(0, 4);
  const deityNames = rng.shuffle(DEITY_NAMES).slice(0, 4);

  const deities: Deity[] = domains.map((domain, idx) => {
    const tpl = DEITY_TEMPLATES[domain];
    return {
      id: `deity_${idx}`,
      name: deityNames[idx],
      title: tpl.title,
      domain,
      symbol: tpl.symbol,
      temperament: tpl.temperament,
      dogma: tpl.dogma,
      sacredBiome: tpl.sacredBiome,
      miracleName: tpl.miracleName,
      miracleDescription: tpl.miracleDescription,
      miracleTag: tpl.miracleTag,
    };
  });

  // Pair up divine rivalries: (0 <-> 1) and (2 <-> 3)
  deities[0].rivalDeityId = deities[1].id;
  deities[1].rivalDeityId = deities[0].id;
  deities[2].rivalDeityId = deities[3].id;
  deities[3].rivalDeityId = deities[2].id;

  const creationMyth = `在凡人尚未鑄劍的「${cosmogonyEraName}」，${deities[0].name}（${deities[0].domain}）與宿敵${deities[1].name}（${deities[1].domain}）於虛空死戰，碎裂的星骸化作了「${worldName}」的崇山與深淵。隨後${deities[2].name}（${deities[2].domain}）與${deities[3].name}（${deities[3].domain}）降下血脈與誓言，催生出凡人、矮人、精靈、地精、蜥蜴人、鴉人、灰燼裔與不眠鑄骸等萬族；而被眾神遺棄的畸變殘渣，則在邊疆地底化作永恆游蕩的「遺忘巨獸」。`;

  // 3 Initial Mythic Titans placed at outer rings of the sprawling core continent
  const titanCoords = [
    { q: 11, r: -6 },
    { q: -10, r: 5 },
    { q: 2, r: 11 },
  ];
  const titans: ForgottenBeastBlueprint[] = titanCoords.map((hex, i) => {
    const d = deities[i % deities.length];
    return generateForgottenBeast(
      rng,
      i + 1,
      hex,
      3 + i,
      `傳說在創世之戰末期，由${d.name}墜落的血火與深淵殘骸融合而成的遺忘巨獸。`,
    );
  });

  // 3 Creation Artifacts with awesome power + real cost!
  const artifactSpecs: Array<{
    family: WeaponFamily;
    namePrefix: string;
    noun: string;
    tag: DamageTag;
    power: string;
    curse: string;
    lifesteal: number;
    corruption: number;
  }> = [
    {
      family: 'sword',
      namePrefix: '焚誓',
      noun: '神火巨劍',
      tag: 'fire',
      power: '創世餘火：攻擊附帶烈焰傷害且吸取 4 點生命',
      curse: '灼魂代價：每場戰鬥累積 +5 深淵腐化',
      lifesteal: 4,
      corruption: 5,
    },
    {
      family: 'axe',
      namePrefix: '裂星',
      noun: '青銅戰錘',
      tag: 'sunder',
      power: '破界之力：基礎攻擊極高且自帶碎甲威能',
      curse: '狂血代價：每場戰鬥累積 +4 深淵腐化',
      lifesteal: 2,
      corruption: 4,
    },
    {
      family: 'staff',
      namePrefix: '泣淵',
      noun: '星骸權杖',
      tag: 'arcane',
      power: '神話秘法：大幅強化法術與秘法傷害並附帶神聖護佑',
      curse: '凝視代價：每場戰鬥累積 +6 深淵腐化',
      lifesteal: 0,
      corruption: 6,
    },
  ];

  const creationArtifacts: Item[] = artifactSpecs.map((spec, idx) => {
    const deity = deities[idx];
    return {
      id: `artifact_genesis_${idx + 1}`,
      name: `${deity.name.slice(0, 2)}之${spec.namePrefix}${spec.noun}`,
      slot: 'weapon',
      rarity: 'artifact',
      weaponFamily: spec.family,
      attackBonus: 13 + idx,
      defenseBonus: 2,
      evasionBonus: 3,
      statBonus: idx === 2 ? { arcana: 3 } : idx === 1 ? { might: 3 } : { might: 2, charm: 2 },
      damageTag: spec.tag,
      value: 280,
      isArtifact: true,
      deityId: deity.id,
      specialPower: spec.power,
      curseDescription: spec.curse,
      lifesteal: spec.lifesteal,
      corruptionPerCombat: spec.corruption,
      creatorName: `${deity.name}（${deity.title}）`,
      createdYear: 1,
      provenance: [
        `紀元 1 年：由創世神祇「${deity.name}」於${cosmogonyEraName}親手鍛鑄。`,
      ],
    };
  });

  return {
    mythos: {
      worldName,
      cosmogonyEraName,
      creationMyth,
      deities,
      titans,
      artifactIds: creationArtifacts.map((a) => a.id),
    },
    creationArtifacts,
  };
}
