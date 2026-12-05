import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  classifyHardware,
  estimateVramUsageMb,
  OPTIMIZATION_PRESETS,
  resolveRenderBudgets,
} from './hardwareProfile';
import { cycleRtsTouchMode, resolveSingleTouchTapAction } from '../game/rtsTouchUtils';
import { buildStrategicBattleContext } from '../game/strategicBridge';
import { detectInstallPlatform } from '../pwa/usePWAInstall';
import { GrandStrategyEngine } from '../sim/gameEngine';
import { DivisionType, RawCountryJsonEntry } from '../sim/types';
import type { CountryPolygonMap } from '../sim/worldMapGrid';

function loadCountriesJson(): RawCountryJsonEntry[] {
  const filePath = path.resolve(process.cwd(), 'public/assets/aistudio/countries_4fd76059.json');
  const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  return parsed.countries as RawCountryJsonEntry[];
}

test('Hardware profiler routes Samsung Galaxy A06 (Mali-G52), Intel HD 4000, WebGL1, and SwiftShader to Potato Ultra-Low', () => {
  const a06 = classifyHardware({
    rendererString: 'Mali-G52 MC2',
    maxTextureSize: 4096,
    hasWebGL2: true,
    deviceMemoryGb: 4,
    hardwareConcurrency: 8,
    devicePixelRatio: 2,
    viewportWidth: 390,
    viewportHeight: 844,
    isTouchDevice: true,
  });
  assert.equal(a06.recommendedPreset, 'potato');
  assert.equal(a06.recommendAndroidMode, true);
  assert.equal(a06.tier, 'potato');

  const intelHd = classifyHardware({
    rendererString: 'ANGLE (Intel, Intel(R) HD Graphics 4000 Direct3D11 vs_5_0 ps_5_0)',
    maxTextureSize: 4096,
    hasWebGL2: true,
    deviceMemoryGb: 4,
    hardwareConcurrency: 4,
    devicePixelRatio: 1,
    viewportWidth: 1366,
    viewportHeight: 768,
    isTouchDevice: false,
  });
  assert.equal(intelHd.recommendedPreset, 'potato');
  assert.equal(intelHd.recommendAndroidMode, false);
  assert.equal(intelHd.isLegacyGpu, true);

  const webgl1Old = classifyHardware({
    rendererString: 'Legacy GPU',
    maxTextureSize: 1024,
    hasWebGL2: false,
    deviceMemoryGb: 8,
    hardwareConcurrency: 4,
    devicePixelRatio: 1,
    viewportWidth: 1280,
    viewportHeight: 720,
    isTouchDevice: false,
  });
  assert.equal(webgl1Old.recommendedPreset, 'potato');
  assert.equal(webgl1Old.isLegacyGpu, true);

  const swiftShader = classifyHardware({
    rendererString: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)',
    maxTextureSize: 8192,
    hasWebGL2: true,
    deviceMemoryGb: 8,
    hardwareConcurrency: 4,
    devicePixelRatio: 1,
    viewportWidth: 1440,
    viewportHeight: 900,
    isTouchDevice: false,
  });
  assert.equal(swiftShader.recommendedPreset, 'potato');
  assert.equal(swiftShader.isSoftwareGl, true);

  const rtx = classifyHardware({
    rendererString: 'NVIDIA GeForce RTX 4070',
    maxTextureSize: 16384,
    hasWebGL2: true,
    deviceMemoryGb: 16,
    hardwareConcurrency: 12,
    devicePixelRatio: 1,
    viewportWidth: 1920,
    viewportHeight: 1080,
    isTouchDevice: false,
  });
  assert.equal(rtx.recommendedPreset, 'ultra');
  assert.equal(rtx.recommendAndroidMode, false);
});

