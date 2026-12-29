import { useEffect, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  Compass,
  Settings,
  Shield,
  Swords,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getSeasonName, getShichenLabel } from './engine/simulation';
import { useGameStore } from './store/gameStore';
import { AdventurePanel } from './components/AdventurePanel';
import { BattleScreen } from './components/BattleScreen';
import { GenesisScreen } from './components/GenesisScreen';
import { HeroSidebar } from './components/HeroSidebar';
import { HexMapCanvas } from './components/HexMapCanvas';
import { LegendsModal } from './components/LegendsModal';
import { SettingsModal } from './components/SettingsModal';
import { SuccessionModal } from './components/SuccessionModal';

type MobileTab = 'map' | 'adventure' | 'hero';

export function App() {
  const world = useGameStore((s) => s.world);
  const hydrated = useGameStore((s) => s.hydrated);
  const hydrate = useGameStore((s) => s.hydrate);
  const settings = useGameStore((s) => s.settings);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const showLegendsOverlay = useGameStore((s) => s.showLegendsOverlay);
  const setShowLegendsOverlay = useGameStore((s) => s.setShowLegendsOverlay);
  const setShowSettings = useGameStore((s) => s.setShowSettings);
  const endGameIntoLegends = useGameStore((s) => s.endGameIntoLegends);
  const lastToast = useGameStore((s) => s.lastToast);
  const clearToast = useGameStore((s) => s.clearToast);

  const [mobileTab, setMobileTab] = useState<MobileTab>('map');

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (!lastToast) return;
    const t = setTimeout(() => clearToast(), 3800);
    return () => clearTimeout(t);
  }, [lastToast, clearToast]);

  const townTabNonce = useGameStore((s) => s.townTabNonce);
  const hasUrgentPanel = Boolean(
    world?.activeDelve || world?.activeEncounter || world?.activeNpcId,
  );
  useEffect(() => {
    if (hasUrgentPanel) {
      setMobileTab('adventure');
    }
  }, [hasUrgentPanel]);

  useEffect(() => {
    if (townTabNonce > 0) {
      setMobileTab('adventure');
    }
  }, [townTabNonce]);

  if (!hydrated) {
    return (
      <div className="h-[100dvh] w-screen bg-[#040c10] flex items-center justify-center text-lime-300 font-chronicle text-base">
        正在喚醒世界編年史……
      </div>
    );
  }

  if (!world) {
    return <GenesisScreen />;
  }

  const urgentLabel = world.activeDelve
    ? '深潛中'
    : world.activeEncounter
      ? '遭遇事件'
      : world.activeNpcId
        ? '住民交談'
        : null;
  const shichen = getShichenLabel(world.hourOfDay ?? 8);

  return (
    <div className="h-[100dvh] w-screen overflow-hidden bg-[#03090c] flex justify-center">
      {/* Pure Mobile-First Vertical Portrait Frame (100% full screen on phones; centered sleek frame on wide screens) */}
      <div className="h-full w-full max-w-[540px] bg-[#061317] flex flex-col pt-safe relative border-x border-teal-900/50 shadow-2xl overflow-hidden">
        <div className="pointer-events-none fixed inset-0 z-30 qud-scanlines opacity-15" />

        {/* Compact Pure-Chinese Mobile Top Bar */}
        <header className="h-12 shrink-0 qud-panel border-x-0 border-t-0 px-3 flex items-center justify-between gap-2 z-20">
          <div className="min-w-0">
            <div className="font-chronicle font-black text-base text-lime-300 truncate leading-tight">
              《{world.mythos.worldName}》
            </div>
            <div className="text-[11px] text-teal-200/90 truncate">
              第 {world.year} 年・{getSeasonName(world.dayOfYear)} 第 {world.dayOfYear} 日・{shichen}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={endGameIntoLegends}
              className="px-2.5 py-1.5 bg-fuchsia-950/55 border border-fuchsia-400/60 text-fuchsia-200 text-xs font-bold hover:bg-fuchsia-900/50 inline-flex items-center gap-1 cursor-pointer"
              title="隨時封筆進入傳說模式並匯出史書"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>封筆</span>
            </button>

            <button
              type="button"
              onClick={() => updateSettings({ soundEnabled: !settings.soundEnabled })}
              className="p-2 bg-[#040d11] border border-teal-500/40 text-teal-300 cursor-pointer"
              aria-label="切換音效"
            >
              {settings.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setShowSettings(true)}
              className="p-2 bg-[#040d11] border border-teal-500/40 text-teal-300 cursor-pointer"
              aria-label="開啟設定"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Full-Height Single-Column Mobile Viewport */}
        <main className="flex-1 flex min-h-0 overflow-hidden relative">
          <div className={`${mobileTab === 'map' ? 'flex' : 'hidden'} w-full h-full min-h-0`}>
            <HexMapCanvas onOpenAdventureTab={() => setMobileTab('adventure')} />
          </div>

          <div className={`${mobileTab === 'adventure' ? 'flex' : 'hidden'} w-full h-full min-h-0`}>
            <AdventurePanel />
          </div>

          <div className={`${mobileTab === 'hero' ? 'flex' : 'hidden'} w-full h-full min-h-0`}>
            <HeroSidebar />
          </div>
        </main>

        {/* Clean High-Contrast 4-Tab Mobile Bottom Navigation */}
        <nav
          aria-label="行動版底部導覽"
          className="shrink-0 qud-panel border-x-0 border-b-0 grid grid-cols-4 pb-safe z-20"
        >
          <button
            type="button"
            onClick={() => setMobileTab('map')}
            className={`py-2.5 flex flex-col items-center justify-center gap-0.5 text-xs cursor-pointer transition ${
              mobileTab === 'map'
                ? 'text-lime-300 font-bold bg-teal-400/15 border-t-2 border-lime-400'
                : 'text-teal-300/80'
            }`}
          >
            <Compass className="w-4 h-4" />
            <span>探索地圖</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab('adventure')}
            className={`relative py-2.5 flex flex-col items-center justify-center gap-0.5 text-xs cursor-pointer transition ${
              mobileTab === 'adventure'
                ? 'text-lime-300 font-bold bg-teal-400/15 border-t-2 border-lime-400'
                : 'text-teal-300/80'
            }`}
          >
            <Swords className="w-4 h-4" />
            <span>{urgentLabel ?? '聚落事件'}</span>
            {urgentLabel && mobileTab !== 'adventure' && (
              <span className="absolute top-1.5 right-5 w-2 h-2 bg-rose-500 animate-ping" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileTab('hero')}
            className={`py-2.5 flex flex-col items-center justify-center gap-0.5 text-xs cursor-pointer transition ${
              mobileTab === 'hero'
                ? 'text-lime-300 font-bold bg-teal-400/15 border-t-2 border-lime-400'
                : 'text-teal-300/80'
            }`}
          >
            <Shield className="w-4 h-4" />
            <span>英雄行囊</span>
          </button>

          <button
            type="button"
            onClick={() => setShowLegendsOverlay(true)}
            className="py-2.5 flex flex-col items-center justify-center gap-0.5 text-xs text-teal-300/80 active:text-lime-300 cursor-pointer"
          >
            <BookMarked className="w-4 h-4" />
            <span>世界史書</span>
          </button>
        </nav>

        {/* Floating Status Toast */}
        {lastToast && (
          <div className="fixed bottom-32 left-1/2 -translate-x-1/2 z-50 max-w-[92vw] px-4 py-2 qud-panel border-lime-400 text-xs font-bold text-lime-200 shadow-xl pointer-events-none text-center">
            {lastToast}
          </div>
        )}

        {world.activeCombat && world.worldMode === 'adventuring' && <BattleScreen />}
        {showLegendsOverlay && world.worldMode !== 'legends' && <LegendsModal fullScreen={false} />}
        {world.worldMode === 'legends' && <LegendsModal fullScreen={true} />}
        {world.worldMode === 'succession' && <SuccessionModal />}
        <SettingsModal />
      </div>
    </div>
  );
}
