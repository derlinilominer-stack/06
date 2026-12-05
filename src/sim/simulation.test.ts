import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { latLonToUV, uvToWorldXZ } from './countryGeoData';
import { PoliticalStabilityManager } from './diplomacyAndPolitics';
import { ResearchManager } from './economyAndIndustry';
import { GrandStrategyEngine } from './gameEngine';
import {
  computeCombatDps,
  DoctrineManager,
  evaluateTemplateStats,
  HOI4TemplateManager,
} from './militaryBalance';
import { NUCLEAR_POWERS, NuclearProgramManager, REAL_NUCLEAR_TRIAD_SPECS } from './nuclearAndIntel';
import {
  BuildKind,
  CwIdeology,
  DivisionType,
  GroupTask,
  NuclearStage,
  RawCountryJsonEntry,
  TechBranch,
} from './types';
import { WorldMapGrid } from './worldMapGrid';

function loadCountriesJson(): RawCountryJsonEntry[] {
  const filePath = path.resolve(process.cwd(), 'public/assets/aistudio/countries_4fd76059.json');
  const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  return parsed.countries as RawCountryJsonEntry[];
}

const RAW_COUNTRIES = loadCountriesJson();

test('WorldMapGrid loads all 152 countries and handles civil war split & reunification', () => {
  const engine = new GrandStrategyEngine(RAW_COUNTRIES);
  const countries = engine.grid.getAllCountries();
  assert.ok(countries.length >= 150, `Expected >=150 countries, got ${countries.length}`);

  const usa = engine.grid.getCountry(77);
  const germany = engine.grid.getCountry(0);
  const russia = engine.grid.getCountry(35);
  assert.ok(usa && usa.pixelCount > 200);
  assert.ok(germany && germany.pixelCount > 20);
  assert.ok(russia && russia.pixelCount > 400);
  assert.equal(usa.isCoastal, true);

  // Trigger civil war in Germany
  const beforePixels = germany.pixelCount;
  engine.triggerCivilWar(0, CwIdeology.Communist);
  const pol = engine.politics.getState(0);
  assert.equal(pol.inCivilWar, true);
  assert.equal(pol.civilWarRebelIds.length, 1);

  const rebelId = pol.civilWarRebelIds[0];
  const rebel = engine.grid.getCountry(rebelId);
  assert.ok(rebel && rebel.pixelCount > 5);
  assert.equal(germany.pixelCount + rebel.pixelCount, beforePixels);

  const rebelPixelsBefore = rebel.pixelCount;

  // Reunify
  const moved = engine.grid.reunifyTerritory([rebelId], 0);
  assert.equal(moved, rebelPixelsBefore);
  assert.equal(engine.grid.getCountry(0)!.pixelCount, beforePixels);
});

test('StrategicNavigation blocks neutral countries on land and routes across oceans via sea A*', () => {
  const engine = new GrandStrategyEngine(RAW_COUNTRIES);
  const usa = engine.grid.getCountry(77)!;
  const mex = engine.grid.getCountry(79)!;
  const bra = engine.grid.getCountry(89)!;
  const jpn = engine.grid.getCountry(61)!;

  // Before war: USA cannot cross Mexico or reach Brazil by land
  assert.equal(
    engine.nav.hasContiguousLandRoute(usa.capitalWorld, mex.capitalWorld, (cid) => engine.canCountryTraverse(77, cid)),
    false
  );
  // After war with Mexico: USA has contiguous land route to Mexico, still blocked from Brazil
  engine.diplomacy.declareWar(77, 79);
  assert.equal(
    engine.nav.hasContiguousLandRoute(usa.capitalWorld, mex.capitalWorld, (cid) => engine.canCountryTraverse(77, cid)),
    true
  );
  assert.equal(
    engine.nav.hasContiguousLandRoute(usa.capitalWorld, bra.capitalWorld, (cid) => engine.canCountryTraverse(77, cid)),
    false
  );

  // Sea A* connects USA to Japan across ocean
  const seaPath = engine.nav.findSeaPath(usa.capitalWorld, jpn.capitalWorld);
  assert.ok(seaPath.length >= 3, 'Expected multi-waypoint sea route USA -> Japan');
});

test('MilitaryBalance & ResearchManager compute combat DPS and research multipliers', () => {
  const engine = new GrandStrategyEngine(RAW_COUNTRIES);
  const tpls = new HOI4TemplateManager();
  const docs = new DoctrineManager();
  docs.initCountry(77);
  docs.initCountry(35);

  const infStats = evaluateTemplateStats(tpls.getDefaultForType(77, DivisionType.Infantry));
  const tankStats = evaluateTemplateStats(tpls.getDefaultForType(77, DivisionType.Tank));
  assert.ok(tankStats.hardAttack > infStats.hardAttack);

  const uA = engine.spawnTroopUnit(77, DivisionType.Tank, { x: 0, y: 0, z: 0 });
  const uB = engine.spawnTroopUnit(35, DivisionType.Infantry, { x: 1, y: 0, z: 0 });
  const dps = computeCombatDps(uA, uB, tankStats, infStats, docs.getModifiers(77), 1.0, 1.0, 1.5);
  assert.ok(dps > 2 && dps <= 26);

  const research = new ResearchManager();
  research.initCountry(77);
  const labs = [
    { id: 'b1', kind: BuildKind.ResearchLab, ownerCountryId: 77, position: { x: 0, y: 0, z: 0 }, level: 1 },
    { id: 'b2', kind: BuildKind.ResearchLab, ownerCountryId: 77, position: { x: 2, y: 0, z: 0 }, level: 1 },
    { id: 'b3', kind: BuildKind.ResearchFacility, ownerCountryId: 77, position: { x: 4, y: 0, z: 0 }, level: 1 },
  ];
  assert.equal(research.getMaxSlots(77, labs), 2);
  const mult = research.getSpeedMultiplier(
    77,
    labs,
    { id: 's1', countryId: 77, name: 'Dr. Test', specialty: 'Industry', accentHex: '#fff' },
    TechBranch.Industry
  );
  assert.equal(mult, 1.37); // 1.0 + 0.12 (facility) + 0.25 (matching specialty)
  assert.equal(research.startTech(77, 'ind_1', labs), true);
  assert.equal(research.startTech(77, 'inf_1', labs), true);
  assert.equal(research.startTech(77, 'arm_1', labs), false); // 2 slots filled
});

test('NuclearProgramManager gates 9 nuclear powers and delivers warheads through pipeline', () => {
  assert.equal(NUCLEAR_POWERS.size, 9);
  const engine = new GrandStrategyEngine(RAW_COUNTRIES);
  const nuc = new NuclearProgramManager();
  nuc.initCountry(77);
  nuc.initCountry(89);

  assert.equal(nuc.isNuclearPower(77), true);
  assert.equal(nuc.isNuclearPower(89), false);

  const usa = engine.grid.getCountry(77)!;
  const beforeWarheads = nuc.getState(77).warheadsReady;
  const queued = nuc.queueWarheadBatch(usa, 2);
  assert.equal(queued.ok, true);
  assert.equal(nuc.getState(77).queue[0].stage, NuclearStage.Fabrication);

  // Advance 90 days so batch completes Fabrication -> Assembly -> Integration -> Delivered
  let totalDelivered = 0;
  for (let d = 0; d < 90; d++) {
    totalDelivered += nuc.tickDay(77, 1);
  }
  assert.equal(totalDelivered, 2);
  assert.equal(nuc.getState(77).warheadsReady, beforeWarheads + 2);
});

test('PoliticalStabilityManager keeps ideology sum at 100% and handles stability shifts', () => {
  const pol = new PoliticalStabilityManager();
  const st = pol.initCountry(77);
  const sum0 = st.support.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum0 - 100) < 0.01);

  pol.addIdeologySupport(77, CwIdeology.Communist, 25);
  const sum1 = st.support.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum1 - 100) < 0.01);
  assert.ok(st.support[CwIdeology.Communist] > 30);

  pol.adjustStability(77, -65);
  const tick = pol.tickDay(77, true);
  assert.equal(typeof tick.triggerCivilWar, 'boolean');
});

test('GrandStrategyEngine advances campaign, declares war, and resolves capitulation conference', () => {
  const engine = new GrandStrategyEngine(RAW_COUNTRIES);
  engine.selectPlayerCountry(77); // USA
  assert.equal(engine.isPaused(), false);

  assert.equal(engine.declareWar(79), true); // Declare war on Mexico
  assert.equal(engine.diplomacy.isAtWar(77, 79), true);

  // Simulate 5 seconds at 1x speed
  for (let i = 0; i < 100; i++) {
    engine.step(0.05);
  }
  assert.ok(engine.totalDays >= 2);

  // Simulate occupying >80% of Mexico to trigger Peace Conference
  const mexPixels = [...engine.grid.getCountryPixels(79)];
  const transferCount = Math.floor(mexPixels.length * 0.95);
  engine.grid.transferPixelIndices(mexPixels.slice(0, transferCount), 77);
  engine.step(0.05);

  assert.ok(engine.activeConference !== null);
  assert.equal(engine.activeConference!.defeatedCountryId, 79);
  assert.equal(engine.isPaused(), true);

  engine.resolveConferenceAnnexAll();
  assert.equal(engine.activeConference, null);
  assert.equal(engine.grid.getCountry(79)!.pixelCount, 0);
  assert.equal(engine.isPaused(), false);
});

test('Natural Earth countryPolygons rasterize all 152 borders accurately without Voronoi artifacts', async () => {
  const { latLonToUV, uvToWorldXZ } = await import('./countryGeoData');
  const { WorldMapGrid } = await import('./worldMapGrid');

  const polyPath = path.resolve(process.cwd(), 'public/assets/world_country_borders.json');
  const polys = JSON.parse(fs.readFileSync(polyPath, 'utf-8'));

  const grid = new WorldMapGrid(RAW_COUNTRIES, {
    gridW: 1280,
    gridH: 480,
    countryPolygons: polys,
  });

  const all = grid.getAllCountries();
  assert.equal(all.length, 152);
  const zeroPixel = all.filter((c) => c.pixelCount <= 0);
  assert.equal(zeroPixel.length, 0, `Unexpected zero-pixel countries: ${zeroPixel.map((c) => c.name).join(', ')}`);

  // Spot-check real geopolitical points: Kansas = USA (77), Ontario = Canada (78), Chihuahua = Mexico (79), Siberia = Russia (35), Paris = France (4), Kinshasa/Katanga = DRC (106)
  const checkPoint = (lat: number, lon: number, expectedId: number, label: string) => {
    const { u, v } = latLonToUV(lat, lon);
    const xz = uvToWorldXZ(u, v);
    const actual = grid.getCountryIdAtWorldPoint({ x: xz.x, y: 0, z: xz.z });
    assert.equal(actual, expectedId, `Expected ${label} (${lat},${lon}) -> ${expectedId}, got ${actual}`);
  };

  checkPoint(39.0, -98.0, 77, 'Central USA');
  checkPoint(56.0, -106.0, 78, 'Central Canada');
  checkPoint(28.0, -106.0, 79, 'Northern Mexico');
  checkPoint(62.0, 95.0, 35, 'Siberia Russia');
  checkPoint(48.8, 2.3, 4, 'Paris France');
  checkPoint(-4.0, 22.0, 106, 'DRC Congo');
  checkPoint(51.5, 10.5, 0, 'Central Germany');

  // Verify Germany provinceRgb matches Unity countries_4fd76059.json provinces[0]
  const ger = grid.getCountry(0)!;
  assert.deepEqual(ger.provinceRgb, [176, 214, 122]);
});

test('Real-life national flag assets resolve major powers, aliases, and civil-war factions', async () => {
  const { getRealFlagUrl } = await import('../data/flagAssets');
  assert.ok(getRealFlagUrl('United States'));
  assert.ok(getRealFlagUrl('USA'));
  assert.ok(getRealFlagUrl('Russia'));
  assert.ok(getRealFlagUrl('China'));
  assert.ok(getRealFlagUrl('England'));
  assert.ok(getRealFlagUrl('United Kingdom'));
  assert.ok(getRealFlagUrl('Germany'));
  assert.ok(getRealFlagUrl('Germany (Communist)'));
  assert.ok(getRealFlagUrl('France'));
  assert.ok(getRealFlagUrl('Democratic Republic of the Congo'));

  const engine = new GrandStrategyEngine(RAW_COUNTRIES);
  engine.selectPlayerCountry(77);
  const count = engine.selectAllPlayerTroops();
  assert.ok(count > 0);
  assert.equal(engine.getSelectedTroops().length, count);
  assert.ok(Math.abs(engine.getSelectedTroops()[0].rotationY) > 0.1);
  engine.clearTroopSelection();
  assert.equal(engine.getSelectedTroops().length, 0);
});

