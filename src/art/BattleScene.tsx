import { useEffect, useRef } from 'react';
import { createRng } from '../engine/rng';
import type { CombatState, EnemyInstance } from '../engine/types';

/** The skyline is drawn once per arena size. Its seed is independent of encounter rolls. */
function paintValley(canvas: HTMLCanvasElement, source: CombatState['source']) {
  const ctx = canvas.getContext('2d');
  if (!ctx || !canvas.clientWidth || !canvas.clientHeight) return;
  const { int, chance, pick } = createRng('pass-' + source);
  const h = canvas.height = 160;
  const w = canvas.width = Math.max(160, Math.min(1280, Math.round(h * canvas.clientWidth / canvas.clientHeight)));
  const dungeon = source === 'delve';
  const eclipse = source === 'titan' || source === 'nemesis';
  const war = source === 'war';
  const [sky, mist, glow, moon, peak, shade] = dungeon
    ? ['#101327', '#267279', '#81ffe2', '#bffbec', '#1d4552', '#152738']
    : eclipse
      ? ['#181631', '#a25774', '#f58669', '#ffe5a8', '#61384f', '#34263e']
      : war
        ? ['#221b33', '#bd6347', '#fb9b4c', '#ffddb4', '#673b4c', '#312333']
        : ['#0b162e', '#467e91', '#89dddb', '#fff1c6', '#2c536a', '#1b3346'];

  const rect = (x: number, y: number, width: number, height: number, color: string | CanvasGradient) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(width), Math.floor(height));
  };
  const halo = (x: number, y: number, radius: number, color: string) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, color);
    g.addColorStop(1, color.slice(0, 7) + '00');
    rect(x - radius, y - radius, radius * 2, radius * 2, g);
  };
  const disc = (cx: number, cy: number, radius: number, color: string) => {
    for (let y = -radius; y <= radius; y++) {
      const dx = Math.round(Math.sqrt(radius ** 2 - y ** 2));
      rect(cx - dx, cy + y, dx * 2 + 1, 1, color);
    }
  };
  const skyGradient = ctx.createLinearGradient(0, 0, 0, h * 0.62);
  skyGradient.addColorStop(0, sky);
  skyGradient.addColorStop(0.8, mist);
  skyGradient.addColorStop(1, glow);
  rect(0, 0, w, h, skyGradient);

  // Broken cloud banks and a cratered moon.
  for (let i = 0; i < w / 2; i++) {
    const x = int(0, w), y = int(0, 66);
    rect(x, y, 1, 1, chance(0.14) ? moon : '#ffffff44');
  }
  const mx = Math.floor(w * 0.32);
  halo(mx, 31, 60, glow + '77');
  if (!dungeon) {
    const r = eclipse ? 19 : 14;
    disc(mx, 31, r + 1, moon + '66');
    disc(mx, 31, r, moon);
    for (let i = 0; i < 30; i++) {
      const x = int(-r, r), y = int(-r, r);
      if (x * x + y * y < (r - 3) ** 2) rect(mx + x, 31 + y, int(1, 3), 1, '#b5756f35');
    }
    if (eclipse) disc(mx + 1, 30, r - 2, '#291932');
  }
  for (let i = 0; i < w / 11; i++) {
    const x = int(0, w), y = int(10, 70);
    const tone = chance(0.6) ? shade + '73' : glow + '27';
    rect(x - 7, y, int(22, 55), 1, tone);
    for (let t = 0; t < 5; t++) rect(x + int(0, 20), y - int(1, 3), int(3, 20), 2, tone);
  }

  // Successive ridges, dappled snow faces and fog in the gaps.
  for (let layer = 0; layer < 3; layer++) {
    let edge = int(55, 79) + layer * 17;
    let dir = 1;
    for (let x = 0; x < w; x++) {
      if (edge > 79 + layer * 15) dir = -1;
      else if (edge < 38 + layer * 22) dir = 1;
      else if (chance(0.075)) dir *= -1;
      edge += dir * int(0, 2) + int(-1, 1);
      const y = edge + int(-2, 2);
      rect(x, y, 1, h, [peak, shade, '#101e2b'][layer]);
      if (dir === (x < mx ? 1 : -1) && layer < 2) {
        rect(x, y, 1, int(1, 10), glow + (layer ? '29' : '56'));
        rect(x, y + int(8, 17), 1, int(1, 4), glow + '27');
      }
      if (layer === 2 && chance(0.25)) {
        // Pines silhouetted against the mist.
        const height = int(5, 15);
        for (let j = 0; j < height; j++) {
          const span = Math.floor((j + j % 4) / 4);
          rect(x - span, y - height + j, span * 2 + 1, 1, '#101e2b');
        }
      }
    }
    if (layer !== 2) {
      const fog = ctx.createLinearGradient(0, 49 + layer * 17, 0, 91 + layer * 17);
      fog.addColorStop(0, mist + '00');
      fog.addColorStop(1, glow + 'ab');
      rect(0, 40, w, 92, fog);
    }
  }

  // A fortified city with lights, high spires and a torn pennant.
  const tower = (x: number, y: number, radius: number, spire: boolean) => {
    rect(x - radius, y, radius * 2 + 1, 117 - y, shade);
    rect(x - radius, y, 2, 117 - y, peak);
    if (spire) {
      for (let row = 0; row <= radius + 2; row++) rect(x - row, y - (radius + 2 - row) * 3, row * 2 + 1, 3, shade);
      rect(x, y - 3 * radius - 14, 1, 10, shade);
    } else {
      for (let a = -radius; a <= radius; a += 4) rect(x + a, y - 2, 2, 2, shade);
    }
    rect(x - radius - 1, y, 2 * radius + 3, 2, '#142232');
    for (let j = y + 5; j < 97; j += 7) {
      for (let a = -radius + 2; a < radius - 1; a += 4) {
        rect(x + a, j, 1, 3, chance(0.46) ? '#ffce84' : sky);
      }
    }
  };
  const city = Math.floor(w * 0.77);
  for (let i = 0; i < 22; i++) tower(city + int(-43, 46), int(65, 92), int(2, 6), chance(0.36));
  tower(city - 7, 48, 5, true);
  tower(city + 3, 57, 4, true);
  tower(city - 17, 61, 4, false);
  rect(city - 17, 41, 1, 20, shade);
  for (let x = 0; x < 18; x++) {
    const y = Math.sin(x / 3) * 1.6;
    rect(city - 16 + x, 42 + y, 1, 6 - x * 0.3, '#ac5553');
  }
  for (let j = 0; j < 90; j++) rect(city + int(-54, 48), int(80, 100), int(1, 2), 1, '#ffd79eaa');
  // Illuminated valley floor, distant lake and stone terrace.
  rect(0, 99, w, 22, shade);
  for (let j = 0; j < w; j++) {
    rect(int(0, w), int(99, 118), int(1, 16), 1, pick([glow + '33', sky + '9c', peak + 'be']));
    if (j % 4 === 0) rect(mx + int(-27, 20), int(100, 117), int(1, 7), 1, moon + '99');
  }
  rect(0, 116, w, 44, '#101826');
  for (let y = 116; y <= 157; y += 6) {
    for (let x = -10; x < w;) {
      const len = int(12, 31);
      rect(x, y, len - 1, 5, pick(['#19283a', '#203043', shade]));
      rect(x, y, len - 1, 1, glow + '31');
      rect(x + int(0, 4), y + 2, int(3, 9), 1, '#080f1a80');
      x += len;
    }
  }

  // Dark broken pillars and hot braziers on the flanks.
  for (const side of [0, 1]) {
    const sx = (offset: number) => side ? w - offset : offset;
    const colW = Math.min(19, Math.round(w * 0.056));
    const x = sx(colW);
    for (let y = dungeon ? -4 : int(21, 59); y < 124; y += 8) {
      const jitter = int(-1, 1);
      rect(x - colW + jitter, y, 2 * colW, 8, '#080f1a');
      rect(x - colW + jitter, y, 2 * colW, 7, pick(['#162035', '#121e31', '#111a2a']));
      rect(sx(colW * 2 - 3), y, 2, 7, peak + 'aa');
      rect(x - 2, y, 3, 7, '#080f1a6b');
    }
    if (dungeon) {
      for (let i = 0; i < w / 2; i++) {
        const y = Math.max(0, Math.round(54 * (1 - Math.sin(i / w * Math.PI))) - 4);
        rect(sx(i), 0, 1, y, '#0c1321');
        rect(sx(i), y, 1, 2, peak);
        if (chance(0.1)) rect(sx(i), y, 1, int(4, 16), '#0c1321');
      }
    }
    const b = sx(2 * colW + 4);
    rect(b - 3, 90, 7, 34, '#0a101a');
    rect(b - 7, 90, 15, 4, '#172031');
    rect(b - 8, 90, 17, 1, '#f6b56d');
    halo(b, 85, 33, '#ea6c2ba8');
    for (let i = -5; i <= 5; i++) {
      const height = int(9, 19) - Math.abs(i) * 1.5;
      rect(b + i, 90 - height, 1, Math.ceil(height), '#f27437');
      rect(b + i, 90 - height * 0.66, 1, Math.ceil(height * 0.66), '#ffca56');
      rect(b + i, 90 - height * 0.39, 1, Math.ceil(height * 0.39), '#fff0a9');
    }
    for (let i = 0; i < 24; i++) rect(b + int(-8, 13), int(60, 85), 1, 1, '#ffcb73aa');
  }
}

