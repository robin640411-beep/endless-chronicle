import { useState } from 'react';
import {
  AlertTriangle, ArrowUpRight, Axe, Bandage, Bomb, CloudFog, Crosshair, Droplet, Feather,
  Flame, FlaskConical, Footprints, Heart, ScrollText, Shield, Skull, Sparkles, Sword,
  Swords, WandSparkles, Zap,
} from 'lucide-react';
import { BattleCreature, BattleLandscape } from '../art/BattleScene';
import { DAMAGE_TAG_LABELS, WEAPON_SKILLS } from '../engine/items';
import { ARCANE_SPELLS, getEffectiveSpellCorruption } from '../engine/magicAndEconomy';
import { CLASSES } from '../engine/racesAndClasses';
import type { CombatEffectBadge, CombatState, EnemyInstance, WeaponFamily } from '../engine/types';
import { useGameStore } from '../store/gameStore';
import { RaceCrest } from './RaceCrest';
import './battle.css';

type DeckTab = 'skills' | 'items' | 'log';

const SOURCE_LABELS: Record<CombatState['source'], string> = {
  wilderness: '荒野遭遇戰',
  war: '前線戰團交鋒',
  delve: '地城守衛戰',
  titan: '遺忘巨獸討伐戰',
  nemesis: '宿敵決死戰',
  ambush: '突襲伏擊戰',
};

const SCOPES = { single: '單體', ranged: '貫穿後排', cleave: '橫掃兩人', all: '全體' };
const TECHNIQUES: Record<string, string> = {
  sword_slash: '精準揮砍，回復耐力',
  sword_parry: '本回合減傷並反擊',
  sword_flurry: '連斬目標與另一名敵人',
  axe_cleave: '重斧揮砍，回復耐力',
  axe_sunder: '護甲永久 −3，破甲可造成暈眩',
  axe_roar: '重劈所有敵人，使其易傷 2 回合',
  bow_shot: '忽略部分護甲，回復耐力',
  bow_snipe: '直取要害，流血 3 回合',
  bow_skirmish: '雙箭齊射，本回合閃避',
  dagger_stab: '快速刺擊，回復耐力',
  dagger_lacerate: '劃傷兩名敵人，流血 3 回合',
  dagger_backstab: '對流血、中毒或易傷敵人造成額外傷害',
  staff_bolt: '秘火穿透護甲，回復耐力',
  staff_cataclysm: '引爆裂隙，轟擊所有敵人',
  staff_ward: '護盾 +12，釋放秘法震波',
};
const WEAPONS: Record<WeaponFamily, typeof Sword> = {
  sword: Sword, axe: Axe, bow: ArrowUpRight, dagger: Feather, staff: WandSparkles,
};

function Meter({ value, max, tone }: { value: number; max: number; tone: 'red' | 'blue' | 'gold' }) {
  return (
    <span className="battle-meter" data-tone={tone}>
      <span style={{ width: Math.max(0, Math.min(100, 100 * value / Math.max(1, max))) + '%' }} />
    </span>
  );
}

function Impacts({ effects }: { effects: CombatEffectBadge[] }) {
  return effects.length ? (
    <span className="battle-impacts">
      {effects.slice(0, 2).map((ef, i) => <span key={i} data-tone={ef.tone}>{ef.text}</span>)}
    </span>
  ) : null;
}