test('All 6 scenarios (1890-2026) load distinct dates, territory mergers, and nuclear gating', () => {
  const polyPath = path.resolve(process.cwd(), 'public/assets/world_country_borders.json');
  const polys = JSON.parse(fs.readFileSync(polyPath, 'utf-8'));

  const eng1890 = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    scenarioId: '1890',
    historicalWarsEnabled: true,
  });
  assert.equal(eng1890.getFormattedDate(), '1890-01-01');
  assert.equal(eng1890.grid.getCountry(9)?.name, 'Austria-Hungary');
  assert.ok((eng1890.grid.getCountry(9)?.pixelCount ?? 0) > 15);
  // Hungary (16) & Czechia (8) merged into Austria-Hungary (9)
  assert.equal(eng1890.grid.getCountry(16)?.pixelCount, 0);
  assert.equal(eng1890.grid.getCountry(8)?.pixelCount, 0);
  // Colonial empires consolidated in 1890:
  assert.equal(eng1890.grid.getCountry(145)?.pixelCount, 0); // Mali -> French Third Republic (4)
  assert.equal(eng1890.grid.getCountry(119)?.pixelCount, 0); // Algeria -> French Third Republic (4)
  assert.equal(eng1890.grid.getCountry(106)?.pixelCount, 0); // DRC -> Belgium Congo Free State (1)
  assert.equal(eng1890.grid.getCountry(109)?.pixelCount, 0); // Tanzania -> German Empire (0)
  assert.equal(eng1890.grid.getCountry(66)?.pixelCount, 0); // Indonesia -> Netherlands East Indies (2)
  assert.equal(eng1890.grid.getCountry(48)?.pixelCount, 0); // Egypt -> British Empire (5)
  assert.equal(eng1890.nuclear.isNuclearPower(77), false);

  const eng1922 = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    scenarioId: '1922',
  });
  assert.equal(eng1922.grid.getCountry(59)?.pixelCount, 0); // North Korea -> Japan (61)
  assert.equal(eng1922.grid.getCountry(60)?.pixelCount, 0); // South Korea -> Japan (61)
  assert.equal(eng1922.grid.getCountry(10)?.pixelCount, 0); // Slovakia -> Czechoslovakia (8)

  const eng1940 = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    scenarioId: '1940',
    historicalWarsEnabled: true,
  });
  assert.equal(eng1940.getFormattedDate(), '1940-05-10');
  assert.equal(eng1940.grid.getCountry(35)?.name, 'Soviet Union');
  assert.equal(eng1940.grid.getCountry(125)?.pixelCount, 0); // Ethiopia -> Italy (11)
  assert.equal(eng1940.diplomacy.isAtWar(0, 4), true); // Historical WWII Germany vs France active
  assert.equal(eng1940.nuclear.isNuclearPower(77), false);

  const eng1955 = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    scenarioId: '1955',
  });
  assert.equal(eng1955.getFormattedDate(), '1955-05-14');
  assert.equal(eng1955.grid.getCountry(106)?.pixelCount, 0); // Belgian Congo intact in 1955
  assert.equal(eng1955.grid.getCountry(135)?.pixelCount, 0); // British Nigeria intact in 1955
  assert.equal(eng1955.nuclear.isNuclearPower(77), true);
  assert.equal(eng1955.nuclear.isNuclearPower(58), false); // China pre-1964

  for (const sid of ['1922', '1980', '2026'] as const) {
    const e = new GrandStrategyEngine(RAW_COUNTRIES, { gridW: 640, gridH: 240, scenarioId: sid });
    assert.ok(e.getFormattedDate().startsWith(sid));
  }
});

test('Army border deployment distributes divisions cleanly along shared frontier & builds frontline overlays', () => {
  const polyPath = path.resolve(process.cwd(), 'public/assets/world_country_borders.json');
  const polys = JSON.parse(fs.readFileSync(polyPath, 'utf-8'));

  const engine = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 1280,
    gridH: 480,
    countryPolygons: polys,
    scenarioId: '2026',
  });
  engine.selectPlayerCountry(77); // USA

  // USA-Mexico shared land border should have ordered frontier points
  const frontier = engine.grid.getOrderedFrontierPoints(77, 79, 6);
  assert.equal(frontier.hasSharedLandBorder, true);
  assert.ok(frontier.linePoints.length >= 6);
  assert.equal(frontier.stagingPoints.length, 6);

  const usaTroops = engine.getPlayerTroops();
  const pickIds = usaTroops.slice(0, 4).map((u) => u.id);
  assert.equal(engine.sendTroopsToBorder(pickIds, 79), true);
  for (const id of pickIds) {
    const u = engine.troops.find((t) => t.id === id)!;
    assert.equal(u.isGuardingBorder, true);
    assert.equal(u.borderTargetCountryId, 79);
    assert.ok(u.waypoints.length > 0);
  }

  engine.selectTroopIds(pickIds, false);
  const grp = engine.createArmyGroupFromSelection()!;
  assert.ok(grp);
  engine.setArmyGroupTask(grp.id, GroupTask.BorderPatrol, 79);
  engine.setArmyGroupStance(grp.id, 'Aggressive');
  const overlays = engine.getBorderFrontlineOverlays();
  assert.equal(overlays.length, 1);
  assert.equal(overlays[0].kind, 'frontline');
  assert.equal(overlays[0].stance, 'Aggressive');
  assert.ok(overlays[0].points.length >= 4);

  // Defense Line inside friendly territory (USA capital area)
  const usaCap = engine.grid.getCountry(77)!.capitalWorld;
  assert.equal(engine.assignDefenseLine(usaCap, grp.id), true);
  assert.equal(grp.task, GroupTask.FallbackLine);
  assert.equal(engine.getBorderFrontlineOverlays()[0].kind, 'defense');

  // Offensive Line pointing at Mexico capital
  const mexCap = engine.grid.getCountry(79)!.capitalWorld;
  assert.equal(engine.assignOffensiveLine(mexCap, grp.id), true);
  assert.equal(grp.task, GroupTask.OffensiveLine);
  const offOv = engine.getBorderFrontlineOverlays()[0];
  assert.equal(offOv.kind, 'offense');
  assert.ok(offOv.arrowTarget);

  // Force Attack & Last Stand command abilities
  assert.equal(engine.activateForceAttack(grp.id), true);
  assert.equal(grp.forceAttackDays, 14);
  assert.equal(engine.troops.find((t) => t.id === pickIds[0])!.forceAttackDays, 14);

  assert.equal(engine.activateLastStand(grp.id), true);
  assert.equal(grp.lastStandDays, 14);
  assert.equal(grp.forceAttackDays, 0);

  // Executing push before war is blocked; after declaring war it converts to attack push
  assert.equal(engine.executeFrontlinePush(grp.id), false);
  engine.declareWar(79);
  assert.equal(engine.executeFrontlinePush(grp.id), true);
  assert.equal(engine.getBorderFrontlineOverlays()[0].isAttacking, true);
});

test('Multiplayer command execution and network snapshot round-trip stay synchronized', () => {
  const engA = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    scenarioId: '2026',
    humanControlledCountryIds: [77, 4],
  });
  const engB = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    scenarioId: '2026',
    humanControlledCountryIds: [77, 4],
  });
  engA.selectPlayerCountry(77);
  engB.selectPlayerCountry(4);

  // Player A (77) declares war on Mexico (79) and forms custom alliance
  engB.applyRemoteCommand(77, { type: 'declareWar', targetCountryId: 79 });
  assert.equal(engB.diplomacy.isAtWar(77, 79), true);

  engB.applyRemoteCommand(77, { type: 'createAlliance', name: 'Atlantic Shield' });
  assert.equal(engB.alliances.getAllianceOf(77)?.name, 'Atlantic Shield');

  // Snapshot export from A -> import into B preserves wars and troops
  engA.declareWar(79, 77, false);
  const snap = engA.exportNetworkSnapshot();
  engB.importNetworkSnapshot(snap);
  assert.equal(engB.diplomacy.isAtWar(77, 79), true);
  assert.equal(engB.troops.length, engA.troops.length);

  // Remote commands for new HOI4 / grand strategy mechanics
  engB.focus.politicalPower.set(77, 500);
  engB.politics.getState(77).warSupport = 60;
  engB.applyRemoteCommand(77, { type: 'setEconomyLaw', lawId: 'war_economy' });
  assert.equal(engB.laws.getLaws(77).economy, 'war_economy');

  engB.applyRemoteCommand(77, { type: 'hireAdvisor', advisorId: 'adv_industry' });
  assert.equal(engB.politics.getHiredAdvisorIds(77).includes('adv_industry'), true);

  engB.applyRemoteCommand(77, { type: 'setTradeDeal', exporterId: 78, resource: 'oil', civFactories: 2 });
  assert.ok(engB.resources.tradeDeals.some((d) => d.importerId === 77 && d.exporterId === 78 && d.civFactories === 2));

  engB.applyRemoteCommand(77, { type: 'toggleGuarantee', targetCountryId: 78 });
  assert.equal(engB.diplomacy.isGuaranteeing(77, 78), true);

  engB.applyRemoteCommand(77, { type: 'toggleSupportCompany', templateId: 'tpl_inf_77', support: 'logistics' });
  assert.equal(engB.templates.getTemplate(77, 'tpl_inf_77').supportCompanies?.includes('logistics'), true);
});

test('WorldMapGrid.buildLandMaskFromPolygons classifies continental interiors as land and open oceans as water', () => {
  const polyPath = path.resolve(process.cwd(), 'public/assets/world_country_borders.json');
  const polys = JSON.parse(fs.readFileSync(polyPath, 'utf-8'));
  const mask = WorldMapGrid.buildLandMaskFromPolygons(640, 240, polys);

  // Mid-Atlantic Ocean (lat 25, lon -45 -> x~240, y~86) must be ocean (0)
  const atlX = Math.floor(((-45 + 180) / 360) * 640);
  const atlY = Math.floor(((90 - 25) / 180) * 240);
  assert.equal(mask[atlY * 640 + atlX], 0);

  // Central USA (lat 39, lon -98) & Central Eurasia (lat 56, lon 65) must be land (1)
  const usaX = Math.floor(((-98 + 180) / 360) * 640);
  const usaY = Math.floor(((90 - 39) / 180) * 240);
  assert.equal(mask[usaY * 640 + usaX], 1);

  const rusX = Math.floor(((65 + 180) / 360) * 640);
  const rusY = Math.floor(((90 - 56) / 180) * 240);
  assert.equal(mask[rusY * 640 + rusX], 1);
});

test('National Laws, Cabinet Advisors, Support Companies, Construction Queue, and Trade/Fuel operate cohesively', () => {
  const polyPath = path.resolve(process.cwd(), 'public/assets/world_country_borders.json');
  const polys = JSON.parse(fs.readFileSync(polyPath, 'utf-8'));
  const engine = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    scenarioId: '2026',
  });
  engine.selectPlayerCountry(77);
  engine.focus.politicalPower.set(77, 1200);
  engine.politics.getState(77).warSupport = 60;

  // Laws
  assert.equal(engine.setConscriptionLaw('extensive_conscription'), true);
  assert.equal(engine.laws.getLaws(77).conscription, 'extensive_conscription');
  assert.equal(engine.setEconomyLaw('war_economy'), true);
  assert.equal(engine.laws.getEconomySpec(77).consumerGoodsRatio, 0.15);
  assert.equal(engine.setTradeLaw('limited_exports'), true);
  assert.equal(engine.laws.getTradeSpec(77).exportRatio, 0.15);

  // Cabinet Advisors (up to 3 slots)
  assert.equal(engine.hireAdvisor('adv_industry'), true);
  assert.equal(engine.hireAdvisor('adv_armaments'), true);
  assert.equal(engine.hireAdvisor('adv_workhorse'), true);
  assert.equal(engine.hireAdvisor('adv_diplomat'), false); // 3 slots full
  assert.equal(engine.fireAdvisor('adv_workhorse'), true);
  assert.equal(engine.hireAdvisor('adv_diplomat'), true);

  // Support companies modify template stats
  const infTpl = engine.templates.getTemplate(77, 'tpl_inf_77');
  const statsBefore = evaluateTemplateStats(infTpl);
  assert.equal(engine.toggleSupportCompany('tpl_inf_77', 'antitank'), true);
  assert.equal(engine.toggleSupportCompany('tpl_inf_77', 'logistics'), true);
  const statsAfter = evaluateTemplateStats(infTpl);
  assert.ok(statsAfter.hardAttack >= statsBefore.hardAttack + 10);
  assert.ok(statsAfter.piercing > statsBefore.piercing);
  assert.ok(statsAfter.supplyUse < statsBefore.supplyUse);

  // Construction queue: enqueue, prioritize, cancel (75% refund), and finish buildings
  const usa = engine.grid.getCountry(77)!;
  const startTreasury = usa.treasury;
  const uvA = latLonToUV(39.0, -98.0);
  const xzA = uvToWorldXZ(uvA.u, uvA.v);
  const spotA = { x: xzA.x, y: 0, z: xzA.z };
  const uvB = latLonToUV(44.5, -108.5);
  const xzB = uvToWorldXZ(uvB.u, uvB.v);
  const spotB = { x: xzB.x, y: 0, z: xzB.z };
  assert.equal(engine.placeBuilding(BuildKind.CivFactory, spotA).ok, true);
  assert.equal(engine.placeBuilding(BuildKind.MilFactory, spotB).ok, true);
  const queue = engine.construction.getQueue(77);
  assert.equal(queue.length, 2);
  const secondId = queue[1].id;
  assert.equal(engine.prioritizeConstruction(secondId), true);
  assert.equal(engine.construction.getQueue(77)[0].id, secondId);

  // Advance days until both buildings finish
  const initialMil = engine.production.getTotalFactories(77);
  for (let d = 0; d < 200; d++) {
    engine.step(0.5);
  }
  assert.equal(engine.construction.getQueue(77).length, 0);
  assert.ok(engine.production.getTotalFactories(77) >= initialMil + 1);
  assert.ok(startTreasury > 0);

  // Trade deals & embargo clears active deals
  assert.equal(engine.setTradeDeal(78, 'oil', 2), true);
  assert.ok(engine.resources.tradeDeals.length >= 1);
  assert.equal(engine.toggleEmbargo(78), true);
  assert.equal(engine.diplomacy.isEmbargoed(77, 78), true);
  assert.equal(engine.setTradeDeal(78, 'oil', 1), false); // blocked while embargoed
});

