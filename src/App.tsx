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
      <div className="h-[100dvh] w-screen bg-[#061317] flex items-center justify-center text-lime-300 font-numeric">
        // 正在喚醒世界編年史……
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
    <div className="h-[100dvh] w-screen overflow-hidden bg-[#061317] flex flex-col pt-safe relative">
      {/* Subtle CRT phosphor scanlines over chrome shell (pointer-events-none) */}
      <div className="pointer-events-none fixed inset-0 z-30 qud-scanlines opacity-20" />

      {/* Top Oxidized-Copper Qud Terminal Header Bar */}
      <header className="h-12 shrink-0 qud-panel border-x-0 border-t-0 px-2.5 sm:px-3.5 flex items-center justify-between gap-2 z-20">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="font-chronicle font-black text-sm sm:text-base text-lime-300 truncate">
            《{world.mythos.worldName}》
          </div>
          <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-numeric shrink-0">
            <span className="hidden md:inline px-2 py-0.5 bg-[#040d11] border border-teal-400/50 text-teal-200">
              ERA-{world.era.number}・{world.era.name}
            </span>
            <span className="text-[#f4a261]">
              Y{world.year}
              <span className="hidden sm:inline text-teal-300">
                ・{getSeasonName(world.dayOfYear)} D{world.dayOfYear}
              </span>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowLegendsOverlay(true)}
            className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#040d11] border border-teal-500/40 text-xs font-numeric text-teal-200 hover:border-lime-400 cursor-pointer"
          >
            <Swords className="w-3.5 h-3.5 text-rose-400" /> 戰役 {activeWars}
            <span className="text-teal-700">|</span>
            <Flame className="w-3.5 h-3.5 text-[#f4a261]" /> 危機 {activeThreats}
          </button>

          <button
            type="button"
            onClick={() => setShowLegendsOverlay(true)}
            className="hidden lg:inline-flex px-3 py-1.5 bg-teal-400/15 border border-teal-400/60 text-lime-300 text-xs font-numeric font-bold hover:bg-teal-400/25 items-center gap-1.5 cursor-pointer"
          >
            <BookMarked className="w-3.5 h-3.5" /> 編年史＆圖鑑
          </button>

          <button
            type="button"
            onClick={endGameIntoLegends}
            className="px-2 sm:px-3 py-1.5 bg-fuchsia-950/50 border border-fuchsia-400/60 text-fuchsia-200 text-[11px] sm:text-xs font-numeric font-bold hover:bg-fuchsia-900/50 inline-flex items-center gap-1 cursor-pointer"
            title="隨時可以結束本局，進入唯讀傳說模式並匯出世界史典藏書"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">封筆／傳說模式</span>
            <span className="sm:hidden">封筆</span>
          </button>

          <button
            type="button"
            onClick={() => updateSettings({ soundEnabled: !settings.soundEnabled })}
            className="p-1.5 bg-[#040d11] border border-teal-500/40 text-teal-300 hover:border-lime-400 cursor-pointer"
            title="切換音效"
          >
            {settings.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="p-1.5 bg-[#040d11] border border-teal-500/40 text-teal-300 hover:border-lime-400 cursor-pointer"
            title="設定・Gemini AI 敘事・存檔匯出"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Responsive Viewport */}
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
        className="lg:hidden shrink-0 qud-panel border-x-0 border-b-0 grid grid-cols-4 pb-safe z-20"
      >
        <button
          type="button"
          onClick={() => setMobileTab('map')}
          className={`py-2.5 flex flex-col items-center justify-center gap-0.5 text-[11px] font-numeric cursor-pointer transition ${
            mobileTab === 'map'
              ? 'text-lime-300 font-bold bg-teal-400/15 border-t-2 border-lime-400'
              : 'text-teal-400/75'
          }`}
        >
          <Compass className="w-4 h-4" />
          <span>古地圖</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab('adventure')}
          className={`relative py-2.5 flex flex-col items-center justify-center gap-0.5 text-[11px] font-numeric cursor-pointer transition ${
            mobileTab === 'adventure'
              ? 'text-lime-300 font-bold bg-teal-400/15 border-t-2 border-lime-400'
              : 'text-teal-400/75'
          }`}
        >
          <Swords className="w-4 h-4" />
          <span>{urgentLabel ?? '冒險中樞'}</span>
          {urgentLabel && mobileTab !== 'adventure' && (
            <span className="absolute top-1.5 right-4 w-2 h-2 bg-rose-500 animate-ping" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setMobileTab('hero')}
          className={`py-2.5 flex flex-col items-center justify-center gap-0.5 text-[11px] font-numeric cursor-pointer transition ${
            mobileTab === 'hero'
              ? 'text-lime-300 font-bold bg-teal-400/15 border-t-2 border-lime-400'
              : 'text-teal-400/75'
          }`}
        >
          <Shield className="w-4 h-4" />
          <span>英雄行囊</span>
        </button>

        <button
          type="button"
          onClick={() => setShowLegendsOverlay(true)}
          className="py-2.5 flex flex-col items-center justify-center gap-0.5 text-[11px] font-numeric text-teal-400/75 active:text-lime-300 cursor-pointer"
        >
          <BookMarked className="w-4 h-4" />
          <span>編年史</span>
        </button>
      </nav>

      {/* Toast Notification */}
      {lastToast && (
        <div className="fixed bottom-16 lg:bottom-5 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] px-4 py-2 qud-panel border-lime-400 text-xs font-numeric font-bold text-lime-200 shadow-xl pointer-events-none text-center">
          {lastToast}
        </div>
      )}

      {world.activeCombat && world.worldMode === 'adventuring' && <BattleScreen />}
      {showLegendsOverlay && world.worldMode !== 'legends' && <LegendsModal fullScreen={false} />}
      {world.worldMode === 'legends' && <LegendsModal fullScreen={true} />}
      {world.worldMode === 'succession' && <SuccessionModal />}
      <SettingsModal />
    </div>
  );
}
