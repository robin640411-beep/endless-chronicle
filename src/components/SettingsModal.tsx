import { useEffect, useState, type ChangeEvent } from 'react';
import { BookOpen, Download, RotateCcw, Sparkles, Upload, Volume2, VolumeX, X } from 'lucide-react';
import { checkAiProxyStatus } from '../narrative/narrativeService';
import { useGameStore } from '../store/gameStore';

export function SettingsModal() {
  const showSettings = useGameStore((s) => s.showSettings);
  const setShowSettings = useGameStore((s) => s.setShowSettings);
  const settings = useGameStore((s) => s.settings);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const exportWorldJson = useGameStore((s) => s.exportWorldJson);
  const exportChronicleMd = useGameStore((s) => s.exportChronicleMd);
  const importWorldJson = useGameStore((s) => s.importWorldJson);
  const endGameIntoLegends = useGameStore((s) => s.endGameIntoLegends);
  const resetToGenesis = useGameStore((s) => s.resetToGenesis);

  const [proxyStatus, setProxyStatus] = useState<{ available: boolean; hasServerKey: boolean; model?: string } | null>(null);

  useEffect(() => {
    if (!showSettings) return;
    checkAiProxyStatus().then(setProxyStatus);
  }, [showSettings]);

  if (!showSettings) return null;

  const handleImport = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        importWorldJson(reader.result);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="qud-panel border-teal-400/55 max-w-lg w-full p-5 space-y-5">
        <div className="flex items-center justify-between border-b border-teal-500/35 pb-3">
          <h2 className="font-chronicle font-bold text-xl text-[#e2f0ec]">設定・AI 敘事與存檔終端</h2>
          <button
            type="button"
            onClick={() => setShowSettings(false)}
            className="p-1.5 bg-[#040d11] border border-teal-500/45 text-teal-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2.5 text-xs">
          <div className="font-numeric font-bold text-teal-300 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-fuchsia-400" /> // 混合敘事引擎模式
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => updateSettings({ mode: 'offline' })}
              className={`p-3 border text-left cursor-pointer ${
                settings.mode === 'offline'
                  ? 'bg-teal-950/75 border-lime-400 text-lime-200'
                  : 'qud-inset text-teal-400'
              }`}
            >
              <div className="font-bold">100% 離線程序化</div>
              <div className="text-[10px] mt-0.5">零費用・即時反應・永不中斷</div>
            </button>
            <button
              type="button"
              onClick={() => updateSettings({ mode: 'ai' })}
              className={`p-3 border text-left cursor-pointer ${
                settings.mode === 'ai'
                  ? 'bg-fuchsia-950/50 border-fuchsia-400 text-fuchsia-200'
                  : 'qud-inset text-teal-400'
              }`}
            >
              <div className="font-bold">Gemini AI 動態潤飾</div>
              <div className="text-[10px] mt-0.5">使用 gemini-helium・自動降級離線</div>
            </button>
          </div>

          {settings.mode === 'ai' && (
            <div className="qud-inset border-fuchsia-400/45 p-3 space-y-2">
              <div className="text-[11px] font-numeric text-teal-200">
                本機代理：
                {proxyStatus?.available ? (
                  <span className="text-lime-300 font-bold">
                    已就緒（{proxyStatus.model}
                    {proxyStatus.hasServerKey ? '・已讀 .env.local' : '・無伺服器金鑰'}）
                  </span>
                ) : (
                  <span className="text-[#f4a261]">靜態部署環境（將自動使用離線引擎）</span>
                )}
              </div>
              <input
                type="password"
                value={settings.apiKey}
                onChange={(e) => updateSettings({ apiKey: e.target.value })}
                placeholder="可選：貼上 Gemini API Key（僅存於本機瀏覽器）"
                className="w-full bg-[#091b21] border border-fuchsia-400/45 px-2.5 py-1.5 text-xs text-fuchsia-100"
              />
            </div>
          )}
        </div>

        <div className="flex items-center justify-between qud-inset px-3.5 py-2.5 text-xs">
          <span className="text-[#e2f0ec] font-bold">程序化復古合成音效</span>
          <button
            type="button"
            onClick={() => updateSettings({ soundEnabled: !settings.soundEnabled })}
            className="px-3 py-1 bg-[#091b21] border border-teal-400/50 text-lime-300 font-numeric inline-flex items-center gap-1.5 cursor-pointer"
          >
            {settings.soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            {settings.soundEnabled ? 'ON' : 'MUTED'}
          </button>
        </div>

        <div className="space-y-2 text-xs">
          <div className="font-numeric font-bold text-teal-300">// 存檔與封筆完卷</div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={exportWorldJson}
              className="py-2 px-3 qud-card text-teal-200 font-numeric inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> 匯出存檔 JSON
            </button>
            <label className="py-2 px-3 qud-card text-teal-200 font-numeric inline-flex items-center justify-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> 匯入存檔 JSON
              <input type="file" accept=".json" onChange={handleImport} className="hidden" />
            </label>
            <button
              type="button"
              onClick={exportChronicleMd}
              className="col-span-2 py-2 px-3 bg-teal-400/15 border border-lime-400/60 text-lime-200 font-numeric font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> 匯出《世界編年史》Markdown 典藏書
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-teal-900">
            <button
              type="button"
              onClick={() => {
                setShowSettings(false);
                endGameIntoLegends();
              }}
              className="py-2.5 px-3 bg-fuchsia-950/45 border border-fuchsia-400/60 text-fuchsia-200 font-numeric font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" /> 封筆進傳說模式
            </button>
            <button
              type="button"
              onClick={resetToGenesis}
              className="py-2.5 px-3 bg-rose-950/45 border border-rose-500/60 text-rose-200 font-numeric font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> 創世新世界
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
