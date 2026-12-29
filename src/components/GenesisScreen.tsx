import { useState, type ChangeEvent, type ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Axe,
  BookOpen,
  BowArrow,
  CalendarDays,
  Check,
  Compass,
  Cross,
  Dices,
  Eye,
  Feather,
  Hourglass,
  Shield,
  ShieldHalf,
  Sparkles,
  Sword,
  Swords,
  TentTree,
  Upload,
  WandSparkles,
  X,
  type LucideIcon,
} from 'lucide-react';
import { WEAPON_FAMILY_LABELS, WEAPON_SKILLS } from '../engine/items';
import { CLASS_LIST, CLASSES, RACE_LIST, RACES } from '../engine/racesAndClasses';
import type { ClassId, RaceId, WeaponFamily } from '../engine/types';
import { createNewWorld } from '../engine/worldGen';
import { useGameStore } from '../store/gameStore';
import { RaceCrest, kinPortrait } from './RaceCrest';
import './genesis.css';

const SEED_PREFIXES = ['鹽漠', '灰霧', '餘燼', '青銅', '孢窟', '裂隙', '黑鐵', '星穹'];
const callings: Record<ClassId, LucideIcon> = {
  vanguard: ShieldHalf,
  ranger: TentTree,
  delver: Compass,
  arcanist: Sparkles,
  templar: Cross,
  sellsword: Swords,
};
const weapons: Record<WeaponFamily, [LucideIcon, string]> = {
  sword: [Sword, '長劍'],
  axe: [Axe, '重斧'],
  bow: [BowArrow, '弓弩'],
  dagger: [Sword, '匕首'],
  staff: [WandSparkles, '法杖'],
};

function createRandomSeed(): string {
  const prefix = SEED_PREFIXES[Math.floor(Math.random() * SEED_PREFIXES.length)];
  const code = Math.floor(Math.random() * 9000 + 1000);
  return `${prefix}-${code}`;
}

function Title({ children, sub }: { children: ReactNode; sub: string }) {
  return (
    <h2 className="folio-title">
      {children}
      <small>{sub}</small>
    </h2>
  );
}

