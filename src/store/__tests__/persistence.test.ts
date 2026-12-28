import { beforeEach, describe, expect, it } from 'vitest';
import { createNewWorld } from '../../engine/worldGen';
import { clearSavedWorld, loadVersionedWorld, saveWorldToDb } from '../persistence';

describe('Versioned Save Reset on App Updates', () => {
  const memStore = new Map<string, string>();

  beforeEach(async () => {
    memStore.clear();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => memStore.get(k) ?? null,
        setItem: (k: string, v: string) => {
          memStore.set(k, v);
        },
        removeItem: (k: string) => {
          memStore.delete(k);
        },
        clear: () => memStore.clear(),
      },
    });
    await clearSavedWorld();
  });

  it('preserves saves within the same build ID and wipes old saves automatically when a new build deploys', async () => {
    const world = createNewWorld({
      seed: 'BUILD-RESET-TEST',
      race: 'human',
      classId: 'vanguard',
      weaponFamily: 'sword',
    });

    // Save under build v1
    await saveWorldToDb(world, 'build-v1');

    // Reloading under same build v1 restores the saved world cleanly
    const same = await loadVersionedWorld('build-v1');
    expect(same.resetByUpdate).toBe(false);
    expect(same.world?.seed).toBe('BUILD-RESET-TEST');

    // Reloading after deploying build v2 wipes old save and forces fresh Genesis!
    const updated = await loadVersionedWorld('build-v2');
    expect(updated.resetByUpdate).toBe(true);
    expect(updated.previousBuildId).toBe('build-v1');
    expect(updated.world).toBeNull();

    // Subsequent reload on build v2 stays clean (no stale save, no repeated reset banner)
    const afterClean = await loadVersionedWorld('build-v2');
    expect(afterClean.resetByUpdate).toBe(false);
    expect(afterClean.world).toBeNull();
  });
});