test('Potato preset achieves minimal VRAM footprint and disables heavy GPU features cleanly', () => {
  const potatoVram = estimateVramUsageMb(OPTIMIZATION_PRESETS.potato);
  const superMaxVram = estimateVramUsageMb(OPTIMIZATION_PRESETS.super_max);

  assert.ok(
    potatoVram.totalEstimatedMb <= 15,
    `Expected Potato VRAM <= 15 MB, got ${potatoVram.totalEstimatedMb} MB`
  );
  assert.ok(
    superMaxVram.totalEstimatedMb > potatoVram.totalEstimatedMb * 5,
    `Expected Super Max (${superMaxVram.totalEstimatedMb} MB) >> Potato (${potatoVram.totalEstimatedMb} MB)`
  );

  const potatoBudgets = resolveRenderBudgets(OPTIMIZATION_PRESETS.potato, 1024, false, 2);
  assert.equal(potatoBudgets.shaderQuality, 'fast_lambert');
  assert.equal(potatoBudgets.rtsModelLod, 'ultra_low');
  assert.equal(potatoBudgets.simScaling, 'turbo');
  assert.equal(potatoBudgets.rtsShadowsEnabled, false);
  assert.equal(potatoBudgets.rtsBloomEnabled, false);
  assert.equal(potatoBudgets.rtsPmremEnabled, false);
  assert.equal(potatoBudgets.gsPmremEnabled, false);
  assert.equal(potatoBudgets.gsBumpEnabled, false);
  assert.ok(potatoBudgets.gsTerrainW <= 1024);
  assert.ok(potatoBudgets.rtsGroundW <= 512);
  assert.equal(potatoBudgets.rtsMaxGrass, 0);
  assert.equal(potatoBudgets.rtsMaxCloudPuffs, 0);

  // Legacy GPU maxTextureSize=512 clamping check
  const clamped = resolveRenderBudgets(OPTIMIZATION_PRESETS.ultra, 512, false, 1);
  assert.ok(clamped.gsTerrainW <= 512);
  assert.ok(clamped.gsOverlayW <= 512);
  assert.ok(clamped.rtsGroundW <= 512);
});

test('GrandStrategyEngine handles turbo AI scaling and massive unit counts cleanly', () => {
  const rawCountries = loadCountriesJson();
  const engine = new GrandStrategyEngine(rawCountries, {
    gridW: 1280,
    gridH: 480,
    fogOfWarEnabled: false,
  });
  engine.selectPlayerCountry(77);
  engine.setSimScalingMode('turbo');

  // Spawn a heavy global crowd of divisions across major nations
  const spawnCountries = [77, 35, 0, 12, 24].filter((id) => {
    const c = engine.grid.getCountry(id);
    return Boolean(c && c.pixelCount > 10);
  });

  for (const cid of spawnCountries) {
    const c = engine.grid.getCountry(cid)!;
    for (let i = 0; i < 80; i++) {
      engine.spawnTroopUnit(cid, DivisionType.Infantry, {
        x: c.capitalWorld.x + (i % 8) * 0.15,
        y: 0,
        z: c.capitalWorld.z + Math.floor(i / 8) * 0.15,
      });
    }
  }

  assert.ok(engine.troops.length >= 400, `Expected crowded map >=400 units, got ${engine.troops.length}`);

  const t0 = performance.now();
  for (let i = 0; i < 60; i++) {
    engine.step(0.05);
  }
  const elapsedMs = performance.now() - t0;

  assert.ok(Number.isFinite(engine.totalDays) && engine.totalDays > 0);
  assert.ok(elapsedMs < 4000, `Expected 60 steps under massive crowd in <4000ms, took ${elapsedMs.toFixed(1)}ms`);

  engine.setSimScalingMode('auto');
  engine.step(0.05);
  engine.setSimScalingMode('full');
  engine.step(0.05);
});

test('detectInstallPlatform identifies Android, iOS, Desktop, and standalone PWA state cleanly', () => {
  const androidChrome = detectInstallPlatform(
    'Mozilla/5.0 (Linux; Android 14; SM-A065F) AppleWebKit/537.36 Chrome/126.0.0.0 Mobile Safari/537.36',
    false,
  );
  assert.equal(androidChrome.isAndroid, true);
  assert.equal(androidChrome.isIOS, false);
  assert.equal(androidChrome.isStandalone, false);

  const installedApk = detectInstallPlatform(
    'Mozilla/5.0 (Linux; Android 14; SM-A065F) AppleWebKit/537.36',
    true,
  );
  assert.equal(installedApk.isAndroid, true);
  assert.equal(installedApk.isStandalone, true);

  const iosSafari = detectInstallPlatform(
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
    false,
    true,
  );
  assert.equal(iosSafari.isIOS, true);
  assert.equal(iosSafari.isStandalone, true);

  const desktop = detectInstallPlatform('Mozilla/5.0 (X11; Linux x86_64) Chrome/126.0.0.0 Safari/537.36', false);
  assert.equal(desktop.isAndroid, false);
  assert.equal(desktop.isIOS, false);
  assert.equal(desktop.isStandalone, false);
});