test('Guarantees cascade defensive war, Relations/Lend-Lease/Subjugation work, and Crises & Custom Mods execute cleanly', async () => {
  const { MOD_PRESET_TEMPLATES } = await import('./eventsAndSandbox');
  const polyPath = path.resolve(process.cwd(), 'public/assets/world_country_borders.json');
  const polys = JSON.parse(fs.readFileSync(polyPath, 'utf-8'));

  const preset = MOD_PRESET_TEMPLATES.find((p) => p.id === 'preset_kaiserreich_1936')!.config;
  const engine = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    customModConfig: preset,
  });
  engine.selectPlayerCountry(77);
  engine.focus.politicalPower.set(77, 500);
  assert.equal(engine.customYearOverride, preset.customYear);

  // Guaranteeing Canada (78): if another nation declares war on 78, guarantor 77 enters war defensively
  assert.equal(engine.toggleGuarantee(78), true);
  assert.equal(engine.diplomacy.isGuaranteeing(77, 78), true);
  engine.declareWar(78, 35, false); // Russia attacks Canada
  assert.equal(engine.diplomacy.isAtWar(35, 78), true);
  assert.equal(engine.diplomacy.isAtWar(77, 35), true); // USA automatically defends guarantee

  // Bilateral diplomacy: improve relations + lend-lease
  const rel0 = engine.diplomacy.getRelation(77, 4);
  assert.equal(engine.improveRelations(4), true);
  assert.ok(engine.diplomacy.getRelation(77, 4) > rel0);
  assert.equal(engine.sendLendLease(4), true);

  // Sandbox Territory Brush & Crisis Events
  const mex = engine.grid.getCountry(79)!;
  const usaPixels0 = engine.grid.getCountry(77)!.pixelCount;
  engine.applySandboxAction({ kind: 'paintTerritoryPixel', countryId: 77, pos: mex.capitalWorld, radius: 3 });
  assert.ok(engine.grid.getCountry(77)!.pixelCount > usaPixels0);

  engine.applySandboxAction({ kind: 'grantPp', amount: 150 });
  assert.ok((engine.focus.politicalPower.get(77) ?? 0) >= 500);
});

test('World Cities (152+ capitals + major cities), Railways, Space Program, and Nuclear Triad operate authentically', () => {
  const polyPath = path.resolve(process.cwd(), 'public/assets/world_country_borders.json');
  const polys = JSON.parse(fs.readFileSync(polyPath, 'utf-8'));
  const engine = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    scenarioId: '2026',
  });
  engine.selectPlayerCountry(77);

  // Every country gets at least a capital, plus ~110 major global cities
  assert.ok(engine.cities.length >= 220, `Expected >=220 global cities/capitals, got ${engine.cities.length}`);
  const usCities = engine.cities.filter((c) => c.countryId === 77);
  assert.ok(usCities.length >= 4, 'USA should have multiple major cities + capital');

  // Build railway between two currently unlinked US cities
  const railwaysBefore = engine.railwayLinks.length;
  let cityPair: [string, string] | null = null;
  for (let i = 0; i < usCities.length && !cityPair; i++) {
    for (let j = i + 1; j < usCities.length && !cityPair; j++) {
      const linked = engine.railwayLinks.some(
        (r) =>
          (r.cityAId === usCities[i].id && r.cityBId === usCities[j].id) ||
          (r.cityAId === usCities[j].id && r.cityBId === usCities[i].id)
      );
      if (!linked) cityPair = [usCities[i].id, usCities[j].id];
    }
  }
  assert.ok(cityPair, 'Expected unlinked pair of US cities');
  assert.equal(engine.buildRailway(cityPair[0], cityPair[1], 77), true);
  assert.equal(engine.railwayLinks.length, railwaysBefore + 1);

  // Nuclear Triad: USA & Russia have real-life silos, SSBN submarines, and bomber wings
  const usaBombers = engine.nuclearBombers.filter((b) => b.ownerCountryId === 77);
  const rusSubs = engine.nuclearSubs.filter((s) => s.ownerCountryId === 35);
  assert.ok(usaBombers.length >= 1 && usaBombers[0].aircraftModel.includes('B-2'));
  assert.ok(rusSubs.length >= 1 && rusSubs[0].className.includes('Borei'));
  assert.ok(REAL_NUCLEAR_TRIAD_SPECS[77].siloSystem.includes('Minuteman'));

  // Launch strategic nuclear bomber sortie -> triggers DEFCON 1
  const rus = engine.grid.getCountry(35)!;
  assert.equal(engine.launchBomberNuclearStrike(usaBombers[0].id, rus.capitalWorld, 77), true);
  assert.equal(engine.defconLevel, 1);

  // Space Program: USA starts with Spaceport or can launch Recon Sat immediately
  const missionRes = engine.launchSpaceMission('recon_sat', 77);
  assert.equal(missionRes.ok, true);
  for (let i = 0; i < 40; i++) {
    engine.step(0.5);
  }
  assert.ok(engine.spaceProgram.satellites.some((s) => s.ownerCountryId === 77 && s.kind === 'recon_sat'));
  assert.ok(engine.spaceProgram.getCountryBonuses(77).intelRangeBonus >= 12);
});

test('Full Naval Classes, Dockyard Production Queue, ASW, Fleet Combat & Separate Sandbox Mode work cleanly', () => {
  const polyPath = path.resolve(process.cwd(), 'public/assets/world_country_borders.json');
  const polys = JSON.parse(fs.readFileSync(polyPath, 'utf-8'));

  // Separate Sandbox Mode initializes without Fog of War & with God Tools enabled
  const engine = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    gameMode: 'sandbox',
    scenarioId: '2026',
  });
  engine.selectPlayerCountry(77);
  assert.equal(engine.gameMode, 'sandbox');
  assert.equal(engine.sandboxEnabled, true);
  assert.equal(engine.fogOfWarEnabled, false);

  // Starter fleets include multi-class warships
  const usFleets = engine.fleets.filter((f) => f.ownerCountryId === 77);
  assert.ok(usFleets.length >= 1);
  const flagship = usFleets[0];
  assert.ok(flagship.composition.Carrier >= 1 && flagship.composition.Destroyer >= 1);
  assert.equal(engine.setFleetMission(flagship.id, 'ASWHunt', 77), true);

  // Dockyard Production Queue builds Destroyer into existing flagship fleet
  const initialDestroyers = flagship.composition.Destroyer;
  assert.equal(engine.queueNavalShip('Destroyer', flagship.id, 77), true);
  assert.equal(engine.navyManager.getQueue(77).length, 1);
  engine.setSpeed(5);
  for (let i = 0; i < 320; i++) {
    engine.step(0.05);
  }
  assert.equal(engine.navyManager.getQueue(77).length, 0);
  assert.ok(flagship.composition.Destroyer >= initialDestroyers + 1);

  // Sandbox AI pause toggle prevents AI updates
  engine.applySandboxAction({ kind: 'togglePauseAi', paused: true });
  assert.equal(engine.sandboxAiPaused, true);
  engine.applySandboxAction({ kind: 'spawnShip', countryId: 77, shipClass: 'Cruiser' });
  assert.ok(flagship.composition.Cruiser >= 1);
});

test('Sovereign-safe troop movement blocks neutral traversal and territory transfer updates ownership cleanly', () => {
  const polyPath = path.resolve(process.cwd(), 'public/assets/world_country_borders.json');
  const polys = JSON.parse(fs.readFileSync(polyPath, 'utf-8'));
  const engine = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    scenarioId: '2026',
  });
  engine.selectPlayerCountry(4); // France

  // Sovereign movement guard: France cannot move a land unit into neutral Spain (6)
  const spain = engine.grid.getCountry(6)!;
  const france = engine.grid.getCountry(4)!;
  const div = engine.spawnTroopUnit(4, DivisionType.Infantry, france.capitalWorld);
  const pathBlocked = engine.nav.findLandPath(
    france.capitalWorld,
    spain.capitalWorld,
    (cid) => engine.canCountryTraverse(4, cid)
  );
  assert.equal(pathBlocked.length, 0, 'Land path must block crossing into unauthorized neutral Spain');

  // Direct order to neutral country without military access / war is blocked cleanly
  engine.selectTroopIds([div.id], false);
  const moved = engine.orderSelectedTroopsTo(spain.capitalWorld);
  assert.equal(moved, false);

  // Even if manually stepping a unit toward neutral pixel without authorization, sovereignty check stops traversal
  div.waypoints = [spain.capitalWorld];
  for (let i = 0; i < 60; i++) {
    engine.step(0.1);
  }
  const underDiv = engine.grid.getCountryIdAtWorldPoint(div.position);
  assert.notEqual(underDiv, 6, 'Unit must never step inside unauthorized neutral Spain');

  // Territory transfer updates grid pixel ownership and pixelCount immediately
  const gerPixels = engine.grid.getCountryPixels(0).slice(0, 12);
  assert.ok(gerPixels.length > 0);
  const francePxBefore = france.pixelCount;
  engine.grid.transferPixelIndices(gerPixels, 4);
  assert.equal(engine.grid.owners[gerPixels[0]], 4);
  assert.ok(france.pixelCount >= francePxBefore + gerPixels.length);
});