export function BattleLandscape({ source }: { source: CombatState['source'] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    paintValley(node, source);
    if (typeof ResizeObserver === 'undefined') return;
    const resize = new ResizeObserver(() => paintValley(node, source));
    resize.observe(node);
    return () => resize.disconnect();
  }, [source]);
  return <canvas ref={canvas} aria-hidden className="battle-landscape" />;
}

// Battle sprites have a shared ink, four material tones, gold, cloth, light and eyes.
// Compact pixel runs become a single SVG path for each colour.
const shapes = {
  knight: [
    '.............77777.......',
    '...........77889777......',
    '..........78876667777....',
    '.........067600...677....',
    '...2.....09910.....67....',
    '..043...0344320.....6....',
    '..042..034433220.........',
    '..032..055555520.........',
    '..032..020880820.........',
    '..032..032010120.........',
    '..032.052212210.055550...',
    '..032054306660055343550..',
    '..032043705550043222340..',
    '..032023253432052161250..',
    '05595502023322051676150..',
    '..025100205520051686150..',
    '..099002216612051676150..',
    '...5.077555555052161250..',
    '....077221021210523250...',
    '....07633201321005550....',
    '...076122100231006.......',
    '..07603221002321076......',
    '..06.021010021010.6......',
    '....02332100232210.......',
    '...0433221002322310......',
    '...0000000..0000000......',
  ],
  hunter: [
    '..........22222.......4..',
    '.........23433221....42..',
    '........2332222110..42.4.',
    '.......23321111210.42.42.',
    '.......2321000002142.42..',
    '...5...221088080214.42...',
    '....52.32100000121042....',
    '.....552216666601012.....',
    '.....1.077766660120......',
    '.....1.0277755500220.....',
    '.....1.23321111122320....',
    '......534211555113320....',
    '...444555500121103220....',
    '..4444522112115501210....',
    '...444510112113205100....',
    '......5.012555552110.....',
    '.....1.023211021210......',
    '.....1.0322100122110.....',
    '.....1.012210.021110.....',
    '....52..02210.012210.....',
    '...5...013210.012210.....',
    '.......055510.0155510....',
    '......012210...012210....',
    '.....0122210...0122210...',
    '.....000000....0000000...',
  ],
  hound: [
    '...........4....4.............',
    '.......2..43..443..3..........',
    '..2...22443234332432.2........',
    '..32223233233233222222.......3',
    '..343211222221122222111.....32',
    '.02312234112112121122211...322',
    '.012220882121122221112221.3221',
    '02221100122222211221111112221.',
    '0122213321212112112221111221..',
    '.00194432122111111112221100...',
    '...00793121221110111112210....',
    '....044032111110.011122110....',
    '......012101210...2210120.....',
    '......02100110...0210..210....',
    '.....0220..210...010...110....',
    '.....0210..2110.0210..0210....',
    '....44220..322104420..4220....',
    '...000000..00000000..00000....',
  ],
  specter: [
    '...........4.............',
    '.........44333...........',
    '........4323222......8...',
    '.......432221122....898..',
    '......43211001222...878..',
    '......32100000122..89898.',
    '.....4320880880122.78887.',
    '......32100000121.5567765',
    '....344321000121....555..',
    '...43323355552211...552..',
    '..4321223198122122...5...',
    '..322232215512122220.5...',
    '.4322322110011121211555..',
    '.3202212100110122110555..',
    '.2.02122101121012200.5...',
    '...0212112122102120..5...',
    '..02112111212100120..5...',
    '..02121112122101120..5...',
    '.021211122101210010..5...',
    '.021112221011110.20..5...',
    '.210122110011120....55...',
    '.2002110.122100.....5....',
    '...210..2210........5....',
    '..20...210..........5....',
    '.......1............5....',
  ],
  titan: [
    '...4.....4.............4.....4...',
    '...43....4.............4....34...',
    '..432....43.....9.....34....234..',
    '.4332....432...585...234....2334.',
    '.43221...4322.52825.2234...12234.',
    '4321122...3223532353223...2211234',
    '43122112..2333322233332..21122134',
    '322112212.3221222221223.212211223',
    '321122112223880232088322211221123',
    '321211221112111232111211122112123',
    '211121112222342333243222211121112',
    '211211221121343222343121122112112',
    '21.211213322940000049223312112.12',
    '2..211223220040676040022322112..2',
    '...21.032210006787600012230.12...',
    '...2.04321122944444922112340.2...',
    '.....03212133355555333121230.....',
    '....0432112112208022112112340....',
    '....0311002211155511122001130....',
    '...043210.0221133311220.012340...',
    '...032210.0222111112220.012230...',
    '..043210.043321101123340.012340..',
    '..033210.032211000112230.012330..',
    '.04443200432210...01223400234440.',
    '.04040400449440...04494400404040.',
    '.0.0.0..0000000...0000000..0.0.0.',
  ],
  scorpion: [
    '...............33344432.........',
    '.............234433223442.......',
    '............34321201122342......',
    '...........343210...0122342.....',
    '...........22520......02132.....',
    '..........0115520....012332.....',
    '..........01888210...023420.....',
    '...........0188820..022332......',
    '............001880..012232......',
    '...4..........010..023342...4...',
    '...43.............021332...34...',
    '..432..3...432234332122.3..234..',
    '.4322.32..433223432212..23.2234.',
    '.4322332.042221234210...2332234.',
    '..3223200434332234420...023223..',
    '...11210022122222112200012111...',
    '....01122088888888802221110.....',
    '...32211020122222102011223......',
    '..3210322108799978012230123.....',
    '.32..3203220422240223023..23....',
    '.2..22..21..40.04..12..22..2....',
    '....2..2............2...2.......',
  ],
  wurm: [
    '...........44333332........',
    '.........44333333332.......',
    '.......44332212233222......',
    '......4322100000122322.....',
    '.....43210440444001232.....',
    '.....43104940404940232.....',
    '.....32004000000040032.....',
    '.....32040008880004022.....',
    '.....32040080008004021.....',
    '......2104008880040121.....',
    '......3210400000401221.....',
    '.......322049449012221.....',
    '........32200000122210.....',
    '.........4322111222210.....',
    '..........433333322210.....',
    '...........43222221210.....',
    '...4444....01221111110.....',
    '..4322344...03332222100....',
    '.43211233440022222211043...',
    '.322212222343321111103334..',
    '..122211222233333222332222.',
    '...01122221122222222221110.',
    '.....0011111111111111100...',
  ],
  mimic: [
    '.....555555555555555.....',
    '....59533355533333955....',
    '...5953225222522225555...',
    '...5555555888555555555...',
    '...5599995555599999955...',
    '...0054040404040404500...',
    '...0109040000000490010...',
    '...0100000880880000010...',
    '...0100000000000000010...',
    '...0104900077770004010...',
    '...0140400766677049410...',
    '...0595557766667555950...',
    '...0552327662226775550...',
    '...0552325555522667550...',
    '...0552222555222267750...',
    '...059555555555559677777.',
    '....00000000000000006666.',
  ],
} as const;

