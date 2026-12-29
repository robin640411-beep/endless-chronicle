import { createRng } from '../engine/rng';
import type { BiomeType } from '../engine/types';

// Each stamp covers a 24px square. Objects can extend into adjacent squares,
// so the atlas draws the ground first and the relief in north-to-south order.
export const TILE = 24;
const inks: Record<BiomeType, string[]> = {
  verdant_wilds: ['#496531', '#345b37', '#60803b', '#88a443', '#c7c650'],
  ancient_forest: ['#103e35', '#082c2d', '#1e5941', '#317a49', '#63a554'],
  highland_crags: ['#384957', '#202f41', '#536476', '#8193a3', '#d4e6de'],
  mist_marsh: ['#105464', '#0c384d', '#14757b', '#32a198', '#84c9a8'],
  ashen_waste: ['#793d2d', '#502638', '#a55835', '#d07d41', '#f7b65b'],
  crystal_rift: ['#422658', '#261941', '#633775', '#9a509d', '#d17ce3'],
  megastructure_ruins: ['#444238', '#2d3234', '#73644b', '#a48755', '#d2ae6d'],
  star_sea: ['#101b40', '#0b142f', '#192c59', '#2b5183', '#4b98c3'],
};

const stamps = new Map<string, HTMLCanvasElement>();

