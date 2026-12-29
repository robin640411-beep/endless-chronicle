import type { NarrativeSettings } from '../engine/types';
import {
  renderOfflineNarrative,
  type NarrativeResult,
  type NarrativeSnapshot,
} from './offlineNarrator';

export async function enhanceNarrativeWithAi(
  snapshot: NarrativeSnapshot,
  settings: NarrativeSettings,
): Promise<NarrativeResult> {
  const offline = renderOfflineNarrative(snapshot);
  if (settings.mode !== 'ai' || globalThis.location?.protocol === 'file:') {
    return offline;
  }

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (settings.apiKey.trim()) {
      headers['X-Gemini-Api-Key'] = settings.apiKey.trim();
    }

    const response = await fetch('/api/narrate', {
      method: 'POST',
      headers,
      body: JSON.stringify(snapshot),
    });

    if (!response.ok) {
      return offline;
    }

    const data = await response.json();
    if (data && data.mode === 'ai' && !data.fallback && typeof data.prose === 'string' && data.prose.trim()) {
      return {
        headline: data.headline?.trim() || offline.headline,
        prose: data.prose.trim(),
        dialogue: typeof data.dialogue === 'string' && data.dialogue.trim() ? data.dialogue.trim() : offline.dialogue,
        source: 'ai',
      };
    }
    return offline;
  } catch {
    return offline;
  }
}

export async function checkAiProxyStatus(): Promise<{ available: boolean; hasServerKey: boolean; model?: string }> {
  if (globalThis.location?.protocol === 'file:') return { available: false, hasServerKey: false };
  try {
    const res = await fetch('/api/narrate', { method: 'GET' });
    if (!res.ok) return { available: false, hasServerKey: false };
    const data = await res.json();
    return {
      available: Boolean(data.ok),
      hasServerKey: Boolean(data.hasServerKey),
      model: data.model,
    };
  } catch {
    return { available: false, hasServerKey: false };
  }
}
