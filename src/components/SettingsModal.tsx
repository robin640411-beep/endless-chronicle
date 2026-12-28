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
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="parchment-panel max-w-lg w-full rounded-xl p-5 space-y-5">
        <div className="flex items-center justify-between border-b border-amber-500/25 pb-3">
          <h2 className="font-chronicle font-bold text-xl text-amber-100">設定・AI 敘事與存檔管理</h2>
          <button
            type="button"
            onClick={() => setShowSettings(false)}
            className="p-1.5 rounded-lg bg-stone-900 border border-stone-700 text-stone-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Hybrid Narrative Engine Settings */}
        <div className="space-y-2.5 text-xs">
          <div className="font-bold text-amber-300 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4" /> 混合敘事引擎模式
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => updateSettings({ mode: 'offline' })}
              className={`p-3 rounded-lg border text-left cursor-pointer ${
                settings.mode === 'offline'
                  ? 'bg-amber-950/45 border-amber-400 text-amber-100'
                  : 'bg-stone-950/70 border-stone-800 text-stone-400'
              }`}
            >
              <div className="font-bold">100% 離線程序化</div>
              <div className="text-[10px] mt-0.5">零費用・即時反應・永不中斷</div>
            </button>
            <button
              type="button"
              onClick={() => updateSettings({ mode: 'ai' })}
              className={`p-3 rounded-lg border text-left cursor-pointer ${
                settings.mode === 'ai'
                  ? 'bg-purple-950/45 border-purple-400 text-purple-100'
                  : 'bg-stone-950/70 border-stone-800 text-stone-400'
              }`}
            >
              <div className="font-bold">Gemini AI 動態潤飾</div>
              <div className="text-[10px] mt-0.5">使用 gemini-helium・失敗自動降級離線</div>
            </button>
          </div>

          {settings.mode === 'ai' && (
            <div className="bg-stone-950/75 border border-purple-500/30 rounded-lg p-3 space-y-2">
              <div className="text-[11px] text-stone-300">
                本機代理狀態：
                {proxyStatus?.available ? (
                  <span className="text-emerald-300 font-bold">
                    已就緒（模型 {proxyStatus.model}
                    {proxyStatus.hasServerKey ? '・已偵測 .env.local 金鑰' : '・未偵測伺服器金鑰'}）
                  </span>
                ) : (
                  <span className="text-amber-300">無法連線本地代理（將自動降級離線模式）</span>
                )}
              </div>
              <input
                type="password"
                value={settings.apiKey}
                onChange={(e) => updateSettings({ apiKey: e.target.value })}
                placeholder="可選：臨時貼上 Gemini API Key（僅存於本機瀏覽器）"
                className="w-full bg-stone-900 border border-purple-500/35 rounded px-2.5 py-1.5 text-xs text-purple-100"
              />
            </div>
          )}
        </div>

        {/* Audio Toggle */}
        <div className="flex items-center justify-between bg-stone-950/70 border border-stone-800 rounded-lg px-3.5 py-2.5 text-xs">
          <span className="text-stone-200 font-bold">程序化古風合成音效</span>
          <button
            type="button"
            onClick={() => updateSettings({ soundEnabled: !settings.soundEnabled })}
            className="px-3 py-1 rounded bg-stone-900 border border-amber-500/35 text-amber-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            {settings.soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            {settings.soundEnabled ? '開啟中' : '已靜音'}
          </button>
        </div>

        {/* Save Export / Import / End Game */}
        <div className="space-y-2 text-xs">
          <div className="font-bold text-amber-300">世界存檔與封筆完卷</div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={exportWorldJson}
              className="py-2 px-3 rounded-lg bg-stone-900 border border-amber-500/35 text-amber-200 hover:bg-stone-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> 匯出存檔 JSON
            </button>
            <label className="py-2 px-3 rounded-lg bg-stone-900 border border-amber-500/35 text-amber-200 hover:bg-stone-800 inline-flex items-center justify-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> 匯入存檔 JSON
              <input type="file" accept=".json" onChange={handleImport} className="hidden" />
            </label>
            <button
              type="button"
              onClick={exportChronicleMd}
              className="col-span-2 py-2 px-3 rounded-lg bg-amber-950/40 border border-amber-500/40 text-amber-100 hover:bg-amber-900/40 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> 匯出《世界編年史》Markdown 典藏書
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-stone-800">
            <button
              type="button"
              onClick={() => {
                setShowSettings(false);
                endGameIntoLegends();
              }}
              className="py-2.5 px-3 rounded-lg bg-purple-950/45 border border-purple-400/50 text-purple-200 font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" /> 封筆進入傳說模式
            </button>
            <button
              type="button"
              onClick={resetToGenesis}
              className="py-2.5 px-3 rounded-lg bg-rose-950/40 border border-rose-500/45 text-rose-200 font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> 放棄並創世新世界
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