function spritePaths(rows: readonly string[]) {
  const paths = Array<string>(10).fill('');
  rows.forEach((row, y) => {
    for (const run of row.matchAll(/(\d)\1*/g)) {
      paths[Number(run[1])] += 'M' + run.index + ' ' + y + 'h' + run[0].length + 'v1h-' + run[0].length + 'z';
    }
  });
  return { paths, viewBox: '0 0 ' + Math.max(...rows.map(row => row.length)) + ' ' + rows.length };
}

type Shape = keyof typeof shapes;
const atlas = Object.fromEntries(
  Object.entries(shapes).map(([key, rows]) => [key, spritePaths(rows)]),
) as Record<Shape, ReturnType<typeof spritePaths>>;
const materials = {
  steel:   ['#202438', '#465372', '#809fbb', '#cfe6ed', '#ffa447'],
  bronze:  ['#391f29', '#904938', '#d5884d', '#ffd592', '#8dfbeb'],
  emerald: ['#102934', '#235766', '#42a999', '#b5f5be', '#ffba55'],
  violet:  ['#281b3e', '#564182', '#a474c0', '#ead1e7', '#59eee1'],
  ash:     ['#311926', '#713140', '#c45241', '#ffae5b', '#ffdd74'],
  ivory:   ['#22253a', '#5d6076', '#b1afa9', '#faf2cd', '#fe643c'],
};