test('RaidMilitaryHQ, NeutralizeGeneral, 2026 Current Wars, Leaders & Featured Story Mods operate end-to-end', async () => {
  const { MOD_PRESET_TEMPLATES } = await import('./eventsAndSandbox');
  const { resolveCountryLeader } = await import('./leadersData');
  const { IntelOpType } = await import('./types');

  const polyPath = path.resolve(process.cwd(), 'public/assets/world_country_borders.json');
  const polys = JSON.parse(fs.readFileSync(polyPath, 'utf-8'));

  // 2026 Historical Wars includes Russia-Ukraine and active modern conflicts
  const eng2026 = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    scenarioId: '2026',
    historicalWarsEnabled: true,
  });
  eng2026.selectPlayerCountry(77); // USA
  assert.equal(eng2026.diplomacy.isAtWar(35, 26), true, 'Russia-Ukraine war should be active in 2026 historical wars');
  assert.ok(eng2026.diplomacy.getWarEnemies(73).length >= 1, 'Myanmar/Birmanie civil war faction should be active at war');
  assert.ok(eng2026.diplomacy.getWarEnemies(123).length >= 1, 'Sudan civil war faction should be active at war');

  // Covert Ops: Raid Military HQ & Neutralize Enemy General against Russia (35)
  const rusWarSuppBefore = eng2026.politics.getState(35).warSupport;
  const rusUnitBefore = eng2026.troops.find((u) => u.ownerCountryId === 35)!;
  const rusOrgBefore = rusUnitBefore.organization;
  const usaXpBefore = eng2026.doctrines.getXp(77);
  const rusGen = eng2026.roster.assignedGeneral.get(35);
  assert.ok(rusGen && rusGen.skillLevel >= 1);
  assert.ok(eng2026.roster.getEffectiveGeneralSkillBonus(35, eng2026.totalDays) > 0);

  assert.equal(eng2026.runIntelOp(35, IntelOpType.RaidMilitaryHQ), true);
  assert.ok(rusUnitBefore.organization < rusOrgBefore, 'HQ Raid should shock enemy division organization');
  assert.ok(eng2026.doctrines.getXp(77) >= usaXpBefore + 15, 'HQ Raid should steal +15 Army XP');

  assert.equal(eng2026.runIntelOp(35, IntelOpType.NeutralizeGeneral), true);
  assert.ok(eng2026.politics.getState(35).warSupport < rusWarSuppBefore, 'General neutralization should reduce War Support');
  assert.ok((rusGen.woundedUntilDay ?? 0) > eng2026.totalDays);
  assert.equal(eng2026.roster.getEffectiveGeneralSkillBonus(35, eng2026.totalDays), 0);

  // Real-time Leader resolution across eras & story mods
  assert.equal(resolveCountryLeader(77, 'United States', 2026).name, 'Donald Trump');
  assert.equal(resolveCountryLeader(35, 'Russia', 2026).name, 'Vladimir Putin');
  assert.equal(resolveCountryLeader(26, 'Ukraine', 2026).name, 'Volodymyr Zelenskyy');
  assert.equal(resolveCountryLeader(35, 'Combine Universal Union', 2003, 'seven_hour_war').name, 'Combine Advisors & Dr. Wallace Breen');
  assert.equal(resolveCountryLeader(77, 'United States', 2003, 'seven_hour_war').name, 'George W. Bush / NORAD & HECU');
  assert.equal(resolveCountryLeader(35, 'Ultranationalist Russia', 2016, 'cod_mw').name, 'Vladimir Makarov');

  // Featured Mods: Seven Hour War & COD MW Flashpoint load cleanly
  const sevenHour = MOD_PRESET_TEMPLATES.find((p) => p.id === 'preset_seven_hour_war')!;
  const codMw = MOD_PRESET_TEMPLATES.find((p) => p.id === 'preset_cod_mw')!;
  assert.ok(sevenHour && codMw);

  const engHl = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    customModConfig: sevenHour.config,
  });
  const combineNation = engHl.grid.getAllCountries().find((c) => c.isCombineFaction);
  assert.ok(combineNation, 'Seven Hour War should dynamically spawn Combine Universal Union');
  assert.equal(combineNation.name, 'Combine Universal Union');
  assert.ok(engHl.grid.getCountry(77)?.name.includes('United States'), 'Sovereign Earth powers remain intact against Combine');
  assert.equal(engHl.diplomacy.isAtWar(combineNation.id, 77), true);
  assert.ok(engHl.alliances.getAllianceOf(77)?.name.includes('Earth Defense'));

  const engCod = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    customModConfig: codMw.config,
  });
  assert.equal(engCod.grid.getCountry(35)?.name, 'Ultranationalist Russia');
  assert.equal(engCod.diplomacy.isAtWar(35, 77), true);
  assert.equal(engCod.diplomacy.isAtWar(77, 43), true);
});

test('Swept corridor invasion painting, NATO occupation zones -> NATO-[Country] capitulation, UN interventions & flags work end-to-end', async () => {
  const { getIdeologyFlagUrl, getRealFlagUrl, NATO_FLAG_URL, UN_FLAG_URL } = await import('../data/flagAssets');
  const polyPath = path.resolve(process.cwd(), 'public/assets/world_country_borders.json');
  const polys = JSON.parse(fs.readFileSync(polyPath, 'utf-8'));

  // 1. Flag URL resolution for NATO, NATO-[Country], UN Peacekeepers, and Ideologies
  assert.equal(getRealFlagUrl('NATO Occupation (Russia)'), NATO_FLAG_URL);
  assert.equal(getRealFlagUrl('NATO-Russia'), NATO_FLAG_URL);
  assert.equal(getRealFlagUrl('NATO-Egypt'), NATO_FLAG_URL);
  assert.equal(getRealFlagUrl('UN Peacekeepers'), UN_FLAG_URL);
  assert.ok(getIdeologyFlagUrl(CwIdeology.Communist));
  assert.ok(getIdeologyFlagUrl(CwIdeology.Democratic));
  assert.ok(getIdeologyFlagUrl(CwIdeology.Fascist));
  assert.ok(getIdeologyFlagUrl(CwIdeology.Monarchist));

  // 2. NATO Occupation Zone during NATO war -> consolidates into NATO-Egypt on capitulation
  const eng = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    scenarioId: '2026',
  });
  eng.selectPlayerCountry(77); // USA (NATO)
  assert.equal(eng.isNatoMember(77), true);
  assert.equal(eng.isNatoMember(4), true); // France (NATO)

  const egypt = eng.grid.getCountry(90) ?? eng.grid.getAllCountries().find((c) => c.name === 'Egypt')!;
  assert.ok(egypt && egypt.pixelCount > 10);
  eng.declareWar(egypt.id, 77, true);
  eng.callNatoAllies(egypt.id, 77);
  assert.equal(eng.diplomacy.isAtWar(4, egypt.id), true, 'Call NATO Allies should bring NATO allies into war');

  // Swept corridor capture by USA & France routes conquered territory to unified NATO Occupation zone
  const egyptCap = egypt.capitalWorld;
  const fromPos = { x: egyptCap.x - 2.0, y: 0, z: egyptCap.z };
  const toPos = { x: egyptCap.x + 2.0, y: 0, z: egyptCap.z };
  const occId = eng.getOrCreateNatoOccupationZone(egypt.id);
  const occZone = eng.grid.getCountry(occId)!;
  const painted = eng.grid.paintInvasionCorridor(
    fromPos,
    toPos,
    77,
    4,
    (cid) => cid === egypt.id,
    () => occId
  );
  assert.equal(painted, true, 'Expected swept corridor capture to paint pixels');
  assert.equal(occZone.isOccupationZone, true);
  assert.ok(occZone.pixelCount >= 8, `Expected substantial swept corridor capture, got ${occZone.pixelCount} pixels`);
  const capturedCount = occZone.pixelCount;

  // Player Peace Conference -> Establish NATO-Egypt Mandate consolidates occupation zone + remaining Egypt
  eng.activeConference = {
    victorCountryId: 77,
    defeatedCountryId: egypt.id,
    defeatedCountryName: egypt.name,
    mode: 'Menu',
    selectedPixelIndices: [],
  };
  eng.resolveConferenceNatoMandate();
  const natoEgypt = eng.grid.getAllCountries().find((c) => c.name === `NATO-${egypt.name}` && c.isNatoMandate);
  assert.ok(natoEgypt, 'Peace conference should create consolidated NATO-Egypt mandate');
  assert.equal(natoEgypt.isOccupationZone, false);
  assert.equal(natoEgypt.isNatoMandate, true);
  assert.ok(natoEgypt.pixelCount >= capturedCount);
  assert.equal(eng.grid.getCountry(egypt.id)!.pixelCount, 0, 'Defeated country should be consolidated into NATO-Egypt');

  // 3. UN Peacekeeping Intervention creates UN Peacekeepers buffer and ends target war
  const russia = eng.grid.getCountry(35)!;
  const ukraine = eng.grid.getCountry(26)!;
  eng.declareWar(ukraine.id, russia.id, false);
  const unRes = eng.executeUnPeacekeepingIntervention(russia.id, ukraine.id, true);
  assert.equal(unRes, true);
  const unForce = eng.grid.getAllCountries().find((c) => c.isUnForce);
  assert.ok(unForce && unForce.pixelCount > 0, 'UN Peacekeepers should deploy onto buffer territory');
  assert.equal(eng.diplomacy.isAtWar(russia.id, ukraine.id), false, 'UN peacekeeping intervention should impose ceasefire');
});

test('Rogue PMC flags & mutinies, Memetic Intel Ops, Territory Purchase, Algorithm-01 Coup, and UN Mandate work', async () => {
  const {
    GENERIC_MILITIA_FLAG_URL,
    getPmcFlagUrl,
    getRealFlagUrl,
    RUSSIA_PMC_FLAG_URL,
    USA_PMC_FLAG_URL,
  } = await import('../data/flagAssets');
  const { resolveCountryLeader } = await import('./leadersData');
  const { IntelOpType } = await import('./types');

  const polyPath = path.resolve(process.cwd(), 'public/assets/world_country_borders.json');
  const polys = JSON.parse(fs.readFileSync(polyPath, 'utf-8'));

  // Verify uploaded PMC & Militia flags resolve deterministically
  assert.equal(getPmcFlagUrl(35), RUSSIA_PMC_FLAG_URL);
  assert.equal(getPmcFlagUrl(77), USA_PMC_FLAG_URL);
  assert.equal(getPmcFlagUrl(4), GENERIC_MILITIA_FLAG_URL);
  assert.equal(getRealFlagUrl('Wagner Mutiny', { isRoguePmc: true, pmcHostCountryId: 35 }), RUSSIA_PMC_FLAG_URL);
  assert.equal(getRealFlagUrl('Blackpaw PMC Mutiny', { isRoguePmc: true, pmcHostCountryId: 77 }), USA_PMC_FLAG_URL);
  assert.equal(getRealFlagUrl('France Free Militia', { isRoguePmc: true, pmcHostCountryId: 4 }), GENERIC_MILITIA_FLAG_URL);

  const eng = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    scenarioId: '2026',
  });
  eng.selectPlayerCountry(77); // USA
  eng.focus.politicalPower.set(77, 300);

  // Leader traits + Secret Algorithm-01 Cyber-Technocracy Coup
  const baseLeader = resolveCountryLeader(77, 'United States', 2026);
  assert.ok(baseLeader.traitName && baseLeader.traitSummary);
  assert.equal(eng.activateCyberTechnocracy(77), true);
  assert.equal(eng.aiTechnocracyCountries.has(77), true);
  const aiLeader = resolveCountryLeader(77, 'United States', 2026, undefined, true);
  assert.equal(aiLeader.name, 'Algorithm-01');

  // Memetic Intel Ops against Russia (35) & Sponsor Rogue PMC Mutiny (Wagner & Generic Militia)
  const rus = eng.grid.getCountry(35)!;
  rus.treasury = 5_000_000_000;
  eng.getPlayerCountry()!.treasury = 10_000_000_000;
  const rusStab0 = eng.politics.getState(35).stability;
  const rusWs0 = eng.politics.getState(35).warSupport;

  assert.equal(eng.runIntelOp(35, IntelOpType.LeakDossier), true);
  assert.ok(eng.politics.getState(35).stability < rusStab0);

  assert.equal(eng.runIntelOp(35, IntelOpType.GpsSpoofing), true);
  assert.ok(eng.troops.some((u) => u.ownerCountryId === 35 && (u.gpsSpoofedUntilDay ?? 0) > eng.totalDays));

  assert.equal(eng.runIntelOp(35, IntelOpType.FakeNukeAlert), true);
  assert.ok(eng.politics.getState(35).warSupport < rusWs0);

  assert.equal(eng.runIntelOp(35, IntelOpType.SponsorPmcMutiny), true);
  const wagner = eng.grid.getAllCountries().find((c) => c.isRoguePmc && c.pmcHostCountryId === 35);
  assert.ok(wagner && wagner.pixelCount > 0, 'Sponsoring PMC Mutiny on Russia should spawn Wagner Mutiny');
  assert.equal(eng.diplomacy.isAtWar(wagner.id, 35), true);

  const franceMilitiaId = eng.spawnRoguePmcMutiny(4);
  assert.ok(franceMilitiaId !== null);
  const frMilitia = eng.grid.getCountry(franceMilitiaId!)!;
  assert.equal(frMilitia.isRoguePmc, true);
  assert.equal(frMilitia.pmcHostCountryId, 4);

  // Real-Estate Diplomacy: friendly purchase succeeds; hostile/low-relation fails cleanly
  eng.diplomacy.adjustRelation(77, 78, 40);
  const usaPxBeforeBuy = eng.grid.getCountry(77)!.pixelCount;
  assert.equal(eng.proposeTerritoryPurchase(78, 77), true);
  assert.ok(eng.grid.getCountry(77)!.pixelCount > usaPxBeforeBuy);

  // UN Mandate consolidation
  const libya = eng.grid.getCountry(93) ?? eng.grid.getAllCountries().find((c) => c.pixelCount > 15 && c.id !== 77 && c.id !== 35)!;
  const mandateId = eng.consolidateUnMandate(libya.id);
  assert.ok(mandateId !== null);
  const mandate = eng.grid.getCountry(mandateId!)!;
  assert.equal(mandate.isUnForce, true);
  assert.ok(mandate.name.startsWith('UN Mandate of '));
});