export function GenesisScreen() {
  const startNewWorld = useGameStore((s) => s.startNewWorld);
  const importWorldJson = useGameStore((s) => s.importWorldJson);
  const updateResetNotice = useGameStore((s) => s.updateResetNotice);
  const dismissUpdateResetNotice = useGameStore((s) => s.dismissUpdateResetNotice);
  const lastToast = useGameStore((s) => s.lastToast);
  const [seed, setSeed] = useState(createRandomSeed);
  const [preHistoryYears, setPreHistoryYears] = useState(200);
  const [heroName, setHeroName] = useState('');
  const [race, setRace] = useState<RaceId>('dwarf');
  const [classId, setClassId] = useState<ClassId>('vanguard');
  const [weaponFamily, setWeaponFamily] = useState<WeaponFamily>('axe');
  const [preview, setPreview] = useState<ReturnType<typeof createNewWorld> | null>(null);
  const kin = RACES[race];
  const vocation = CLASSES[classId];
  const options = { seed, preHistoryYears, heroName, race, classId, weaponFamily };

  const handleImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    try {
      importWorldJson(await file.text());
    } catch {
      useGameStore.setState({ lastToast: '無法讀取存檔，請重新選擇世界存檔檔案。' });
    }
  };

  if (preview) {
    return (
      <div className="genesis genesis-preview" key="prologue">
        <main className="prologue">
          <header>
            <div className="prologue-head">
              <small>創世序章</small>
              <h1>{preview.mythos.worldName}</h1>
              <p>
                第 {preview.era.number} 紀元・{preview.era.name}　{preview.year} 年
              </p>
            </div>
          </header>
          <div className="prologue-columns">
            <section>
              <Title sub="神話">創世神話與原初四神</Title>
              <p>{preview.mythos.creationMyth}</p>
              <div className="deities">
                {preview.mythos.deities.map((d) => (
                  <div key={d.id}>
                    <b>{d.name}</b> · {d.domain}
                    <p>象徵物　{d.symbol}</p>
                  </div>
                ))}
              </div>
            </section>
            <section>
              <Title sub="編年">{preview.preHistoryYears} 年遠古大事記</Title>
              <ol className="prologue-history" tabIndex={0}>
                {preview.preHistoryHighlights.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ol>
            </section>
          </div>
          <section className="first-vow">
            <RaceCrest race={race} size={76} />
            <div>
              <b>{preview.hero.name}</b>　{kin.name} · {vocation.name} ·{' '}
              {WEAPON_FAMILY_LABELS[weaponFamily].name}
              <p>
                <span>個人命願</span>　{preview.hero.personalVow.title}
              </p>
              <p>{preview.hero.personalVow.description}</p>
            </div>
          </section>
          <footer>
            <button className="return-to-creation" onClick={() => setPreview(null)}>
              <ArrowLeft /> 返回調整
            </button>
            <small>{preview.seed}</small>
            <button
              className="chronicle-action"
              onClick={() => startNewWorld({ ...options, seed: preview.seed })}
            >
              展開第 1 世代冒險 <ArrowRight />
            </button>
          </footer>
        </main>
      </div>
    );
  }

  return (
    <div className="genesis" key="creation">
      <header className="dawn">
        <div className="dawn-art" aria-hidden />
        <div className="dawn-content">
          <div className="chronicle-logo">
            <div className="chronicle-star" aria-hidden>
              <i />
              <i />
              <i />
              <i />
            </div>
            <h1>無盡編年史</h1>
            <p>無盡世代・手掌冒險史詩</p>
          </div>
        </div>
        <label className="open-save">
          <Upload size={15} /> 匯入存檔
          <input
            type="file"
            aria-label="匯入世界存檔"
            accept=".json"
            onChange={handleImport}
            className="sr-only"
          />
        </label>
      </header>
      <main className="genesis-sheet">
        {(updateResetNotice || lastToast) && (
          <div className="genesis-notice" role="status">
            {lastToast || updateResetNotice}
            <button
              aria-label="關閉通知"
              onClick={() => {
                dismissUpdateResetNotice();
                useGameStore.getState().clearToast();
              }}
            >
              <X size={16} />
            </button>
          </div>
        )}
        <div className="genesis-columns">
          <section>
            <Title sub="血脈">選擇種族</Title>
            <div className="kin-picks">
              {RACE_LIST.map((r) => (
                <button
                  key={r.id}
                  aria-pressed={race === r.id}
                  onClick={() => setRace(r.id)}
                  title={r.epithet}
                >
                  <span className="kin-art" style={kinPortrait(r.id)} />
                  <span>{r.name}</span>
                  {race === r.id && (
                    <i>
                      <Check size={14} strokeWidth={3} />
                    </i>
                  )}
                </button>
              ))}
            </div>
            <div className="kin-info">
              <h3>
                {kin.name} <span>·　{kin.epithet}</span>
              </h3>
              <p>{kin.description}</p>
              <div className="kin-traits">
                <span>
                  <Hourglass />
                  {kin.lifespan ? '壽命 ' + kin.lifespan + ' 歲' : '永生'}
                </span>
                <span>
                  <Eye />
                  視野 {kin.visionRadius} 格
                </span>
                <span>
                  <Shield />
                  護甲 +{kin.naturalArmor}
                </span>
                <span>抗腐化 {Math.round(kin.corruptionResist * 100)}%</span>
                <span>抗疤 {Math.round(kin.scarResist * 100)}%</span>
              </div>
            </div>
          </section>
          <section className="training">
            <Title sub="天職">選擇職業</Title>
            <div className="vocation-picks">
              {CLASS_LIST.map((c) => {
                const Icon = callings[c.id];
                return (
                  <button
                    key={c.id}
                    aria-pressed={classId === c.id}
                    onClick={() => setClassId(c.id)}
                    title={c.description}
                  >
                    <Icon />
                    <span>
                      {c.name}
                      <small>{c.art.name}</small>
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="calling-note">
              <b>{vocation.passiveName}</b>　{vocation.passiveDescription}
            </p>
            <Title sub="武藝">起始武器</Title>
            <div className="arsenal">
              {(Object.keys(weapons) as WeaponFamily[]).map((w) => {
                const [Icon, label] = weapons[w];
                return (
                  <button
                    key={w}
                    aria-pressed={weaponFamily === w}
                    onClick={() => setWeaponFamily(w)}
                    title={WEAPON_FAMILY_LABELS[w].style}
                  >
                    <Icon className={w === 'dagger' ? 'knife-icon' : ''} />
                    <span>{label}</span>
                    <span className="sr-only">{WEAPON_FAMILY_LABELS[w].name}</span>
                  </button>
                );
              })}
            </div>
            <div className="skill-list">
              {WEAPON_SKILLS[weaponFamily].map((sk) => (
                <span key={sk.id} title={sk.description}>
                  {sk.name}
                </span>
              ))}
            </div>
          </section>
        </div>
        <div className="genesis-controls">
          <div>
            <label htmlFor="world-seed">
              <Compass />
              世界種子
            </label>
            <div className="hero-field">
              <input id="world-seed" value={seed} onChange={(e) => setSeed(e.target.value)} />
              <button title="隨機種子" aria-label="隨機種子" onClick={() => setSeed(createRandomSeed())}>
                <Dices size={18} />
              </button>
            </div>
          </div>
          <div>
            <span>
              <CalendarDays />
              遠古歷史
            </span>
            <div className="year-picks">
              {[100, 200, 500].map((y) => (
                <button key={y} aria-pressed={preHistoryYears === y} onClick={() => setPreHistoryYears(y)}>
                  {y} 年
                </button>
              ))}
            </div>
          </div>
          <div>
            <label htmlFor="hero-name">
              <Feather />
              英雄姓名
            </label>
            <div className="hero-field">
              <input
                id="hero-name"
                value={heroName}
                onChange={(e) => setHeroName(e.target.value)}
                placeholder="留空隨機命名"
              />
            </div>
          </div>
          <button
            className="chronicle-action"
            onClick={() => {
              const w = createNewWorld(options);
              setSeed(w.seed);
              setPreview(w);
            }}
          >
            <BookOpen /> 創造世界 <ArrowRight />
            <span className="sr-only">演算創世神話與 {preHistoryYears} 年遠古歷史</span>
          </button>
        </div>
      </main>
    </div>
  );
}
