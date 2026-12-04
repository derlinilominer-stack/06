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
import { GrandStrategyEngine } from '../sim/gameEngine';
import { DivisionType, RawCountryJsonEntry } from '../sim/types';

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