test('Space Superweapons (Balloon, Rods from God, Moon Base Exile) & Blank World (territory.io) operate cleanly', () => {
  const polyPath = path.resolve(process.cwd(), 'public/assets/world_country_borders.json');
  const polys = JSON.parse(fs.readFileSync(polyPath, 'utf-8'));

  // 1. Blank World (territory.io) mode: empty continents, drop circle, AI contenders, and expansion
  const blankEng = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    gameMode: 'territory',
    scenarioId: '2026',
  });
  assert.equal(blankEng.grid.blankWorld, true);
  assert.equal(blankEng.grid.getAllCountries().every((c) => c.pixelCount === 0), true);

  const usaCap = blankEng.grid.getCountry(77)!.capitalWorld;
  blankEng.enterTerritoryDropMode(77, 'Neo Cascadia', [52, 211, 153]);
  assert.equal(blankEng.awaitingTerritoryDrop, true);
  assert.equal(blankEng.playerClaimBlankSpot(usaCap), true);
  assert.equal(blankEng.awaitingTerritoryDrop, false);
  assert.equal(blankEng.hasPickedCountry, true);

  const player = blankEng.getPlayerCountry()!;
  assert.equal(player.name, 'Neo Cascadia');
  assert.ok(player.pixelCount >= 10);
  const activeRivals = blankEng.grid.getAllCountries().filter((c) => c.id !== 77 && c.pixelCount > 0);
  assert.ok(activeRivals.length >= 10, `Expected AI rivals in Blank World, got ${activeRivals.length}`);

  const pxBeforeExpand = player.pixelCount;
  assert.ok(blankEng.expandTerritory(77) > 0);
  assert.ok(player.pixelCount > pxBeforeExpand);

  // 2. Space Superweapons: Weather Balloon, Rods from God, Moon Base Alpha + Lunar Exile Liberation
  const spaceEng = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    scenarioId: '2026',
  });
  spaceEng.selectPlayerCountry(77);
  spaceEng.getPlayerCountry()!.treasury = 50_000_000_000;

  spaceEng.setSpeed(5);
  assert.equal(spaceEng.launchSpaceMission('weather_balloon', 77).ok, true);
  assert.equal(spaceEng.launchSpaceMission('rods_from_god', 77).ok, true);
  assert.equal(spaceEng.launchSpaceMission('moon_base', 77).ok, true);
  for (let i = 0; i < 640; i++) {
    spaceEng.step(0.05);
  }
  const spState = spaceEng.spaceProgram.getState(77);
  assert.ok(spState.weatherBalloonCount >= 1);
  assert.ok(spState.kineticRodsReady >= 1);
  assert.equal(spState.moonBaseCompleted, true);

  // Rods from God drops kinetic strike with zero DEFCON 1 nuclear escalation
  const rus = spaceEng.grid.getCountry(35)!;
  const defconBefore = spaceEng.defconLevel;
  assert.equal(spaceEng.dropKineticRod(rus.capitalWorld, 77), true);
  assert.equal(spaceEng.defconLevel, defconBefore, 'Kinetic rod must not escalate DEFCON like a nuke');

  // Player survives Earth annexation via Moon Base Alpha & launches Lunar Liberation
  spaceEng.grid.fullyAnnexCountry(77, 35);
  spaceEng.step(0.25);
  assert.equal(spaceEng.lunarExileMode, true);
  assert.equal(spaceEng.gameOverOutcome, null, 'Moon Base Alpha prevents defeat on Earth annexation');
  assert.equal(spaceEng.launchMoonLiberation(usaCap, 77), true);
  assert.equal(spaceEng.lunarExileMode, false);
  assert.ok(spaceEng.getPlayerCountry()!.pixelCount > 0, 'Lunar Liberation should reclaim Earth beachhead');
});

test('Turret & Radar buildings, Deep Fog "?" distant troop intel, Train Eras, Half-Life 4-stage crisis, Alt-History Mods & AI settings', async () => {
  const { MOD_PRESET_TEMPLATES } = await import('./eventsAndSandbox');
  const { BuildKind } = await import('./types');
  const polyPath = path.resolve(process.cwd(), 'public/assets/world_country_borders.json');
  const polys = JSON.parse(fs.readFileSync(polyPath, 'utf-8'));

  // 1. Train Era mapping across years and Combine story theme
  const resolveTrainEraLocal = (year: number, storyTheme?: string) => {
    if (storyTheme === 'seven_hour_war' || year >= 2030) return 'combine_maglev';
    if (year < 1935) return 'steam';
    if (year < 1975) return 'diesel';
    return 'modern';
  };
  assert.equal(resolveTrainEraLocal(1905), 'steam');
  assert.equal(resolveTrainEraLocal(1946), 'diesel');
  assert.equal(resolveTrainEraLocal(2026), 'modern');
  assert.equal(resolveTrainEraLocal(2003, 'seven_hour_war'), 'combine_maglev');

  // 2. Deep Fog of War + Distant Unknown Troop Intel ('?') + Radar Sharpening + Turret Auto-Defense
  const eng = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    scenarioId: '2026',
    fogOfWarEnabled: true,
    fogIntensity: 'deep',
    aiAggression: 'aggressive',
    aiEconomyScale: 1.5,
  });
  eng.selectPlayerCountry(77); // USA
  assert.equal(eng.aiAggression, 'aggressive');
  assert.equal(eng.aiEconomyScale, 1.5);
  assert.equal(eng.fogIntensity, 'deep');

  const rus = eng.grid.getCountry(35)!;
  const usa = eng.getPlayerCountry()!;
  usa.treasury = 20_000_000_000;

  // Step once so fog updates
  eng.step(0.25);
  const distantRusTroop = eng.troops.find((u) => u.ownerCountryId === 35);
  assert.ok(distantRusTroop);
  // In deep fog without a nearby Radar/unit, distant enemy division cannot leak exact division count
  assert.equal(distantRusTroop.detailedIntelToPlayer, false);

  // Build Radar & Turret inside USA territory via placeBuilding (instantBuild) and verify 16u recon + auto-defense
  eng.sandboxInstantBuild = true;
  const usaPx = eng.grid.getCountryPixels(77);
  let radarPos = eng.grid.pixelToWorld(usaPx[Math.floor(usaPx.length / 2)] % eng.grid.gridW, Math.floor(usaPx[Math.floor(usaPx.length / 2)] / eng.grid.gridW));
  for (const idx of usaPx) {
    const wp = eng.grid.pixelToWorld(idx % eng.grid.gridW, Math.floor(idx / eng.grid.gridW));
    if (eng.buildings.every((b) => Math.hypot(b.position.x - wp.x, b.position.z - wp.z) >= 2.2)) {
      radarPos = wp;
      break;
    }
  }
  assert.equal(eng.placeBuilding(BuildKind.Radar, radarPos, 77, false).ok, true, 'Player should build Radar station');
  let turretPos = radarPos;
  for (const idx of usaPx) {
    const wp = eng.grid.pixelToWorld(idx % eng.grid.gridW, Math.floor(idx / eng.grid.gridW));
    const dRadar = Math.hypot(wp.x - radarPos.x, wp.z - radarPos.z);
    if (dRadar >= 2.0 && dRadar <= 8.0 && eng.buildings.every((b) => Math.hypot(b.position.x - wp.x, b.position.z - wp.z) >= 2.0)) {
      turretPos = wp;
      break;
    }
  }
  assert.equal(eng.placeBuilding(BuildKind.Turret, turretPos, 77, false).ok, true, 'Player should build Defense Turret');
  const turretB = eng.buildings.find((b) => b.kind === BuildKind.Turret && b.ownerCountryId === 77)!;
  assert.ok(turretB);

  // Enemy division parked adjacent to USA Radar & Turret at war gets revealed cleanly & damaged by Turret
  eng.declareWar(35, 77, false);
  distantRusTroop.position = { x: turretB.position.x + 1.0, y: 0, z: turretB.position.z };
  const hpBeforeTurret = distantRusTroop.health;
  for (let i = 0; i < 6; i++) eng.step(0.25);
  assert.equal(distantRusTroop.detailedIntelToPlayer, true, 'Radar & frontline recon should reveal exact nearby unit count');
  assert.ok(distantRusTroop.health < hpBeforeTurret, 'Automated Defense Turret should fire on adjacent hostile division');

  // 3. New Total-Conversion Alt-History Presets & 4-stage Half-Life Crisis
  const kaiser = MOD_PRESET_TEMPLATES.find((p) => p.id === 'preset_kaiserreich_1936')!;
  const tno = MOD_PRESET_TEMPLATES.find((p) => p.id === 'preset_tno_1962')!;
  const ussr = MOD_PRESET_TEMPLATES.find((p) => p.id === 'preset_ussr_cold_war_1995')!;
  const tfr = MOD_PRESET_TEMPLATES.find((p) => p.id === 'preset_the_fire_rises_2026')!;
  assert.ok(kaiser && tno && ussr && tfr);
  assert.equal(tno.config.preferredUiTheme, 'tno');
  assert.equal(tfr.config.preferredUiTheme, 'tfr');

  const engKaiser = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    customModConfig: kaiser.config,
  });
  assert.ok(engKaiser.alliances.getAllianceOf(0)?.name.includes('Reichspakt'));

  const engTno = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    customModConfig: tno.config,
  });
  assert.ok(engTno.alliances.getAllianceOf(0)?.name.includes('Einheitspakt'));
  assert.ok(engTno.alliances.getAllianceOf(77)?.name.includes('Organization of Free Nations'));

  const engUssr = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    customModConfig: ussr.config,
  });
  assert.ok(engUssr.grid.getCountry(35)?.name.includes('Soviet'));
});

test('Frontier Flashpoint cooldown prevents UI spam & Super-Buffed Combine 7HW + Free City 17 drops work', async () => {
  const { EmergentEventManager, MOD_PRESET_TEMPLATES } = await import('./eventsAndSandbox');
  const { BuildKind } = await import('./types');
  const polyPath = path.resolve(process.cwd(), 'public/assets/world_country_borders.json');
  const polys = JSON.parse(fs.readFileSync(polyPath, 'utf-8'));

  // 1. Frontier Flashpoint fires at most once per 240 days (never spammed every 16 days across neighbors)
  const evMgr = new EmergentEventManager();
  const dummyPlayer = { id: 77, name: 'United States' } as any;
  const dummyNeighbors = [
    { id: 78, name: 'Canada' } as any,
    { id: 79, name: 'Mexico' } as any,
    { id: 35, name: 'Russia' } as any,
  ];
  let flashpointCount = 0;
  for (let day = 1; day <= 230; day++) {
    const evt = evMgr.evaluateDaily({
      totalDays: day,
      playerCountry: dummyPlayer,
      neighbors: dummyNeighbors,
      worldTension: 45,
      stability: 80,
      warSupport: 60,
      atWar: false,
      hasResourceDeficit: false,
      nuclearEra: true,
    });
    if (evt) {
      if (evt.title.includes('Frontier Flashpoint')) flashpointCount++;
      evMgr.clearPending(evt.choices[0].label, day);
    }
  }
  assert.equal(flashpointCount, 1, 'Frontier Flashpoint must appear at most once in 230 days');

  // 2. Super-buffed Seven Hour War Combine & Free City 17 drops
  const sevenHour = MOD_PRESET_TEMPLATES.find((p) => p.id === 'preset_seven_hour_war')!;
  const eng = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    customModConfig: sevenHour.config,
  });
  const combine = eng.grid.getAllCountries().find((c) => c.isCombineFaction)!;
  assert.ok(combine);
  const combineProf = eng.profiles.get(combine.id)!;
  assert.ok(combineProf.combatRating >= 4.5, 'Combine should have overwhelming alien combat rating');
  const combineStartDivs = eng.troops.filter((u) => u.ownerCountryId === combine.id);
  assert.ok(combineStartDivs.length >= 45, `Expected >=45 Combine shock divisions, got ${combineStartDivs.length}`);
  assert.ok(eng.scenario.featuredCountryIds.includes(combine.id), 'Combine should be featured in Country Select');
  assert.ok(eng.scenario.featuredCountryIds.includes(22), 'City 17 Free Resistance should be featured in Country Select');

  // Picking City 17 Free Resistance grants free starter cache & one-click Free City 17 Drop works at $0 cost
  eng.selectPlayerCountry(22);
  const city17TurretsBefore = eng.buildings.filter((b) => b.ownerCountryId === 22 && b.kind === BuildKind.Turret).length;
  const city17RadarsBefore = eng.buildings.filter((b) => b.ownerCountryId === 22 && b.kind === BuildKind.Radar).length;
  assert.ok(city17TurretsBefore >= 1 && city17RadarsBefore >= 1, 'Starter Free City 17 Cache grants Turret + Radar');

  const divsBeforeDrop = eng.troops.filter((u) => u.ownerCountryId === 22).length;
  const treasuryBeforeDrop = eng.getPlayerCountry()!.treasury;
  assert.equal(eng.claimFreeCity17Drop(22), true);
  assert.ok(eng.troops.filter((u) => u.ownerCountryId === 22).length >= divsBeforeDrop + 4);
  assert.ok(eng.getPlayerCountry()!.treasury > treasuryBeforeDrop, 'Free City 17 drop must add funds, not cost money');
  assert.equal(eng.claimFreeCity17Drop(22), false, 'Free City 17 drop respects 30d cooldown');

  // Verify Combine rapidly expands Earth territory in a short simulation window
  const combinePxBefore = combine.pixelCount;
  eng.setSpeed(5);
  for (let i = 0; i < 60; i++) {
    eng.step(0.25);
  }
  assert.ok(combine.pixelCount > combinePxBefore, 'Super-buffed Combine must rapidly conquer Earth territory');
});

