import { ENEMY_SPRITES, PixelSpriteSvg } from '../art/pixelSprites';
import portraits from '../art/images/kin.webp';
import citizens from '../art/images/citizens.webp';
import mystics from '../art/images/mystics.webp';
import { RACES } from '../engine/racesAndClasses';
import type { BestiaryEntry, RaceId, NpcRole } from '../engine/types';

const portraitOrder: RaceId[] = [
  'human',
  'dwarf',
  'elf',
  'goblin',
  'lizardfolk',
  'kenku',
  'ashborn',
  'hollowforged',
];

// Each town role gets its own column. Scouts use the travelling hero art.
const roles: Record<NpcRole, number> = {
  lord: 0,
  smith: 1,
  scholar: 2,
  innkeeper: 3,
  scout: -1,
  merchant: 1,
  smuggler: 2,
  priest: 2,
};

export function kinPortrait(race: RaceId, role?: NpcRole) {
  const i = portraitOrder.indexOf(race);
  if (role && roles[role] !== -1) {
    return {
      backgroundImage: `url(${i < 4 ? citizens : mystics})`,
      backgroundSize: '400% 400%',
      backgroundPosition: `${(roles[role] * 100) / 3}% ${((i % 4) * 100) / 3}%`,
    };
  }
  return {
    backgroundImage: `url(${portraits})`,
    backgroundSize: '400% 200%',
    backgroundPosition: `${((i % 4) * 100) / 3}% ${i >= 4 ? 100 : 0}%`,
  };
}

export function RaceCrest({
  race,
  size = 44,
  className = '',
  npcRole,
}: {
  race: RaceId;
  size?: number;
  className?: string;
  npcRole?: NpcRole;
}) {
  return (
    <div
      role="img"
      aria-label={RACES[race].name}
      style={{ width: size, height: size, ...kinPortrait(race, npcRole) }}
      className={`shrink-0 relative border border-[#b39969]/70 bg-[#131921] shadow-inner ${className}`}
      title={RACES[race].name}
    />
  );
}

export function EnemyEmblem({
  category,
  tier,
  size = 54,
  materialHint,
}: {
  category: BestiaryEntry['category'];
  tier: number;
  size?: number;
  materialHint?: string;
}) {
  const base = ENEMY_SPRITES[category] ?? ENEMY_SPRITES.biome;
  // Dynamically tint procedural Forgotten Beasts by their actual mythological material!
  let palette = base.palette;
  if (category === 'forgotten_beast' && materialHint) {
    if (materialHint.includes('青銅')) {
      palette = { 1: '#e87a5d', 2: '#f4a261', 3: '#4a1d17', 4: '#2dd4bf' };
    } else if (materialHint.includes('結晶')) {
      palette = { 1: '#e879f9', 2: '#5eead4', 3: '#3b0764', 4: '#ffffff' };
    } else if (materialHint.includes('星骨')) {
      palette = { 1: '#e2f0ec', 2: '#38bdf8', 3: '#1e293b', 4: '#e879f9' };
    } else if (materialHint.includes('泥沼')) {
      palette = { 1: '#a3e635', 2: '#2dd4bf', 3: '#1a2e05', 4: '#ff4d6d' };
    }
  }

  const borderCol =
    tier >= 4
      ? 'border-rose-500/80'
      : tier === 3
        ? 'border-fuchsia-400/75'
        : tier === 2
          ? 'border-orange-400/65'
          : 'border-teal-400/50';

  return (
    <div
      style={{ width: size, height: size }}
      className={`shrink-0 bg-[#040d11] border ${borderCol} flex items-center justify-center relative`}
    >
      <span className="absolute top-0 left-0 w-1.5 h-1.5 border-t border-l border-rose-400/80" />
      <span className="absolute bottom-0 right-0 w-1.5 h-1.5 border-b border-r border-rose-400/80" />
      <PixelSpriteSvg grid={base.grid} palette={palette} size={Math.max(24, size - 8)} />
    </div>
  );
}