export function BattleScreen() {
  const world = useGameStore((s) => s.world);
  const combatAction = useGameStore((s) => s.combatAction);
  const selectCombatTarget = useGameStore((s) => s.selectCombatTarget);
  const setCompanionTactic = useGameStore((s) => s.setCompanionTactic);
  const [deckTab, setDeckTab] = useState<DeckTab>('skills');

  if (!world?.activeCombat) return null;
  const combat = world.activeCombat;
  const hero = world.hero;
  const enemies = combat.enemies?.length ? combat.enemies : [combat.enemy];
  const livingEnemies = enemies.filter((e) => e.hp > 0);
  const guardedBack = livingEnemies.some(e => e.row !== 'back') && livingEnemies.some(e => e.row === 'back');
  const family = hero.weapon.weaponFamily ?? 'sword';
  const Weapon = WEAPONS[family];
  const skills = WEAPON_SKILLS[family];
  const cls = CLASSES[hero.classId];
  const combatSpells = hero.knownSpells.filter((id) => ARCANE_SPELLS[id].combatOnly);
  const availableMiracles = combat.miracleUsed ? [] : world.mythos.deities.filter(
    (d) => (hero.reputation.deityDevotion[d.id] ?? 0) >= 15,
  );
  const livingComps = hero.companions.filter((c) => c.alive && !c.deserted);
  const momentum = combat.momentum ?? 0;
  const effects = combat.lastEffects ?? [];
  const latestLog = combat.log[combat.log.length - 1] ?? '戰鬥開始！';
  const supplies = [
    { id: 'firebomb', icon: Bomb, label: '燃燒瓶', text: '全體火傷、點燃 3 回合' },
    { id: 'lightning_scroll', icon: Zap, label: '雷殛卷軸', text: '全體碎甲 −3、雷擊' },
    { id: 'venom', icon: Droplet, label: '腐毒塗膏', text: '本場戰鬥武器附毒' },
    { id: 'bandage', icon: Bandage, label: '止血繃帶', text: '止血、生命 +12' },
    { id: 'elixir', icon: FlaskConical, label: '淨化藥劑', text: '解毒、腐化 −14' },
    { id: 'smoke_bomb', icon: CloudFog, label: '煙霧彈', text: '全隊安全撤退' },
  ] as const;

  const renderEnemy = (en: EnemyInstance) => {
    const dead = en.hp <= 0;
    const isTarget = !dead && (combat.targetEnemyId ?? combat.enemy.id) === en.id;
    const staggered = !dead && (en.staggeredTurns ?? 0) > 0;
    const material = en.beastId ? world.mythos.titans.find((t) => t.id === en.beastId)?.material : undefined;
    const weakness = world.bestiary[en.bestiaryId]?.weaknessKnown && en.weakness ? DAMAGE_TAG_LABELS[en.weakness] : '未知';
    const role = en.roleLabel ?? (en.row === 'back' ? '後排' : '前排');
    return (
      <button
        key={en.id}
        type="button"
        disabled={dead}
        aria-pressed={isTarget}
        title={dead ? en.name : [en.name, en.title, en.intent.description].filter(Boolean).join(' · ')}
        onClick={() => selectCombatTarget(en.id)}
        className="battle-unit"
        data-row={en.row ?? 'front'}
        data-tier={en.tier}
      >
        <span className="battle-figure">
          <span className="battle-target">
            {isTarget ? <><Crosshair size={13} /> 鎖定目標</> : dead ? <Skull size={15} /> : null}
          </span>
          <span className="battle-sprite">
            <BattleCreature enemy={en} material={material} />
          </span>
          <Impacts key={combat.turn} effects={effects.filter(e => e.targetId === en.id)} />
        </span>
        <span className="battle-nameplate">
          <span className="battle-unit-title">
            <strong className="font-chronicle">{en.name}</strong>
            <small>{role}</small>
          </span>
          <Meter value={en.hp} max={en.maxHp} tone="red" />
          <span className="battle-stats">
            <span><Heart size={12} /> {en.hp}/{en.maxHp}</span>
            <span><Shield size={12} /> {en.armor}</span>
            {!dead && <span>弱點 {weakness}</span>}
          </span>
          {!dead && (
            <span className="battle-status">
              {en.bleeding > 0 && <span>流血 {en.bleeding}</span>}
              {en.poisoned > 0 && <span>劇毒 {en.poisoned}</span>}
              {en.burning > 0 && <span>灼燒 {en.burning}</span>}
              {en.vulnerableTurns > 0 && <span>易傷 {en.vulnerableTurns}</span>}
            </span>
          )}
          <span className="battle-intent">
            {dead ? '已擊破' : staggered ? '破防暈眩，本回無法攻擊' : (
              <><AlertTriangle size={13} /> {en.intent.label}<b>約 {en.intent.damage}</b></>
            )}
          </span>
        </span>
      </button>
    );
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="戰術小隊戰鬥畫面" className="battle-overlay">
      <div className="battle-shell">
        <div className="battle-heading">
          <div className="battle-title font-chronicle">
            <Swords size={22} />
            {SOURCE_LABELS[combat.source]}
          </div>
          <span className="battle-turn">第 {combat.turn} 回合</span>
          <span className="battle-count"><Skull size={14} /> 敵陣 {livingEnemies.length}/{enemies.length}</span>
          {momentum >= 100 ? (
            <button className="battle-finisher" type="button" onClick={() => combatAction({ type: 'unleash_momentum' })} title="戰意爆發，不耗耐力橫掃全體">
              <Zap size={16} /> 全軍破陣
            </button>
          ) : (
            <span className="battle-momentum">
              戰意 {momentum}%<Meter value={momentum} max={100} tone="gold" />
            </span>
          )}
        </div>

        <div className="battle-stage">
          <BattleLandscape source={combat.source} />
          <div className="battle-formation">
            <div className="battle-units" data-count={enemies.length}>
              {enemies.map(renderEnemy)}
            </div>
          </div>
        </div>

        <div className="battle-party">
          <div className="battle-hero">
            <RaceCrest race={hero.race} size={54} />
            <div className="battle-hero-bio">
              <div className="battle-hero-title">
                <strong className="font-chronicle">{hero.name}</strong> 等級 {hero.level}
              </div>
              <div className="battle-conditions">
                <span><Flame size={13}/> 腐化 {hero.corruption}</span>
                {combat.heroShield > 0 && <span>護盾 {combat.heroShield}</span>}
                {combat.heroVenomActive && <span>淬毒</span>}
                {!!hero.bleeding && <span>流血 {hero.bleeding}</span>}
                {!!hero.poisoned && <span>中毒 {hero.poisoned}</span>}
              </div>
              <Impacts key={combat.turn} effects={effects.filter(e => e.targetId === 'hero')} />
            </div>
            <div className="battle-hero-meters">
              <div><Heart size={13} />生命<em>{hero.hp}/{hero.maxHp}</em></div>
              <Meter value={hero.hp} max={hero.maxHp} tone="red" />
              <div><Zap size={13} />耐力<em>{hero.stamina}/{hero.maxStamina}</em></div>
              <Meter value={hero.stamina} max={hero.maxStamina} tone="blue" />
            </div>
          </div>
          {livingComps.map((c) => (
            <div className="battle-companion" key={c.id}>
              <RaceCrest race={c.race} size={42} />
              <div className="battle-companion-stats">
                <span><strong>{c.name}</strong> {c.hp}/{c.maxHp}</span>
                <Meter value={c.hp} max={c.maxHp} tone="blue" />
                <div className="battle-tactics">
                  {(['assist', 'guard', 'support'] as const).map((t) => (
                    <button key={t} type="button" aria-pressed={c.tactic === t} onClick={() => setCompanionTactic(c.id, t)}>
                      {t === 'assist' ? '協攻' : t === 'guard' ? '護衛' : '援護'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ))}
          {!livingComps.length && (
            <div className="battle-hint">
              <Crosshair size={17} />
              {guardedBack ? '前排掩護中，近戰攻擊後排的傷害降低 25%。遠程可貫穿掩護。' :
                enemies.length > 1 ? '點選敵人可切換目標，留意下回合的攻擊預告。' :
                  '命中弱點可造成 1.75 倍傷害，並打斷敵人的攻勢。'}
            </div>
          )}
        </div>

        <div className="battle-ticker" role="status">
          <ScrollText size={14} />
          <span>{guardedBack && <b className={livingComps.length ? '' : 'battle-cover'}>近戰攻後排 −25%</b>}{latestLog}</span>
        </div>

        <div className="battle-deck">
          <div className="battle-tabs">
            <button type="button" aria-pressed={deckTab === 'skills'} onClick={() => setDeckTab('skills')}>
              <Sword size={15} /> 武技・奧義
            </button>
            <button type="button" aria-pressed={deckTab === 'items'} onClick={() => setDeckTab('items')}>
              <Sparkles size={15} /> 禁咒・道具
            </button>
            <button type="button" aria-pressed={deckTab === 'log'} onClick={() => setDeckTab('log')}>
              <ScrollText size={15} /> 戰報 ({combat.log.length})
            </button>
          </div>
          <div className="battle-columns">
            <div className="battle-skills" data-inactive={deckTab !== 'skills'}>
              {skills.map((sk) => (
                <button
                  key={sk.id}
                  type="button"
                  disabled={hero.stamina < sk.staminaCost}
                  onClick={() => combatAction({ type: 'weapon_skill', skillId: sk.id })}
                  className="battle-skill"
                  title={sk.description}
                >
                  <Weapon size={21} />
                  <span>
                    <b>{sk.name}<small>{SCOPES[sk.targetScope ?? 'single']}</small>
                      <em>
                        {sk.staminaCost === 0 ? '回耐 1' : '耐力 ' + sk.staminaCost}
                        {!!sk.corruptionCost && ' · 腐化 +' + getEffectiveSpellCorruption(hero, world, sk.corruptionCost)}
                      </em>
                    </b>
                    <span>{TECHNIQUES[sk.id] ?? sk.description} · {DAMAGE_TAG_LABELS[combat.heroVenomActive ? 'poison' : hero.weapon.damageTag ?? sk.tag]}</span>
                  </span>
                </button>
              ))}
              <div className="battle-core">
                <button
                  type="button"
                  disabled={combat.classArtCooldown > 0 || hero.stamina < cls.art.staminaCost}
                  onClick={() => combatAction({ type: 'class_art' })}
                  title={cls.art.description}
                >
                  <b><Sparkles size={14} />{cls.art.name}</b>
                  {combat.classArtCooldown > 0 ? '冷卻 ' + combat.classArtCooldown + ' 回合' : '奧義 · 耐力 ' + cls.art.staminaCost}
                </button>
                <button type="button" onClick={() => combatAction({ type: 'guard' })}>
                  <b><Shield size={14} />防禦架勢</b>
                  減傷 · 回耐 {hero.classId === 'vanguard' ? 5 : 3}
                </button>
                <button type="button" onClick={() => combatAction({ type: 'flee' })}>
                  <b><Footprints size={14} />嘗試撤退</b>
                  雙骰敏銳檢定
                </button>
              </div>
            </div>

            <div className="battle-supplies" data-inactive={deckTab !== 'items'}>
              {combatSpells.map((spId) => {
                const sp = ARCANE_SPELLS[spId];
                return (
                  <button
                    type="button"
                    className="battle-magic"
                    key={spId}
                    disabled={hero.stamina < sp.staminaCost}
                    onClick={() => combatAction({ type: 'spell', spellId: spId })}
                    title={sp.description}
                  >
                    <b><WandSparkles size={15} />{sp.name}</b>
                    耐力 {sp.staminaCost} · 腐化 +{getEffectiveSpellCorruption(hero, world, sp.corruptionCost)}{sp.id === 'abyssal_nova' && ' · 全體'}
                  </button>
                );
              })}
              {availableMiracles.map((d) => (
                <button
                  type="button"
                  className="battle-magic"
                  key={d.id}
                  onClick={() => combatAction({ type: 'miracle', deityId: d.id })}
                  title={d.miracleDescription}
                >
                  <b><Sparkles size={15} />{d.miracleName}</b>
                  {d.name}的奇蹟
                </button>
              ))}
              {supplies.map(({ id, label, text, icon: Icon }) => {
                const count = id === 'lightning_scroll' ? hero.scrolls[id] : hero.consumables[id];
                return (
                  <button
                    type="button"
                    key={id}
                    disabled={!count || (id === 'venom' && combat.heroVenomActive)}
                    onClick={() => combatAction(id === 'lightning_scroll' ? { type: 'scroll', id } : { type: 'consumable', id })}
                  >
                    <b><Icon size={15} />{label}<em>×{count}</em></b>
                    {text}
                  </button>
                );
              })}
            </div>

            <div className="battle-log" data-inactive={deckTab !== 'log'}>
              <h3 className="font-chronicle"><ScrollText size={15} /> 戰場紀錄</h3>
              {[...combat.log].reverse().map((line, i) => <p key={i}>{line}</p>)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
