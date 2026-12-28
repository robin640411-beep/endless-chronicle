import { useEffect, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  Compass,
  Flame,
  Settings,
  Shield,
  Swords,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getSeasonName } from './engine/simulation';
import { useGameStore } from './store/gameStore';
import { AdventurePanel } from './components/AdventurePanel';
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

  // Automatically jump to Adventure tab on mobile when Combat / Delve / Encounter / NPC opens!
  const hasUrgentPanel = Boolean(
    world?.activeCombat || world?.activeDelve || world?.activeEncounter || world?.activeNpcId,
  );
  useEffect(() => {
    if (hasUrgentPanel) {
      setMobileTab('adventure');
    }
  }, [hasUrgentPanel]);

  if (!hydrated) {
    return (
      <div className="h-[100dvh] w-screen bg-[#0b0a0e] flex items-center justify-center text-amber-200 font-chronicle">
        正在喚醒世界編年史……
      </div>
    );
  }

  if (!world) {
    return <GenesisScreen />;
  }

  const activeWars = world.wars.filter((w) => w.status === 'active').length;
  const activeThreats = world.threats.filter((t) => t.status === 'active').length;
  const urgentLabel = world.activeCombat
    ? '戰鬥中'
    : world.activeDelve
      ? '深潛中'
      : world.activeEncounter
        ? '遭遇'
        : null;

  return (
    <div className="h-[100dvh] w-screen overflow-hidden bg-[#0b0a0e] flex flex-col pt-safe">
      {/* Top Illuminated Golden Header Bar (Responsive Desktop + Mobile) */}
      <header className="h-12 shrink-0 parchment-panel border-x-0 border-t-0 px-2.5 sm:px-3.5 flex items-center justify-between gap-2 z-20">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="font-chronicle font-black text-sm sm:text-base text-amber-200 truncate">
            《{world.mythos.worldName}》
          </div>
          <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-stone-300 font-numeric shrink-0">
            <span className="hidden md:inline px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-200">
              第 {world.era.number} 紀元・{world.era.name}
            </span>
            <span className="text-amber-300/90 sm:text-stone-300">
              Y{world.year}
              <span className="hidden sm:inline">
                ・{getSeasonName(world.dayOfYear)} D{world.dayOfYear}
              </span>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowLegendsOverlay(true)}
            className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-stone-900 border border-amber-500/25 text-xs text-stone-300 hover:border-amber-400 cursor-pointer"
          >
            <Swords className="w-3.5 h-3.5 text-rose-400" /> 戰役 {activeWars}
            <span className="text-stone-600">｜</span>
            <Flame className="w-3.5 h-3.5 text-amber-400" /> 危機 {activeThreats}
          </button>

          <button
            type="button"
            onClick={() => setShowLegendsOverlay(true)}
            className="hidden lg:inline-flex px-3 py-1.5 rounded-lg bg-amber-600/25 border border-amber-500/45 text-amber-100 text-xs font-bold hover:bg-amber-600/40 items-center gap-1.5 cursor-pointer"
          >
            <BookMarked className="w-3.5 h-3.5" /> 編年史＆圖鑑
          </button>

          <button
            type="button"
            onClick={endGameIntoLegends}
            className="px-2 sm:px-3 py-1.5 rounded-lg bg-purple-950/50 border border-purple-400/50 text-purple-200 text-[11px] sm:text-xs font-bold hover:bg-purple-900/50 inline-flex items-center gap-1 cursor-pointer"
            title="隨時可以結束本局，進入唯讀傳說模式並匯出世界史典藏書"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">封筆／傳說模式</span>
            <span className="sm:hidden">封筆</span>
          </button>

          <button
            type="button"
            onClick={() => updateSettings({ soundEnabled: !settings.soundEnabled })}
            className="p-1.5 rounded-lg bg-stone-900 border border-stone-700 text-stone-300 hover:text-amber-200 cursor-pointer"
            title="切換音效"
          >
            {settings.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="p-1.5 rounded-lg bg-stone-900 border border-stone-700 text-stone-300 hover:text-amber-200 cursor-pointer"
            title="設定・Gemini AI 敘事・存檔匯出"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Responsive Viewport: Desktop 3-column / Mobile Full-Width Active Tab */}
      <main className="flex-1 flex min-h-0 overflow-hidden relative">
        <div
          className={`${
            mobileTab === 'hero' ? 'flex' : 'hidden'
          } lg:flex w-full lg:w-auto h-full min-h-0`}
        >
          <HeroSidebar />
        </div>

        <div
          className={`${
            mobileTab === 'map' ? 'flex' : 'hidden'
          } lg:flex flex-1 h-full min-h-0 min-w-0`}
        >
          <HexMapCanvas onOpenAdventureTab={() => setMobileTab('adventure')} />
        </div>

        <div
          className={`${
            mobileTab === 'adventure' ? 'flex' : 'hidden'
          } lg:flex w-full lg:w-auto h-full min-h-0`}
        >
          <AdventurePanel />
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar (< lg) */}
      <nav
        aria-label="行動版底部導覽"
        className="lg:hidden shrink-0 parchment-panel border-x-0 border-b-0 grid grid-cols-4 pb-safe z-20"
      >
        <button
          type="button"
          onClick={() => setMobileTab('map')}
          className={`py-2.5 flex flex-col items-center justify-center gap-0.5 text-[11px] cursor-pointer transition ${
            mobileTab === 'map'
              ? 'text-amber-300 font-bold bg-amber-500/10 border-t-2 border-amber-400'
              : 'text-stone-400'
          }`}
        >
          <Compass className="w-4 h-4" />
          <span>古地圖</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab('adventure')}
          className={`relative py-2.5 flex flex-col items-center justify-center gap-0.5 text-[11px] cursor-pointer transition ${
            mobileTab === 'adventure'
              ? 'text-amber-300 font-bold bg-amber-500/10 border-t-2 border-amber-400'
              : 'text-stone-400'
          }`}
        >
          <Swords className="w-4 h-4" />
          <span>{urgentLabel ?? '冒險中樞'}</span>
          {urgentLabel && mobileTab !== 'adventure' && (
            <span className="absolute top-1.5 right-4 w-2 h-2 rounded-full bg-rose-500 animate-ping" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setMobileTab('hero')}
          className={`py-2.5 flex flex-col items-center justify-center gap-0.5 text-[11px] cursor-pointer transition ${
            mobileTab === 'hero'
              ? 'text-amber-300 font-bold bg-amber-500/10 border-t-2 border-amber-400'
              : 'text-stone-400'
          }`}
        >
          <Shield className="w-4 h-4" />
          <span>英雄行囊</span>
        </button>

        <button
          type="button"
          onClick={() => setShowLegendsOverlay(true)}
          className="py-2.5 flex flex-col items-center justify-center gap-0.5 text-[11px] text-stone-400 active:text-amber-200 cursor-pointer"
        >
          <BookMarked className="w-4 h-4" />
          <span>編年史</span>
        </button>
      </nav>

      {/* Toast Notification */}
      {lastToast && (
        <div className="fixed bottom-16 lg:bottom-5 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] px-4 py-2 rounded-full parchment-panel border-amber-400/60 text-xs font-bold text-amber-100 shadow-xl pointer-events-none text-center">
          {lastToast}
        </div>
      )}

      {/* Overlays & Full-Screen Modes */}
      {showLegendsOverlay && world.worldMode !== 'legends' && <LegendsModal fullScreen={false} />}
      {world.worldMode === 'legends' && <LegendsModal fullScreen={true} />}
      {world.worldMode === 'succession' && <SuccessionModal />}
      <SettingsModal />
    </div>
  );
}
