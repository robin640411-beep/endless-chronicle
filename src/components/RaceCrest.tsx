import type { BestiaryEntry, RaceId } from '../engine/types';
import { RACES } from '../engine/racesAndClasses';

export function RaceCrest({
  race,
  size = 44,
  className = '',
}: {
  race: RaceId;
  size?: number;
  className?: string;
}) {
  const accent = RACES[race].accentColor;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={`shrink-0 ${className}`}
      aria-label={RACES[race].name}
    >
      <defs>
        <radialGradient id={`bg_${race}`} cx="50%" cy="35%" r="65%">
          <stop offset="0%" stopColor={accent} stopOpacity="0.34" />
          <stop offset="100%" stopColor="#120f17" stopOpacity="0.96" />
        </radialGradient>
      </defs>
      <polygon
        points="32,3 58,18 58,46 32,61 6,46 6,18"
        fill={`url(#bg_${race})`}
        stroke={accent}
        strokeWidth="2"
      />
      <polygon
        points="32,7 54,20 54,44 32,57 10,44 10,20"
        fill="none"
        stroke="rgba(240,215,165,0.22)"
        strokeWidth="1"
      />

      {race === 'human' && (
        <g fill="none" stroke="#efe4ce" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 25 L26 17 L32 23 L38 17 L43 25 Z" fill={accent} fillOpacity="0.35" />
          <circle cx="32" cy="34" r="9" />
          <path d="M22 49 C24 43 40 43 42 49" />
        </g>
      )}

      {race === 'dwarf' && (
        <g fill="none" stroke="#efe4ce" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 27 C20 17 44 17 44 27 L46 31 L18 31 Z" fill={accent} fillOpacity="0.35" />
          <path d="M22 31 L20 45 L27 42 L32 49 L37 42 L44 45 L42 31" />
          <path d="M26 27 H38" />
        </g>
      )}

      {race === 'elf' && (
        <g fill="none" stroke="#efe4ce" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M16 29 L23 26 M48 29 L41 26" />
          <path d="M23 24 C25 16 39 16 41 24 C41 36 36 44 32 47 C28 44 23 36 23 24 Z" fill={accent} fillOpacity="0.25" />
          <path d="M26 19 C30 14 34 14 38 19" stroke={accent} />
          <circle cx="32" cy="18" r="2" fill={accent} />
        </g>
      )}

      {race === 'goblin' && (
        <g fill="none" stroke="#efe4ce" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 24 L23 29 L22 36 L14 30 Z" fill={accent} fillOpacity="0.3" />
          <path d="M52 24 L41 29 L42 36 L50 30 Z" fill={accent} fillOpacity="0.3" />
          <ellipse cx="32" cy="34" rx="10" ry="11" />
          <path d="M26 32 L30 34 M38 32 L34 34" stroke={accent} />
          <path d="M26 40 L29 38 L32 40 L35 38 L38 40" />
        </g>
      )}

      {race === 'lizardfolk' && (
        <g fill="none" stroke="#efe4ce" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M24 19 L27 14 L32 18 L37 14 L40 19" stroke={accent} />
          <path d="M21 26 L32 19 L43 26 L40 42 L32 48 L24 42 Z" fill={accent} fillOpacity="0.3" />
          <circle cx="27" cy="30" r="1.8" fill={accent} />
          <circle cx="37" cy="30" r="1.8" fill={accent} />
          <path d="M26 39 H38" />
        </g>
      )}

      {race === 'kenku' && (
        <g fill="none" stroke="#efe4ce" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 35 C20 20 30 15 36 18 C42 21 44 28 48 33 L36 37 C36 44 26 46 20 42 Z" fill={accent} fillOpacity="0.32" />
          <circle cx="34" cy="26" r="2.2" fill={accent} />
          <path d="M38 31 L47 33 L38 35" fill="#d9c6a3" />
        </g>
      )}

      {race === 'ashborn' && (
        <g fill="none" stroke="#efe4ce" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 25 C17 17 19 12 24 14 C23 19 25 22 27 23" stroke={accent} />
          <path d="M42 25 C47 17 45 12 40 14 C41 19 39 22 37 23" stroke={accent} />
          <path d="M23 26 L32 22 L41 26 L39 42 L32 48 L25 42 Z" fill={accent} fillOpacity="0.28" />
          <path d="M27 31 L30 33 M37 31 L34 33" stroke="#ff9d6b" />
        </g>
      )}

      {race === 'hollowforged' && (
        <g fill="none" stroke="#efe4ce" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="32,16 44,24 41,44 32,49 23,44 20,24" fill={accent} fillOpacity="0.26" />
          <path d="M32 16 L30 27 L34 33 L32 49" stroke={accent} strokeWidth="1.5" />
          <circle cx="27" cy="30" r="2" fill="#8ce4ff" stroke="none" />
          <circle cx="37" cy="30" r="2" fill="#8ce4ff" stroke="none" />
        </g>
      )}
    </svg>
  );
}

export function EnemyEmblem({
  category,
  tier,
  size = 54,
}: {
  category: BestiaryEntry['category'];
  tier: number;
  size?: number;
}) {
  const color =
    tier >= 4 ? '#ef4444' : tier === 3 ? '#c084fc' : tier === 2 ? '#f59e0b' : '#94a3b8';

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="shrink-0">
      <polygon
        points="32,4 58,19 58,45 32,60 6,45 6,19"
        fill="rgba(22, 14, 24, 0.95)"
        stroke={color}
        strokeWidth="2.2"
      />
      {category === 'forgotten_beast' ? (
        <g fill="none" stroke={color} strokeWidth="2" strokeLinecap="round">
          <path d="M16 32 C16 18 48 18 48 32 C48 44 38 49 32 50 C26 49 16 44 16 32 Z" fill={color} fillOpacity="0.2" />
          <circle cx="25" cy="29" r="2.2" fill="#fde047" stroke="none" />
          <circle cx="32" cy="25" r="2.6" fill="#fde047" stroke="none" />
          <circle cx="39" cy="29" r="2.2" fill="#fde047" stroke="none" />
          <path d="M22 39 L27 35 L32 40 L37 35 L42 39" />
          <path d="M10 22 L19 26 M54 22 L45 26 M10 42 L19 38 M54 42 L45 38" />
        </g>
      ) : category === 'fallen_hero' || category === 'nemesis' ? (
        <g fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round">
          <path d="M22 22 L32 14 L42 22 L40 42 L32 48 L24 42 Z" fill={color} fillOpacity="0.22" />
          <path d="M20 48 L44 16" stroke="#f5d0fe" strokeWidth="2" />
          <circle cx="28" cy="30" r="2" fill="#f43f5e" stroke="none" />
          <circle cx="36" cy="30" r="2" fill="#f43f5e" stroke="none" />
        </g>
      ) : (
        <g fill="none" stroke={color} strokeWidth="2.1" strokeLinecap="round">
          <circle cx="32" cy="30" r="12" fill={color} fillOpacity="0.16" />
          <path d="M23 23 L17 16 M41 23 L47 16" />
          <circle cx="27" cy="29" r="2" fill={color} />
          <circle cx="37" cy="29" r="2" fill={color} />
          <path d="M26 38 L29 35 L32 38 L35 35 L38 38" />
        </g>
      )}
    </svg>
  );
}