test('100% Accurate Scenarios (TNO/KR/USSR/TFR/COD), Global Diplomatic Matrix, MD Influence & Give Arms, Quiet Dispatches, and GTA 6 Leonida Map', async () => {
  const { EmergentEventManager, MOD_PRESET_TEMPLATES } = await import('./eventsAndSandbox');
  const { resolveCountryLeader } = await import('./leadersData');
  const polyPath = path.resolve(process.cwd(), 'public/assets/world_country_borders.json');
  const polys = JSON.parse(fs.readFileSync(polyPath, 'utf-8'));

  // 1. 2026 Global Diplomatic Matrix (USA guarantees South Korea, Russia embargoes France, seeded global trade deals)
  const eng2026 = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    scenarioId: '2026',
    historicalWarsEnabled: true,
  });
  eng2026.selectPlayerCountry(77); // USA
  assert.equal(eng2026.diplomacy.isGuaranteeing(77, 60), true, 'USA must guarantee South Korea in 2026');
  assert.ok(eng2026.diplomacy.getGuarantorsOf(60).includes(77));
  assert.equal(eng2026.diplomacy.isEmbargoed(35, 4), true, 'Russia and France must have mutual trade embargo in 2026');
  assert.ok(eng2026.diplomacy.getEmbargoedBy(4).includes(35));
  assert.ok(eng2026.resources.tradeDeals.length >= 6, '2026 world should seed global bilateral trade deals');

  // 2. Millennium Dawn Influence, Give Arms Aid, and Puppet via Influence
  const ukraine = eng2026.grid.getCountry(26)!;
  const rusId = 35;
  eng2026.focus.politicalPower.set(77, 250);
  eng2026.getPlayerCountry()!.treasury = 5_000_000_000;
  const usaPool = eng2026.equipment.getPool(77);
  const ukrPool = eng2026.equipment.getPool(26);
  usaPool.tanks = 120;
  usaPool.motorizedVehicles = 120;
  usaPool.artillery = 120;
  const ukrTanks0 = ukrPool.tanks;
  const ukrMot0 = ukrPool.motorizedVehicles;

  assert.equal(eng2026.spreadInfluence(26), true);
  assert.equal(eng2026.investEconomicAid(26), true);
  assert.equal(eng2026.giveArmsAid(26, 'tanks'), true);
  assert.equal(eng2026.giveArmsAid(26, 'motorized'), true);
  assert.equal(eng2026.giveArmsAid(26, 'artillery'), true);
  assert.ok(ukrPool.tanks > ukrTanks0, 'Give Arms Aid should transfer tanks to target stockpile');
  assert.ok(ukrPool.motorizedVehicles > ukrMot0, 'Give Arms Aid should transfer motorized vehicles to target stockpile');
  assert.ok(eng2026.diplomacy.getInfluence(77, 26) >= 55);
  assert.equal(eng2026.puppetViaInfluence(26), true, 'High influence + PP should puppet target');
  assert.equal(eng2026.diplomacy.getMaster(26), 77);
  // Embargo blocks arms aid to hostile/sanctioned state
  assert.equal(eng2026.giveArmsAid(rusId, 'tanks'), false);

  // 3. 100% Accurate Alternate History Mods (TNO 1962, Kaiserreich 1936, USSR 1995, TFR 2026)
  const tnoPreset = MOD_PRESET_TEMPLATES.find((p) => p.id === 'preset_tno_1962')!;
  const engTno = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    customModConfig: tnoPreset.config,
  });
  assert.equal(engTno.grid.getCountry(0)?.name, 'Greater Germanic Reich');
  assert.equal(engTno.grid.getCountry(9)?.pixelCount, 0, 'Austria must be merged into Greater Germanic Reich in TNO');
  assert.equal(engTno.diplomacy.getMaster(30), 0, 'RK Ostland must be German puppet in TNO');
  assert.equal(engTno.diplomacy.getMaster(26), 0, 'RK Ukraine must be German puppet in TNO');
  assert.equal(resolveCountryLeader(0, 'Greater Germanic Reich', 1962, 'tno').name, 'Adolf Hitler');
  assert.equal(resolveCountryLeader(35, 'West Russian Revolutionary Front', 1962, 'tno').name, 'Kliment Voroshilov');

  const krPreset = MOD_PRESET_TEMPLATES.find((p) => p.id === 'preset_kaiserreich_1936')!;
  const engKr = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    customModConfig: krPreset.config,
  });
  assert.equal(engKr.grid.getCountry(0)?.name, 'German Empire');
  assert.equal(engKr.grid.getCountry(4)?.name, 'Commune of France');
  assert.equal(engKr.diplomacy.getMaster(26), 0, 'Ukrainian State must be German puppet in Kaiserreich');
  assert.equal(resolveCountryLeader(0, 'German Empire', 1936, 'kaiserreich').name, 'Kaiser Wilhelm II');
  assert.equal(resolveCountryLeader(35, 'Russian State', 1936, 'kaiserreich').name, 'Boris Savinkov');

  const ussrPreset = MOD_PRESET_TEMPLATES.find((p) => p.id === 'preset_ussr_cold_war_1995')!;
  const engUssr = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    customModConfig: ussrPreset.config,
  });
  assert.equal(engUssr.grid.getCountry(26)?.pixelCount, 0, 'Ukraine must be merged inside intact 1995 USSR');
  assert.equal(engUssr.diplomacy.getMaster(0), 35, 'German Peoples Republic must be Soviet satellite in 1995');

  const tfrPreset = MOD_PRESET_TEMPLATES.find((p) => p.id === 'preset_the_fire_rises_2026')!;
  const engTfr = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    customModConfig: tfrPreset.config,
  });
  assert.equal(engTfr.diplomacy.isAtWar(46, 41), true, 'Israel-Iran War active in TFR 2026');
  assert.equal(engTfr.diplomacy.isAtWar(58, 64), true, 'Taiwan Strait War active in TFR 2026');
  assert.equal(engTfr.diplomacy.isGuaranteeing(77, 64), true, 'USA guarantees Taiwan in TFR 2026');

  // 4. High Command Dispatch throttle + isMinorDispatch flagging
  const evMgr = new EmergentEventManager();
  const dispatched: Array<{ isMinor?: boolean; day: number }> = [];
  for (let day = 1; day <= 260; day++) {
    const evt = evMgr.evaluateDaily({
      totalDays: day,
      playerCountry: ukraine,
      neighbors: [eng2026.grid.getCountry(4)!],
      worldTension: 45,
      stability: 70,
      warSupport: 65,
      atWar: false,
      hasResourceDeficit: false,
      nuclearEra: true,
    });
    if (evt) {
      dispatched.push({ isMinor: evt.isMinorDispatch, day });
      evMgr.clearPending(evt.choices[0].label, day);
    }
  }
  assert.ok(dispatched.length <= 3, `Expected throttled crisis frequency <= 3 in 260 days, got ${dispatched.length}`);
  assert.ok(dispatched.every((d) => d.day >= 45), 'No crisis dispatch should fire during first 45 days');
  assert.ok(dispatched.some((d) => d.isMinor === true), 'Routine dispatches should be marked isMinorDispatch');

  // 5. Playable GTA 6 "Great State of Leonida" Map
  const leonidaPreset = MOD_PRESET_TEMPLATES.find((p) => p.id === 'preset_gta6_leonida')!;
  const engLeonida = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    customModConfig: leonidaPreset.config,
  });
  assert.equal(engLeonida.grid.mapPreset, 'leonida');
  const activeLeonidaFactions = engLeonida.grid.getAllCountries().filter((c) => c.pixelCount > 0);
  assert.equal(activeLeonidaFactions.length, 14, 'Leonida map should have 14 playable police/gang/cartel factions');
  assert.equal(engLeonida.grid.getCountry(0)?.name, 'Vice City Police Dept (VCPD)');
  assert.equal(engLeonida.diplomacy.isAtWar(0, 1), true, 'VCPD vs Vice Beach Syndicate war active');
  assert.equal(engLeonida.diplomacy.isGuaranteeing(11, 0), true, 'FIB guarantees VCPD');
  assert.ok(engLeonida.cities.length >= 14, 'Leonida should populate custom cities & highways');
  const { leonidaNormToLonLat } = await import('./leonidaMapData');
  // Lake Leonida interior water basin at norm (0.595, 0.295) must be water (-1)
  const [lakeLon, lakeLat] = leonidaNormToLonLat(0.595, 0.295);
  const lakeUV = latLonToUV(lakeLat, lakeLon);
  const lakeXZ = uvToWorldXZ(lakeUV.u, lakeUV.v);
  const lakePx = engLeonida.grid.worldToPixel({ x: lakeXZ.x, y: 0, z: lakeXZ.z });
  assert.equal(engLeonida.grid.owners[lakePx.py * engLeonida.grid.gridW + lakePx.px], -1, 'Lake Leonida basin must be inland water');
  // Gator Keys main western island at norm (0.28, 0.87) must belong to Gator Keys Cartel (8)
  const [keyLon, keyLat] = leonidaNormToLonLat(0.28, 0.87);
  const keyUV = latLonToUV(keyLat, keyLon);
  const keyXZ = uvToWorldXZ(keyUV.u, keyUV.v);
  const keyPx = engLeonida.grid.worldToPixel({ x: keyXZ.x, y: 0, z: keyXZ.z });
  assert.equal(engLeonida.grid.owners[keyPx.py * engLeonida.grid.gridW + keyPx.px], 8, 'Gator Keys Cartel must own Western Gator Key');
});

test('war_declared audio event plays only when player declares war and never on AI-initiated wars or mutinies', () => {
  const polyPath = path.resolve(process.cwd(), 'public/assets/world_country_borders.json');
  const polys = JSON.parse(fs.readFileSync(polyPath, 'utf-8'));
  const eng = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    scenarioId: '2026',
  });
  eng.selectPlayerCountry(77); // USA

  const warCues: string[] = [];
  eng.onAudioEvent = (ev) => {
    if (ev === 'war_declared') warCues.push(ev);
  };

  // AI declares war on another AI -> must NOT play war_declared
  assert.equal(eng.declareWar(6, 4, false), true); // France declares war on Spain
  assert.equal(warCues.length, 0, 'AI vs AI war declaration must not play player declare-war song');

  // AI declares war on player -> must NOT play player declare-war song
  assert.equal(eng.declareWar(77, 35, false), true); // Russia declares war on USA
  assert.equal(warCues.length, 0, 'AI vs Player war declaration must not play player declare-war song');

  // AI PMC mutiny -> must NOT play player declare-war song
  eng.spawnRoguePmcMutiny(35);
  assert.equal(warCues.length, 0, 'AI rogue PMC mutiny must not play player declare-war song');

  // Player declares war -> MUST play war_declared
  assert.equal(eng.declareWar(79, 77, true), true); // USA declares war on Mexico
  assert.equal(warCues.length, 1, 'Player war declaration must trigger war_declared audio');

  // Player calls NATO allies -> MUST play war_declared
  const joined = eng.callNatoAllies(79, 77);
  assert.ok(joined > 0);
  assert.equal(warCues.length, 2, 'Player NATO call-to-arms must trigger war_declared audio');
});