function creatureShape(enemy: EnemyInstance): Shape {
  const id = enemy.bestiaryId;
  if (enemy.category === 'forgotten_beast') return 'titan';
  if (id === 'dun_mimic_chest') return 'mimic';
  if (id === 'bio_crystal_scorpion') return 'scorpion';
  if (/burrower|spawn_a/.test(id)) return 'wurm';
  if (/wolf|hyena|wyrm|stalker|ghoul/.test(id)) return 'hound';
  if (/wraith|drowner|scribe|rift_zealot|crypt_hex|acolyte|spawn_b|fac_unit_kenku/.test(id)) return 'specter';
  if (/gargoyle|ogre/.test(id)) return 'titan';
  if (/brigand|archer|bone_bow|flanker|skirmisher|sapper|fac_unit_elf|fac_unit_goblin/.test(id)) return 'hunter';
  return 'knight';
}

function spriteTones(enemy: EnemyInstance, material?: string) {
  if (material) {
    if (material.includes('青銅')) return materials.bronze;
    if (material.includes('結晶')) return materials.violet;
    if (material.includes('星骨')) return materials.ivory;
    if (material.includes('泥沼')) return materials.emerald;
    if (material.includes('黑曜石')) return materials.steel;
    return materials.ash;
  }
  const id = enemy.bestiaryId;
  if (/cinder|ash|fallen|zealot|stalker|sapper|spawn_a/.test(id) || enemy.isNemesis) return materials.ash;
  if (/bone|ghoul|gargoyle|wolf/.test(id)) return materials.ivory;
  if (/clockwork|mimic|brigand|archer|flanker/.test(id)) return materials.bronze;
  if (/wyrm|drowner|ogre|skirmisher|fac_unit_elf/.test(id)) return materials.emerald;
  if (enemy.category === 'dungeon' || /crystal|void|spawn_b/.test(id)) return materials.violet;
  return materials.steel;
}

const cinderArmor = spritePaths([
  '...2..........7..........',
  '..043......7.............',
  '..042.........7..........',
  '..032.......7...7........',
  '..032.....7.77...........',
  '..032....77.778.7........',
  '..032....78898877........',
  ...shapes.knight.slice(11),
]);

export function BattleCreature({ enemy, material }: { enemy: EnemyInstance; material?: string }) {
  const { paths, viewBox } = enemy.bestiaryId === 'bio_cinder_knight' ? cinderArmor : atlas[creatureShape(enemy)];
  const [dark, mid, bright, light, eye] = spriteTones(enemy, material);
  const colors = ['#0a0b18', dark, mid, bright, light, '#e3a455', '#852a39', '#da4d37', eye, '#fff1ac'];
  return (
    <svg viewBox={viewBox} aria-hidden shapeRendering="crispEdges" preserveAspectRatio="xMidYMax meet">
      {paths.map((d, i) => d && <path key={i} fill={colors[i]} d={d} />)}
    </svg>
  );
}
