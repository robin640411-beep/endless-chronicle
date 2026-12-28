import type { NarrativeSettings, WorldState } from '../engine/types';

const DB_NAME = 'endless_chronicle_db';
const DB_VERSION = 1;
const STORE_NAME = 'saves';
const SAVE_KEY = 'current_world';
const SETTINGS_KEY = 'endless_chronicle_settings';
const BUILD_ID_KEY = 'endless_chronicle_build_id';

export const APP_BUILD_ID: string =
  typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev';

type VersionedWorldRecord = WorldState & { _savedBuildId?: string };

function readStoredBuildId(): string | null {
  try {
    return localStorage.getItem(BUILD_ID_KEY);
  } catch {
    return null;
  }
}

function writeStoredBuildId(buildId: string): void {
  try {
    localStorage.setItem(BUILD_ID_KEY, buildId);
  } catch {
    // ignore
  }
}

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

export async function saveWorldToDb(world: WorldState, buildId = APP_BUILD_ID): Promise<void> {
  const record: VersionedWorldRecord = { ...world, _savedBuildId: buildId };
  writeStoredBuildId(buildId);
  const db = await openDb();
  if (!db) {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(record));
    } catch {
      // Ignore storage quota issues in non-browser environments
    }
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record, SAVE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadWorldFromDb(): Promise<VersionedWorldRecord | null> {
  const db = await openDb();
  if (!db) {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      return raw ? (JSON.parse(raw) as VersionedWorldRecord) : null;
    } catch {
      return null;
    }
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(SAVE_KEY);
      req.onsuccess = () => resolve((req.result as VersionedWorldRecord) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/**
 * Loads the persisted world ONLY if it matches the current deployed APP_BUILD_ID.
 * Whenever a new build is deployed, old saves are automatically wiped so the player
 * starts cleanly on the Genesis screen with all new map/engine changes active.
 */
export async function loadVersionedWorld(
  currentBuildId = APP_BUILD_ID,
): Promise<{ world: WorldState | null; resetByUpdate: boolean; previousBuildId?: string }> {
  const saved = await loadWorldFromDb();
  const storedBuildId = readStoredBuildId();

  if (!saved) {
    const resetWithoutSave = Boolean(storedBuildId && storedBuildId !== currentBuildId);
    writeStoredBuildId(currentBuildId);
    return {
      world: null,
      resetByUpdate: resetWithoutSave,
      previousBuildId: storedBuildId ?? undefined,
    };
  }

  const savedBuildId = saved._savedBuildId ?? storedBuildId;
  if (savedBuildId !== currentBuildId) {
    await clearSavedWorld();
    writeStoredBuildId(currentBuildId);
    return {
      world: null,
      resetByUpdate: true,
      previousBuildId: savedBuildId ?? 'legacy',
    };
  }

  writeStoredBuildId(currentBuildId);
  return { world: saved, resetByUpdate: false };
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