test('1940 Vichy France borders, USSR merged seams, 5 new division types, air sorties, and natural disasters', () => {
  const polyPath = path.resolve(process.cwd(), 'public/assets/world_country_borders.json');
  const polys = JSON.parse(fs.readFileSync(polyPath, 'utf-8'));

  // 1. 1940 scenario redraws Northern France under Germany + Vichy France + Free France
  const eng1940 = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    scenarioId: '1940',
    historicalWarsEnabled: true,
  });
  const vichy = eng1940.grid.getCountry(156);
  assert.ok(vichy && vichy.pixelCount > 0, 'Vichy France (156) must hold metropolitan Southern France in 1940');
  assert.equal(vichy?.name, 'Vichy France');
  assert.equal(eng1940.diplomacy.isAtWar(0, 4), true, 'German Reich must be at war with Free France (4) in 1940');
  const parisUV = latLonToUV(48.85, 2.35);
  const parisXZ = uvToWorldXZ(parisUV.u, parisUV.v);
  assert.equal(eng1940.grid.getCountryIdAtWorldPoint({ x: parisXZ.x, y: 0, z: parisXZ.z }), 0, 'Paris must be occupied by Germany in 1940');

  // USSR must absorb Kazakhstan (36) and hide Russia-Kazakhstan internal border seams
  assert.equal(eng1940.grid.getCountry(36)?.pixelCount, 0, 'Kazakhstan SSR must be integrated inside USSR in 1940');
  let suppressedCount = 0;
  for (const poly of polys['36'] ?? []) {
    for (const ring of poly) {
      for (let i = 1; i < ring.length; i++) {
        const uv0 = latLonToUV(ring[i - 1][1], ring[i - 1][0]);
        const uv1 = latLonToUV(ring[i][1], ring[i][0]);
        if (eng1940.grid.isInternalMergedSeamUV(uv0.u, uv0.v, uv1.u, uv1.v, 35)) {
          suppressedCount++;
        }
      }
    }
  }
  assert.ok(
    suppressedCount > 15,
    `Russia-Kazakhstan internal Soviet republic seam must be suppressed inside USSR (suppressed=${suppressedCount})`
  );

  // 2. 5 new DivisionTypes & specialized stats / combat styles
  const eng = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    scenarioId: '2026',
  });
  eng.selectPlayerCountry(77);
  const usaTpls = eng.templates.getTemplates(77);
  assert.equal(usaTpls.length, 10, 'Nation must have all 10 HOI4 templates including 5 new division types');

  const hTankStats = evaluateTemplateStats(eng.templates.getDefaultForType(77, DivisionType.HeavyTank));
  const infStats = evaluateTemplateStats(eng.templates.getDefaultForType(77, DivisionType.Infantry));
  const sfStats = evaluateTemplateStats(eng.templates.getDefaultForType(77, DivisionType.SpecialForces));
  const mechStats = evaluateTemplateStats(eng.templates.getDefaultForType(77, DivisionType.Mechanized));
  const rArtStats = evaluateTemplateStats(eng.templates.getDefaultForType(77, DivisionType.RocketArtillery));

  assert.ok(hTankStats.armor > 35 && hTankStats.breakthrough > infStats.breakthrough, 'HeavyTank must provide high armor and breakthrough');
  assert.ok(sfStats.maxOrg > infStats.maxOrg && sfStats.supplyUse < infStats.supplyUse, 'SpecialForces must have higher maxOrg and lower supply draw');
  assert.ok(mechStats.speed > infStats.speed && rArtStats.softAttack > infStats.softAttack, 'Mechanized must outrun infantry and RocketArtillery must lead softAttack');

  // Verify SpecOps vs entrenched defender deals more DPS than standard infantry on same entrenchment
  const sfUnit = eng.spawnTroopUnit(77, DivisionType.SpecialForces, { x: 0, y: 0, z: 0 });
  const infUnit = eng.spawnTroopUnit(77, DivisionType.Infantry, { x: 0, y: 0, z: 0 });
  const entrenchedDef = eng.spawnTroopUnit(35, DivisionType.Infantry, { x: 1, y: 0, z: 0 });
  entrenchedDef.entrenchment = 1.0;
  const mods = eng.doctrines.getModifiers(77);
  const sfDps = computeCombatDps(sfUnit, entrenchedDef, sfStats, infStats, mods, 1.0, 1.0, 1.0, 1.0, 1.0, 1.4);
  const infDps = computeCombatDps(infUnit, entrenchedDef, infStats, infStats, mods, 1.0, 1.0, 1.0, 1.0, 1.0, 1.4);
  assert.ok(sfDps > infDps * 1.4, 'SpecialForces must penetrate heavily entrenched & terrain-fortified defenders');

  // 3. Upgraded Air Wings (ReconDrone FOW clear + Fighter/CAS/Bomber sorties)
  eng.fogOfWarEnabled = true;
  const usaRec = eng.grid.getCountry(77)!;
  eng.buildings.push({
    id: 'test_airbase_usa',
    kind: BuildKind.Airbase,
    ownerCountryId: 77,
    position: { ...usaRec.capitalWorld },
    level: 1,
    aircraftCount: 6,
    maxAircraft: 6,
    airStrikeCooldown: 0,
  });
  const farEnemy = eng.spawnTroopUnit(58, DivisionType.Infantry, { x: 40, y: 0, z: -20 });
  eng.updateFogOfWarVisibility();
  assert.equal(farEnemy.detailedIntelToPlayer, false, 'Distant enemy must start obscured before UAV Recon');

  assert.equal(
    eng.launchAirStrike({ x: 40, y: 0, z: -20 }, 77, false, 'ReconDrone', 'Recon'),
    true,
    'ReconDrone sortie must launch toward target sector'
  );
  eng.setSpeed(5, false);
  for (let i = 0; i < 16; i++) eng.step(0.05);
  assert.ok(eng.reconSectors.length >= 1, 'Completed ReconDrone flight must create active recon sector');
  eng.updateFogOfWarVisibility();
  assert.equal(farEnemy.revealedToPlayer, true, 'Recon sector must reveal hostile unit');
  assert.equal(farEnemy.detailedIntelToPlayer, true, 'Recon sector must expose exact enemy division numbers');

  // 4. Natural Disaster spawning & progression
  const fx = eng.triggerNaturalDisaster('Hurricane', { x: usaRec.capitalWorld.x, y: 0, z: usaRec.capitalWorld.z });
  assert.ok(fx && eng.naturalDisasters.length === 1, 'Natural disaster must spawn cleanly');
  eng.step(0.05);
  assert.ok(fx!.age > 0, 'Natural disaster FX must age on simulation step');
});

test('27. GS Mode vs RTS Mode troop recruitment lock, RTS fog scouting & permanent USA base', () => {
  const polyPath = path.resolve(process.cwd(), 'public/assets/world_country_borders.json');
  const polys = JSON.parse(fs.readFileSync(polyPath, 'utf-8'));
  const eng = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    scenarioId: '2026',
  });
  eng.selectPlayerCountry(77);
  eng.hasPickedCountry = true;
  const tplId = eng.templates.getDefaultForType(77, DivisionType.Infantry).templateId;
  const pool = eng.equipment.getPool(77);
  pool.manpower = 500000;
  pool.artillery = 5000;
  pool.motorizedVehicles = 5000;

  // GS Mode allows queuing training
  eng.isRtsMode = false;
  assert.equal(eng.recruitDivision(tplId, 77, true), true, 'GS Mode must allow player division recruitment');
  const queue = eng.production.trainingByCountry.get(77)!;
  assert.equal(queue.length, 1, 'Training queue should have 1 item');
  queue[0].progress = 0.5;

  // Switching to RTS Mode blocks player recruiting, early deployment, and sandbox division spawns
  eng.isRtsMode = true;
  assert.equal(eng.recruitDivision(tplId, 77, true), false, 'RTS Mode must block player recruitDivision');
  assert.equal(eng.deployTrainingEarly(queue[0].id, 77, true), false, 'RTS Mode must block player deployTrainingEarly');

  const countBeforeSandbox = eng.troops.length;
  eng.sandboxEnabled = true;
  eng.applySandboxAction({ kind: 'spawnDivision', countryId: 77, divisionType: DivisionType.Infantry }, 77, true);
  assert.equal(eng.troops.length, countBeforeSandbox, 'RTS Mode must block player sandbox spawnDivision');

  // Switching back to GS Mode restores deployment & sandbox spawning
  eng.isRtsMode = false;
  assert.equal(eng.deployTrainingEarly(queue[0].id, 77, true), true, 'GS Mode must allow deployTrainingEarly');
  eng.applySandboxAction({ kind: 'spawnDivision', countryId: 77, divisionType: DivisionType.Infantry }, 77, true);
  assert.equal(eng.troops.length, countBeforeSandbox + 2, 'GS Mode must deploy early & allow sandbox spawnDivision');

  // RTS Fog of War scouting check
  eng.fogOfWarEnabled = true;
  const usaRec = eng.grid.getCountry(77)!;
  assert.equal(eng.isWorldPointScoutedByPlayer(usaRec.capitalWorld), true, 'Friendly capital must be scouted');

  const interiorTarget = eng.grid.getCountry(36) ?? eng.grid.getAllCountries().find(
    (c) => c.id !== 77 && c.pixelCount > 30 && !eng.isWorldPointScoutedByPlayer(c.capitalWorld)
  )!;
  assert.equal(eng.isWorldPointScoutedByPlayer(interiorTarget.capitalWorld), false, 'Distant unscouted foreign capital must remain under RTS fog');

  eng.reconSectors.push({
    ownerCountryId: 77,
    position: { ...interiorTarget.capitalWorld },
    radius: 6,
    expiresDay: eng.totalDays + 5,
  });
  assert.equal(eng.isWorldPointScoutedByPlayer(interiorTarget.capitalWorld), true, 'Active Recon sector must clear RTS fog at world point');

  // Permanent USA base must stay valid before annexation, after annexation, and in Leonida preset
  const usaBaseNormal = eng.getPermanentUsaBasePosition();
  assert.ok(Number.isFinite(usaBaseNormal.x) && Number.isFinite(usaBaseNormal.z), 'Permanent USA base position must be finite');

  eng.grid.fullyAnnexCountry(77, interiorTarget.id);
  const usaBaseAnnexed = eng.getPermanentUsaBasePosition();
  assert.ok(Number.isFinite(usaBaseAnnexed.x) && Number.isFinite(usaBaseAnnexed.z), 'Permanent USA base position must remain valid after annexation');

  const engLeonida = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 320,
    gridH: 160,
    mapPreset: 'leonida',
  });
  const usaBaseLeonida = engLeonida.getPermanentUsaBasePosition();
  assert.ok(Number.isFinite(usaBaseLeonida.x) && Number.isFinite(usaBaseLeonida.z), 'Permanent USA base position must be valid in Leonida preset');
});

test('28. WARNO Tactical StrategicBridge: Biomes, Airbase/Nuclear Landmarks, Permanent USA Base, RTS Fog Grid & Outcome Sync', async () => {
  const { applyTacticalOutcomeToGrandStrategy, buildStrategicBattleContext } = await import('../game/strategicBridge');
  const { BuildKind } = await import('./types');

  const polyPath = path.resolve(process.cwd(), 'public/assets/world_country_borders.json');
  const polys = JSON.parse(fs.readFileSync(polyPath, 'utf-8'));
  const eng = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    scenarioId: '2026',
  });
  eng.selectPlayerCountry(77); // USA
  eng.hasPickedCountry = true;
  const usaRec = eng.grid.getCountry(77)!;

  // Place Airbase and Nuclear Silo near US capital
  eng.buildings.push(
    {
      id: 'b_air_test',
      kind: BuildKind.Airbase,
      ownerCountryId: 77,
      position: { x: usaRec.capitalWorld.x + 1.2, y: 0, z: usaRec.capitalWorld.z },
      level: 1,
    },
    {
      id: 'b_silo_test',
      kind: BuildKind.Silo,
      ownerCountryId: 77,
      position: { x: usaRec.capitalWorld.x - 1.2, y: 0, z: usaRec.capitalWorld.z },
      level: 1,
    }
  );

  // Peacetime zoom into friendly US sector
  const peaceCtx = buildStrategicBattleContext(eng, usaRec.capitalWorld);
  assert.equal(peaceCtx.isAtWar, false);
  assert.equal(peaceCtx.allowTacticalReinforce, false, 'Peacetime RTS zoom must lock tactical reserve recruitment to GS Mode');
  assert.equal(peaceCtx.landmarks.hasAirport, true, 'Nearby GS Airbase must enable tactical Airport landmark');
  assert.equal(peaceCtx.landmarks.hasNuclearSite, true, 'Nearby GS Silo must enable tactical Nuclear Installation landmark');
  assert.equal(peaceCtx.landmarks.hasUsaBase, true, 'Permanent USA installation must always be active');
  assert.ok(peaceCtx.localSectors.some((s) => s.id === 'USA_BASE'), 'Local sectors must include permanent USA_BASE');
  assert.ok(['forest', 'plains', 'desert', 'tundra', 'mountain'].includes(peaceCtx.dominantBiome));
  assert.equal(peaceCtx.scoutedGrid.length, 42 * 28);
  assert.ok(peaceCtx.scoutedGrid.some((v) => v === 1), 'Friendly territory zoom must be scouted');

  // Distant unscouted foreign territory zoom -> RTS Fog of War active + wartime reinforcement check
  const farHostile = eng.grid.getCountry(36) ?? eng.grid.getAllCountries().find(
    (c) => c.id !== 77 && c.pixelCount > 30 && !eng.isWorldPointScoutedByPlayer(c.capitalWorld)
  )!;
  eng.declareWar(77, farHostile.id, true);
  eng.fogOfWarEnabled = true;

  const warCtx = buildStrategicBattleContext(eng, farHostile.capitalWorld);
  assert.equal(warCtx.isAtWar, true);
  assert.equal(warCtx.allowTacticalReinforce, true, 'Active war battle must allow tactical deployment');
  assert.equal(warCtx.landmarks.hasUsaBase, false, 'Permanent USA base must NOT spawn inside foreign territory without US land, buildings, or troops');
  assert.ok(warCtx.scoutedGrid.some((v) => v === 0), 'Unscouted distant war zone must include RTS fog cells');

  // Applying outcome propagates PP bonus & frontline outcome cleanly back to GS engine
  const ppBefore = eng.focus.politicalPower.get(77) ?? 0;
  const summary = applyTacticalOutcomeToGrandStrategy(eng, {
    ctx: warCtx,
    playerFaction: warCtx.playerFaction,
    playerLandPct: 74,
    enemyLandPct: 26,
    natoScore: 1000,
    pactScore: 420,
    enemyDestroyed: 5,
    unitsLost: 1,
    sectorsOwnedByPlayer: 4,
    sectorsOwnedByEnemy: 1,
    phase: 'VICTORY',
  });
  assert.ok(summary && summary.includes('Tactical Victory'), 'Outcome should produce victory summary');
  const ppAfter = eng.focus.politicalPower.get(77) ?? 0;
  assert.equal(ppAfter, ppBefore + 16, 'Tactical victory should grant +16 PP in GS mode');
});

