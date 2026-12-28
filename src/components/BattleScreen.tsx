import { useState } from 'react';
import {
  AlertTriangle,
  Crosshair,
  Flame,
  Heart,
  ScrollText,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Zap,
} from 'lucide-react';
import { QudSegmentedBar } from '../art/pixelSprites';
import { DAMAGE_TAG_LABELS, WEAPON_SKILLS } from '../engine/items';
import { ARCANE_SPELLS } from '../engine/magicAndEconomy';
import { CLASSES } from '../engine/racesAndClasses';
import type { CombatEffectBadge, EnemyInstance } from '../engine/types';
import { useGameStore } from '../store/gameStore';
import { EnemyEmblem, RaceCrest } from './RaceCrest';

type DeckTab = 'skills' | 'items' | 'log';

const SOURCE_LABELS: Record<string, string> = {
  wilderness: '荒野遭遇戰',
  war: '前線戰團交鋒',
  delve: '地城守衛戰',
  titan: '遺忘巨獸討伐戰',
  nemesis: '宿敵決死戰',
  ambush: '突襲伏擊戰',
};

const SCOPE_BADGE: Record<string, { label: string; cls: string }> = {
  single: { label: '單體', cls: 'bg-teal-950 text-teal-300 border-teal-500/50' },
  ranged: { label: '貫穿後排', cls: 'bg-fuchsia-950 text-fuchsia-300 border-fuchsia-400/60' },
  cleave: { label: '橫掃×2', cls: 'bg-lime-950 text-lime-300 border-lime-400/60' },
  all: { label: '全體 AoE', cls: 'bg-orange-950 text-[#f4a261] border-[#e87a5d]' },
};

function effectToneClass(tone: CombatEffectBadge['tone']): string {
  switch (tone) {
    case 'weak':
      return 'bg-lime-400 text-[#051115] border-lime-200';
    case 'stagger':
      return 'bg-[#f4a261] text-[#051115] border-amber-200';
    case 'heal':
      return 'bg-emerald-500 text-[#051115] border-emerald-200';
    case 'shield':
      return 'bg-teal-400 text-[#051115] border-teal-200';
    case 'miss':
      return 'bg-slate-700 text-teal-100 border-teal-400';
    default:
      return 'bg-rose-600 text-white border-rose-300';
  }
}

