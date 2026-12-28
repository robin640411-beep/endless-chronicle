import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { findLocalZonePath } from '../../engine/zoneGen';
import { useGameStore } from '../../store/gameStore';

// Mock Canvas 2D context cleanly in jsdom
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    save: vi.fn(),
    restore: vi.fn(),
    scale: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    arc: vi.fn(),
    setLineDash: vi.fn(),
    fillText: vi.fn(),
    drawImage: vi.fn(),
    imageSmoothingEnabled: false,
    measureText: () => ({ width: 40 }),
  } as unknown as CanvasRenderingContext2D);

  useGameStore.setState({
    world: null,
    hydrated: true,
    showSettings: false,
    showLegendsOverlay: false,
    lastToast: null,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

function clickButtonByText(container: HTMLElement, needle: string): void {
  const buttons = Array.from(container.querySelectorAll('button'));
  const target = buttons.find((b) => b.textContent?.includes(needle) && !b.disabled);
  if (!target) {
    throw new Error(`Button containing "${needle}" not found or disabled`);
  }
  act(() => {
    target.click();
  });
}

describe('End-to-End UI Flow (Genesis -> NPC -> Tavern -> Legends -> Succession)', () => {
  it('completes the full dark-fantasy RPG UI loop with zero runtime errors', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root: Root = createRoot(container);

    act(() => {
      root.render(<App />);
    });

    // 1. Genesis Screen: verify 8 exotic races & pick Kenku + Arcanist + Axe
    expect(container.textContent).toContain('無盡編年史');
    expect(container.textContent).toContain('腐羽鴉人');
    expect(container.textContent).toContain('不眠鑄骸');
    expect(container.textContent).toContain('古沼蜥蜴人');
    expect(container.textContent).toContain('暗穴地精');

    clickButtonByText(container, '腐羽鴉人');
    clickButtonByText(container, '秘法學者');
    clickButtonByText(container, '重斧・戰錘');
    clickButtonByText(container, '演算創世神話與 200 年遠古歷史');

    // 2. Genesis Pre-History completion scroll
    expect(container.textContent).toContain('創世神話與原初四神');
    expect(container.textContent).toContain('200 年遠古大事記');
    clickButtonByText(container, '展開第 1 世代冒險');

    // 3. Main 3-Column Game Screen
    const world = useGameStore.getState().world!;
    expect(world).not.toBeNull();
    expect(world.hero.race).toBe('kenku');
    expect(world.hero.classId).toBe('arcanist');
    expect(world.hero.weapon.weaponFamily).toBe('axe');
    expect(container.textContent).toContain('個人命願');
    expect(container.textContent).toContain('住民交談');
    expect(container.textContent).toContain('古地圖');
    expect(container.textContent).toContain('英雄行囊');
    expect(container.textContent).toContain('[M] 大世界地圖');
    expect(container.querySelector('button[aria-label="向上移動"]')).not.toBeNull();
    expect(world.viewMode).toBe('local');
    expect(world.localZone).not.toBeNull();

    // 3b. Test 4-way Caves-of-Qud D-Pad walking inside the castle & switching to Overworld and back
    const startY = world.localZone!.playerY;
    const upBtn = container.querySelector('button[aria-label="向上移動"]') as HTMLButtonElement;
    act(() => {
      upBtn.click();
    });
    expect(useGameStore.getState().world!.localZone!.playerY).toBeLessThanOrEqual(startY);

    clickButtonByText(container, '[M] 大世界地圖');
    expect(useGameStore.getState().world!.viewMode).toBe('overworld');
    clickButtonByText(container, '[Enter] 踏入此區內部');
    expect(useGameStore.getState().world!.viewMode).toBe('local');

    // 3c. Verify Contextual Nearby Interact Bar appears when standing adjacent to Forge & opens Services tab!
    act(() => {
      useGameStore.setState((s) => {
        if (!s.world?.localZone) return s;
        const forge = s.world.localZone.props.find((p) => p.kind === 'forge');
        if (!forge) return s;
        const plan = findLocalZonePath(s.world.localZone, forge.x, forge.y);
        const adj = plan?.steps[plan.steps.length - 1] ?? { x: forge.x + 1, y: forge.y };
        return {
          world: {
            ...s.world,
            localZone: {
              ...s.world.localZone,
              playerX: adj.x,
              playerY: adj.y,
            },
          },
        };
      });
    });
    expect(container.textContent).toContain('【鍛造】');
    clickButtonByText(container, '【鍛造】');
    expect(useGameStore.getState().requestedTownTab).toBe('services');

    // 4. Switch back to 住民交談, talk to first resident NPC & ask unknown epistemic fact!
    clickButtonByText(container, '住民交談');
    clickButtonByText(container, '交談 →');
    clickButtonByText(container, '打聽你不知道的秘密情報');
    expect(Object.keys(useGameStore.getState().world!.playerKnowledge).length).toBeGreaterThanOrEqual(1);
    clickButtonByText(container, '返回聚落');

    // 5. Tavern Recruit named companion & accept bounty
    clickButtonByText(container, '懸賞酒館');
    useGameStore.setState((s) => ({
      world: s.world ? { ...s.world, hero: { ...s.world.hero, gold: 150 } } : null,
    }));
    clickButtonByText(container, '在酒館招募具名冒險隨從');
    expect(useGameStore.getState().world!.hero.companions.length).toBe(1);
    clickButtonByText(container, '揭榜接單');

    // 6. Open 6-Tab Legends & Bestiary Modal
    clickButtonByText(container, '編年史＆圖鑑');
    expect(container.textContent).toContain('神話與巨獸');
    clickButtonByText(container, '歷史年表');
    clickButtonByText(container, '勢力與戰爭');
    clickButtonByText(container, '聖物流轉譜');
    clickButtonByText(container, '歷代英雄');
    clickButtonByText(container, '怪物圖鑑');
    expect(container.textContent).toContain('Tier 4');

    // Close overlay cleanly
    act(() => {
      useGameStore.getState().setShowLegendsOverlay(false);
    });

    // 7. Retire Hero -> Succession Modal -> Surviving Companion Heir -> End into Full-Screen Legends Mode!
    clickButtonByText(container, '鑄碑引退');
    expect(container.textContent).toContain('倖存隨從接班');
    expect(container.textContent).toContain('歲月長河推進');
    clickButtonByText(container, '就此封筆結束本局');
    expect(useGameStore.getState().world!.worldMode).toBe('legends');
    expect(container.textContent).toContain('傳說模式（Legends Mode）');
    expect(container.textContent).toContain('匯出 Markdown 典藏書');

    act(() => {
      root.unmount();
    });
    container.remove();
  });
});
