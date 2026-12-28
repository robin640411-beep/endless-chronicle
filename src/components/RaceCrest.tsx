import { ENEMY_SPRITES, PixelSpriteSvg, RACE_SPRITES } from '../art/pixelSprites';
import { RACES } from '../engine/racesAndClasses';
import type { BestiaryEntry, RaceId } from '../engine/types';

export function RaceCrest({
  race,
  size = 44,
  className = '',
}: {
  race: RaceId;
  size?: number;
  className?: string;
}) {
  const sprite = RACE_SPRITES[race];
  return (
    <div
      style={{ width: size, height: size }}
      className={`shrink-0 bg-[#040d11] border border-teal-400/45 flex items-center justify-center relative shadow-inner ${className}`}
      title={RACES[race].name}
    >
      <span className="absolute top-0 left-0 w-1.5 h-1.5 border-t border-l border-lime-400/80" />
      <span className="absolute bottom-0 right-0 w-1.5 h-1.5 border-b border-r border-lime-400/80" />
      <PixelSpriteSvg
        grid={sprite.grid}
        palette={sprite.palette}
        size={Math.max(20, size - 8)}
        label={RACES[race].name}
      />
    </div>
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
      <PixelSpriteSvg
        grid={base.grid}
        palette={palette}
        size={Math.max(24, size - 8)}
      />
    </div>
  );
}