export function BattleScreen() {
  const world = useGameStore((s) => s.world);
  const combatAction = useGameStore((s) => s.combatAction);
  const selectCombatTarget = useGameStore((s) => s.selectCombatTarget);
  const setCompanionTactic = useGameStore((s) => s.setCompanionTactic);
  const [deckTab, setDeckTab] = useState<DeckTab>('skills');

  if (!world || !world.activeCombat) return null;

  const combat = world.activeCombat;
  const hero = world.hero;
  const enemies: EnemyInstance[] = combat.enemies && combat.enemies.length > 0 ? combat.enemies : [combat.enemy];
  const livingEnemies = enemies.filter((e) => e.hp > 0);
  const frontEnemies = enemies.filter((e) => (e.row ?? 'front') === 'front');
  const backEnemies = enemies.filter((e) => e.row === 'back');
  const hasLivingFront = frontEnemies.some((e) => e.hp > 0);

  const family = hero.weapon.weaponFamily ?? 'sword';
  const skills = WEAPON_SKILLS[family];
  const cls = CLASSES[hero.classId];
  const combatSpells = hero.knownSpells.filter((id) => ARCANE_SPELLS[id].combatOnly);
  const availableMiracles = world.mythos.deities.filter(
    (d) => (hero.reputation.deityDevotion[d.id] ?? 0) >= 15,
  );
  const livingComps = hero.companions.filter((c) => c.alive && !c.deserted);
  const momentum = combat.momentum ?? 0;
  const effects = combat.lastEffects ?? [];
  const heroEffects = effects.filter((e) => e.targetId === 'hero');
  const latestLog = combat.log[combat.log.length - 1] ?? '戰鬥開始！';

  const renderEnemyCard = (en: EnemyInstance) => {
    const dead = en.hp <= 0;
    const isTarget = !dead && combat.targetEnemyId === en.id;
    const isStaggered = !dead && (en.staggeredTurns ?? 0) > 0;
    const titanRef = en.beastId ? world.mythos.titans.find((t) => t.id === en.beastId) : undefined;
    const bestiaryEntry = world.bestiary[en.bestiaryId];
    const enEffects = effects.filter((e) => e.targetId === en.id);

    return (
      <button
        key={en.id}
        type="button"
        disabled={dead}
        onClick={() => selectCombatTarget(en.id)}
        className={`relative text-left p-2 sm:p-2.5 border-2 transition cursor-pointer disabled:cursor-default ${
          dead
            ? 'bg-[#090d10]/60 border-teal-950/60 opacity-45'
            : isTarget
              ? 'bg-[#211018] border-lime-400 shadow-[0_0_16px_rgba(163,230,53,0.25)]'
              : 'bg-[#150c12]/90 border-rose-500/45 hover:border-rose-300'
        }`}
      >
        {/* Target Lock Badge */}
        {isTarget && (
          <div className="absolute -top-2.5 left-2 px-1.5 py-0.5 bg-lime-400 text-[#051115] text-[10px] font-numeric font-black flex items-center gap-0.5 shadow">
            <Crosshair className="w-3 h-3" /> 鎖定目標
          </div>
        )}

        {/* Last-Turn Floating Impact Badges */}
        {enEffects.length > 0 && (
          <div className="absolute -top-2.5 right-1.5 flex gap-1 z-10">
            {enEffects.slice(0, 2).map((ef, i) => (
              <span
                key={i}
                className={`px-1.5 py-0.5 border text-[10px] font-numeric font-black shadow ${effectToneClass(ef.tone)}`}
              >
                {ef.text}
              </span>
            ))}
          </div>
        )}

        <div className="flex items-start gap-2.5">
          <div className="relative shrink-0">
            <EnemyEmblem
              category={en.category}
              tier={en.tier}
              size={46}
              materialHint={titanRef?.material}
            />
            {dead && (
              <div className="absolute inset-0 bg-black/70 flex items-center justify-center">
                <Skull className="w-6 h-6 text-rose-400" />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1">
              <div className="font-chronicle font-bold text-xs sm:text-sm text-[#e2f0ec] truncate">
                {en.name}
              </div>
              <span className="shrink-0 text-[9px] font-numeric px-1 py-0.5 bg-[#040d11] border border-teal-700 text-teal-300">
                {en.roleLabel ?? (en.row === 'back' ? '後排' : '前排')}
              </span>
            </div>

            <div className="mt-1 space-y-0.5">
              <div className="flex justify-between text-[10px] font-numeric text-teal-200">
                <span>{dead ? '已擊破' : `HP ${en.hp}/${en.maxHp}`}</span>
                <span className="text-[#f4a261]">甲 {en.armor}</span>
              </div>
              <QudSegmentedBar
                value={en.hp}
                max={en.maxHp}
                segments={10}
                fillClass={dead ? 'bg-slate-700' : 'bg-rose-500'}
                emptyClass="bg-rose-950/80"
              />
            </div>

            {/* Statuses + Weakness */}
            <div className="flex flex-wrap gap-1 mt-1 text-[9px] font-numeric">
              {isStaggered && (
                <span className="px-1 py-0.5 bg-[#f4a261] text-[#051115] font-black">⚡ 破防暈眩</span>
              )}
              {en.bleeding > 0 && <span className="px-1 py-0.5 bg-rose-900/80 text-rose-200">流血{en.bleeding}</span>}
              {en.poisoned > 0 && <span className="px-1 py-0.5 bg-lime-900/80 text-lime-200">毒{en.poisoned}</span>}
              {en.burning > 0 && <span className="px-1 py-0.5 bg-orange-900/80 text-orange-200">灼{en.burning}</span>}
              {en.vulnerableTurns > 0 && <span className="px-1 py-0.5 bg-teal-900/80 text-teal-200">易傷{en.vulnerableTurns}</span>}
              {bestiaryEntry?.weaknessKnown && en.weakness ? (
                <span className="px-1 py-0.5 bg-lime-400/20 border border-lime-400/70 text-lime-300 font-bold">
                  弱:{DAMAGE_TAG_LABELS[en.weakness]}
                </span>
              ) : (
                !dead && <span className="px-1 py-0.5 bg-[#040d11] text-teal-500">弱:?</span>
              )}
            </div>

            {/* Individual Enemy Next-Turn Telegraphed Intent */}
            {!dead && (
              <div
                className={`mt-1.5 px-1.5 py-1 border text-[10px] font-numeric flex items-center justify-between gap-1 ${
                  isStaggered
                    ? 'bg-amber-950/40 border-[#f4a261]/60 text-[#f4a261]'
                    : 'bg-[#0c0509] border-rose-500/50 text-rose-200'
                }`}
              >
                <span className="truncate inline-flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  {isStaggered ? '硬直暈眩（本回無法攻擊）' : en.intent.label}
                </span>
                {!isStaggered && <span className="font-bold text-[#f4a261] shrink-0">~{en.intent.damage}</span>}
              </div>
            )}
          </div>
        </div>
      </button>
    );
  };

  return (
    <div
      role="dialog"
      aria-label="戰術小隊戰鬥畫面"
      className="fixed inset-0 z-40 bg-[#040b0f]/96 backdrop-blur-sm flex items-center justify-center p-0 sm:p-3 pb-safe"
    >
      <div className="w-full h-full sm:h-[94dvh] max-w-5xl qud-panel border-rose-500/55 flex flex-col overflow-hidden shadow-2xl">
        {/* TOP BATTLE ARENA HEADER + MOMENTUM FINISHER */}
        <div className="shrink-0 px-3 sm:px-4 py-2.5 bg-[#190a12] border-b border-rose-500/45 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Swords className="w-4 h-4 text-rose-400 shrink-0" />
            <span className="font-chronicle font-black text-sm sm:text-base text-[#e2f0ec] truncate">
              {SOURCE_LABELS[combat.source] ?? '戰術遭遇戰'}
            </span>
            <span className="px-1.5 py-0.5 bg-[#040d11] border border-rose-400/50 text-[10px] font-numeric text-rose-300 font-bold">
              TURN {combat.turn}
            </span>
            <span className="px-1.5 py-0.5 bg-[#040d11] border border-teal-500/45 text-[10px] font-numeric text-lime-300">
              敵陣 {livingEnemies.length}/{enemies.length}
            </span>
          </div>

          {/* Momentum Finisher Meter */}
          <div className="flex items-center gap-2">
            {momentum >= 100 ? (
              <button
                type="button"
                onClick={() => combatAction({ type: 'unleash_momentum' })}
                className="px-3 py-1.5 bg-lime-400 text-[#051115] border-2 border-lime-200 font-numeric font-black text-xs animate-pulse cursor-pointer shadow-lg flex items-center gap-1"
              >
                <Zap className="w-3.5 h-3.5" /> 戰意爆發・全軍破陣（0耐全體）
              </button>
            ) : (
              <div className="flex items-center gap-1.5 px-2.5 py-1 bg-[#040d11] border border-teal-500/40">
                <span className="text-[10px] font-numeric text-[#f4a261] font-bold">戰意 {momentum}%</span>
                <div className="w-16 sm:w-20">
                  <QudSegmentedBar
                    value={momentum}
                    max={100}
                    segments={8}
                    fillClass="bg-[#f4a261]"
                    emptyClass="bg-teal-950"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* CENTER BATTLEFIELD STAGE: ENEMY SQUAD (FRONT + BACK) vs HERO & COMPANIONS */}
        <div className="flex-1 min-h-0 overflow-y-auto p-2.5 sm:p-4 bg-[radial-gradient(ellipse_at_top,#171322_0%,#061317_70%)] space-y-3">
          {/* Enemy Squad Formation */}
          <div className="space-y-2">
            {frontEnemies.length > 0 && (
              <div>
                <div className="text-[10px] font-numeric text-rose-300/90 font-bold mb-1.5 flex items-center justify-between">
                  <span>▸ 敵軍前排陣線（近戰／遠程皆可直擊・點擊切換集火）</span>
                  {backEnemies.some((e) => e.hp > 0) && hasLivingFront && (
                    <span className="text-[#f4a261]">正掩護後排（近戰打後排 -25%）</span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {frontEnemies.map(renderEnemyCard)}
                </div>
              </div>
            )}

            {backEnemies.length > 0 && (
              <div>
                <div className="text-[10px] font-numeric text-fuchsia-300/90 font-bold mb-1.5 flex items-center justify-between">
                  <span>▸ 敵軍後排火力（弓／法杖／背刺／禁咒／全體技 100% 穿透直擊）</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {backEnemies.map(renderEnemyCard)}
                </div>
              </div>
            )}
          </div>

          {/* Allied Party Formation (Hero + Up to 2 Companions with Inline Tactic Switch!) */}
          <div className="border-t border-teal-500/30 pt-2.5">
            <div className="text-[10px] font-numeric text-lime-300 font-bold mb-1.5">
              ▸ 我方戰陣（主角＋隨從）
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {/* Hero Card */}
              <div className="relative p-2.5 qud-inset border-lime-400/70 flex items-center gap-2.5">
                {heroEffects.length > 0 && (
                  <div className="absolute -top-2.5 right-2 flex gap-1">
                    {heroEffects.slice(0, 2).map((ef, i) => (
                      <span
                        key={i}
                        className={`px-1.5 py-0.5 border text-[10px] font-numeric font-black ${effectToneClass(ef.tone)}`}
                      >
                        {ef.text}
                      </span>
                    ))}
                  </div>
                )}
                <RaceCrest race={hero.race} size={44} />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-chronicle font-bold text-xs sm:text-sm text-[#e2f0ec] truncate">
                      {hero.name}
                    </span>
                    <span className="text-[10px] font-numeric text-teal-300 shrink-0">
                      Lv.{hero.level}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[10px] font-numeric">
                    <div>
                      <div className="flex justify-between text-lime-300">
                        <span className="inline-flex items-center gap-0.5"><Heart className="w-2.5 h-2.5" /> HP</span>
                        <span>{hero.hp}/{hero.maxHp}</span>
                      </div>
                      <QudSegmentedBar value={hero.hp} max={hero.maxHp} segments={8} fillClass="bg-lime-400" emptyClass="bg-teal-950" />
                    </div>
                    <div>
                      <div className="flex justify-between text-teal-300">
                        <span className="inline-flex items-center gap-0.5"><Zap className="w-2.5 h-2.5" /> 耐力</span>
                        <span>{hero.stamina}/{hero.maxStamina}</span>
                      </div>
                      <QudSegmentedBar value={hero.stamina} max={hero.maxStamina} segments={8} fillClass="bg-teal-400" emptyClass="bg-teal-950" />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1 text-[9px] font-numeric">
                    {combat.heroShield > 0 && (
                      <span className="px-1 py-0.5 bg-teal-400/20 border border-teal-400 text-teal-200">
                        🛡 護盾 {combat.heroShield}
                      </span>
                    )}
                    {combat.heroVenomActive && (
                      <span className="px-1 py-0.5 bg-lime-900/80 text-lime-200">☠ 淬毒</span>
                    )}
                    <span className="px-1 py-0.5 bg-fuchsia-950/80 text-fuchsia-300 inline-flex items-center gap-0.5">
                      <Flame className="w-2.5 h-2.5" /> 腐化 {hero.corruption}
                    </span>
                  </div>
                </div>
              </div>

              {/* Living Companion Cards */}
              {livingComps.map((c) => (
                <div key={c.id} className="p-2.5 qud-inset border-teal-500/45 flex items-center gap-2">
                  <RaceCrest race={c.race} size={38} />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#e2f0ec] truncate">{c.name}</span>
                      <span className="text-[10px] font-numeric text-lime-300">{c.hp}/{c.maxHp}</span>
                    </div>
                    <QudSegmentedBar value={c.hp} max={c.maxHp} segments={8} fillClass="bg-teal-400" emptyClass="bg-teal-950" />
                    <div className="grid grid-cols-3 gap-1">
                      {(['assist', 'guard', 'support'] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setCompanionTactic(c.id, t)}
                          className={`py-0.5 text-[9px] font-numeric border cursor-pointer ${
                            c.tactic === t
                              ? 'bg-lime-400/20 border-lime-400 text-lime-200 font-bold'
                              : 'bg-[#040d11] border-teal-900 text-teal-400'
                          }`}
                        >
                          {t === 'assist' ? '協攻' : t === 'guard' ? '護衛' : '援護'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ))}

              {livingComps.length === 0 && (
                <div className="hidden sm:flex items-center justify-center p-2.5 border border-dashed border-teal-900/80 text-[11px] font-numeric text-teal-500 sm:col-span-2">
                  獨行作戰中（可在城鎮酒館招募最多 2 名具名隨從並肩列陣）
                </div>
              )}
            </div>
          </div>
        </div>

        {/* LIVE 1-LINE TICKER */}
        <div className="shrink-0 px-3 py-1.5 bg-[#040d11] border-y border-teal-500/35 text-[11px] font-numeric text-teal-100 truncate">
          ▸ {latestLog}
        </div>

        {/* BOTTOM TACTICAL COMMAND DECK */}
        <div className="shrink-0 bg-[#07161c] flex flex-col max-h-[43dvh] sm:max-h-[38dvh]">
          {/* Mobile Deck Tabs */}
          <div className="lg:hidden grid grid-cols-3 border-b border-teal-500/30 text-[11px] font-numeric font-bold">
            <button
              type="button"
              onClick={() => setDeckTab('skills')}
              className={`py-2 cursor-pointer ${deckTab === 'skills' ? 'text-lime-300 border-b-2 border-lime-400 bg-teal-400/10' : 'text-teal-400'}`}
            >
              ⚔ 武技・奧義
            </button>
            <button
              type="button"
              onClick={() => setDeckTab('items')}
              className={`py-2 cursor-pointer ${deckTab === 'items' ? 'text-fuchsia-300 border-b-2 border-fuchsia-400 bg-fuchsia-400/10' : 'text-teal-400'}`}
            >
              ✨ 禁咒・道具
            </button>
            <button
              type="button"
              onClick={() => setDeckTab('log')}
              className={`py-2 cursor-pointer ${deckTab === 'log' ? 'text-teal-200 border-b-2 border-teal-400 bg-teal-400/10' : 'text-teal-400'}`}
            >
              📜 戰報 ({combat.log.length})
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-2.5 sm:p-3 grid lg:grid-cols-12 gap-3 text-xs">
            {/* Column 1: Weapon Skills & Core Actions */}
            <div className={`${deckTab === 'skills' ? 'block' : 'hidden'} lg:block lg:col-span-5 space-y-2`}>
              <div className="grid grid-cols-1 gap-1.5">
                {skills.map((sk) => {
                  const disabled = hero.stamina < sk.staminaCost;
                  const scopeInfo = SCOPE_BADGE[sk.targetScope ?? 'single'];
                  return (
                    <button
                      key={sk.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => combatAction({ type: 'weapon_skill', skillId: sk.id })}
                      className="w-full text-left p-2 qud-card hover:border-lime-400 disabled:opacity-40 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-bold text-[#e2f0ec] truncate">{sk.name}</span>
                          <span className={`px-1 py-0.5 border text-[9px] font-numeric shrink-0 ${scopeInfo.cls}`}>
                            {scopeInfo.label}
                          </span>
                        </div>
                        <span className="text-[10px] font-numeric text-lime-300 shrink-0">
                          {sk.staminaCost === 0 ? '+1耐' : `耐${sk.staminaCost}`}
                          {sk.corruptionCost ? ` 腐+${sk.corruptionCost}` : ''}
                        </span>
                      </div>
                      <div className="text-[10px] text-teal-300/80 mt-0.5 leading-snug">{sk.description}</div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  disabled={combat.classArtCooldown > 0 || hero.stamina < cls.art.staminaCost}
                  onClick={() => combatAction({ type: 'class_art' })}
                  className="p-2 bg-[#1a1510] border border-[#e87a5d] hover:border-lime-300 disabled:opacity-40 text-left cursor-pointer"
                  title={cls.art.description}
                >
                  <div className="text-[9px] font-numeric text-[#e87a5d]">職業奧義</div>
                  <div className="font-bold text-[#e2f0ec] truncate text-[11px]">{cls.art.name}</div>
                  <div className="text-[9px] font-numeric text-teal-300">
                    {combat.classArtCooldown > 0 ? `CD ${combat.classArtCooldown}` : `耐 ${cls.art.staminaCost}`}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => combatAction({ type: 'guard' })}
                  className="p-2 qud-inset border-teal-400/50 hover:border-lime-400 text-left cursor-pointer"
                >
                  <div className="text-[9px] text-teal-300 inline-flex items-center gap-0.5 font-numeric">
                    <Shield className="w-3 h-3" /> 守勢
                  </div>
                  <div className="font-bold text-[#e2f0ec] text-[11px]">防禦架勢</div>
                  <div className="text-[9px] text-teal-400">減傷+回耐+戰意</div>
                </button>

                <button
                  type="button"
                  onClick={() => combatAction({ type: 'flee' })}
                  className="p-2 qud-inset border-teal-800 hover:border-[#e87a5d] text-left cursor-pointer"
                >
                  <div className="text-[9px] font-numeric text-teal-400">2d6 敏銳</div>
                  <div className="font-bold text-[#e2f0ec] text-[11px]">嘗試撤退</div>
                  <div className="text-[9px] text-teal-500">脫離敵陣</div>
                </button>
              </div>
            </div>

            {/* Column 2: Spells, Miracles & Tactical Consumables */}
            <div className={`${deckTab === 'items' ? 'block' : 'hidden'} lg:block lg:col-span-4 space-y-2`}>
              {(combatSpells.length > 0 || availableMiracles.length > 0) && (
                <div className="space-y-1">
                  <div className="text-[10px] font-numeric text-fuchsia-300 font-bold flex items-center gap-1">
                    <Sparkles className="w-3 h-3" /> 禁咒與神祇奇蹟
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
                          className="p-1.5 bg-fuchsia-950/40 border border-fuchsia-400/55 hover:border-fuchsia-200 disabled:opacity-40 text-left cursor-pointer"
                          title={sp.description}
                        >
                          <div className="font-bold text-fuchsia-100 text-[11px] truncate">{sp.name}</div>
                          <div className="text-[9px] text-fuchsia-300 font-numeric">
                            耐{sp.staminaCost}・腐+{sp.corruptionCost}{sp.id === 'abyssal_nova' ? '・全體' : ''}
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
                          className="p-1.5 bg-teal-950/60 border border-teal-300/60 hover:border-lime-300 text-left cursor-pointer"
                          title={d.miracleDescription}
                        >
                          <div className="text-[9px] text-teal-300 truncate">{d.name}奇蹟</div>
                          <div className="font-bold text-[#e2f0ec] text-[11px] truncate">{d.miracleName}</div>
                        </button>
                      ))}
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <div className="text-[10px] font-numeric text-teal-300 font-bold">戰術道具與卷軸</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={hero.consumables.firebomb <= 0}
                    onClick={() => combatAction({ type: 'consumable', id: 'firebomb' })}
                    className="p-1.5 qud-inset border-orange-500/50 hover:border-orange-300 disabled:opacity-35 text-left cursor-pointer"
                  >
                    <div className="font-bold text-orange-200 text-[11px]">燃燒瓶 [全體] ({hero.consumables.firebomb})</div>
                    <div className="text-[9px] text-orange-300/80">全敵破甲火傷＋點燃</div>
                  </button>
                  <button
                    type="button"
                    disabled={hero.scrolls.lightning_scroll <= 0}
                    onClick={() => combatAction({ type: 'scroll', id: 'lightning_scroll' })}
                    className="p-1.5 qud-inset border-fuchsia-400/50 hover:border-fuchsia-200 disabled:opacity-35 text-left cursor-pointer"
                  >
                    <div className="font-bold text-fuchsia-200 text-[11px]">雷殛卷軸 [全體] ({hero.scrolls.lightning_scroll})</div>
                    <div className="text-[9px] text-fuchsia-300/80">全場碎甲 -3＋秘法雷擊</div>
                  </button>
                  <button
                    type="button"
                    disabled={hero.consumables.venom <= 0 || combat.heroVenomActive}
                    onClick={() => combatAction({ type: 'consumable', id: 'venom' })}
                    className="p-1.5 qud-inset border-lime-500/45 hover:border-lime-300 disabled:opacity-35 text-left cursor-pointer"
                  >
                    <div className="font-bold text-lime-200 text-[11px]">腐毒塗膏 ({hero.consumables.venom})</div>
                    <div className="text-[9px] text-lime-300/80">整場武器附劇毒</div>
                  </button>
                  <button
                    type="button"
                    disabled={hero.consumables.bandage <= 0}
                    onClick={() => combatAction({ type: 'consumable', id: 'bandage' })}
                    className="p-1.5 qud-inset border-teal-500/45 hover:border-teal-300 disabled:opacity-35 text-left cursor-pointer"
                  >
                    <div className="font-bold text-teal-100 text-[11px]">止血繃帶 ({hero.consumables.bandage})</div>
                    <div className="text-[9px] text-teal-300/80">止血＋回復 12 HP</div>
                  </button>
                  <button
                    type="button"
                    disabled={hero.consumables.elixir <= 0}
                    onClick={() => combatAction({ type: 'consumable', id: 'elixir' })}
                    className="p-1.5 qud-inset border-fuchsia-500/45 hover:border-fuchsia-300 disabled:opacity-35 text-left cursor-pointer"
                  >
                    <div className="font-bold text-fuchsia-200 text-[11px]">淨化藥劑 ({hero.consumables.elixir})</div>
                    <div className="text-[9px] text-fuchsia-300/80">解毒＋腐化 -14</div>
                  </button>
                  <button
                    type="button"
                    disabled={hero.consumables.smoke_bomb <= 0}
                    onClick={() => combatAction({ type: 'consumable', id: 'smoke_bomb' })}
                    className="p-1.5 qud-inset border-teal-600/60 hover:border-lime-300 disabled:opacity-35 text-left cursor-pointer"
                  >
                    <div className="font-bold text-teal-200 text-[11px]">煙霧彈 ({hero.consumables.smoke_bomb})</div>
                    <div className="text-[9px] text-teal-400">100% 無傷脫離戰場</div>
                  </button>
                </div>
              </div>
            </div>

            {/* Column 3: Tactical Combat Log */}
            <div className={`${deckTab === 'log' ? 'block' : 'hidden'} lg:block lg:col-span-3 flex flex-col`}>
              <div className="text-[10px] font-numeric text-teal-300 font-bold mb-1 flex items-center gap-1">
                <ScrollText className="w-3 h-3" /> 戰場即時紀錄
              </div>
              <div className="flex-1 bg-[#040d11] border border-teal-500/35 p-2 space-y-1 text-[10px] font-numeric text-teal-100/85 overflow-y-auto max-h-44">
                {[...combat.log].reverse().map((line, i) => (
                  <div key={i} className={i === 0 ? 'text-lime-300 font-bold' : 'text-teal-200/75'}>
                    › {line}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