export function terrainStamp(type: BiomeType, variant: number, relief: boolean) {
  const key = type + variant + (relief ? 'r' : 'b');
  const cached = stamps.get(key);
  if (cached) return cached;
  const stamp = document.createElement('canvas');
  stamp.width = stamp.height = relief ? 2 * TILE : TILE;
  const ctx = stamp.getContext('2d')!;
  const rng = createRng(key);
  const int = rng.int;
  const [ground, dark, mid, light, high] = inks[type];
  function rect(color: string, x: number, y: number, w = 1, h = 1) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }

  if (!relief) {
    rect(ground, 0, 0, TILE, TILE);
    for (let i = 0; i < 39; i++) {
      const x = int(0, 23),
        y = int(0, 23),
        w = int(1, 6);
      const ink = rng.pick([dark, mid, mid, light]);
      rect(ink + '72', x, y, w, 1);
      if (w > 4) rect(ink + '42', x + 1, y + 1, 3, 1);
    }
    stamps.set(key, stamp);
    return stamp;
  }
  ctx.translate(TILE / 2, TILE / 2);

  function pine(x: number, y: number, h: number, sun: boolean) {
    rect('#071c29a6', x - 3, y, 9, 2);
    rect('#13282b', x - 1, y - 5, 2, 6);
    for (let j = h; j > 0; j--) {
      const w = Math.floor(j * 0.32) + (j % 4 === 0 ? 1 : 0);
      const yy = y - h + j - 1;
      rect('#09242b', x - w, yy, 2 * w + 1);
      rect(j % 4 === 1 ? '#143736' : '#1a5841', x - w + 1, yy, Math.max(1, Math.round(w * 1.4)));
      if (j % 4 !== 1) rect(sun ? '#62a751' : '#348444', x - w, yy, Math.max(1, w - 1));
      if (j % 4 === 3 || j === 1) rect(sun ? '#a8c458' : '#6bb458', x - w, yy);
    }
  }
  function peak(x: number, y: number, h: number) {
    for (let j = 0; j < h; j++) {
      const yy = y - h + j;
      const w = Math.floor(j * 0.69) + int(0, 1);
      const ridge = x - Math.floor(j * 0.22) + int(-1, 1);
      rect('#192638', x - w, yy, w * 2 + 2);
      const snow = j < h * 0.29 + int(0, 3);
      rect(snow ? '#dbece7' : '#728095', x - w, yy, Math.max(1, ridge - x + w));
      rect(snow ? '#8198b1' : '#3e536b', ridge, yy, x + w - ridge);
      rect(snow ? '#ffffed' : '#a9b9ba', x - w, yy, Math.min(3, 1 + (j % 4)));
      if (j > 5) {
        rect('#30435b', x + Math.floor(w * 0.4), yy, 1 + (j % 3));
        rect('#425269', ridge - 2, yy, 1);
      }
      if (j > h - 4) rect('#243746c0', x - w + int(0, 3), yy, w * 2);
    }
  }

  switch (type) {
    case 'verdant_wilds':
      for (let i = 0; i < 10; i++) {
        const x = int(0, 22),
          y = int(0, 21);
        rect(dark, x - 1, y + 1, 4);
        rect(i % 4 === 0 ? high : light, x, y - 1, 1, 2);
        rect(mid, x + 2, y);
        if (i === 1) rect(rng.pick(['#efe298', '#fea678', '#ffcf37']), x + 1, y - 1);
      }
      if (variant === 2) {
        pine(7, 13, 10, true);
        pine(12, 16, 8, false);
      }
      if (variant === 6) {
        rect(dark, 13, 16, 8, 2);
        rect('#9a9b77', 14, 15, 4, 2);
        rect('#ded4a5', 14, 15, 2);
      }
      break;
    case 'ancient_forest':
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 3; j++) {
          pine(3 + 8 * j + int(-2, 2) + (i % 2) * 3, 6 + 8 * i + int(-1, 1), int(8, 16), rng.chance(0.42));
        }
      break;
    case 'highland_crags':
      peak(5, 14, int(10, 15));
      peak(18, 17, int(12, 18));
      peak(int(8, 13), 23, int(15, 25));
      if (variant % 3 === 0) pine(20, 23, 8, false);
      break;
    case 'mist_marsh':
      for (let i = 0; i < 6; i++) {
        const x = int(0, 20),
          y = int(1, 22);
        rect(mid, x - 1, y + 1, 7);
        rect(light, x, y, 4);
        rect(high, x + 1, y, int(1, 3));
      }
      for (let i = 0; i < 3; i++) {
        const x = int(2, 19),
          y = int(6, 22);
        rect(dark, x - 2, y, 7, 2);
        rect('#508845', x - 1, y - 1, 5, 2);
        rect('#c8b05c', x, y - 4, 1, 4);
        rect('#80b856', x + 2, y - 3, 1, 3);
      }
      break;
    case 'ashen_waste':
      for (let i = 0; i < 3; i++) {
        const x = int(1, 14),
          y = 4 + i * 8,
          w = int(3, 8),
          h = int(3, 7);
        rect(dark, x - 2, y + 1, w + 6, 2);
        for (let j = 0; j < h; j++) {
          rect('#613031', x, y - j, w + 1);
          rect(mid, x, y - j, Math.ceil(w * 0.6));
          rect(light, x - 1, y - j, 2);
        }
        rect(high, x - 1, y - h, w + 2);
        rect(light, x - 2, y - h + 1, w + 4);
      }
      break;
    case 'crystal_rift':
      for (let i = 0; i < 5; i++) {
        const x = int(2, 20),
          y = 7 + 4 * i,
          h = int(5, 13);
        rect(dark, x - 3, y, 9, 2);
        for (let j = 0; j < h; j++) {
          const w = Math.min(j, 2, h - j);
          rect('#21113c', x - w - 1, y - h + j, w * 2 + 3);
          rect(j < h / 2 ? '#b465cf' : mid, x - w, y - h + j, w * 2 + 1);
          rect(j < h / 2 ? '#efb2ff' : light, x - w, y - h + j, 1);
        }
        rect('#fef3ff', x, y - h, 1, 2);
      }
      break;
    case 'megastructure_ruins':
      for (let i = 0; i < 3; i++) {
        const x = 1 + i * 8,
          y = int(14, 23),
          h = int(5, 15);
        rect(dark, x, y - h, 7, h + 2);
        rect(mid, x, y - h, 4, h);
        rect(light, x, y - h, 1, h);
        rect(high, x - 1, y - h, 7);
        rect(light, x - 1, y - h + 1, 7);
        rect(light, x - 1, y, 7);
        if (i === 0) rect('#58dfcf', x + 2, y - h + 3, 1, 2);
      }
      break;
    case 'star_sea':
      for (let i = 0; i < 7; i++) {
        const x = int(1, 22),
          y = int(2, 21);
        rect(rng.pick([light, mid, mid]), x - 1, y, 4);
        rect(light, x, y - 1, 2);
      }
      if (variant % 3 !== 0) {
        const x = int(3, 20),
          y = int(4, 20);
        rect(high, x - 2, y, 5);
        rect(high, x, y - 2, 1, 5);
        rect('#cefffe', x, y);
      }
      break;
  }
  stamps.set(key, stamp);
  return stamp;
}