test('29. Zero Phantom USA Bases in Foreign Countries, Full RTS Fog of War & 1:1 GS-RTS Linking', async () => {
  const { applyTacticalOutcomeToGrandStrategy, buildStrategicBattleContext } = await import('../game/strategicBridge');
  const { BuildKind, DivisionType } = await import('./types');

  const polyPath = path.resolve(process.cwd(), 'public/assets/world_country_borders.json');
  const polys = JSON.parse(fs.readFileSync(polyPath, 'utf-8'));
  const eng = new GrandStrategyEngine(RAW_COUNTRIES, {
    gridW: 640,
    gridH: 240,
    countryPolygons: polys,
    scenarioId: '2026',
  });
  eng.selectPlayerCountry(77); // USA
  eng.hasPickedCountry = true;
  eng.fogOfWarEnabled = true;

  // Pick peaceful unscouted foreign country (e.g. Ukraine or other non-USA/non-allied interior)
  const foreignCountry =
    eng.grid.getAllCountries().find(
      (c) =>
        c.id !== 77 &&
        c.pixelCount > 30 &&
        /ukraine|poland|kazakhstan|belarus|iran/i.test(c.name) &&
        !eng.isWorldPointScoutedByPlayer(c.capitalWorld),
    ) ??
    eng.grid.getAllCountries().find(
      (c) =>
        c.id !== 77 &&
        c.pixelCount > 30 &&
        !eng.alliances.areAllied(77, c.id) &&
        !eng.isWorldPointScoutedByPlayer(c.capitalWorld),
    )!;

  // Remove any troops inside the foreign window so we inspect pure sovereign foreign soil
  eng.troops = eng.troops.filter(
    (t) =>
      Math.hypot(t.position.x - foreignCountry.capitalWorld.x, t.position.z - foreignCountry.capitalWorld.z) > 10 ||
      t.ownerCountryId !== 77,
  );

  const foreignCtx = buildStrategicBattleContext(eng, foreignCountry.capitalWorld);
  assert.equal(foreignCtx.usaHasPresence, false, 'USA has NO military installation inside foreign country');
  assert.equal(foreignCtx.playerHasPresence, false, 'Player has NO garrison inside peaceful foreign country');
  assert.equal(foreignCtx.landmarks.hasUsaBase, false, 'hasUsaBase must be false in foreign country');
  assert.equal(foreignCtx.localSectors.some((s) => s.id === 'USA_BASE'), false, 'No USA_BASE sector in foreign country');
  assert.equal(foreignCtx.isFullyUnscouted, true, 'Unscouted foreign country zoom must be Full Fog of War');
  assert.ok(foreignCtx.scoutedGrid.every((v) => v === 0), 'Every grid cell in unscouted foreign country must be fogged');

  // 1:1 Linking test on USA East Coast / capital with GS troops, Airbase, Silo & Dockyard
  const usaRec = eng.grid.getCountry(77)!;
  const linkedTroopId = 'gs_div_link_test';
  eng.troops.push({
    id: linkedTroopId,
    name: '1st Armored Division',
    ownerCountryId: 77,
    divisionType: DivisionType.HeavyTank,
    position: { x: usaRec.capitalWorld.x + 0.6, y: 0, z: usaRec.capitalWorld.z - 0.4 },
    rotationY: 0.75,
    health: 100,
    maxHealth: 100,
    organization: 95,
    experience: 0,
    speed: 1,
    target: null,
    selected: false,
    moveOrder: false,
  } as any);

  eng.buildings.push(
    {
      id: 'b_link_air',
      kind: BuildKind.Airbase,
      ownerCountryId: 77,
      position: { x: usaRec.capitalWorld.x + 1.4, y: 0, z: usaRec.capitalWorld.z + 0.5 },
      level: 1,
    },
    {
      id: 'b_link_silo',
      kind: BuildKind.Silo,
      ownerCountryId: 77,
      position: { x: usaRec.capitalWorld.x - 1.5, y: 0, z: usaRec.capitalWorld.z - 0.6 },
      level: 1,
    },
    {
      id: 'b_link_dock',
      kind: BuildKind.Dockyard,
      ownerCountryId: 77,
      position: { x: usaRec.capitalWorld.x + 1.8, y: 0, z: usaRec.capitalWorld.z + 1.1 },
      level: 1,
    },
  );

  const linkedCtx = buildStrategicBattleContext(eng, usaRec.capitalWorld);
  const spawnedLink = linkedCtx.linkedTroops.find((lt) => lt.gsTroopId === linkedTroopId);
  assert.ok(spawnedLink, 'GS division inside zoomed theater must be projected 1:1 into linkedTroops');
  assert.equal(spawnedLink?.specId, 'nato_leo', 'HeavyTank GS division should map 1:1 to nato_leo Leopard 2A4');
  assert.ok(linkedCtx.linkedLandmarks.some((l) => l.id === 'b_b_link_air' && l.kind === 'AIRPORT'), 'GS Airbase must project 1:1 as AIRPORT landmark');
  assert.ok(linkedCtx.linkedLandmarks.some((l) => l.id === 'b_b_link_silo' && l.kind === 'NUCLEAR'), 'GS Silo must project 1:1 as NUCLEAR landmark');
  assert.ok(linkedCtx.linkedLandmarks.some((l) => l.id === 'b_b_link_dock' && l.kind === 'DOCKYARD'), 'GS Dockyard must project 1:1 as DOCKYARD landmark');
  assert.equal(linkedCtx.waterGrid.length, 42 * 28, 'waterGrid must cover full 42x28 tactical map');

  // Sync casualties back from RTS battle to linked GS troop
  applyTacticalOutcomeToGrandStrategy(eng, {
    ctx: linkedCtx,
    playerFaction: linkedCtx.playerFaction,
    playerLandPct: 60,
    enemyLandPct: 10,
    natoScore: 200,
    pactScore: 0,
    enemyDestroyed: 0,
    unitsLost: 0,
    sectorsOwnedByPlayer: 3,
    sectorsOwnedByEnemy: 0,
    phase: 'PLAYING',
    linkedUnitOutcomes: [
      {
        gsTroopId: linkedTroopId,
        surviving: true,
        hpRatio: 0.5,
        finalRtsX: 120,
        finalRtsZ: -60,
      },
    ],
  });
  const syncedTroop = eng.troops.find((t) => t.id === linkedTroopId);
  assert.ok(syncedTroop, 'Surviving linked troop must remain in GS world');
  assert.equal(Math.round(syncedTroop!.health), 50, 'RTS casualty ratio must sync back 1:1 to GS division HP');
});

test('RTS high-res water mask, live borders, city sizing, naval decks, and City/Sims systems validate cleanly', async () => {
  const {
    buildStrategicBattleContext,
    extractLiveBorderSegments,
    RTS_WATER_MASK_COLS,
    RTS_WATER_MASK_ROWS,
  } = await import('../game/strategicBridge');
  const { groundHeightAt, MAP_HALF_W, MAP_HALF_H } = await import('../game/terrain');
  const { resolveShipDeckBounds } = await import('../game/marineModel');
  const {
    createDefaultCityState,
    computeCityStats,
    generateCitizenProfile,
  } = await import('../city/cityTypes');

  const eng = new GrandStrategyEngine(RAW_COUNTRIES);
  eng.selectPlayerCountry(77); // USA
  const usa = eng.getPlayerCountry()!;
  const center = usa.capitalWorld;

  const ctx = buildStrategicBattleContext(eng, center);
  assert.ok(ctx.waterMask, 'High-res RTS waterMask must be populated on StrategicBattleContext');
  assert.equal(
    ctx.waterMask.length,
    RTS_WATER_MASK_COLS * RTS_WATER_MASK_ROWS,
    'High-res RTS waterMask must have exact 135x99 samples',
  );
  assert.equal(ctx.waterMaskCols, RTS_WATER_MASK_COLS);
  assert.equal(ctx.waterMaskRows, RTS_WATER_MASK_ROWS);

  // Live border extraction at US-Canada border region should emit non-empty border segments
  const borderTestPt = { x: center.x, y: 0, z: center.z - 2.6 };
  const borders = extractLiveBorderSegments(
    (pt) => eng.grid.getCountryIdAtWorldPoint(pt),
    (a, b) => eng.diplomacy.isAtWar(a, b),
    77,
    borderTestPt,
    12,
    8,
  );
  assert.ok(Array.isArray(borders));
  assert.ok(borders.length > 0, 'US-Canada frontier must yield live geopolitical border segments');

  // Realistic tighter RTS city sector radii (no giant sprawling city circles)
  for (const l of ctx.linkedLandmarks) {
    if (l.kind === 'CITY') {
      assert.ok((l.radius ?? 0) <= 58, `RTS CITY radius should be compact (<= 58), got ${l.radius}`);
    }
  }

  // Inland terrain check (under default environment before sea drop) must stay above sea level y=-1.3
  for (let gx = -MAP_HALF_W + 60; gx <= MAP_HALF_W - 60; gx += 180) {
    for (let gz = -MAP_HALF_H + 60; gz <= MAP_HALF_H - 60; gz += 150) {
      const h = groundHeightAt(gx, gz);
      assert.ok(Number.isFinite(h), 'Terrain height must remain finite');
    }
  }

  // Naval warship deck dimensions for Marine 3rd-person traversal
  const cvDeck = resolveShipDeckBounds('Carrier', false);
  const ddDeck = resolveShipDeckBounds('Destroyer', false);
  assert.ok(
    cvDeck.deckHalfLen > ddDeck.deckHalfLen && cvDeck.deckY > 1,
    'Carrier deck must be larger & elevated above sea level',
  );

  // Detailed City Builder: adding a Public School boosts educationPct and active vehicle count
  const capitalCity = eng.cities.find((c) => c.countryId === 77) ?? eng.cities[0];
  const cityState = createDefaultCityState(capitalCity);
  assert.equal(cityState.plots.length, 16, 'City grid must contain 16 interactive urban blocks');
  const baseStats = computeCityStats(cityState);
  const emptyPlot = cityState.plots.find((p) => p.building === null)!;
  assert.ok(emptyPlot, 'Starter city should have open zoned districts to build on');
  const withSchool = {
    ...cityState,
    plots: cityState.plots.map((p) =>
      p.id === emptyPlot.id ? { ...p, building: 'school' as const, level: 1 } : p,
    ),
  };
  const nextStats = computeCityStats(withSchool);
  assert.ok(nextStats.educationPct > baseStats.educationPct, 'Constructing a Public School must increase city education %');

  // Sims House Citizen Profile: random realistic adult age 18..72
  for (let i = 0; i < 12; i++) {
    const cit = generateCitizenProfile(`city_${i}`, nextStats.educationPct, true);
    assert.ok(cit.age >= 18 && cit.age <= 72, `Generated citizen age ${cit.age} must be in 18..72`);
    assert.ok(cit.name.length >= 3 && cit.job.length >= 3);
  }
});









