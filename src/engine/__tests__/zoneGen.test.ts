import { describe, expect, it } from 'vitest';
import {
  SITE_SPRITES,
  ZONE_PROP_SPRITES,
  ZONE_ROOF_SPRITES_16X32,
  ZONE_TILE_SPRITES_16X32,
} from '../../art/pixelSprites';
import { spawnBiomeEnemy } from '../bestiary';
import { executeCombatTurn, startCombat } from '../combat';
import { WEAPON_SKILLS } from '../items';
import { createRng } from '../rng';
import { advanceWorldTime } from '../simulation';
import { createNewWorld, getHexTile } from '../worldGen';
import {
  findLocalZonePath,
  generateLocalZone,
  getAdjacentInteractables,
  getZoneDirectory,
  isPlayerInsideBuilding,
  planAutoExploreStep,
  stepLocalZoneTurn,
  tileIndex,
  ZONE_H,
  ZONE_W,
} from '../zoneGen';

describe('Caves of Qud 4-Way Walkable Zones, Wandering NPCs, War Ruins & Bump-to-Combat', () => {
  it('spawns a new world directly inside the walkable Capital Citadel with buildings, props, stairs and wandering NPCs', () => {
    const world = createNewWorld({
      seed: 'qud-citadel-seed',
      heroName: '阿爾文',
      race: 'human',
      classId: 'vanguard',
      weaponFamily: 'sword',
    });

    expect(world.viewMode).toBe('local');
    expect(world.localZone).not.toBeNull();

    const zone = world.localZone!;
    expect(zone.width).toBe(56);
    expect(zone.height).toBe(40);
    expect(zone.width).toBe(ZONE_W);
    expect(zone.height).toBe(ZONE_H);
    expect(zone.depth).toBe(0);
    expect(zone.buildings.length).toBeGreaterThanOrEqual(6);
    for (const b of zone.buildings) {
      expect(['roof_stone', 'roof_wood', 'roof_chrome', 'roof_ruined']).toContain(b.roof);
    }
    expect(zone.tiles.includes('wall_stone')).toBe(true);
    expect(zone.tiles.includes('door_closed')).toBe(true);
    expect(zone.tiles.includes('stairs_down')).toBe(true);

    // Stepping inside a building lifts its pitched roof via isPlayerInsideBuilding
    const firstBld = zone.buildings[0];
    const savedX = zone.playerX;
    const savedY = zone.playerY;
    zone.playerX = firstBld.x + 1;
    zone.playerY = firstBld.y + 1;
    expect(isPlayerInsideBuilding(zone, firstBld)).toBe(true);
    zone.playerX = savedX;
    zone.playerY = savedY;
    expect(getZoneDirectory(zone).length).toBeGreaterThanOrEqual(5);

    const propKinds = new Set(zone.props.map((p) => p.kind));
    expect(propKinds.has('forge')).toBe(true);
    expect(propKinds.has('market_stall')).toBe(true);
    expect(propKinds.has('bounty_board')).toBe(true);
    expect(propKinds.has('inn_bed')).toBe(true);

    const npcs = zone.actors.filter((a) => a.kind === 'npc' && a.alive);
    expect(npcs.length).toBeGreaterThanOrEqual(2);
  });

  it('supports 4-way walking, door opening, companion following, and wandering NPC movement over turns', () => {
    const world = createNewWorld({
      seed: 'qud-walk-seed',
      heroName: '凱爾',
      race: 'dwarf',
      classId: 'sellsword',
      weaponFamily: 'axe',
    });

    const zone = world.localZone!;
    zone.actors.push({
      id: 'actor_comp_test',
      kind: 'companion',
      name: '鐵拳布蘭',
      x: zone.playerX,
      y: zone.playerY + 1,
      race: 'dwarf',
      companionId: 'comp_test',
      homeX: zone.playerX,
      homeY: zone.playerY + 1,
      wanderRadius: 0,
      alive: true,
    });

    const npcInitial = new Map(
      zone.actors.filter((a) => a.kind === 'npc').map((a) => [a.id, `${a.x},${a.y}`]),
    );

    const px = zone.playerX;
    const py = zone.playerY;
    zone.tiles[tileIndex(px, py - 1)] = 'door_closed';
    zone.tiles[tileIndex(px, py - 2)] = 'floor_stone';
    zone.tiles[tileIndex(px, py - 3)] = 'floor_stone';

    // Bump door -> opens without advancing position
    const doorRes = stepLocalZoneTurn(world, 0, -1);
    expect(doorRes.openedDoor).toBe(true);
    expect(zone.tiles[tileIndex(px, py - 1)]).toBe('door_open');
    expect(zone.playerY).toBe(py);

    // Step north through opened door -> player advances & companion trails behind
    const stepRes = stepLocalZoneTurn(world, 0, -1);
    expect(stepRes.moved).toBe(true);
    expect(zone.playerY).toBe(py - 1);
    const comp = zone.actors.find((a) => a.id === 'actor_comp_test')!;
    expect(comp.x).toBe(px);
    expect(comp.y).toBe(py);

    // Step back & forth 10 turns so wandering NPCs stroll inside the castle
    for (let i = 0; i < 10; i++) {
      stepLocalZoneTurn(world, 0, i % 2 === 0 ? -1 : 1);
    }
    const movedNpcCount = zone.actors.filter(
      (a) => a.kind === 'npc' && npcInitial.get(a.id) !== `${a.x},${a.y}`,
    ).length;
    expect(movedNpcCount).toBeGreaterThanOrEqual(1);
  });

  it('generates multi-floor BSP dungeons with torchlight FOV, stairs, treasure and patrolling guardians', () => {
    const world = createNewWorld({
      seed: 'qud-dungeon-seed',
      heroName: '夜行者',
      race: 'kenku',
      classId: 'delver',
      weaponFamily: 'dagger',
    });

    const dungeon = generateLocalZone(world, world.hero.hex, 1);
    expect(dungeon.width).toBe(48);
    expect(dungeon.height).toBe(36);
    expect(dungeon.depth).toBe(1);
    expect(dungeon.isIndoor).toBe(true);
    expect(dungeon.tiles.includes('stairs_up')).toBe(true);
    expect(dungeon.tiles.includes('stairs_down')).toBe(true);
    expect(dungeon.actors.some((a) => a.kind === 'enemy')).toBe(true);

    const exploredCount = dungeon.explored.filter(Boolean).length;
    expect(exploredCount).toBeGreaterThan(10);
    expect(exploredCount).toBeLessThan(dungeon.width * dungeon.height);
  });

  it('auto-explores fog and props cleanly while braking safely when hostile enemies appear within 6 tiles', () => {
    const world = createNewWorld({
      seed: 'qud-autoexplore-seed',
      heroName: '探路者',
      race: 'human',
      classId: 'ranger',
      weaponFamily: 'bow',
    });

    const dungeon = generateLocalZone(world, world.hero.hex, 1);
    // Clear nearby enemies to verify auto-explore finds unexplored fog or props
    for (const a of dungeon.actors) {
      if (a.kind === 'enemy') a.alive = false;
    }
    const safePlan = planAutoExploreStep(dungeon);
    expect(['path', 'done']).toContain(safePlan.status);
    if (safePlan.status === 'path') {
      expect(safePlan.plan.steps.length).toBeGreaterThanOrEqual(1);
    }

    // Place a live enemy 3 tiles away on an explored tile -> auto-explore MUST trigger enemy_spotted safety brake!
    const ex = Math.min(dungeon.width - 2, dungeon.playerX + 2);
    const ey = dungeon.playerY;
    dungeon.explored[tileIndex(ex, ey, dungeon.width)] = true;
    dungeon.actors.push({
      id: 'enemy_brake_test',
      kind: 'enemy',
      name: '裂隙潛獵者',
      x: ex,
      y: ey,
      enemyCategory: 'dungeon',
      enemyTier: 2,
      homeX: ex,
      homeY: ey,
      wanderRadius: 2,
      alive: true,
    });
    const brakePlan = planAutoExploreStep(dungeon);
    expect(brakePlan.status).toBe('enemy_spotted');
    if (brakePlan.status === 'enemy_spotted') {
      expect(brakePlan.actor.id).toBe('enemy_brake_test');
    }
  });

  it('generates rich 44x32 explorable zones for all 6 new Overworld wonders', () => {
    const world = createNewWorld({
      seed: 'qud-wonders-seed',
      heroName: '奇觀行者',
      race: 'elf',
      classId: 'delver',
      weaponFamily: 'dagger',
    });

    const wonders = [
      'ruined_waystation',
      'bandit_camp',
      'oasis_spring',
      'monolith_ring',
      'caravan_wreck',
      'beast_den',
    ] as const;

    for (let i = 0; i < wonders.length; i++) {
      const hex = { q: 10 + i, r: 10 };
      const type = wonders[i];
      world.mutations[`${hex.q},${hex.r}`] = {
        hexKey: `${hex.q},${hex.r}`,
        chronicleIds: [],
        siteOverride: {
          id: `wonder_${type}`,
          name: `測試奇觀_${i}`,
          type,
          hex,
          regionKey: '0,0',
          frontierTier: 2,
          loreSummary: '測試奇觀說明',
        },
      };
      const wz = generateLocalZone(world, hex, 0);
      expect(wz.width).toBe(44);
      expect(wz.height).toBe(32);
      expect(wz.siteType).toBe(type);
      expect(wz.props.length + wz.actors.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('transitions into separate Tactical Combat Screen on enemy bump and leaves bones on victory', () => {
    const world = createNewWorld({
      seed: 'qud-combat-seed',
      heroName: '索爾',
      race: 'ashborn',
      classId: 'vanguard',
      weaponFamily: 'sword',
    });

    const zone = world.localZone!;
    const ex = zone.playerX + 1;
    const ey = zone.playerY;
    zone.tiles[tileIndex(ex, ey)] = 'floor_stone';
    const enemyActorId = 'actor_test_raider';
    zone.actors.push({
      id: enemyActorId,
      kind: 'enemy',
      name: '入侵劫掠者',
      x: ex,
      y: ey,
      enemyCategory: 'faction',
      enemyTier: 1,
      homeX: ex,
      homeY: ey,
      wanderRadius: 2,
      alive: true,
    });

    // Bumping the enemy returns bumpedEnemy instead of fighting inline on the map
    const stepRes = stepLocalZoneTurn(world, 1, 0);
    expect(stepRes.moved).toBe(false);
    expect(stepRes.bumpedEnemy?.id).toBe(enemyActorId);

    // Launch Tactical Combat Screen linked to zoneActorId
    const rng = createRng('combat-unit-test');
    const { enemy, description } = spawnBiomeEnemy(world, 'verdant_wilds', 1, rng);
    enemy.hp = 1; // Guarantee 1-hit victory
    startCombat(world, enemy, description, 'wilderness', { zoneActorId: enemyActorId });
    expect(world.activeCombat).not.toBeNull();
    expect(world.activeCombat?.zoneActorId).toBe(enemyActorId);

    // Execute 1 strike -> victory clears zone actor and turns tile into bones!
    const basicSkill = WEAPON_SKILLS.sword[0];
    const outcome = executeCombatTurn(world, { type: 'weapon_skill', skillId: basicSkill.id });
    expect(outcome.ended).toBe(true);
    expect(outcome.result).toBe('victory');
    expect(world.activeCombat).toBeNull();
    expect(world.clearedZoneActorIds[enemyActorId]).toBe(true);
    expect(zone.actors.some((a) => a.id === enemyActorId)).toBe(false);
    expect(zone.tiles[tileIndex(ex, ey)]).toBe('bones');
  });

  it('leaves visible war ruins, craters, rubble, bones and scavengable war caches after wars', () => {
    const world = createNewWorld({
      seed: 'qud-war-ruins-seed',
      heroName: '維克多',
      race: 'human',
      classId: 'vanguard',
      weaponFamily: 'sword',
    });

    const capitalTile = getHexTile(world, world.hero.hex.q, world.hero.hex.r);
    const capSite = capitalTile.site!;
    world.siteStates[capSite.id] = {
      ...world.siteStates[capSite.id],
      siteId: capSite.id,
      visitCount: 1,
      warScarred: '測試戰役圍城戰痕',
    };

    const scarredCitadel = generateLocalZone(world, world.hero.hex, 0);
    expect(scarredCitadel.hasWarScars).toBe(true);
    const scarTiles = scarredCitadel.tiles.filter((t) =>
      ['wall_ruined', 'crater', 'rubble', 'bones', 'war_banner', 'floor_ash'].includes(t),
    );
    expect(scarTiles.length).toBeGreaterThanOrEqual(5);
    expect(scarredCitadel.props.some((p) => p.kind === 'war_cache')).toBe(true);

    // Verify simulation war conclusion stamps warScarred onto settlements & battlefield ruins outside the gates
    const alive = world.factions.filter((f) => !f.isExtinct);
    expect(alive.length).toBeGreaterThanOrEqual(2);
    const frontHex = { q: world.hero.hex.q + 1, r: world.hero.hex.r };
    world.wars.push({
      id: 'war_test_ruins',
      name: '鹽漠圍城戰',
      attackerId: alive[0].id,
      defenderId: alive[1].id,
      startedYear: world.year,
      targetHex: { ...world.hero.hex },
      targetSiteName: capSite.name,
      frontHex,
      warScore: 95,
      casualties: 400,
      status: 'active',
    });
    advanceWorldTime(world, 60, false);

    const concluded = world.wars.find((w) => w.id === 'war_test_ruins');
    expect(concluded?.status).toBe('concluded');
    const frontKey = `${frontHex.q},${frontHex.r}`;
    expect(world.mutations[frontKey]?.warScarred).toBe(true);

    const battlefieldZone = generateLocalZone(world, frontHex, 0);
    expect(battlefieldZone.hasWarScars).toBe(true);
    expect(battlefieldZone.props.some((p) => p.kind === 'war_cache')).toBe(true);
  });

  it('detects seamless outdoor edge crossing when walking off a surface zone boundary', () => {
    const world = createNewWorld({
      seed: 'qud-edge-seed',
      heroName: '行者',
      race: 'elf',
      classId: 'ranger',
      weaponFamily: 'bow',
    });

    const zone = world.localZone!;
    zone.playerX = ZONE_W - 1;
    zone.playerY = 9;
    const edgeRes = stepLocalZoneTurn(world, 1, 0);
    expect(edgeRes.moved).toBe(false);
    expect(edgeRes.crossedEdge).toBe('e');
  });

  it('4-way BFS pathfinds around walls and through closed doors right next to tapped Forge/NPC/Enemy and exposes Nearby Interactables', () => {
    const world = createNewWorld({
      seed: 'qud-bfs-path-seed',
      heroName: '米拉',
      race: 'human',
      classId: 'vanguard',
      weaponFamily: 'sword',
    });

    const zone = world.localZone!;
    const forge = zone.props.find((p) => p.kind === 'forge')!;
    expect(forge).toBeDefined();

    // Plot path from citadel courtyard spawn all the way inside the Smithy right next to the Forge (passing through closed door!)
    const plan = findLocalZonePath(zone, forge.x, forge.y);
    expect(plan).not.toBeNull();
    expect(plan!.targetKind).toBe('prop');
    expect(plan!.steps.length).toBeGreaterThan(2);

    // Every step in the path must be strictly 4-way orthogonal (Manhattan step === 1)
    let cx = zone.playerX;
    let cy = zone.playerY;
    for (const s of plan!.steps) {
      expect(Math.abs(s.x - cx) + Math.abs(s.y - cy)).toBe(1);
      cx = s.x;
      cy = s.y;
    }

    // Final tile of path must land RIGHT NEXT TO the Forge (Manhattan distance === 1)
    const last = plan!.steps[plan!.steps.length - 1];
    expect(Math.abs(last.x - forge.x) + Math.abs(last.y - forge.y)).toBe(1);

    // Move hero to that final adjacent spot -> getAdjacentInteractables detects the Forge!
    zone.playerX = last.x;
    zone.playerY = last.y;
    const nearby = getAdjacentInteractables(zone);
    expect(nearby.some((n) => n.id === forge.id && n.actionText === '鍛造')).toBe(true);

    // Re-tapping the now-adjacent Forge reports alreadyAdjacent === true for instant 1-tap interaction!
    const adjPlan = findLocalZonePath(zone, forge.x, forge.y);
    expect(adjPlan?.alreadyAdjacent).toBe(true);

    // Every Citadel facility (Inn Bed, Market Stall, Bounty Board) must also be reachable via 4-way BFS!
    const fresh = generateLocalZone(world, world.hero.hex, 0);
    for (const kind of ['forge', 'inn_bed', 'market_stall', 'bounty_board'] as const) {
      const prop = fresh.props.find((p) => p.kind === kind)!;
      expect(prop).toBeDefined();
      const pPlan = findLocalZonePath(fresh, prop.x, prop.y);
      expect(pPlan, `Citadel facility ${kind} must be reachable`).not.toBeNull();
    }
  });

  it('generates genuinely distinct procedural castle layouts across 10 different seeds with 100% facility & stairs reachability', () => {
    const layoutFingerprints = new Set<string>();
    const forgePositions = new Set<string>();
    const stylesSeen = new Set<string>();

    for (let i = 0; i < 10; i++) {
      const w = createNewWorld({
        seed: `PROC-ARCH-SEED-${i * 77 + 13}`,
        heroName: '探險者',
        race: 'human',
        classId: 'vanguard',
        weaponFamily: 'sword',
      });
      const z = w.localZone!;
      layoutFingerprints.add(z.tiles.join(','));
      const styleMatch = z.subtitle.match(/【([^】]+)】/);
      if (styleMatch) stylesSeen.add(styleMatch[1]);

      for (const kind of ['forge', 'inn_bed', 'market_stall', 'bounty_board'] as const) {
        const prop = z.props.find((p) => p.kind === kind)!;
        expect(prop).toBeDefined();
        if (kind === 'forge') forgePositions.add(`${prop.x},${prop.y}`);
        const plan = findLocalZonePath(z, prop.x, prop.y);
        expect(plan, `Seed ${i}: ${kind} must be reachable via 4-way BFS`).not.toBeNull();
      }

      const stairsIdx = z.tiles.indexOf('stairs_down');
      expect(stairsIdx).toBeGreaterThanOrEqual(0);
      const sx = stairsIdx % z.width;
      const sy = Math.floor(stairsIdx / z.width);
      expect(findLocalZonePath(z, sx, sy), `Seed ${i}: stairs_down must be reachable`).not.toBeNull();
    }

    // All 10 seeds must generate unique floorplans, varied Forge locations, and multiple fortress archetypes!
    expect(layoutFingerprints.size).toBe(10);
    expect(forgePositions.size).toBeGreaterThanOrEqual(6);
    expect(stylesSeen.size).toBeGreaterThanOrEqual(2);
  });

  it('validates every 16x32 tall tile sprite, roof cap sprite, and 16x16 site/prop sprite matrix & palette', () => {
    for (const [key, sp] of Object.entries(ZONE_TILE_SPRITES_16X32)) {
      expect(sp.grid.length, `ZONE_TILE_SPRITES_16X32[${key}] height must be 32`).toBe(32);
      sp.grid.forEach((row, r) => {
        expect(row.length, `ZONE_TILE_SPRITES_16X32[${key}] row ${r} width must be 16`).toBe(16);
        for (const ch of row) {
          if (ch !== '.') {
            expect(['1', '2', '3', '4'], `Invalid pixel key "${ch}" in ${key} row ${r}`).toContain(ch);
          }
        }
      });
    }

    for (const [key, sp] of Object.entries(ZONE_ROOF_SPRITES_16X32)) {
      expect(sp.grid.length, `ZONE_ROOF_SPRITES_16X32[${key}] height must be 32`).toBe(32);
      sp.grid.forEach((row, r) => {
        expect(row.length, `ZONE_ROOF_SPRITES_16X32[${key}] row ${r} width must be 16`).toBe(16);
        for (const ch of row) {
          if (ch !== '.') {
            expect(['1', '2', '3', '4'], `Invalid pixel key "${ch}" in ${key} row ${r}`).toContain(ch);
          }
        }
      });
    }

    for (const [key, sp] of Object.entries(SITE_SPRITES)) {
      expect(sp.grid.length, `SITE_SPRITES[${key}] height must be 16`).toBe(16);
      sp.grid.forEach((row, r) => {
        expect(row.length, `SITE_SPRITES[${key}] row ${r} width must be 16`).toBe(16);
      });
    }

    for (const [key, sp] of Object.entries(ZONE_PROP_SPRITES)) {
      expect(sp.grid.length, `ZONE_PROP_SPRITES[${key}] height must be 16`).toBe(16);
      sp.grid.forEach((row, r) => {
        expect(row.length, `ZONE_PROP_SPRITES[${key}] row ${r} width must be 16`).toBe(16);
      });
    }
  });
});