test('RTS Android touch mode cycles cleanly and resolves single-tap orders without right-click', () => {
  assert.equal(cycleRtsTouchMode('select'), 'pan');
  assert.equal(cycleRtsTouchMode('pan'), 'order');
  assert.equal(cycleRtsTouchMode('order'), 'attack_move');
  assert.equal(cycleRtsTouchMode('attack_move'), 'select');

  // Deploy cursor takes precedence regardless of touchMode
  assert.equal(
    resolveSingleTouchTapAction({
      touchMode: 'pan',
      cursorMode: 'DEPLOY',
      hasDeploySpec: true,
      hasSelectedUnits: false,
      hitFriendlyUnit: false,
      hitEnemyUnit: false,
    }),
    'DEPLOY',
  );

  // Explicit barrage / fast-move cursor mode executes order cleanly
  assert.equal(
    resolveSingleTouchTapAction({
      touchMode: 'select',
      cursorMode: 'FIRE_POS',
      hasDeploySpec: false,
      hasSelectedUnits: true,
      hitFriendlyUnit: false,
      hitEnemyUnit: false,
    }),
    'CURSOR_ORDER',
  );

  // Order touch mode issues move on empty ground or attack on enemy tap
  assert.equal(
    resolveSingleTouchTapAction({
      touchMode: 'order',
      cursorMode: 'DEFAULT',
      hasDeploySpec: false,
      hasSelectedUnits: true,
      hitFriendlyUnit: false,
      hitEnemyUnit: false,
    }),
    'MOVE_ORDER',
  );
  assert.equal(
    resolveSingleTouchTapAction({
      touchMode: 'order',
      cursorMode: 'DEFAULT',
      hasDeploySpec: false,
      hasSelectedUnits: true,
      hitFriendlyUnit: false,
      hitEnemyUnit: true,
    }),
    'ATTACK_UNIT',
  );

  // Attack-Move touch mode issues ATTACK_MOVE_ORDER on empty ground when units selected
  assert.equal(
    resolveSingleTouchTapAction({
      touchMode: 'attack_move',
      cursorMode: 'DEFAULT',
      hasDeploySpec: false,
      hasSelectedUnits: true,
      hitFriendlyUnit: false,
      hitEnemyUnit: false,
    }),
    'ATTACK_MOVE_ORDER',
  );

  // Select / Pan touch mode picks friendly unit or clears selection
  assert.equal(
    resolveSingleTouchTapAction({
      touchMode: 'select',
      cursorMode: 'DEFAULT',
      hasDeploySpec: false,
      hasSelectedUnits: false,
      hitFriendlyUnit: true,
      hitEnemyUnit: false,
    }),
    'SELECT_UNIT',
  );
  assert.equal(
    resolveSingleTouchTapAction({
      touchMode: 'pan',
      cursorMode: 'DEFAULT',
      hasDeploySpec: false,
      hasSelectedUnits: true,
      hitFriendlyUnit: false,
      hitEnemyUnit: false,
    }),
    'CLEAR_SELECTION',
  );
});

test('buildStrategicBattleContext links GS date, biomeGrid, vector borders, troop flags/divisions, and sector owners 1:1', () => {
  const rawCountries = loadCountriesJson();
  const polyPath = path.resolve(process.cwd(), 'public/assets/world_country_borders.json');
  const polygons = JSON.parse(fs.readFileSync(polyPath, 'utf-8')) as CountryPolygonMap;
  const engine = new GrandStrategyEngine(rawCountries, {
    gridW: 1280,
    gridH: 480,
    fogOfWarEnabled: false,
    countryPolygons: polygons,
  });

  // Germany (0) as player overlooking German-French-Polish border zone
  engine.selectPlayerCountry(0);
  const germany = engine.grid.getCountry(0)!;
  const troop = engine.spawnTroopUnit(0, DivisionType.HeavyTank, {
    x: germany.capitalWorld.x,
    y: 0,
    z: germany.capitalWorld.z,
  });
  assert.ok(troop, 'Expected test German armored division to spawn');

  const ctx = buildStrategicBattleContext(engine, { x: germany.capitalWorld.x, y: 0, z: germany.capitalWorld.z }, true);
  assert.equal(ctx.gsDateLabel, engine.getFormattedDate());
  assert.equal(ctx.gsTotalDays, engine.totalDays);
  assert.equal(ctx.biomeGrid?.length, 42 * 28);
  assert.equal(ctx.sampledCountryIdGrid?.length, 42 * 28);
  assert.ok((ctx.linkedBorders?.length ?? 0) > 0, 'Expected clipped international vector borders in RTS window');

  const linkedGerTank = ctx.linkedTroops.find((lt) => lt.gsTroopId === troop!.id);
  assert.ok(linkedGerTank, 'Expected GS division to appear in RTS linkedTroops');
  assert.equal(linkedGerTank.countryId, 0);
  assert.equal(linkedGerTank.countryShortCode, 'GER');
  assert.equal(linkedGerTank.gsDivisionLabel, 'Heavy Armor');
  assert.ok(Boolean(linkedGerTank.countryName));

  const ownedSector = ctx.localSectors.find((s) => s.ownerCountryId !== undefined);
  assert.ok(ownedSector, 'Expected local RTS sectors to carry owning GS country ID & code');
  assert.ok(Boolean(ownedSector!.ownerShortCode));
});


