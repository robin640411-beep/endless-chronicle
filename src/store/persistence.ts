import type { NarrativeSettings, WorldState } from '../engine/types';

const DB_NAME = 'endless_chronicle_db';
const DB_VERSION = 1;
const STORE_NAME = 'saves';
const SAVE_KEY = 'current_world';
const SETTINGS_KEY = 'endless_chronicle_settings';

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveWorldToDb(world: WorldState): Promise<void> {
  const db = await openDb();
  if (!db) {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(world));
    } catch {
      // Ignore storage quota issues in non-browser environments
    }
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(world, SAVE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadWorldFromDb(): Promise<WorldState | null> {
  const db = await openDb();
  if (!db) {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      return raw ? (JSON.parse(raw) as WorldState) : null;
    } catch {
      return null;
    }
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(SAVE_KEY);
      req.onsuccess = () => resolve((req.result as WorldState) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function clearSavedWorld(): Promise<void> {
  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(SAVE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // ignore
  }
}

export function loadSettings(): NarrativeSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        mode: parsed.mode === 'ai' ? 'ai' : 'offline',
        apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
        soundEnabled: parsed.soundEnabled !== false,
      };
    }
  } catch {
    // ignore
  }
  return { mode: 'offline', apiKey: '', soundEnabled: true };
}

export function saveSettings(settings: NarrativeSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export function parseImportedWorldJson(raw: string): WorldState | null {
  try {
    const parsed = JSON.parse(raw) as Partial<WorldState>;
    if (!parsed || typeof parsed.seed !== 'string' || !parsed.mythos || !parsed.hero || !Array.isArray(parsed.chronicle)) {
      return null;
    }
    return parsed as WorldState;
  } catch {
    return null;
  }
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
