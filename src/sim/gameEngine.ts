// ============================================================================
// gameEngine.ts — Unified Pure Simulation Engine (1:1 Unity Manager Orchestrator)
// Combines: GameTimeManager, TroopUnit, ArmyGroupManager, Frontline Borders,
// Spatial Hash Combat & Fog-of-War, Scenarios (1890-2026), AIManager,
// Navy/Airforce, Nuclear Missiles + ADF Interception, ConferenceManager,
// Civil War Splitting & Reunification, and Multiplayer Command Sync.
// Zero DOM / Three.js dependencies so it runs identically in browser & node:test.
// ============================================================================

import {
  AllianceManager,
  CABINET_ADVISORS,
  DiplomacyManager,
  IDEOLOGY_NAMES,
  PeaceConferenceState,
  PoliticalStabilityManager,
} from './diplomacyAndPolitics';
import {
  BUILD_COSTS,
  CONSCRIPTION_LAWS,
  ConstructionQueueManager,
  ECONOMY_LAWS,
  LawsManager,
  PersonnelRosterManager,
  ProductionAndTrainingManager,
  ResearchManager,
  ResourceAndTradeManager,
  TRADE_LAWS,
  validateBuildingPlacement,
} from './economyAndIndustry';
import { EmergentEventManager, validateCustomModConfig } from './eventsAndSandbox';
import { FocusTreeManager, NationalDecision } from './focusTree';
import {
  computeBattleBubbleScore,
  computeCombatDps,
  DoctrineManager,
  EquipmentManager,
  evaluateTemplateStats,
  getMilitaryProfile,
  getTemplateEquipmentCost,
  HOI4TemplateManager,
} from './militaryBalance';
import type { GameCommandPayload } from './multiplayerProtocol';
import { latLonToWorldXZ } from './countryGeoData';
import {
  computeFleetMaxHp,
  computeFleetStats,
  createEmptyComposition,
  NavyDockyardManager,
  pickFlagshipClass,
  SHIP_CLASS_SPECS,
  sumFleetShips,
} from './navalSystem';
import {
  INTEL_OP_SPECS,
  IntelligenceManager,
  NuclearProgramManager,
  REAL_NUCLEAR_TRIAD_SPECS,
} from './nuclearAndIntel';
import { SCENARIOS, ScenarioDefinition } from './scenarios';
import { SPACE_MISSIONS, SpaceProgramManager } from './spaceProgram';
import { StrategicNavigation } from './strategicNavigation';
import {
  AiAggressionLevel,
  AirMissionType,
  AirStrikeFlight,
  AirUnitClass,
  ArmyGroupState,
  AutoInvasionType,
  BorderFrontlineOverlay,
  BuildKind,
  BuildingEntity,
  CityRecord,
  ConscriptionLawId,
  CountryRecord,
  CustomModScenarioConfig,
  CwIdeology,
  DefconLevel,
  DifficultyId,
  DivisionType,
  EconomyLawId,
  FogIntensityMode,
  FrontlineStance,
  GameModeId,
  GroupTask,
  IntelOpType,
  MapExplosion,
  MapMode,
  MilitaryProfile,
  MissileFlight,
  NaturalDisasterFx,
  NaturalDisasterKind,
  NavalMissionType,
  NavyFleetState,
  NuclearBomberWing,
  NuclearDoctrine,
  NuclearPlatformType,
  NuclearSubmarineUnit,
  RadiationZone,
  RailwayLink,
  RawCountryJsonEntry,
  ResourceType,
  SandboxActionPayload,
  ScenarioId,
  ShipClassType,
  SimScalingMode,
  SpaceLaunchVisual,
  SpaceMissionKind,
  SupportCompanyType,
  TechBranch,
  TradeLawId,
  TroopState,
  TroopUnitState,
  Vec3,
  WorldEventBanner,
} from './types';
import { buildLeonidaCitiesAndRailways } from './leonidaMapData';
import { buildCitiesAndRailwaysForWorld, createRailwayLink } from './worldCitiesData';
import { WorldMapGrid, WorldMapGridConfig } from './worldMapGrid';

export type PauseReason = 'manual' | 'conference' | 'civilwar' | 'gameover' | 'countryselect';
export type AudioCue =
  | 'nuclear_launch'
  | 'explosion'
  | 'war_declared'
  | 'focus_done'
  | 'click'
  | 'select_unit'
  | 'move_order'
  | 'attack_order'
  | 'retreat_order'
  | 'peace_signed'
  | 'un_intervention'
  | 'occupation_zone';

export interface CivilWarChoiceModalState {
  parentCountryId: number;
  parentCountryName: string;
  loyalistId: number;
  loyalistName: string;
  loyalistPercent: number;
  rebelId: number;
  rebelName: string;
  rebelIdeologyName: string;
  rebelPercent: number;
}

export interface EngineConfig extends WorldMapGridConfig {
  scenarioId?: ScenarioId;
  gameMode?: GameModeId;
  difficulty?: DifficultyId;
  aiAggression?: AiAggressionLevel;
  aiEconomyScale?: number;
  fogOfWarEnabled?: boolean;
  fogIntensity?: FogIntensityMode;
  historicalWarsEnabled?: boolean;
  humanControlledCountryIds?: number[];
  customModConfig?: CustomModScenarioConfig | null;
}

const SPATIAL_CELL_SIZE = 5.0;

function spatialKey(cx: number, cz: number): number {
  return (cx + 128) * 1024 + (cz + 128);
}

export class GrandStrategyEngine {
  public readonly grid: WorldMapGrid;
  public readonly nav: StrategicNavigation;
  public readonly equipment = new EquipmentManager();
  public readonly templates = new HOI4TemplateManager();
  public readonly doctrines = new DoctrineManager();
  public readonly production = new ProductionAndTrainingManager();
  public readonly laws = new LawsManager();
  public readonly resources = new ResourceAndTradeManager();
  public readonly construction = new ConstructionQueueManager();
  public readonly research = new ResearchManager();
  public readonly roster = new PersonnelRosterManager();
  public readonly alliances = new AllianceManager();
  public readonly diplomacy = new DiplomacyManager();
  public readonly politics = new PoliticalStabilityManager();
  public readonly nuclear = new NuclearProgramManager();
  public readonly intel = new IntelligenceManager();
  public readonly focus = new FocusTreeManager();
  public readonly events = new EmergentEventManager();
  public readonly spaceProgram = new SpaceProgramManager();
  public readonly navyManager = new NavyDockyardManager();

  public readonly gameMode: GameModeId;
  public readonly scenario: ScenarioDefinition;
  public readonly scenarioId: ScenarioId;
  public readonly difficulty: DifficultyId;
  public fogOfWarEnabled: boolean;
  public readonly historicalWarsEnabled: boolean;
  public readonly humanControlledCountryIds = new Set<number>();

  public customModConfig: CustomModScenarioConfig | null = null;
  public customYearOverride: number | null = null;
  public aiAggression: AiAggressionLevel = 'balanced';
  public aiEconomyScale = 1.0;
  public fogIntensity: FogIntensityMode = 'deep';
  public sandboxEnabled = false;
  public sandboxInstantBuild = false;
  public sandboxInstantResearch = false;
  public sandboxAiPaused = false;
  public activeTerritoryBrushCountryId: number | null = null;
  public territoryBrushRadius = 2;
  public railBuildSourceCityId: string | null = null;

  public readonly profiles = new Map<number, MilitaryProfile>();
  public troops: TroopUnitState[] = [];
  public armyGroups: ArmyGroupState[] = [];
  public buildings: BuildingEntity[] = [];
  public cities: CityRecord[] = [];
  public railwayLinks: RailwayLink[] = [];
  public nuclearSubs: NuclearSubmarineUnit[] = [];
  public nuclearBombers: NuclearBomberWing[] = [];
  public radiationZones: RadiationZone[] = [];
  public spaceLaunches: SpaceLaunchVisual[] = [];
  public missiles: MissileFlight[] = [];
  public airStrikes: AirStrikeFlight[] = [];
  public naturalDisasters: NaturalDisasterFx[] = [];
  public reconSectors: Array<{ ownerCountryId: number; position: Vec3; radius: number; expiresDay: number }> = [];
  private lastNaturalDisasterDay = 95;
  public selectedAirUnitClass: AirUnitClass = 'CAS';
  public selectedAirMission: AirMissionType = 'GroundSupport';
  public fleets: NavyFleetState[] = [];
  public explosions: MapExplosion[] = [];
  public eventBanners: WorldEventBanner[] = [];
  public defconLevel: DefconLevel = 5;
  public activeNuclearPlatform: NuclearPlatformType = 'Silo';
  public selectedSubId: string | null = null;
  public subPatrolTargetingId: string | null = null;
  public selectedFleetId: string | null = null;
  public fleetMoveTargetingId: string | null = null;
  public isRtsMode = false;

  // Spatial Hash Grid rebuilt per tick for O(1) combat & FOW lookup
  private readonly spatialUnits = new Map<number, TroopUnitState[]>();
  private readonly spatialLogistics = new Map<number, Array<{ x: number; z: number; ownerId: number; isCity: boolean }>>();
  private readonly spatialBunkers = new Map<number, BuildingEntity[]>();
  private lastSpatialInfraCount = -1;
  private lastSpatialCitiesCount = -1;
  private readonly armyGroupById = new Map<number, ArmyGroupState>();
  private readonly troopByIdScratch = new Map<string, TroopUnitState>();
  private readonly tickGenSkillCache = new Map<number, number>();
  private readonly tickDocModsCache = new Map<number, ReturnType<DoctrineManager['getModifiers']>>();
  private readonly tickSpBonusCache = new Map<number, ReturnType<SpaceProgramManager['getCountryBonuses']>>();
  private readonly tickFuelMultCache = new Map<number, number>();
  private readonly tickTplStatsCache = new Map<string, ReturnType<typeof evaluateTemplateStats>>();
  private readonly aiRouteCooldownUntilSec = new Map<string, number>();
  private readonly tickAiTroopsByCountry = new Map<number, TroopUnitState[]>();
  private aiWarRoundRobinCursor = 0;
  public simScalingMode: SimScalingMode = 'auto';

  public setSimScalingMode(mode: SimScalingMode): void {
    this.simScalingMode = mode;
  }
  private fowAccumulator = 0;
  private cacheRebuildAccumulator = 0;
  private lastCitySyncOwnershipVersion = -1;
  private simElapsedSec = 0;
  private aiRoundRobinCursor = 0;
  private cachedDiploVersion = -1;
  private readonly atWarFlags = new Uint8Array(512);
  private readonly atWarExtraSet = new Set<number>();
  private readonly hostileMatrix = new Uint8Array(512 * 512); // 0=unknown, 1=false, 2=true
  private readonly traverseMatrix = new Uint8Array(512 * 512); // 0=unknown, 1=false, 2=true

  // Campaign state
  public playerCountryId = 77;
  public hasPickedCountry = false;
  public mapMode: MapMode = MapMode.Normal;
  public selectedCountryId: number | null = 77;
  public activeBuildMode: BuildKind = BuildKind.None;
  public nuclearTargetingActive = false;
  public airStrikeTargetingActive = false;
  public kineticTargetingActive = false;
  public lunarExileMode = false;
  public awaitingTerritoryDrop = false;
  public readonly territoryExpansionCharge = new Map<number, number>();
  public readonly aiTechnocracyCountries = new Set<number>();
  private lastBalloonIncidentDay = -20;
  private freeCity17CooldownUntilDay = 0;
  private combineCountryId: number | null = null;
  private combinePortalSpawnPoints: Vec3[] = [];
  public planTargetingMode: { kind: 'defense' | 'offense'; groupId: number | null } | null = null;

  // GameTimeManager
  public totalDays = 0;
  public timeSpeed: 1 | 2 | 5 = 1;
  private dayAccumulator = 0;
  private readonly pauseReasons = new Set<PauseReason>(['countryselect']);
  private aiTickAccumulator = 0;
  private nextEntityId = 1;
  private nextGroupId = 1;
  private nextDynamicCountryId = 1000;

  // NATO Occupation Zones & UN Intervention state
  public readonly natoOccZoneByTarget = new Map<number, number>();
  public unPeacekeeperCountryId: number | null = null;
  private lastAiUnInterventionDay = -30;
  private recentNuclearDetonation = false;

  // Modal state hooks
  public activeConference: PeaceConferenceState | null = null;
  public pendingCivilWarChoice: CivilWarChoiceModalState | null = null;
  public gameOverOutcome: { victory: boolean; title: string; summary: string } | null = null;
  public toastMessage: string | null = null;
  private toastTimer = 0;

  public onAudioEvent: ((cue: AudioCue) => void) | null = null;
  public onLocalCommand: ((cmd: GameCommandPayload) => void) | null = null;

  constructor(rawCountries: RawCountryJsonEntry[], config: EngineConfig = {}) {
    this.customModConfig = config.customModConfig ? validateCustomModConfig(config.customModConfig) : null;
    this.scenarioId = this.customModConfig?.baseScenarioId ?? config.scenarioId ?? '2026';
    const baseScen = SCENARIOS[this.scenarioId] ?? SCENARIOS['2026'];
    const resolvedMapPreset = this.customModConfig?.mapPreset ?? config.mapPreset ?? 'earth';
    this.scenario = {
      ...baseScen,
      featuredCountryIds:
        resolvedMapPreset === 'leonida'
          ? [0, 1, 2, 5, 6, 8, 10, 11, 4]
          : [...baseScen.featuredCountryIds],
    };
    if (resolvedMapPreset === 'leonida') {
      this.playerCountryId = 0;
      this.selectedCountryId = 0;
    }
    this.gameMode = config.gameMode ?? (this.customModConfig?.sandboxEnabled ? 'sandbox' : 'campaign');
    this.difficulty = config.difficulty ?? 'commander';
    this.fogOfWarEnabled = config.fogOfWarEnabled ?? (this.gameMode !== 'sandbox' && this.gameMode !== 'territory');
    this.historicalWarsEnabled = config.historicalWarsEnabled ?? false;
    if (this.gameMode === 'sandbox') {
      this.sandboxEnabled = true;
    }
    if (this.gameMode === 'territory') {
      this.awaitingTerritoryDrop = true;
    }
    if (this.customModConfig) {
      this.customYearOverride = this.customModConfig.customYear;
      this.aiAggression = this.customModConfig.aiAggression;
      this.sandboxEnabled = this.sandboxEnabled || this.customModConfig.sandboxEnabled;
      this.sandboxInstantBuild = this.customModConfig.instantBuild;
      this.sandboxInstantResearch = this.customModConfig.instantResearch;
      this.diplomacy.worldTension = this.customModConfig.initialWorldTension;
    }
    if (config.aiAggression) {
      this.aiAggression = config.aiAggression;
    }
    if (typeof config.aiEconomyScale === 'number' && Number.isFinite(config.aiEconomyScale)) {
      this.aiEconomyScale = Math.max(0.5, Math.min(2.0, config.aiEconomyScale));
    }
    if (config.fogIntensity) {
      this.fogIntensity = config.fogIntensity;
    }
    if (config.humanControlledCountryIds) {
      for (const id of config.humanControlledCountryIds) {
        this.humanControlledCountryIds.add(id);
      }
    }

    const modNames: Record<number, string> =
      resolvedMapPreset === 'leonida' ? {} : { ...this.scenario.countryNames };
    const modColors: Record<number, [number, number, number]> =
      resolvedMapPreset === 'leonida' ? {} : { ...this.scenario.countryColors };
    if (this.customModConfig) {
      for (const ov of this.customModConfig.countryOverrides) {
        if (ov.name) modNames[ov.countryId] = ov.name;
        if (ov.colorRgb) modColors[ov.countryId] = ov.colorRgb;
      }
    }

    const activeMergers =
      this.customModConfig?.territoryMergers !== undefined
        ? this.customModConfig.territoryMergers
        : this.scenario.territoryMergers;

    this.grid = new WorldMapGrid(rawCountries, {
      ...config,
      mapPreset: resolvedMapPreset,
      blankWorld: this.gameMode === 'territory',
      territoryMergers: activeMergers,
      split1940France:
        resolvedMapPreset !== 'leonida' &&
        this.scenarioId === '1940' &&
        !this.customModConfig,
      countryNames: modNames,
      countryColors: modColors,
    });
    this.nav = new StrategicNavigation(this.grid);

    const validCountryIds = new Set(
      this.grid
        .getAllCountries()
        .filter((c) => c.pixelCount > 0)
        .map((c) => c.id)
    );
    const allianceDefs =
      this.grid.blankWorld
        ? []
        : this.customModConfig && this.customModConfig.customAlliances.length > 0
          ? this.customModConfig.customAlliances
          : this.scenario.alliances;
    this.alliances.initFromScenario(allianceDefs, validCountryIds);
    this.bootstrapWorld();
  }

  private bootstrapWorld(): void {
    const countries = this.grid.getAllCountries();
    if (this.grid.blankWorld) {
      for (const c of countries) {
        c.gdpBillions = 15;
        c.treasury = 450_000_000;
        c.civilianFactories = 2;
        const prof: MilitaryProfile = {
          ...getMilitaryProfile(c),
          combatRating: 1.0,
          militaryFactories: 2,
          maxDivisions: 18,
          startInfantryDivisions: 3,
          startTankDivisions: 0,
          startHeliDivisions: 0,
          startArtilleryDivisions: 0,
          startMotorizedDivisions: 0,
          nuclearCapable: false,
        };
        this.profiles.set(c.id, prof);
        this.equipment.initCountry(c.id, prof);
        this.doctrines.initCountry(c.id);
        this.production.initCountry(c.id, prof.militaryFactories);
        this.laws.initCountry(c.id, false);
        this.resources.initCountry(c);
        this.research.initCountry(c.id);
        this.politics.initCountry(c.id, CwIdeology.Neutrality);
        this.nuclear.initCountry(c.id, new Set());
        this.focus.initCountry(c.id, c.name);
        this.spaceProgram.initCountry(c.id, this.scenario.year);
        this.roster.getGeneralsFor(c);
        this.roster.getScientistsFor(c);
        this.territoryExpansionCharge.set(c.id, 30);
      }
      this.cities = [];
      this.railwayLinks = [];
      this.updateDefconFromTension();
      return;
    }

    const nucSet = new Set(this.scenario.nuclearPowers);
    const modEconomyMult = this.customModConfig?.economyScaleMult ?? 1.0;
    const modOverrideMap = new Map(
      (this.customModConfig?.countryOverrides ?? []).map((o) => [o.countryId, o])
    );
    for (const [cid, modOv] of modOverrideMap.entries()) {
      if ((modOv.nuclearWarheads ?? 0) > 0) nucSet.add(cid);
    }

    for (const c of countries) {
      if (c.pixelCount <= 0) continue;

      const modOv = modOverrideMap.get(c.id);
      const ov = this.scenario.powerOverrides[c.id];
      const gdpScale = this.scenario.economyScale * modEconomyMult * (ov?.gdpMult ?? 1.0) * (modOv?.gdpMult ?? 1.0);
      c.gdpBillions = Math.max(2, Math.round(c.gdpBillions * gdpScale));
      c.treasury = Math.max(120_000_000, Math.round(c.treasury * gdpScale));
      c.civilianFactories = Math.max(2, Math.round(c.civilianFactories * modEconomyMult * (modOv?.gdpMult ?? 1.0)));

      const baseProf = getMilitaryProfile(c);
      const milMult = (ov?.milMult ?? 1.0) * (modOv?.milMult ?? 1.0);
      const armorRatio = this.scenario.armorEraRatio;
      const prof: MilitaryProfile = {
        ...baseProf,
        combatRating: Number((baseProf.combatRating + (ov?.combatBonus ?? 0)).toFixed(2)),
        militaryFactories: Math.max(2, Math.round(baseProf.militaryFactories * milMult * Math.max(0.55, this.scenario.economyScale * modEconomyMult))),
        maxDivisions: Math.max(4, Math.round(baseProf.maxDivisions * milMult)),
        startInfantryDivisions: Math.max(2, Math.round(baseProf.startInfantryDivisions * milMult * (armorRatio < 0.5 ? 1.35 : 1.0))),
        startTankDivisions: armorRatio < 0.2 ? 0 : Math.round(baseProf.startTankDivisions * armorRatio * milMult),
        startHeliDivisions: armorRatio < 0.65 ? 0 : Math.round(baseProf.startHeliDivisions * armorRatio * milMult),
        startArtilleryDivisions: Math.max(0, Math.round(baseProf.startArtilleryDivisions * milMult)),
        startMotorizedDivisions: armorRatio < 0.35 ? 0 : Math.round(baseProf.startMotorizedDivisions * armorRatio * milMult),
        nuclearCapable: (this.scenario.nuclearEnabledAtStart || (modOv?.nuclearWarheads ?? 0) > 0) && nucSet.has(c.id),
      };

      this.profiles.set(c.id, prof);
      this.equipment.initCountry(c.id, prof);
      this.doctrines.initCountry(c.id);
      this.production.initCountry(c.id, prof.militaryFactories);
      this.laws.initCountry(c.id, false);
      this.resources.initCountry(c);
      this.research.initCountry(c.id);
      const pol = this.politics.initCountry(c.id, modOv?.ideology ?? this.scenario.ideologies[c.id]);
      if (typeof modOv?.stability === 'number') pol.stability = Math.max(5, Math.min(100, modOv.stability));
      if (typeof modOv?.warSupport === 'number') pol.warSupport = Math.max(5, Math.min(100, modOv.warSupport));
      this.nuclear.initCountry(c.id, nucSet);
      if (typeof modOv?.nuclearWarheads === 'number' && modOv.nuclearWarheads > 0) {
        const ns = this.nuclear.getState(c.id);
        ns.unlocked = true;
        ns.warheadsReady = modOv.nuclearWarheads;
      }
      this.focus.initCountry(c.id, c.name);
      this.spaceProgram.initCountry(c.id, this.scenario.year);
      this.roster.getGeneralsFor(c);
      this.roster.getScientistsFor(c);

      this.spawnStartingForcesForCountry(c, prof);
      this.spawnStartingBuildingsForCountry(c, prof, nucSet);
    }

    // Build all capitals, major cities & national trunk railways
    const cityNetwork =
      this.grid.mapPreset === 'leonida'
        ? buildLeonidaCitiesAndRailways(this.grid)
        : buildCitiesAndRailwaysForWorld(this.grid, this.scenario.year);
    this.cities = cityNetwork.cities;
    this.railwayLinks = cityNetwork.railways;

    if (this.grid.mapPreset === 'leonida') {
      // Ensure every Leonida police department, gang, and cartel opens with tactical units
      for (const c of countries) {
        if (c.pixelCount <= 0) continue;
        const posA = this.findSafeLandSpotInCountry(c.id, 3) ?? c.capitalWorld;
        const posB = this.findSafeLandSpotInCountry(c.id, 9) ?? c.capitalWorld;
        this.spawnTroopUnit(c.id, DivisionType.Motorized, posA);
        if (c.id === 0 || c.id === 1 || c.id === 5 || c.id === 10 || c.id === 11) {
          this.spawnTroopUnit(c.id, DivisionType.Heli, posB);
        }
      }
    }

    // Apply scenario & custom mod initial puppets, guarantees, and trade embargoes
    const activePuppets =
      this.customModConfig?.startingPuppets ?? this.scenario.startingPuppets ?? [];
    for (const p of activePuppets) {
      const pRec = this.grid.getCountry(p.puppetId);
      const mRec = this.grid.getCountry(p.masterId);
      if (pRec && mRec && pRec.pixelCount > 0 && mRec.pixelCount > 0) {
        this.diplomacy.registerPuppet(p.puppetId, p.masterId);
        pRec.puppetMasterId = p.masterId;
      }
    }

    const activeGuarantees =
      this.customModConfig?.startingGuarantees ?? this.scenario.startingGuarantees ?? [];
    for (const [gId, tId] of activeGuarantees) {
      const gRec = this.grid.getCountry(gId);
      const tRec = this.grid.getCountry(tId);
      if (gRec && tRec && gRec.pixelCount > 0 && tRec.pixelCount > 0 && !this.diplomacy.isAtWar(gId, tId)) {
        this.diplomacy.guarantees.add(`${gId}:${tId}`);
        this.diplomacy.adjustRelation(gId, tId, 18);
      }
    }

    const activeEmbargoes =
      this.customModConfig?.startingEmbargoes ?? this.scenario.startingEmbargoes ?? [];
    for (const [aId, tId] of activeEmbargoes) {
      const aRec = this.grid.getCountry(aId);
      const tRec = this.grid.getCountry(tId);
      if (aRec && tRec && aRec.pixelCount > 0 && tRec.pixelCount > 0) {
        this.diplomacy.embargoes.add(`${aId}:${tId}`);
        this.diplomacy.adjustRelation(aId, tId, -22);
      }
    }

    // Activate historical wars or custom mod starting wars
    const startingWars: Array<[number, number]> = [
      ...(this.historicalWarsEnabled ? this.scenario.historicalWars : []),
      ...(this.customModConfig?.startingWars ?? []),
    ];
    for (const [att, def] of startingWars) {
      const aRec = this.grid.getCountry(att);
      const dRec = this.grid.getCountry(def);
      if (aRec && dRec && aRec.pixelCount > 0 && dRec.pixelCount > 0) {
        this.diplomacy.declareWar(att, def, this.alliances);
        this.grid.snapshotBeforeWar(att);
        this.grid.snapshotBeforeWar(def);
      }
    }

    // Seed baseline bilateral global trade deals (respecting wars and embargoes)
    this.seedInitialGlobalTradeDeals();

    // Current Real-World Flashpoints & Active Civil Wars when Historical Wars enabled in 2026
    if (this.historicalWarsEnabled && this.scenarioId === '2026' && !this.customModConfig) {
      // Position Russian & Ukrainian divisions along the active Eastern Front
      const ruUnits = this.troops.filter((u) => u.ownerCountryId === 35).slice(0, 8).map((u) => u.id);
      const uaUnits = this.troops.filter((u) => u.ownerCountryId === 26).slice(0, 8).map((u) => u.id);
      if (ruUnits.length > 0) this.sendTroopsToBorder(ruUnits, 26, 35, false);
      if (uaUnits.length > 0) this.sendTroopsToBorder(uaUnits, 35, 26, false);

      // Myanmar (Birmanie) Civil War
      const mm = this.grid.getCountry(73);
      if (mm && mm.pixelCount >= 8) {
        this.triggerCivilWar(73, CwIdeology.Democratic);
      }
      // Sudan Civil War (SAF vs RSF)
      const sd = this.grid.getCountry(123);
      if (sd && sd.pixelCount >= 8) {
        this.triggerCivilWar(123, CwIdeology.Fascist);
      }
    }

    if (this.customModConfig?.storyTheme === 'seven_hour_war') {
      this.spawnSevenHourWarCombine();
    }

    this.updateDefconFromTension();
  }

  private seedInitialGlobalTradeDeals(): void {
    const candidateRoutes: Array<[number, number, ResourceType, number]> =
      this.grid.mapPreset === 'leonida'
        ? [
            [0, 11, 'steel', 1],
            [2, 10, 'oil', 1],
            [1, 8, 'oil', 1],
            [5, 8, 'rubber', 1],
          ]
        : [
            [0, 77, 'oil', 2],
            [4, 77, 'oil', 1],
            [5, 78, 'aluminum', 2],
            [61, 69, 'steel', 2],
            [60, 77, 'oil', 1],
            [58, 35, 'oil', 2],
            [52, 47, 'oil', 2],
            [77, 78, 'aluminum', 2],
            [77, 89, 'rubber', 1],
            [11, 48, 'oil', 1],
          ];
    for (const [imp, exp, res, civs] of candidateRoutes) {
      const impRec = this.grid.getCountry(imp);
      const expRec = this.grid.getCountry(exp);
      if (!impRec || !expRec || impRec.pixelCount <= 0 || expRec.pixelCount <= 0) continue;
      if (this.diplomacy.isAtWar(imp, exp) || this.diplomacy.isEmbargoed(imp, exp)) continue;
      this.resources.setTradeDeal(imp, exp, res, civs);
    }
  }

  private spawnSevenHourWarCombine(): void {
    const portals = [
      { lat: 42.7, lon: 23.3, radiusPx: 7, name: 'City 17 Citadel' },
      { lat: 33.8, lon: -106.5, radiusPx: 7, name: 'Black Mesa Breach' },
      { lat: 53.5, lon: 48.0, radiusPx: 8, name: 'Volga-Eurasian Portal' },
      { lat: 33.5, lon: 116.5, radiusPx: 7, name: 'Yangtze Citadel Spire' },
      { lat: 49.0, lon: 8.5, radiusPx: 7, name: 'Rhine Superportal' },
      { lat: 26.5, lon: 74.0, radiusPx: 7, name: 'Indus Overwatch Spire' },
      { lat: -15.8, lon: -47.9, radiusPx: 6, name: 'Brasilia Nexus Portal' },
      { lat: 30.0, lon: 31.2, radiusPx: 6, name: 'Cairo Overwatch Spire' },
      { lat: -33.8, lon: 151.2, radiusPx: 6, name: 'Sydney Portal Breach' },
    ];

    const combineId = this.nextDynamicCountryId++;
    this.combineCountryId = combineId;
    const city17Pos = latLonToWorldXZ(portals[0].lat, portals[0].lon);
    const combineRec: CountryRecord = {
      id: combineId,
      name: 'Combine Universal Union',
      colorRgb: [14, 165, 233],
      gdpBillions: 48000,
      population: 340_000_000,
      treasury: 85_000_000_000,
      civilianFactories: 140,
      initialPixelCount: 0,
      pixelCount: 0,
      capitalWorld: { x: city17Pos.x, y: 0, z: city17Pos.z },
      developmentScore: 100,
      isCoastal: false,
      isCombineFaction: true,
    };
    this.grid.registerDynamicCountry(combineRec);

    const lambdaRec = this.grid.getCountry(22);
    if (lambdaRec) {
      lambdaRec.isLambdaResistance = true;
    }

    const w = this.grid.gridW;
    const h = this.grid.gridH;
    const pickedIndices: number[] = [];
    const hostLost = new Map<number, number>();
    const portalWorldPts: Vec3[] = [];

    for (const p of portals) {
      const wp = latLonToWorldXZ(p.lat, p.lon);
      portalWorldPts.push({ x: wp.x, y: 0, z: wp.z });
      const { px, py } = this.grid.worldToPixel({ x: wp.x, y: 0, z: wp.z });
      const r = p.radiusPx;
      const r2 = r * r;
      for (let dy = -r; dy <= r; dy++) {
        const y = py + dy;
        if (y < 0 || y >= h) continue;
        for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dy * dy > r2) continue;
          const x = (px + dx + w) % w;
          const idx = y * w + x;
          if (this.grid.landMask[idx] !== 1) continue;
          const cur = this.grid.owners[idx];
          if (cur === combineId) continue;
          if (cur >= 0) {
            const curRec = this.grid.getCountry(cur);
            const lostSoFar = hostLost.get(cur) ?? 0;
            const minRatio = cur === 22 ? 0.65 : 0.48;
            const minRemaining = curRec ? Math.max(cur === 22 ? 14 : 10, Math.ceil(curRec.pixelCount * minRatio)) : 10;
            if (curRec && curRec.pixelCount - lostSoFar <= minRemaining) continue;
            hostLost.set(cur, lostSoFar + 1);
          }
          pickedIndices.push(idx);
        }
      }
    }

    // Fallback on minimal analytical land masks so Combine always holds citadel ground
    if (pickedIndices.length < 16) {
      for (let idx = 0; idx < this.grid.owners.length && pickedIndices.length < 48; idx++) {
        if (this.grid.landMask[idx] !== 1) continue;
        const cur = this.grid.owners[idx];
        const curRec = cur >= 0 ? this.grid.getCountry(cur) : undefined;
        const lostSoFar = hostLost.get(cur) ?? 0;
        if (curRec && curRec.pixelCount - lostSoFar <= 10) continue;
        if (cur >= 0) hostLost.set(cur, lostSoFar + 1);
        pickedIndices.push(idx);
      }
    }

    if (pickedIndices.length > 0) {
      this.grid.transferPixelIndices(pickedIndices, combineId);
    }
    this.grid.rebuildCaches();
    for (const [hostId] of hostLost.entries()) {
      const hr = this.grid.getCountry(hostId);
      if (hr && hr.pixelCount > 0) {
        hr.initialPixelCount = hr.pixelCount;
      }
    }
    combineRec.capitalWorld = { x: city17Pos.x, y: 0, z: city17Pos.z };
    combineRec.initialPixelCount = Math.max(40, combineRec.pixelCount);

    const prof: MilitaryProfile = {
      displayName: 'Combine Overwatch',
      combatRating: 4.85,
      militaryFactories: 165,
      hasStandingMilitary: true,
      maxDivisions: 145,
      startInfantryDivisions: 18,
      startTankDivisions: 16,
      startHeliDivisions: 14,
      startArtilleryDivisions: 12,
      startMotorizedDivisions: 14,
      reserveManpower: 950000,
      reserveTanks: 3200,
      reserveHelis: 2200,
      reserveArtillery: 2400,
      reserveMotorizedVehicles: 3800,
      nuclearCapable: true,
      nuclearDoctrine: NuclearDoctrine.Aggressive,
    };
    this.profiles.set(combineId, prof);
    this.equipment.initCountry(combineId, prof);
    this.doctrines.initCountry(combineId);
    this.production.initCountry(combineId, prof.militaryFactories);
    this.laws.initCountry(combineId, true);
    this.resources.initCountry(combineRec);
    this.research.initCountry(combineId);
    const cPol = this.politics.initCountry(combineId, CwIdeology.Fascist);
    cPol.stability = 98;
    cPol.warSupport = 100;
    this.nuclear.initCountry(combineId, new Set([combineId]));
    const cNuc = this.nuclear.getState(combineId);
    cNuc.unlocked = true;
    cNuc.warheadsReady = 24;
    this.focus.initCountry(combineId, combineRec.name);
    this.spaceProgram.initCountry(combineId, 2003);
    this.roster.getGeneralsFor(combineRec);
    this.roster.getScientistsFor(combineRec);

    this.cities.push({
      id: `city_${this.nextEntityId++}`,
      name: 'City 17 Citadel',
      countryId: combineId,
      originalCountryId: combineId,
      position: { x: city17Pos.x, y: 0, z: city17Pos.z },
      isCapital: true,
      isPort: false,
      populationM: 12.4,
      victoryPoints: 30,
    });

    this.combinePortalSpawnPoints = [];
    // Citadel infrastructure, dark-energy weapons & Strider/Synth shock armies across all 6 portals
    for (let i = 0; i < portalWorldPts.length; i++) {
      const pt = portalWorldPts[i];
      const spawnPt =
        this.grid.getCountryIdAtWorldPoint(pt) === combineId
          ? pt
          : (this.findSafeLandSpotInCountry(combineId, i * 3) ?? combineRec.capitalWorld);
      this.combinePortalSpawnPoints.push({ x: spawnPt.x, y: 0, z: spawnPt.z });
      this.buildings.push({
        id: `bld_${this.nextEntityId++}`,
        kind: i % 2 === 0 ? BuildKind.Radar : BuildKind.Turret,
        ownerCountryId: combineId,
        position: { x: spawnPt.x, y: 0, z: spawnPt.z },
        level: 3,
        defenseRadius: i % 2 === 0 ? undefined : 4.2,
        turretCooldown: 0,
        radarRadius: i % 2 === 0 ? 16.0 : undefined,
      });
      if (i === 0 || i === 2) {
        this.buildings.push({
          id: `bld_${this.nextEntityId++}`,
          kind: BuildKind.Silo,
          ownerCountryId: combineId,
          position: { x: spawnPt.x + 1.4, y: 0, z: spawnPt.z + 0.8 },
          level: 3,
          missileCount: 8,
          missileCapacity: 10,
          missileSystemName: 'Citadel Dark-Energy Lance',
          hardenedLevel: 3,
        });
      }
      if (i <= 2) {
        this.buildings.push({
          id: `bld_${this.nextEntityId++}`,
          kind: BuildKind.Airbase,
          ownerCountryId: combineId,
          position: { x: spawnPt.x - 1.2, y: 0, z: spawnPt.z - 0.8 },
          level: 2,
          aircraftCount: 8,
          maxAircraft: 8,
          airStrikeCooldown: 0,
        });
      }
      const divTypes: DivisionType[] = [
        DivisionType.Tank,
        DivisionType.Heli,
        DivisionType.Motorized,
        DivisionType.Artillery,
        DivisionType.Infantry,
      ];
      for (let d = 0; d < 7; d++) {
        const ang = (d / 7) * Math.PI * 2;
        const rimWorldR = (portals[i].radiusPx * 0.5625) * 0.85;
        const unitPos = {
          x: spawnPt.x + Math.cos(ang) * rimWorldR,
          y: 0,
          z: spawnPt.z + Math.sin(ang) * rimWorldR,
        };
        const safePos = this.grid.isLandAtWorldPoint(unitPos) ? unitPos : spawnPt;
        const unit = this.spawnTroopUnit(combineId, divTypes[d % divTypes.length], safePos);
        unit.health = 280;
        unit.maxHealth = 280;
        unit.organization = 100;
        unit.experience = 80;
        unit.isAutoInvading = true;
        // Immediate outward shock-push vector beyond the portal perimeter
        const outTarget = {
          x: spawnPt.x + Math.cos(ang) * (rimWorldR + 5.5),
          y: 0,
          z: spawnPt.z + Math.sin(ang) * (rimWorldR + 5.5),
        };
        if (this.grid.isLandAtWorldPoint(outTarget)) {
          unit.waypoints = [outTarget];
          unit.waypointIndex = 0;
          unit.targetDestination = outTarget;
        }
      }
    }

    // Declare Seven Hour War simultaneously across ALL living Earth nations
    for (const rec of this.grid.getAllCountries()) {
      if (rec.id !== combineId && rec.pixelCount > 0 && !rec.isOccupationZone) {
        this.diplomacy.declareWar(combineId, rec.id, this.alliances);
        this.grid.snapshotBeforeWar(rec.id);
      }
    }
    this.grid.snapshotBeforeWar(combineId);

    // Feature Combine Universal Union & City 17 Free Resistance prominently in Country Select
    const desiredFeatured = [combineId, 22, 77, 35, 58, 4, 0, 5];
    const merged: number[] = [];
    for (const fid of [...desiredFeatured, ...this.scenario.featuredCountryIds]) {
      if (!merged.includes(fid)) merged.push(fid);
      if (merged.length >= 9) break;
    }
    this.scenario.featuredCountryIds.splice(0, this.scenario.featuredCountryIds.length, ...merged);
  }

  private spawnStartingForcesForCountry(c: CountryRecord, prof: MilitaryProfile): void {
    const counts: Array<[DivisionType, number]> = [
      [DivisionType.Infantry, prof.startInfantryDivisions],
      [DivisionType.Tank, prof.startTankDivisions],
      [DivisionType.Heli, prof.startHeliDivisions],
      [DivisionType.Artillery, prof.startArtilleryDivisions],
      [DivisionType.Motorized, prof.startMotorizedDivisions],
    ];
    let idx = 0;
    for (const [dtype, count] of counts) {
      for (let i = 0; i < count; i++) {
        const pos = this.findSafeLandSpotInCountry(c.id, idx++);
        if (!pos) continue;
        this.spawnTroopUnit(c.id, dtype, pos);
      }
    }
    if (c.isCoastal && prof.militaryFactories >= 10) {
      const port = this.nav.getCoastalPortPoint(c.capitalWorld);
      if (port) {
        const comp = this.navyManager.getStarterComposition(c.id, prof.militaryFactories, this.scenario.year);
        const maxHp = computeFleetMaxHp(comp);
        const flagship = pickFlagshipClass(comp);
        this.fleets.push({
          id: `flt_${this.nextEntityId++}`,
          ownerCountryId: c.id,
          name: c.id === 77 ? '7th Carrier Strike Group' : `${c.name} Strike Fleet`,
          position: port,
          target: null,
          ships: sumFleetShips(comp),
          composition: comp,
          flagshipClass: flagship,
          mission: 'Patrol',
          hp: maxHp,
          maxHp,
          status: 'Docked',
        });
      }
    }
  }

  private spawnStartingBuildingsForCountry(c: CountryRecord, prof: MilitaryProfile, nucSet: Set<number>): void {
    const cap = c.capitalWorld;
    if (prof.militaryFactories >= 9) {
      const bankPos = this.findSafeLandSpotInCountry(c.id, 13) ?? cap;
      this.buildings.push({
        id: `bld_${this.nextEntityId++}`,
        kind: BuildKind.Bank,
        ownerCountryId: c.id,
        position: bankPos,
        level: 1,
        dailyIncomeBonus: 42_000_000,
      });
    }
    if (c.isCoastal && prof.militaryFactories >= 12) {
      const dockPos = this.grid.findCoastalLandSpot(c.id) ?? this.findSafeLandSpotInCountry(c.id, 17) ?? cap;
      this.buildings.push({
        id: `bld_${this.nextEntityId++}`,
        kind: BuildKind.Dockyard,
        ownerCountryId: c.id,
        position: dockPos,
        level: 1,
      });
    }
    if (prof.militaryFactories >= 14) {
      const labPos = this.findSafeLandSpotInCountry(c.id, 21) ?? cap;
      this.buildings.push({
        id: `bld_${this.nextEntityId++}`,
        kind: BuildKind.ResearchLab,
        ownerCountryId: c.id,
        position: labPos,
        level: 1,
      });
      if (this.scenario.year >= 1936) {
        const airPos = this.findSafeLandSpotInCountry(c.id, 29) ?? cap;
        this.buildings.push({
          id: `bld_${this.nextEntityId++}`,
          kind: BuildKind.Airbase,
          ownerCountryId: c.id,
          position: airPos,
          level: 1,
          aircraftCount: 4,
          maxAircraft: 6,
          airStrikeCooldown: 0,
        });
      }
    }
    if (this.scenario.nuclearEnabledAtStart && nucSet.has(c.id)) {
      const triad = REAL_NUCLEAR_TRIAD_SPECS[c.id];
      const siloCount = triad ? triad.startingSiloCount : 1;
      for (let si = 0; si < siloCount; si++) {
        const siloPos = this.findSafeLandSpotInCountry(c.id, 37 + si * 19) ?? cap;
        this.buildings.push({
          id: `bld_${this.nextEntityId++}`,
          kind: BuildKind.Silo,
          ownerCountryId: c.id,
          position: siloPos,
          level: 1,
          missileCount: c.id === 77 || c.id === 35 ? 6 : 3,
          missileCapacity: 8,
          missileSystemName: triad?.siloSystem ?? 'Ballistic ICBM',
          hardenedLevel: c.id === 77 || c.id === 35 ? 2 : 1,
        });
      }
      if (this.scenario.year >= 1975) {
        const adfPos = this.findSafeLandSpotInCountry(c.id, 41) ?? cap;
        this.buildings.push({
          id: `bld_${this.nextEntityId++}`,
          kind: BuildKind.ADF,
          ownerCountryId: c.id,
          position: adfPos,
          level: 1,
          defenseRadius: 11,
          interceptCharges: 3,
        });
      }
      // Seed real SSBN Nuclear Ballistic Submarines & Strategic Nuclear Bomber Wings
      if (triad && this.scenario.year >= 1965) {
        for (let i = 0; i < triad.startingSubCount; i++) {
          const anchor = triad.subPatrolCoords[i % triad.subPatrolCoords.length];
          const rawPos = latLonToWorldXZ(anchor.lat, anchor.lon);
          let waterPos: Vec3 = { x: rawPos.x, y: 0, z: rawPos.z };
          if (!this.nav.isWaterWorldPoint(waterPos)) {
            const port = this.nav.getCoastalPortPoint(c.capitalWorld);
            if (port) waterPos = port;
          }
          this.nuclearSubs.push({
            id: `ssbn_${this.nextEntityId++}`,
            ownerCountryId: c.id,
            className: triad.subClass,
            name: triad.subNames[i % triad.subNames.length],
            position: waterPos,
            target: null,
            missilesReady: 8,
            maxMissiles: 12,
            stealthSubmerged: true,
            detectedDays: 0,
            patrolPhase: i * 1.9,
          });
        }
        const ownerAirbase = this.buildings.find((b) => b.ownerCountryId === c.id && b.kind === BuildKind.Airbase);
        for (let i = 0; i < triad.startingBomberWings; i++) {
          const basePos = ownerAirbase?.position ?? this.findSafeLandSpotInCountry(c.id, 61 + i * 7) ?? cap;
          this.nuclearBombers.push({
            id: `nbmb_${this.nextEntityId++}`,
            ownerCountryId: c.id,
            aircraftModel: triad.bomberModel,
            name: `${triad.bomberWingName}${i > 0 ? ` #${i + 1}` : ''}`,
            homeAirbaseId: ownerAirbase?.id ?? '',
            position: { x: basePos.x, y: 0, z: basePos.z },
            target: null,
            pendingStrikeTarget: null,
            nuclearPayloads: 4,
            maxPayloads: 6,
            alertStatus: 'Standby',
            cooldownDays: 0,
          });
        }
      }
    }

    // Seed Spaceports for major aerospace powers at authentic launch complexes
    const spState = this.spaceProgram.getState(c.id, this.scenario.year);
    if (spState.spaceportsBuilt > 0) {
      const HISTORIC_SPACEPORTS: Record<number, { lat: number; lon: number }> = {
        77: { lat: 28.5, lon: -80.6 }, // Cape Canaveral
        35: { lat: 46.0, lon: 63.3 },  // Baikonur / Southern Steppe
        58: { lat: 19.6, lon: 110.9 }, // Wenchang
        4:  { lat: 43.6, lon: 1.4 },   // Toulouse / Aerospace hub
        52: { lat: 13.7, lon: 80.2 },  // Sriharikota
        61: { lat: 30.4, lon: 130.9 }, // Tanegashima
      };
      const hCoord = HISTORIC_SPACEPORTS[c.id];
      let spPos: Vec3 | null = null;
      if (hCoord) {
        const raw = latLonToWorldXZ(hCoord.lat, hCoord.lon);
        const rawVec: Vec3 = { x: raw.x, y: 0, z: raw.z };
        if (this.grid.getCountryIdAtWorldPoint(rawVec) === c.id) {
          spPos = rawVec;
        } else {
          const owned = this.grid.getCountryPixels(c.id);
          let bestD = Infinity;
          let bestPx = -1;
          const step = owned.length > 200 ? Math.ceil(owned.length / 200) : 1;
          for (let i = 0; i < owned.length; i += step) {
            const pIdx = owned[i];
            const w = this.grid.pixelToWorld(pIdx % this.grid.gridW, Math.floor(pIdx / this.grid.gridW));
            const d = (w.x - rawVec.x) ** 2 + (w.z - rawVec.z) ** 2;
            if (d < bestD) {
              bestD = d;
              bestPx = pIdx;
            }
          }
          if (bestPx >= 0) {
            spPos = this.grid.pixelToWorld(bestPx % this.grid.gridW, Math.floor(bestPx / this.grid.gridW));
          }
        }
      }
      if (!spPos) spPos = this.findSafeLandSpotInCountry(c.id, 83) ?? cap;
      this.buildings.push({
        id: `bld_${this.nextEntityId++}`,
        kind: BuildKind.Spaceport,
        ownerCountryId: c.id,
        position: { x: spPos.x, y: 0, z: spPos.z },
        level: 1,
      });
    }
  }

  private findSafeLandSpotInCountry(countryId: number, salt: number): Vec3 | null {
    const pixels = this.grid.getCountryPixels(countryId);
    if (pixels.length === 0) return null;
    const pickIdx = pixels[(salt * 7919 + 17) % pixels.length];
    return this.grid.pixelToWorld(pickIdx % this.grid.gridW, Math.floor(pickIdx / this.grid.gridW));
  }

  public spawnTroopUnit(ownerCountryId: number, divisionType: DivisionType, position: Vec3, templateId?: string): TroopUnitState {
    const tpl = templateId
      ? this.templates.getTemplate(ownerCountryId, templateId)
      : this.templates.getDefaultForType(ownerCountryId, divisionType);
    const stats = evaluateTemplateStats(tpl);
    const mods = this.doctrines.getModifiers(ownerCountryId);
    const unit: TroopUnitState = {
      id: `unit_${this.nextEntityId++}`,
      ownerCountryId,
      divisionType,
      templateId: tpl.templateId,
      position: { x: position.x, y: 0, z: position.z },
      rotationY: (this.nextEntityId % 2 === 0 ? 1 : -1) * 0.58,
      targetDestination: null,
      waypoints: [],
      waypointIndex: 0,
      state: TroopState.Idle,
      isAtSea: false,
      health: 100,
      maxHealth: 100,
      organization: stats.maxOrg + mods.maxOrgBonus,
      entrenchment: 0,
      frontlinePrep: 0,
      supplyStatus: 1.0,
      generalSkillBonus: 0,
      currentEnemyTargetId: null,
      battleAdvantage: 50,
      isAutoInvading: false,
      autoInvasionType: AutoInvasionType.None,
      invadeTargetCountryId: -1,
      isGuardingBorder: false,
      borderTargetCountryId: -1,
      aiRole: 'None',
      aiAssignedEnemyId: -1,
      groupId: null,
      revealedToPlayer: !this.fogOfWarEnabled || ownerCountryId === this.playerCountryId,
      isSelected: false,
      paintTimer: 0,
      combatCooldown: 0,
      forceAttackDays: 0,
      lastStandDays: 0,
    };
    this.troops.push(unit);
    return unit;
  }

  // ============================================================================
  // Player Country Selection & Clock Controls
  // ============================================================================
  public selectPlayerCountry(countryId: number): void {
    const rec = this.grid.getCountry(countryId);
    if (!rec) return;
    if (this.grid.blankWorld && rec.pixelCount <= 0) {
      let spot = rec.capitalWorld;
      if (!this.grid.isLandAtWorldPoint(spot) || this.grid.getCountryIdAtWorldPoint(spot) >= 0) {
        const w = this.grid.gridW;
        const h = this.grid.gridH;
        const cap = this.grid.worldToPixel(spot);
        let bestD2 = Infinity;
        for (let y = 2; y < h - 2; y += 2) {
          for (let x = 2; x < w - 2; x += 2) {
            const idx = y * w + x;
            if (this.grid.landMask[idx] === 1 && this.grid.owners[idx] === -1) {
              const d2 = (x - cap.px) ** 2 + (y - cap.py) ** 2;
              if (d2 < bestD2) {
                bestD2 = d2;
                spot = this.grid.pixelToWorld(x, y);
              }
            }
          }
        }
      }
      this.playerCountryId = countryId;
      this.playerClaimBlankSpot(spot);
      return;
    }
    if (rec.pixelCount <= 0) return;
    this.playerCountryId = countryId;
    this.selectedCountryId = countryId;
    this.humanControlledCountryIds.add(countryId);
    this.hasPickedCountry = true;
    this.pauseReasons.delete('countryselect');
    this.pauseReasons.delete('manual');
    if (this.customModConfig?.storyTheme === 'seven_hour_war') {
      this.grantStarterFreeCity17Package(countryId);
    }
    this.updateFogOfWarVisibility();
    this.pushBanner({
      title: `${rec.name} Command Activated (${this.scenario.year})`,
      subtitle:
        this.customModConfig?.storyTheme === 'seven_hour_war'
          ? 'FREE City 17 Supply Cache & Veteran Brigades deployed to your command!'
          : `${this.scenario.title}: Supreme headquarters assumed operational control.`,
      tone: 'info',
    });
  }

  public getFreeCity17CooldownDays(): number {
    return Math.max(0, Math.ceil(this.freeCity17CooldownUntilDay - this.totalDays));
  }

  private grantStarterFreeCity17Package(countryId: number): void {
    const rec = this.grid.getCountry(countryId);
    if (!rec || rec.pixelCount <= 0) return;
    const isCombine = Boolean(rec.isCombineFaction);
    const baseCount = isCombine ? 6 : 4;
    const hp = isCombine ? 260 : 145;
    const divCycle = [DivisionType.Tank, DivisionType.Heli, DivisionType.Motorized, DivisionType.Infantry];
    for (let i = 0; i < baseCount; i++) {
      const sp = this.findSafeLandSpotInCountry(countryId, i + 2) ?? rec.capitalWorld;
      const u = this.spawnTroopUnit(countryId, divCycle[i % divCycle.length], sp);
      u.health = hp;
      u.maxHealth = hp;
      u.organization = 100;
      u.experience = 65;
    }
    const turretPos = this.findSafeLandSpotInCountry(countryId, 7) ?? rec.capitalWorld;
    this.buildings.push({
      id: `bld_${this.nextEntityId++}`,
      kind: BuildKind.Turret,
      ownerCountryId: countryId,
      position: { x: turretPos.x, y: 0, z: turretPos.z },
      level: 2,
      defenseRadius: 4.2,
      turretCooldown: 0,
    });
    const radarPos = this.findSafeLandSpotInCountry(countryId, 11) ?? rec.capitalWorld;
    this.buildings.push({
      id: `bld_${this.nextEntityId++}`,
      kind: BuildKind.Radar,
      ownerCountryId: countryId,
      position: { x: radarPos.x, y: 0, z: radarPos.z },
      level: 2,
      radarRadius: 16.0,
    });
    this.production.addMilFactories(countryId, 3);
    this.focus.politicalPower.set(countryId, (this.focus.politicalPower.get(countryId) ?? 0) + 180);
    rec.treasury += 1_200_000_000;
  }

  public claimFreeCity17Drop(actorCountryId = this.playerCountryId): boolean {
    if (this.customModConfig?.storyTheme !== 'seven_hour_war') return false;
    const rem = this.getFreeCity17CooldownDays();
    if (rem > 0) {
      if (actorCountryId === this.playerCountryId) {
        this.showToast(`Free City 17 Teleporter Recharging (${rem}d remaining)`);
      }
      return false;
    }
    const rec = this.grid.getCountry(actorCountryId);
    if (!rec || rec.pixelCount <= 0) return false;
    this.freeCity17CooldownUntilDay = this.totalDays + 30;
    const isCombine = Boolean(rec.isCombineFaction);
    const dropCount = isCombine ? 5 : 4;
    const hp = isCombine ? 260 : 145;
    const divCycle = [DivisionType.Tank, DivisionType.Heli, DivisionType.Infantry, DivisionType.Artillery];
    for (let i = 0; i < dropCount; i++) {
      const sp = this.findSafeLandSpotInCountry(actorCountryId, Math.floor(this.totalDays) + i * 2) ?? rec.capitalWorld;
      const u = this.spawnTroopUnit(actorCountryId, divCycle[i % divCycle.length], sp);
      u.health = hp;
      u.maxHealth = hp;
      u.organization = 100;
      u.experience = 70;
    }
    const tSpot = this.findSafeLandSpotInCountry(actorCountryId, Math.floor(this.totalDays) + 9) ?? rec.capitalWorld;
    this.buildings.push({
      id: `bld_${this.nextEntityId++}`,
      kind: BuildKind.Turret,
      ownerCountryId: actorCountryId,
      position: { x: tSpot.x, y: 0, z: tSpot.z },
      level: 2,
      defenseRadius: 4.2,
      turretCooldown: 0,
    });
    const baseRes = this.resources.baseResourcesByCountry.get(actorCountryId);
    if (baseRes) {
      baseRes.steel += 45;
      baseRes.tungsten += 45;
      baseRes.aluminum += 45;
    }
    rec.treasury += isCombine ? 1_200_000_000 : 850_000_000;
    this.focus.politicalPower.set(actorCountryId, (this.focus.politicalPower.get(actorCountryId) ?? 0) + 90);
    if (actorCountryId === this.playerCountryId) {
      this.onAudioEvent?.('focus_done');
      this.pushBanner({
        title: isCombine ? 'FREE CITY 17 CITADEL SURGE DEPLOYED' : 'FREE CITY 17 LAMBDA CACHE RECEIVED',
        subtitle: `Deployed ${dropCount} free veteran divisions, Defense Turret, +45 Strategic Metals & Emergency War Funds!`,
        tone: 'focus',
      });
    }
    return true;
  }

  public enterTerritoryDropMode(countryId: number, customName?: string, customColor?: [number, number, number]): void {
    const rec = this.grid.getCountry(countryId);
    if (!rec || !this.grid.blankWorld) return;
    if (customName && customName.trim()) rec.name = customName.trim().slice(0, 34);
    if (customColor) rec.colorRgb = customColor;
    this.playerCountryId = countryId;
    this.selectedCountryId = countryId;
    this.awaitingTerritoryDrop = true;
    this.pauseReasons.delete('countryselect');
    this.showToast(`Click anywhere on an unclaimed continent to found ${rec.name}!`, 5.0);
  }

  public playerClaimBlankSpot(
    worldPos: Vec3,
    customName?: string,
    customColor?: [number, number, number],
    emitNet = true
  ): boolean {
    if (!this.grid.blankWorld) return false;
    if (!this.grid.isLandAtWorldPoint(worldPos) || this.grid.getCountryIdAtWorldPoint(worldPos) >= 0) {
      this.showToast('Select an unclaimed green/slate landmass to establish your starting enclave.');
      return false;
    }
    let rec = this.grid.getCountry(this.playerCountryId);
    if (!rec) {
      rec = this.grid.getAllCountries()[0];
      if (!rec) return false;
      this.playerCountryId = rec.id;
    }
    if (customName && customName.trim()) rec.name = customName.trim().slice(0, 34);
    if (customColor) rec.colorRgb = customColor;

    const claimed = this.grid.claimStartingCircle(rec.id, worldPos, 6);
    if (claimed <= 0) {
      this.showToast('No unclaimed land at selected coordinates.');
      return false;
    }
    rec.capitalWorld = { ...worldPos, y: 0 };
    rec.civilianFactories = 3;
    rec.gdpBillions = Math.max(25, Math.round(rec.pixelCount * 1.1));
    rec.treasury = 650_000_000;
    this.production.initCountry(rec.id, 3);
    this.territoryExpansionCharge.set(rec.id, 45);
    for (let i = 0; i < 3; i++) {
      const sp = this.findSafeLandSpotInCountry(rec.id, i * 11 + 3) ?? worldPos;
      this.spawnTroopUnit(rec.id, DivisionType.Infantry, sp);
    }

    // Drop ~18 AI contenders across other unclaimed continental spots if none have spawned yet
    const existingActive = this.grid.getAllCountries().filter((c) => c.id !== rec!.id && c.pixelCount > 0).length;
    if (existingActive === 0) {
      const candidates = this.grid.getAllCountries().filter((c) => c.id !== rec!.id);
      const w = this.grid.gridW;
      const h = this.grid.gridH;
      const landCandidates: number[] = [];
      for (let y = 8; y < h - 8; y += 6) {
        for (let x = 8; x < w - 8; x += 6) {
          const idx = y * w + x;
          if (this.grid.landMask[idx] === 1 && this.grid.owners[idx] === -1) {
            landCandidates.push(idx);
          }
        }
      }
      // Deterministic spread pick
      const placedCenters: Array<{ px: number; py: number }> = [this.grid.worldToPixel(worldPos)];
      let aiSpawned = 0;
      const maxAi = Math.min(18, candidates.length);
      for (let step = 0; step < landCandidates.length && aiSpawned < maxAi; step++) {
        const pick = landCandidates[(step * 73 + 17) % landCandidates.length];
        const px = pick % w;
        const py = Math.floor(pick / w);
        const tooClose = placedCenters.some((c) => (c.px - px) ** 2 + (c.py - py) ** 2 < 24 * 24);
        if (tooClose) continue;
        const aiRec = candidates[aiSpawned];
        const aiPos = this.grid.pixelToWorld(px, py);
        const aiClaimed = this.grid.claimStartingCircle(aiRec.id, aiPos, 5);
        if (aiClaimed > 0) {
          placedCenters.push({ px, py });
          aiRec.capitalWorld = { ...aiPos, y: 0 };
          aiRec.civilianFactories = 2;
          aiRec.gdpBillions = Math.max(18, Math.round(aiRec.pixelCount * 1.0));
          aiRec.treasury = 500_000_000;
          this.territoryExpansionCharge.set(aiRec.id, 35);
          for (let j = 0; j < 2; j++) {
            const p = this.findSafeLandSpotInCountry(aiRec.id, j * 5 + 2) ?? aiPos;
            this.spawnTroopUnit(aiRec.id, DivisionType.Infantry, p);
          }
          aiSpawned++;
        }
      }
    }

    this.hasPickedCountry = true;
    this.awaitingTerritoryDrop = false;
    this.selectedCountryId = rec.id;
    this.humanControlledCountryIds.add(rec.id);
    this.pauseReasons.delete('countryselect');
    this.pauseReasons.delete('manual');
    this.updateFogOfWarVisibility();
    this.onAudioEvent?.('click');
    this.pushBanner({
      title: `BLANK WORLD: ${rec.name.toUpperCase()} FOUNDED`,
      subtitle: 'Claimed starting enclave on an empty globe. Expand borders (`E`) and conquer rivals!',
      tone: 'info',
    });
    if (emitNet) this.onLocalCommand?.({ type: 'claimBlankSpot', pos: worldPos, customName: rec.name });
    return true;
  }

  public expandTerritory(countryId = this.playerCountryId, emitNet = true): number {
    if (!this.grid.blankWorld) return 0;
    const rec = this.grid.getCountry(countryId);
    if (!rec || rec.pixelCount <= 0) return 0;
    const charge = this.territoryExpansionCharge.get(countryId) ?? 0;
    if (charge < 15) {
      if (countryId === this.playerCountryId) {
        this.showToast(`Expansion requires 15% Charge (${Math.floor(charge)}% ready).`);
      }
      return 0;
    }
    const maxPx = Math.max(20, Math.round(rec.pixelCount * 0.16 + charge * 1.1));
    const gained = this.grid.expandIntoUnclaimed(countryId, maxPx);
    if (gained <= 0) {
      if (countryId === this.playerCountryId) {
        this.showToast('No adjacent unclaimed frontier remaining — march divisions across borders!');
      }
      return 0;
    }
    this.territoryExpansionCharge.set(countryId, Math.max(0, charge - Math.min(charge, 25)));
    rec.gdpBillions = Math.max(15, Math.round(rec.pixelCount * 0.9));
    rec.civilianFactories = Math.max(2, Math.min(80, Math.floor(rec.pixelCount / 18) + 2));
    if (countryId === this.playerCountryId) {
      this.onAudioEvent?.('click');
      this.showToast(`Frontier Expanded: +${gained} unclaimed districts annexed!`);
      if (emitNet) this.onLocalCommand?.({ type: 'expandTerritory' });
    }
    return gained;
  }

  public isPaused(): boolean {
    return this.pauseReasons.size > 0;
  }

  public toggleManualPause(emitNet = true): boolean {
    if (this.pauseReasons.has('manual')) {
      this.pauseReasons.delete('manual');
    } else {
      this.pauseReasons.add('manual');
    }
    const paused = this.isPaused();
    if (emitNet) {
      this.onLocalCommand?.({ type: 'togglePause', paused: this.pauseReasons.has('manual') });
    }
    return paused;
  }

  public pushPauseReason(reason: PauseReason): void {
    this.pauseReasons.add(reason);
  }

  public popPauseReason(reason: PauseReason): void {
    this.pauseReasons.delete(reason);
  }

  public setSpeed(speed: 1 | 2 | 5, emitNet = true): void {
    this.timeSpeed = speed;
    this.pauseReasons.delete('manual');
    if (emitNet) {
      this.onLocalCommand?.({ type: 'setSpeed', speed });
    }
  }

  public getFormattedDate(): string {
    const [y0, m0, d0] = this.scenario.startDateIso.split('-').map(Number);
    const startYear = this.customYearOverride ?? y0;
    const base = new Date(Date.UTC(startYear, (m0 || 1) - 1, (d0 || 1) + Math.floor(this.totalDays)));
    const y = base.getUTCFullYear();
    const m = String(base.getUTCMonth() + 1).padStart(2, '0');
    const d = String(base.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  public getPlayerCountry(): CountryRecord | undefined {
    return this.grid.getCountry(this.playerCountryId);
  }

  public getPlayerTroops(): TroopUnitState[] {
    return this.troops.filter((t) => t.ownerCountryId === this.playerCountryId);
  }

  public getSelectedTroops(): TroopUnitState[] {
    return this.troops.filter((t) => t.isSelected && t.ownerCountryId === this.playerCountryId);
  }

  public showToast(msg: string, duration = 3.2): void {
    this.toastMessage = msg;
    this.toastTimer = duration;
  }

  public pushBanner(input: Omit<WorldEventBanner, 'id' | 'timestamp'>): void {
    this.eventBanners.unshift({
      ...input,
      id: `evt_${this.nextEntityId++}`,
      timestamp: Date.now(),
    });
    if (this.eventBanners.length > 6) this.eventBanners.length = 6;
  }

  // ============================================================================
  // Main Simulation Step (dt in real seconds, clamped <= 0.05)
  // ============================================================================
  public step(rawDt: number): void {
    const dt = Math.min(0.05, Math.max(0, rawDt));

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastMessage = null;
    }

    for (let i = this.explosions.length - 1; i >= 0; i--) {
      this.explosions[i].age += dt;
      if (this.explosions[i].age >= this.explosions[i].duration) {
        this.explosions.splice(i, 1);
      }
    }

    for (let i = this.naturalDisasters.length - 1; i >= 0; i--) {
      this.naturalDisasters[i].age += dt;
      if (this.naturalDisasters[i].age >= this.naturalDisasters[i].duration) {
        this.naturalDisasters.splice(i, 1);
      }
    }

    if (this.isPaused() || this.awaitingTerritoryDrop) return;

    this.checkEndAndCapitulationStates();
    if (this.isPaused()) return;

    const scaledDt = dt * this.timeSpeed;
    this.simElapsedSec += scaledDt;
    const daysDelta = scaledDt / 2.0;
    this.dayAccumulator += daysDelta;

    while (this.dayAccumulator >= 1.0) {
      this.dayAccumulator -= 1.0;
      this.totalDays += 1;
      this.tickDailyEconomyAndPrograms(1.0);
    }

    this.rebuildUnitSpatialGrid();
    this.tickTroops(scaledDt);
    this.tickDefenseTurrets(scaledDt);
    this.cacheRebuildAccumulator += dt;
    if (this.cacheRebuildAccumulator >= 2.5) {
      this.cacheRebuildAccumulator = 0;
      this.grid.rebuildCachesIfDirty();
    }
    this.tickMissiles(scaledDt);
    this.tickAirStrikes(scaledDt);
    this.tickFleets(scaledDt);
    this.tickNuclearSubsAndBombers(scaledDt);
    this.tickSpaceLaunchesAndTrains(scaledDt);
    this.tickArmyGroupPlans(scaledDt);

    this.aiTickAccumulator += scaledDt;
    const baseAiInterval = this.difficulty === 'marshal' ? 0.34 : this.difficulty === 'recruit' ? 0.62 : 0.45;
    const crowdCount = this.troops.length;
    const crowdMult =
      this.simScalingMode === 'turbo'
        ? 1.65
        : this.simScalingMode === 'auto'
          ? crowdCount > 600
            ? 1.8
            : crowdCount > 250
              ? 1.35
              : 1.0
          : 1.0;
    const aiInterval = baseAiInterval * crowdMult;
    if (this.aiTickAccumulator >= aiInterval) {
      this.aiTickAccumulator = 0;
      if (!this.sandboxAiPaused) this.tickAI();
    }

    this.fowAccumulator += dt;
    const fowInterval = this.simScalingMode === 'turbo' ? 0.40 : crowdCount > 1200 ? 0.38 : 0.26;
    if (this.fowAccumulator >= fowInterval) {
      this.fowAccumulator = 0;
      this.updateFogOfWarVisibility();
    }

    this.checkEndAndCapitulationStates();
  }

  private rebuildUnitSpatialGrid(): void {
    // Zero-GC bucket clear: reuse pre-allocated arrays per spatial cell
    for (const bucket of this.spatialUnits.values()) {
      bucket.length = 0;
    }
    for (let i = 0; i < this.troops.length; i++) {
      const u = this.troops[i];
      if (u.health <= 0) continue;
      const cx = Math.floor(u.position.x / SPATIAL_CELL_SIZE);
      const cz = Math.floor(u.position.z / SPATIAL_CELL_SIZE);
      const k = spatialKey(cx, cz);
      let bucket = this.spatialUnits.get(k);
      if (!bucket) {
        bucket = [];
        this.spatialUnits.set(k, bucket);
      }
      bucket.push(u);
    }

    if (this.lastSpatialInfraCount !== this.buildings.length || this.lastSpatialCitiesCount !== this.cities.length) {
      this.lastSpatialInfraCount = this.buildings.length;
      this.lastSpatialCitiesCount = this.cities.length;
      this.spatialLogistics.clear();
      this.spatialBunkers.clear();
      const CELL = 7.0;
      for (let bi = 0; bi < this.buildings.length; bi++) {
        const b = this.buildings[bi];
        if (b.kind === BuildKind.Infrastructure || b.kind === BuildKind.Dockyard || b.kind === BuildKind.Railway) {
          const k = spatialKey(Math.floor(b.position.x / CELL), Math.floor(b.position.z / CELL));
          let bucket = this.spatialLogistics.get(k);
          if (!bucket) {
            bucket = [];
            this.spatialLogistics.set(k, bucket);
          }
          bucket.push({ x: b.position.x, z: b.position.z, ownerId: b.ownerCountryId, isCity: false });
        } else if (b.kind === BuildKind.Bunker) {
          const k = spatialKey(Math.floor(b.position.x / CELL), Math.floor(b.position.z / CELL));
          let bucket = this.spatialBunkers.get(k);
          if (!bucket) {
            bucket = [];
            this.spatialBunkers.set(k, bucket);
          }
          bucket.push(b);
        }
      }
      for (let ci = 0; ci < this.cities.length; ci++) {
        const ct = this.cities[ci];
        const k = spatialKey(Math.floor(ct.position.x / CELL), Math.floor(ct.position.z / CELL));
        let bucket = this.spatialLogistics.get(k);
        if (!bucket) {
          bucket = [];
          this.spatialLogistics.set(k, bucket);
        }
        bucket.push({ x: ct.position.x, z: ct.position.z, ownerId: ct.countryId, isCity: true });
      }
    }
  }

  // ============================================================================
  // Daily Tick: Economy, Production, Training, Research, Focus, Politics, Nuclear
  // ============================================================================
  private tickDailyEconomyAndPrograms(days: number): void {
    this.intel.tickDay(days);

    // Pre-aggregate building & troop counts once per day (avoid O(N*M) scans across 152 countries)
    const bankCountByCountry = new Map<number, number>();
    const dockyardsByCountry = new Map<number, number>();
    const infraCountByCountry = new Map<number, number>();
    const refineryCountByCountry = new Map<number, number>();
    const resFacCountByCountry = new Map<number, number>();
    for (let bi = 0; bi < this.buildings.length; bi++) {
      const b = this.buildings[bi];
      const cid = b.ownerCountryId;
      if (b.kind === BuildKind.Bank) {
        bankCountByCountry.set(cid, (bankCountByCountry.get(cid) ?? 0) + 1);
      } else if (b.kind === BuildKind.Dockyard) {
        dockyardsByCountry.set(cid, (dockyardsByCountry.get(cid) ?? 0) + 1);
      } else if (b.kind === BuildKind.Infrastructure) {
        infraCountByCountry.set(cid, (infraCountByCountry.get(cid) ?? 0) + 1);
      } else if (b.kind === BuildKind.SyntheticRefinery) {
        refineryCountByCountry.set(cid, (refineryCountByCountry.get(cid) ?? 0) + 1);
      } else if (b.kind === BuildKind.ResearchFacility) {
        resFacCountByCountry.set(cid, (resFacCountByCountry.get(cid) ?? 0) + 1);
      }
    }
    const divCountByCountry = new Map<number, number>();
    const armoredCountByCountry = new Map<number, number>();
    for (const t of this.troops) {
      divCountByCountry.set(t.ownerCountryId, (divCountByCountry.get(t.ownerCountryId) ?? 0) + 1);
      if (
        t.divisionType === DivisionType.Tank ||
        t.divisionType === DivisionType.HeavyTank ||
        t.divisionType === DivisionType.Motorized ||
        t.divisionType === DivisionType.Mechanized ||
        t.divisionType === DivisionType.RocketArtillery ||
        t.divisionType === DivisionType.Heli
      ) {
        armoredCountByCountry.set(t.ownerCountryId, (armoredCountByCountry.get(t.ownerCountryId) ?? 0) + 1);
      }
    }
    const fleetCountByCountry = new Map<number, number>();
    for (const f of this.fleets) {
      fleetCountByCountry.set(f.ownerCountryId, (fleetCountByCountry.get(f.ownerCountryId) ?? 0) + 1);
    }

    for (const c of this.grid.getAllCountries()) {
      if (c.pixelCount <= 0) continue;

      const banks = bankCountByCountry.get(c.id) ?? 0;
      const dockyards = dockyardsByCountry.get(c.id) ?? 0;
      const preResCounts = {
        infra: infraCountByCountry.get(c.id) ?? 0,
        refineries: refineryCountByCountry.get(c.id) ?? 0,
      };
      const preResFacilities = resFacCountByCountry.get(c.id) ?? 0;
      const divCount = divCountByCountry.get(c.id) ?? 0;
      const armoredCount = armoredCountByCountry.get(c.id) ?? 0;
      const fleetCount = fleetCountByCountry.get(c.id) ?? 0;
      const indMult = this.research.getBranchCombatMultiplier(c.id, TechBranch.Industry);
      const conLaw = this.laws.getConscriptionSpec(c.id);
      const econLaw = this.laws.getEconomySpec(c.id);
      const tradeLaw = this.laws.getTradeSpec(c.id);
      const cab = this.politics.getCabinetBonuses(c.id);

      const isAiTech = this.aiTechnocracyCountries.has(c.id);
      const techBonusMult = isAiTech ? 1.25 : 1.0;

      if (this.grid.blankWorld) {
        const curCharge = this.territoryExpansionCharge.get(c.id) ?? 0;
        this.territoryExpansionCharge.set(c.id, Math.min(100, curCharge + 5.5 * days));
        c.gdpBillions = Math.max(15, Math.round(c.pixelCount * 0.9));
        c.civilianFactories = Math.max(2, Math.min(80, Math.floor(c.pixelCount / 18) + 2));
      }

      const isAiNation = c.id !== this.playerCountryId && !this.humanControlledCountryIds.has(c.id);
      const aiScale = isAiNation ? this.aiEconomyScale : 1.0;
      const baseDailyTax = Math.max(12_000_000, c.gdpBillions * 90_000 * indMult * techBonusMult * aiScale);
      const bankIncome = banks * 42_000_000;
      const upkeep = divCount * 3_000_000;
      c.treasury = Math.max(0, c.treasury + (baseDailyTax + bankIncome - upkeep) * days);

      const masterId = this.diplomacy.getMaster(c.id);
      if (masterId !== null) {
        const master = this.grid.getCountry(masterId);
        if (master) {
          const trib = baseDailyTax * 0.2;
          c.treasury = Math.max(0, c.treasury - trib);
          master.treasury += trib;
        }
      }

      const eq = this.equipment.getPool(c.id);
      const manpowerLawMult = Math.max(0.75, conLaw.recruitablePopPct / 2.5);
      eq.manpower += Math.round(Math.max(450, c.population * 0.000018) * manpowerLawMult * days);

      const lines = this.production.linesByCountry.get(c.id) ?? [];
      const resSnap = this.resources.getSnapshot(c.id, this.buildings, lines, tradeLaw.exportRatio, preResCounts);
      const milOutBonus =
        econLaw.milOutputMult *
        (1 + tradeLaw.factoryOutputBonus + cab.milOutput) *
        conLaw.factoryOutputMult *
        techBonusMult;

      for (const line of lines) {
        if (line.assignedFactories <= 0) continue;
        line.efficiency = Math.min(econLaw.maxEfficiencyCap, line.efficiency + 0.015 * days);
        const resEff = this.resources.getLineResourceEfficiency(line, resSnap);
        const dockBoost = line.equipmentType === 'NavalConvoy' ? 1 + dockyards * 0.15 : 1;
        line.progress +=
          line.assignedFactories * line.efficiency * 0.14 * indMult * milOutBonus * resEff * dockBoost * days;
        if (line.progress >= 1.0) {
          const unitsProduced = Math.floor(line.progress);
          line.progress -= unitsProduced;
          if (line.equipmentType === 'TankChassis') eq.tanks += unitsProduced * 6;
          else if (line.equipmentType === 'ArtilleryTube') eq.artillery += unitsProduced * 6;
          else if (line.equipmentType === 'MotorizedTruck') eq.motorizedVehicles += unitsProduced * 9;
          else if (line.equipmentType === 'Helicopter') eq.helis += unitsProduced * 4;
          else eq.manpower += unitsProduced * 800;
        }
      }

      const effectiveOilNet = Math.max(0, resSnap.available.oil) * (1 + cab.fuelGain);
      this.resources.tickFuelDay(c.id, effectiveOilNet, armoredCount, fleetCount, days);

      // Civilian Factory Construction Queue
      const { freeCivs } = this.construction.getAvailableCivs(
        c.civilianFactories,
        econLaw.consumerGoodsRatio,
        resSnap.civsSpentOnImports,
        resSnap.civsEarnedFromExports
      );
      const civSpeed = econLaw.civConstructionMult * (1 + tradeLaw.constructionBonus + cab.civSpeed) * indMult * techBonusMult;
      const doneConstruction = this.construction.tickDay(c.id, freeCivs, civSpeed, days);
      for (const item of doneConstruction) {
        this.finishBuildingConstruction(c.id, item.kind, item.position);
      }

      // Dockyard Naval Production Queue
      const completedShips = this.navyManager.tickDay(c.id, dockyards, econLaw.milOutputMult, days);
      for (const ord of completedShips) {
        this.deliverCompletedShip(c, ord.shipClass, ord.targetFleetId);
      }

      const tQueue = this.production.trainingByCountry.get(c.id);
      if (tQueue && tQueue.length > 0) {
        const active = tQueue[0];
        active.progress += (1 / Math.max(1, active.daysTotal)) * conLaw.trainingSpeedMult * days;
        if (active.progress >= 1.0) {
          tQueue.shift();
          const spawnPos =
            active.deployPoint && this.grid.getCountryIdAtWorldPoint(active.deployPoint) === c.id
              ? active.deployPoint
              : this.findSafeLandSpotInCountry(c.id, this.totalDays + tQueue.length) ?? c.capitalWorld;
          this.spawnTroopUnit(c.id, active.primaryType, spawnPos, active.templateId);
          if (c.id === this.playerCountryId) {
            this.showToast(`Division deployed: ${active.templateName}`);
          }
        }
      }

      const spBonus = this.spaceProgram.getCountryBonuses(c.id);
      const researchDays =
        this.sandboxInstantResearch && c.id === this.playerCountryId
          ? 999
          : days * (1 + tradeLaw.researchBonus + cab.researchSpeed) * spBonus.techSpeedMult * techBonusMult;
      const finishedTechs = this.research.tickDay(
        c.id,
        researchDays,
        this.buildings,
        this.roster.assignedScientist.get(c.id) ?? null,
        preResFacilities
      );
      if (c.id === this.playerCountryId && finishedTechs.length > 0) {
        for (const tech of finishedTechs) {
          this.showToast(`Research completed: ${tech.title}`);
        }
      }

      const spState = this.spaceProgram.getState(c.id, this.scenario.year);
      const moonPpBonus = spState.moonBaseCompleted ? 0.8 : 0;
      if (cab.ppDaily + spBonus.ppDailyBonus + moonPpBonus > 0) {
        this.focus.politicalPower.set(
          c.id,
          (this.focus.politicalPower.get(c.id) ?? 0) + (cab.ppDaily + spBonus.ppDailyBonus + moonPpBonus) * days
        );
      }
      if (spState.weatherBalloonCount > 0 && c.id === this.playerCountryId && this.totalDays - this.lastBalloonIncidentDay >= 32) {
        this.lastBalloonIncidentDay = this.totalDays;
        const rivals = this.grid.getAllCountries().filter((r) => r.id !== c.id && r.pixelCount > 10);
        if (rivals.length > 0) {
          const victim = rivals[Math.floor(this.totalDays) % rivals.length];
          this.intel.getEntry(c.id, victim.id).intelLevel = Math.min(100, this.intel.getEntry(c.id, victim.id).intelLevel + 18);
          this.diplomacy.addWorldTension(c.name, `Stratospheric 'Weather' Balloon drifted over ${victim.name}`, 2, Math.floor(this.totalDays));
          this.pushBanner({
            title: `WEATHER BALLOON INCIDENT: ${victim.name}`,
            subtitle: `A totally innocent ${c.name} weather balloon drifted across ${victim.name} (+18% Intel, +2% Tension).`,
            tone: 'politics',
          });
        }
      }
      const spaceDone = this.spaceProgram.tickDay(c.id, days, this.diplomacy.getWarEnemies(c.id));
      for (const sm of spaceDone) {
        if (sm.kind === 'lunar_program') {
          this.politics.adjustStability(c.id, 18);
          this.politics.adjustWarSupport(c.id, 15);
          this.focus.politicalPower.set(c.id, (this.focus.politicalPower.get(c.id) ?? 0) + 120);
        } else if (sm.kind === 'moon_base') {
          this.politics.adjustStability(c.id, 12);
          this.focus.politicalPower.set(c.id, (this.focus.politicalPower.get(c.id) ?? 0) + 80);
        }
        if (c.id === this.playerCountryId) {
          this.showToast(`Space Mission Completed: ${sm.label}`);
          this.pushBanner({
            title: `Orbital Milestone: ${sm.label}`,
            subtitle: `${c.name} aerospace command successfully placed ${sm.label} into active service.`,
            tone: 'info',
          });
        }
      }
      const completedFocus = this.focus.tickDay(c.id, days);
      if (completedFocus) {
        this.applyFocusRewards(c, completedFocus);
      }

      const deliveredWarheads = this.nuclear.tickDay(c.id, days);
      if (deliveredWarheads > 0) {
        this.distributeWarheadsToSilos(c.id, deliveredWarheads);
        if (c.id === this.playerCountryId) {
          this.showToast(`${deliveredWarheads} nuclear warhead(s) delivered to inventory.`);
        }
      }

      const atWar = this.diplomacy.getWarEnemies(c.id).length > 0;
      const polRes = this.politics.tickDay(c.id, atWar && !isAiTech);
      const polNow = this.politics.getState(c.id);
      if (
        atWar &&
        polNow.stability < 24 &&
        c.pixelCount >= 16 &&
        !c.isRoguePmc &&
        !c.isOccupationZone &&
        !c.isUnForce &&
        Math.floor(this.totalDays) % 19 === c.id % 19
      ) {
        this.spawnRoguePmcMutiny(c.id);
      }
      if (polRes.triggerCivilWar) {
        const st = this.politics.getState(c.id);
        let bestId = CwIdeology.Communist;
        let bestVal = -1;
        for (let i = 0; i < 5; i++) {
          if (i !== st.rulingIdeology && st.support[i] > bestVal) {
            bestVal = st.support[i];
            bestId = i as CwIdeology;
          }
        }
        this.triggerCivilWar(c.id, bestId);
      }
    }

    // Daily Combine Portal Reinforcement Waves during Seven Hour War
    if (
      this.customModConfig?.storyTheme === 'seven_hour_war' &&
      this.combineCountryId !== null &&
      Math.floor(this.totalDays) % 2 === 0
    ) {
      const combineRec = this.grid.getCountry(this.combineCountryId);
      if (combineRec && combineRec.pixelCount > 0) {
        combineRec.treasury = Math.max(combineRec.treasury, 35_000_000_000);
        const combinePool = this.equipment.getPool(combineRec.id);
        combinePool.manpower = Math.max(combinePool.manpower, 450000);
        const curCombineDivs = this.troops.filter((u) => u.ownerCountryId === combineRec.id).length;
        if (curCombineDivs < 130) {
          const waveTypes = [DivisionType.Tank, DivisionType.Heli, DivisionType.Motorized, DivisionType.Artillery];
          const portalPts =
            this.combinePortalSpawnPoints.length > 0
              ? this.combinePortalSpawnPoints
              : [combineRec.capitalWorld];
          for (let w = 0; w < 3 && curCombineDivs + w < 135; w++) {
            const pPt = portalPts[(Math.floor(this.totalDays) + w) % portalPts.length];
            const sp =
              this.grid.getCountryIdAtWorldPoint(pPt) === combineRec.id
                ? pPt
                : (this.findSafeLandSpotInCountry(combineRec.id, Math.floor(this.totalDays) + w) ??
                  combineRec.capitalWorld);
            const u = this.spawnTroopUnit(combineRec.id, waveTypes[w % waveTypes.length], sp);
            u.health = 250;
            u.maxHealth = 250;
            u.organization = 100;
            u.experience = 80;
            u.isAutoInvading = true;
          }
        }
      }
    }

    // Evaluate emergent geopolitical crisis events for active player
    const playerRec = this.getPlayerCountry();
    if (this.hasPickedCountry && playerRec && playerRec.pixelCount > 0) {
      const pPol = this.politics.getState(playerRec.id);
      const pSnap = this.resources.getSnapshot(
        playerRec.id,
        this.buildings,
        this.production.linesByCountry.get(playerRec.id) ?? [],
        this.laws.getTradeSpec(playerRec.id).exportRatio
      );
      const hasDeficit = Object.values(pSnap.balance).some((v) => v < 0);
      const neighbors = this.grid
        .getLandNeighbors(playerRec.id)
        .filter((n) => !this.isHostileTo(playerRec.id, n))
        .map((n) => this.grid.getCountry(n))
        .filter((r): r is CountryRecord => Boolean(r && r.pixelCount > 0));
      const evt = this.events.evaluateDaily({
        totalDays: this.totalDays,
        playerCountry: playerRec,
        neighbors,
        worldTension: this.diplomacy.worldTension,
        stability: pPol.stability,
        warSupport: pPol.warSupport,
        atWar: this.diplomacy.getWarEnemies(playerRec.id).length > 0,
        activeWarCount: this.diplomacy.activeWars.size,
        recentNuclearDetonation: this.recentNuclearDetonation,
        hasResourceDeficit: hasDeficit,
        nuclearEra: this.scenario.nuclearEnabledAtStart,
        storyTheme: this.customModConfig?.storyTheme,
      });
      if (evt) {
        if (evt.isUnResolution) {
          this.recentNuclearDetonation = false;
          this.onAudioEvent?.('un_intervention');
        }
        this.pushBanner({
          title: evt.isUnResolution ? `UN SECURITY COUNCIL: ${evt.title}` : `CRISIS: ${evt.title}`,
          subtitle: evt.description,
          tone: 'politics',
          badgeType: evt.isUnResolution ? 'un' : undefined,
        });
      }
    }

    this.evaluateAutonomousUnIntervention();

    for (const b of this.buildings) {
      if (b.kind === BuildKind.Airbase) {
        b.airStrikeCooldown = Math.max(0, (b.airStrikeCooldown ?? 0) - days);
        if ((b.aircraftCount ?? 0) < (b.maxAircraft ?? 6) && this.totalDays % 5 === 0) {
          b.aircraftCount = (b.aircraftCount ?? 0) + 1;
        }
      } else if (b.kind === BuildKind.ADF && this.totalDays % 4 === 0) {
        b.interceptCharges = Math.min(3, (b.interceptCharges ?? 0) + 1);
      }
    }

    for (const u of this.troops) {
      if ((u.forceAttackDays ?? 0) > 0) u.forceAttackDays = Math.max(0, (u.forceAttackDays ?? 0) - days);
      if ((u.lastStandDays ?? 0) > 0) u.lastStandDays = Math.max(0, (u.lastStandDays ?? 0) - days);
    }
    for (const g of this.armyGroups) {
      if ((g.forceAttackDays ?? 0) > 0) g.forceAttackDays = Math.max(0, (g.forceAttackDays ?? 0) - days);
      if ((g.lastStandDays ?? 0) > 0) g.lastStandDays = Math.max(0, (g.lastStandDays ?? 0) - days);
    }

    // Decay radiation fallout zones, sub sonar timers & bomber standby cooldowns
    for (let i = this.radiationZones.length - 1; i >= 0; i--) {
      this.radiationZones[i].remainingDays -= days;
      if (this.radiationZones[i].remainingDays <= 0) this.radiationZones.splice(i, 1);
    }
    for (const s of this.nuclearSubs) {
      if (s.detectedDays > 0) s.detectedDays = Math.max(0, s.detectedDays - days);
    }
    for (const bw of this.nuclearBombers) {
      if (bw.cooldownDays > 0) bw.cooldownDays = Math.max(0, bw.cooldownDays - days);
    }
    for (let i = this.reconSectors.length - 1; i >= 0; i--) {
      if (this.reconSectors[i].expiresDay <= this.totalDays) {
        this.reconSectors.splice(i, 1);
      }
    }
    // Rare Natural Disasters (avg once every 165+ days)
    if (
      !this.grid.blankWorld &&
      this.hasPickedCountry &&
      this.totalDays >= 110 &&
      this.totalDays - this.lastNaturalDisasterDay >= 165 &&
      (Math.floor(this.totalDays) * 37) % 100 < 4
    ) {
      this.triggerNaturalDisaster();
    }
    this.updateDefconFromTension();
  }

  public triggerNaturalDisaster(
    forcedKind?: NaturalDisasterKind,
    forcedPos?: Vec3
  ): NaturalDisasterFx | null {
    const active = this.grid.getAllCountries().filter((c) => c.pixelCount > 12);
    if (active.length === 0 && !forcedPos) return null;
    const kinds: NaturalDisasterKind[] = ['Earthquake', 'Volcano', 'Hurricane', 'Tsunami', 'SolarFlare'];
    const kind = forcedKind ?? kinds[Math.floor(this.totalDays * 13 + this.troops.length) % kinds.length];
    const targetCountry = active.length > 0 ? active[Math.floor(this.totalDays * 7) % active.length] : null;
    const pos = forcedPos
      ? { ...forcedPos }
      : targetCountry
        ? { ...targetCountry.capitalWorld }
        : { x: 0, y: 0, z: 0 };
    const radius = kind === 'SolarFlare' ? 22 : kind === 'Hurricane' || kind === 'Tsunami' ? 14 : 10;
    const names: Record<NaturalDisasterKind, string> = {
      Earthquake: 'Major Tectonic Earthquake',
      Volcano: 'Cataclysmic Volcanic Eruption',
      Hurricane: 'Category-5 Super Typhoon',
      Tsunami: 'Oceanic Megatsunami',
      SolarFlare: 'Geomagnetic Solar Storm',
    };
    const fx: NaturalDisasterFx = {
      id: `dis_${this.nextEntityId++}`,
      kind,
      name: names[kind],
      position: pos,
      radius,
      age: 0,
      duration: 16,
    };
    this.naturalDisasters.push(fx);
    this.lastNaturalDisasterDay = this.totalDays;

    if (targetCountry) {
      this.politics.adjustStability(targetCountry.id, -2);
    }
    for (const u of this.troops) {
      const dist = Math.hypot(u.position.x - pos.x, u.position.z - pos.z);
      if (dist <= radius) {
        u.organization = Math.max(8, u.organization - 12);
        u.supplyStatus = Math.max(0.5, u.supplyStatus - 0.15);
      }
    }
    this.pushBanner({
      title: `NATURAL DISASTER: ${fx.name.toUpperCase()}`,
      subtitle: targetCountry
        ? `${fx.name} struck near ${targetCountry.name}, disrupting local infrastructure & forces.`
        : `${fx.name} reported across the theater.`,
      tone: 'info',
    });
    return fx;
  }

  private applyFocusRewards(c: CountryRecord, f: ReturnType<FocusTreeManager['getTree']>[number]): void {
    c.civilianFactories += f.bonusCivFactories;
    if (f.bonusMilFactories > 0) this.production.addMilFactories(c.id, f.bonusMilFactories);
    if (f.stabilityBonus !== 0) this.politics.adjustStability(c.id, f.stabilityBonus);
    if (f.warSupportBonus !== 0) this.politics.adjustWarSupport(c.id, f.warSupportBonus);
    if (f.politicalPowerBonus !== 0) {
      this.focus.politicalPower.set(c.id, (this.focus.politicalPower.get(c.id) ?? 0) + f.politicalPowerBonus);
    }
    if (f.manpowerBonus > 0) {
      this.equipment.getPool(c.id).manpower += f.manpowerBonus;
    }
    if (c.id === this.playerCountryId) {
      this.onAudioEvent?.('focus_done');
      this.pushBanner({
        title: `Focus Completed: ${f.title}`,
        subtitle: `${c.name} implemented new strategic directives.`,
        tone: 'focus',
      });
    }
  }

  private distributeWarheadsToSilos(countryId: number, count: number): void {
    let rem = count;
    const silos = this.buildings.filter((b) => b.ownerCountryId === countryId && b.kind === BuildKind.Silo);
    for (const s of silos) {
      const cap = s.missileCapacity ?? 8;
      const cur = s.missileCount ?? 0;
      const add = Math.min(rem, cap - cur);
      if (add > 0) {
        s.missileCount = cur + add;
        rem -= add;
      }
      if (rem <= 0) break;
    }
  }

  // ============================================================================
  // Troop Movement, Border Preparation, Supply & Spatial Combat
  // ============================================================================
  private getGroupStanceModifiers(groupId: number | null): {
    attMult: number;
    defMult: number;
    speedMult: number;
    entrenchRate: number;
  } {
    if (groupId === null) return { attMult: 1.0, defMult: 1.0, speedMult: 1.0, entrenchRate: 0.14 };
    const grp = this.armyGroupById.get(groupId) ?? this.armyGroups.find((g) => g.id === groupId);
    if (!grp) return { attMult: 1.0, defMult: 1.0, speedMult: 1.0, entrenchRate: 0.14 };
    switch (grp.stance) {
      case 'Hold':
        return { attMult: 0.85, defMult: 1.35, speedMult: 0.9, entrenchRate: 0.28 };
      case 'Aggressive':
        return { attMult: 1.18, defMult: 0.92, speedMult: 1.12, entrenchRate: 0.08 };
      case 'Blitz':
        return { attMult: 1.28, defMult: 0.82, speedMult: 1.32, entrenchRate: 0.04 };
      default:
        return { attMult: 1.0, defMult: 1.0, speedMult: 1.0, entrenchRate: 0.14 };
    }
  }

  private isNearFriendlyLogistics(ownerId: number, x: number, z: number): boolean {
    const CELL = 7.0;
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const bucket = this.spatialLogistics.get(spatialKey(cx + dx, cz + dz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const item = bucket[i];
          const maxDistSq = item.isCity ? 16.0 : 38.44;
          const ddx = item.x - x;
          const ddz = item.z - z;
          if (ddx * ddx + ddz * ddz <= maxDistSq) {
            if (item.ownerId === ownerId || this.alliances.areAllied(ownerId, item.ownerId)) {
              return true;
            }
          }
        }
      }
    }
    return false;
  }

  private getBunkerMitigationAt(ownerId: number, x: number, z: number): number {
    const CELL = 7.0;
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const bucket = this.spatialBunkers.get(spatialKey(cx + dx, cz + dz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const b = bucket[i];
          const ddx = b.position.x - x;
          const ddz = b.position.z - z;
          if (ddx * ddx + ddz * ddz <= 9.0) {
            if (b.ownerCountryId === ownerId || this.alliances.areAllied(ownerId, b.ownerCountryId)) {
              return 1.28;
            }
          }
        }
      }
    }
    return 1.0;
  }

  private tickTroops(dt: number): void {
    const deadIds = new Set<string>();
    this.armyGroupById.clear();
    for (let gi = 0; gi < this.armyGroups.length; gi++) {
      const g = this.armyGroups[gi];
      this.armyGroupById.set(g.id, g);
    }

    this.tickGenSkillCache.clear();
    this.tickDocModsCache.clear();
    this.tickSpBonusCache.clear();
    this.tickFuelMultCache.clear();
    this.tickTplStatsCache.clear();

    const getGenSkill = (cid: number): number => {
      let v = this.tickGenSkillCache.get(cid);
      if (v === undefined) {
        v = this.roster.getEffectiveGeneralSkillBonus(cid, this.totalDays);
        this.tickGenSkillCache.set(cid, v);
      }
      return v;
    };
    const getDocMods = (cid: number) => {
      let v = this.tickDocModsCache.get(cid);
      if (!v) {
        v = this.doctrines.getModifiers(cid);
        this.tickDocModsCache.set(cid, v);
      }
      return v;
    };
    const getSpBonus = (cid: number) => {
      let v = this.tickSpBonusCache.get(cid);
      if (!v) {
        v = this.spaceProgram.getCountryBonuses(cid);
        this.tickSpBonusCache.set(cid, v);
      }
      return v;
    };
    const getFuelMult = (cid: number): number => {
      let v = this.tickFuelMultCache.get(cid);
      if (v === undefined) {
        v = this.resources.getFuelCombatMult(cid);
        this.tickFuelMultCache.set(cid, v);
      }
      return v;
    };
    const getTplStats = (cid: number, templateId: string) => {
      const k = `${cid}:${templateId}`;
      let v = this.tickTplStatsCache.get(k);
      if (!v) {
        v = evaluateTemplateStats(this.templates.getTemplate(cid, templateId));
        this.tickTplStatsCache.set(k, v);
      }
      return v;
    };

    const radZones = this.radiationZones;

    for (let i = 0; i < this.troops.length; i++) {
      const u = this.troops[i];
      if (u.health <= 0) {
        deadIds.add(u.id);
        continue;
      }

      u.combatCooldown = Math.max(0, u.combatCooldown - dt);
      u.paintTimer = Math.max(0, u.paintTimer - dt);
      u.generalSkillBonus = getGenSkill(u.ownerCountryId);

      const attStanceMod = this.getGroupStanceModifiers(u.groupId);
      const cellOwner = this.grid.getCountryIdAtWorldPoint(u.position);
      const nearInfraOrPort = this.isNearFriendlyLogistics(u.ownerCountryId, u.position.x, u.position.z);
      const supplyRecoveryMult = nearInfraOrPort ? 1.55 : 1.0;
      if (
        cellOwner === u.ownerCountryId ||
        this.alliances.areAllied(u.ownerCountryId, cellOwner) ||
        this.diplomacy.hasMilitaryAccess(cellOwner, u.ownerCountryId)
      ) {
        u.supplyStatus = Math.min(1.0, u.supplyStatus + dt * 0.25 * supplyRecoveryMult);
      } else if (u.isAtSea) {
        u.supplyStatus = 0.85;
      } else {
        u.supplyStatus = Math.max(0.65, u.supplyStatus - dt * (nearInfraOrPort ? 0.015 : 0.04));
      }

      for (let ri = 0; ri < radZones.length; ri++) {
        const rz = radZones[ri];
        const dx = u.position.x - rz.position.x;
        const dz = u.position.z - rz.position.z;
        if (dx * dx + dz * dz <= rz.radius * rz.radius) {
          u.health = Math.max(5, u.health - dt * 1.4);
          u.organization = Math.max(4, u.organization - dt * 2.2);
          break;
        }
      }

      const enemy = this.findNearestHostileUnit(u, 2.55);
      if (enemy) {
        u.state = TroopState.Combat;
        u.currentEnemyTargetId = enemy.id;
        u.entrenchment = Math.max(0, u.entrenchment - dt * 0.22);

        const attStats = getTplStats(u.ownerCountryId, u.templateId);
        const defStats = getTplStats(enemy.ownerCountryId, enemy.templateId);
        const attMods = getDocMods(u.ownerCountryId);
        const attTech = this.getUnitTechMult(u.ownerCountryId, u.divisionType);
        const defTech = this.getUnitTechMult(enemy.ownerCountryId, enemy.divisionType);
        const attFuelMult =
          u.divisionType === DivisionType.Tank ||
          u.divisionType === DivisionType.HeavyTank ||
          u.divisionType === DivisionType.Motorized ||
          u.divisionType === DivisionType.Mechanized ||
          u.divisionType === DivisionType.RocketArtillery ||
          u.divisionType === DivisionType.Heli
            ? getFuelMult(u.ownerCountryId)
            : 1.0;
        const attProf = (this.profiles.get(u.ownerCountryId)?.combatRating ?? 1.0) * attFuelMult;
        const defStanceMod = this.getGroupStanceModifiers(enemy.groupId);
        const terrainDefMult = this.grid.getTerrainDefenseMultiplierAt(enemy.position);
        const bunkerMitigation = this.getBunkerMitigationAt(enemy.ownerCountryId, enemy.position.x, enemy.position.z);

        const dps = computeCombatDps(
          u,
          enemy,
          attStats,
          defStats,
          attMods,
          attTech,
          defTech,
          attProf,
          attStanceMod.attMult,
          defStanceMod.defMult * bunkerMitigation,
          terrainDefMult
        );
        enemy.health -= dps * dt;
        enemy.organization = Math.max(0, enemy.organization - dps * 0.72 * dt);
        // Combat style specials: SpecOps/Paratroopers strip fortifications; RocketArtillery splashes adjacent enemies
        if (u.divisionType === DivisionType.SpecialForces || u.divisionType === DivisionType.Paratroopers) {
          enemy.entrenchment = Math.max(0, enemy.entrenchment - dt * 0.45);
        } else if (u.divisionType === DivisionType.RocketArtillery) {
          let splashHits = 0;
          const ecx = Math.floor(enemy.position.x / SPATIAL_CELL_SIZE);
          const ecz = Math.floor(enemy.position.z / SPATIAL_CELL_SIZE);
          for (let sx = -1; sx <= 1 && splashHits < 2; sx++) {
            for (let sz = -1; sz <= 1 && splashHits < 2; sz++) {
              const bucket = this.spatialUnits.get(spatialKey(ecx + sx, ecz + sz));
              if (!bucket) continue;
              for (let si = 0; si < bucket.length && splashHits < 2; si++) {
                const adj = bucket[si];
                if (adj.id === enemy.id || adj.health <= 0 || !this.isHostileTo(u.ownerCountryId, adj.ownerCountryId)) continue;
                const sdx = adj.position.x - enemy.position.x;
                const sdz = adj.position.z - enemy.position.z;
                if (sdx * sdx + sdz * sdz <= 3.2 * 3.2) {
                  adj.health -= dps * 0.28 * dt;
                  adj.organization = Math.max(0, adj.organization - dps * 0.35 * dt);
                  splashHits++;
                }
              }
            }
          }
        }
        if ((u.forceAttackDays ?? 0) > 0) {
          u.health = Math.max(4, u.health - dt * 1.9);
        }
        if ((u.lastStandDays ?? 0) > 0) {
          u.organization = Math.max(12, u.organization);
        }
        u.battleAdvantage = computeBattleBubbleScore(u, enemy);
        u.frontlinePrep = Math.max(0, u.frontlinePrep - dt * 0.015);
        this.doctrines.addXp(u.ownerCountryId, dt * 0.35);

        // Winning units (and Combine Striders/Gunships) roll forward & paint frontier territory
        const isCombineCombat = this.combineCountryId !== null && u.ownerCountryId === this.combineCountryId;
        if (
          (u.battleAdvantage >= 56 || isCombineCombat) &&
          u.paintTimer <= 0 &&
          !this.nav.isWaterWorldPoint(u.position) &&
          !this.nav.isWaterWorldPoint(enemy.position)
        ) {
          u.paintTimer = isCombineCombat ? 0.04 : 0.22;
          const pushPos = isCombineCombat
            ? { x: enemy.position.x, y: 0, z: enemy.position.z }
            : {
                x: u.position.x + (enemy.position.x - u.position.x) * 0.45,
                y: 0,
                z: u.position.z + (enemy.position.z - u.position.z) * 0.45,
              };
          const combatBrush = Math.max(2, Math.round(this.grid.gridW / 400)) + (isCombineCombat ? 4 : 0);
          const midOwner = this.grid.getCountryIdAtWorldPoint(pushPos);
          if (isCombineCombat || (midOwner >= 0 && this.isHostileTo(u.ownerCountryId, midOwner))) {
            if (midOwner >= 0 && this.isHostileTo(u.ownerCountryId, midOwner)) {
              this.grid.snapshotBeforeWar(midOwner);
            }
            this.grid.paintInvasionCorridor(
              u.position,
              pushPos,
              u.ownerCountryId,
              combatBrush,
              (vic) => this.isHostileTo(u.ownerCountryId, vic),
              (vic) => this.resolveCaptureBeneficiary(u.ownerCountryId, vic)
            );
          }
        }
        if (isCombineCombat && !this.nav.isWaterWorldPoint(enemy.position)) {
          const dxE = enemy.position.x - u.position.x;
          const dzE = enemy.position.z - u.position.z;
          const distE = Math.hypot(dxE, dzE);
          if (distE > 0.25) {
            const stepAdv = Math.min(distE * 0.5, 4.2 * dt);
            const advPt = {
              x: u.position.x + (dxE / distE) * stepAdv,
              y: 0,
              z: u.position.z + (dzE / distE) * stepAdv,
            };
            const advOwner = this.grid.getCountryIdAtWorldPoint(advPt);
            if (!this.nav.isWaterWorldPoint(advPt) && (advOwner < 0 || this.canCountryTraverse(u.ownerCountryId, advOwner))) {
              u.position.x = advPt.x;
              u.position.z = advPt.z;
            }
          }
        }
        continue;
      }

      u.currentEnemyTargetId = null;

      if (u.waypoints.length > 0 && u.waypointIndex < u.waypoints.length) {
        u.state = TroopState.Moving;
        u.entrenchment = Math.max(0, u.entrenchment - dt * 0.45);
        const prevPos: Vec3 = { x: u.position.x, y: 0, z: u.position.z };
        const target = u.waypoints[u.waypointIndex];
        const dx = target.x - u.position.x;
        const dz = target.z - u.position.z;
        const dist = Math.hypot(dx, dz);

        const stats = getTplStats(u.ownerCountryId, u.templateId);
        const mods = getDocMods(u.ownerCountryId);
        const inWater = this.nav.isWaterWorldPoint(u.position);
        u.isAtSea = inWater;
        const forceSpeedMult = (u.forceAttackDays ?? 0) > 0 ? 1.18 : 1.0;
        const infraSpeedMult = nearInfraOrPort ? 1.28 : 1.0;
        const gpsSpeedMult = getSpBonus(u.ownerCountryId).speedMult;
        const fuelSpeedMult =
          u.divisionType === DivisionType.Tank ||
          u.divisionType === DivisionType.HeavyTank ||
          u.divisionType === DivisionType.Motorized ||
          u.divisionType === DivisionType.Mechanized ||
          u.divisionType === DivisionType.RocketArtillery ||
          u.divisionType === DivisionType.Heli
            ? getFuelMult(u.ownerCountryId)
            : 1.0;
        const isGpsSpoofed = (u.gpsSpoofedUntilDay ?? -1) > this.totalDays;
        const isCombineMove = this.combineCountryId !== null && u.ownerCountryId === this.combineCountryId;
        const speed =
          (inWater
            ? isCombineMove
              ? 5.5
              : 2.65
            : stats.speed *
              mods.speedMult *
              attStanceMod.speedMult *
              forceSpeedMult *
              infraSpeedMult *
              gpsSpeedMult *
              fuelSpeedMult) *
          (isGpsSpoofed ? 0.72 : isCombineMove ? 2.65 : 1.15);

        const arrivedStep = dist <= speed * dt + 0.15;
        const nextX = arrivedStep ? target.x : u.position.x + (dx / dist) * speed * dt;
        const nextZ = arrivedStep ? target.z : u.position.z + (dz / dist) * speed * dt;

        const nextIsWater = this.nav.isWaterWorldPoint({ x: nextX, y: 0, z: nextZ });
        if (!inWater && !nextIsWater) {
          const nextOwner = this.grid.getCountryIdAtWorldPoint({ x: nextX, y: 0, z: nextZ });
          const curIsAllowed = cellOwner < 0 || this.canCountryTraverse(u.ownerCountryId, cellOwner);
          if (nextOwner >= 0 && !this.canCountryTraverse(u.ownerCountryId, nextOwner) && (curIsAllowed || nextOwner !== cellOwner)) {
            const savedDest = u.targetDestination ? { ...u.targetDestination } : null;
            u.waypoints = [];
            u.waypointIndex = 0;
            u.targetDestination = null;
            if (savedDest && this.simElapsedSec >= (this.aiRouteCooldownUntilSec.get(u.id) ?? 0)) {
              const destOwner = this.grid.getCountryIdAtWorldPoint(savedDest);
              if (destOwner < 0 || this.canCountryTraverse(u.ownerCountryId, destOwner)) {
                const ok = this.routeUnitTo(u, savedDest);
                if (!ok) {
                  this.aiRouteCooldownUntilSec.set(u.id, this.simElapsedSec + 4.5);
                }
              }
            }
            if (u.waypoints.length === 0) {
              u.state = u.isGuardingBorder ? TroopState.Garrison : TroopState.Idle;
            }
            continue;
          }
        }

        if (arrivedStep) {
          u.position.x = target.x;
          u.position.z = target.z;
          u.waypointIndex++;
          if (u.waypointIndex >= u.waypoints.length) {
            u.waypoints = [];
            u.waypointIndex = 0;
            u.targetDestination = null;
            u.state = u.isGuardingBorder ? TroopState.Garrison : TroopState.Idle;
            u.isAtSea = nextIsWater;
            if (u.isGuardingBorder && u.borderTargetCountryId >= 0) {
              const targetRec = this.grid.getCountry(u.borderTargetCountryId);
              if (targetRec) {
                u.rotationY = Math.atan2(targetRec.capitalWorld.x - u.position.x, targetRec.capitalWorld.z - u.position.z);
              }
            }
          }
        } else {
          u.position.x = nextX;
          u.position.z = nextZ;
          u.rotationY = isGpsSpoofed ? u.rotationY + dt * 4.2 : Math.atan2(dx, dz);
        }

        if (!nextIsWater && (this.isCountryAtAnyWar(u.ownerCountryId) || this.grid.blankWorld)) {
          const underId = this.grid.getCountryIdAtWorldPoint(u.position);
          const enteredUnclaimed = this.grid.blankWorld && ((underId < 0 && this.grid.isLandAtWorldPoint(u.position)) || cellOwner < 0);
          const enteredHostile =
            enteredUnclaimed ||
            (underId >= 0 && this.isHostileTo(u.ownerCountryId, underId)) ||
            (cellOwner >= 0 && this.isHostileTo(u.ownerCountryId, cellOwner));
          if (enteredHostile || u.paintTimer <= 0) {
            u.paintTimer = isCombineMove ? 0.03 : 0.08;
            if (underId >= 0 && this.isHostileTo(u.ownerCountryId, underId)) {
              this.grid.snapshotBeforeWar(underId);
            }
            if (cellOwner >= 0 && this.isHostileTo(u.ownerCountryId, cellOwner)) {
              this.grid.snapshotBeforeWar(cellOwner);
            }
            const baseBrush = Math.max(2, Math.round(this.grid.gridW / 320));
            const mobileBonus = isCombineMove
              ? 5
              : u.divisionType === DivisionType.Tank ||
                  u.divisionType === DivisionType.HeavyTank ||
                  u.divisionType === DivisionType.Motorized ||
                  u.divisionType === DivisionType.Mechanized ||
                  u.divisionType === DivisionType.Paratroopers ||
                  u.divisionType === DivisionType.Heli
                ? 1
                : 0;
            this.grid.paintInvasionCorridor(
              prevPos,
              u.position,
              u.ownerCountryId,
              baseBrush + mobileBonus,
              (vic) => (vic === -1 && this.grid.blankWorld) || this.isHostileTo(u.ownerCountryId, vic),
              (vic) => (vic === -1 ? u.ownerCountryId : this.resolveCaptureBeneficiary(u.ownerCountryId, vic))
            );
          }
        }
      } else {
        u.state = u.isGuardingBorder ? TroopState.Garrison : TroopState.Idle;
        u.isAtSea = cellOwner < 0 && this.nav.isWaterWorldPoint(u.position);
        const grp = u.groupId !== null ? this.armyGroupById.get(u.groupId) : undefined;
        const extraEntrench =
          grp?.task === GroupTask.FallbackLine || (u.lastStandDays ?? 0) > 0 ? 0.22 : 0;
        u.entrenchment = Math.min(1, u.entrenchment + dt * (attStanceMod.entrenchRate + extraEntrench));
        if (u.isGuardingBorder) {
          const cap = grp?.task === GroupTask.OffensiveLine ? 0.40 : 0.30;
          u.frontlinePrep = Math.min(cap, u.frontlinePrep + dt * 0.03);
        }
        const stats = getTplStats(u.ownerCountryId, u.templateId);
        const maxOrg = stats.maxOrg + getDocMods(u.ownerCountryId).maxOrgBonus;
        u.organization = Math.min(maxOrg, u.organization + dt * 4.8 * u.supplyStatus);
        u.health = Math.min(u.maxHealth, u.health + dt * 1.8 * u.supplyStatus);
      }
    }

    if (deadIds.size > 0) {
      this.troops = this.troops.filter((u) => !deadIds.has(u.id));
      for (const g of this.armyGroups) {
        g.troopIds = g.troopIds.filter((id) => !deadIds.has(id));
      }
    }
  }

  private getUnitTechMult(countryId: number, dtype: DivisionType): number {
    switch (dtype) {
      case DivisionType.Tank:
      case DivisionType.HeavyTank:
        return this.research.getBranchCombatMultiplier(countryId, TechBranch.Armor);
      case DivisionType.Artillery:
      case DivisionType.RocketArtillery:
        return this.research.getBranchCombatMultiplier(countryId, TechBranch.Artillery);
      case DivisionType.Motorized:
      case DivisionType.Mechanized:
        return this.research.getBranchCombatMultiplier(countryId, TechBranch.Motorized);
      case DivisionType.Heli:
        return this.research.getBranchCombatMultiplier(countryId, TechBranch.Air);
      case DivisionType.Paratroopers:
      case DivisionType.SpecialForces:
      default:
        return this.research.getBranchCombatMultiplier(countryId, TechBranch.Infantry);
    }
  }

  private syncDiploCacheIfNeeded(): void {
    const ver = this.diplomacy.version + this.alliances.version * 131071;
    if (ver === this.cachedDiploVersion) return;
    this.cachedDiploVersion = ver;
    this.atWarFlags.fill(0);
    this.atWarExtraSet.clear();
    this.hostileMatrix.fill(0);
    this.traverseMatrix.fill(0);

    for (const k of this.diplomacy.activeWars) {
      const sep = k.indexOf(':');
      if (sep <= 0) continue;
      const a = Number(k.slice(0, sep));
      const b = Number(k.slice(sep + 1));
      if (a >= 0) {
        if (a < 512) this.atWarFlags[a] = 1;
        else this.atWarExtraSet.add(a);
      }
      if (b >= 0) {
        if (b < 512) this.atWarFlags[b] = 1;
        else this.atWarExtraSet.add(b);
      }
    }
    for (const [puppetId, masterId] of this.diplomacy.puppets.entries()) {
      const masterAtWar = masterId < 512 ? this.atWarFlags[masterId] === 1 : this.atWarExtraSet.has(masterId);
      if (masterAtWar) {
        if (puppetId < 512) this.atWarFlags[puppetId] = 1;
        else this.atWarExtraSet.add(puppetId);
      }
    }
  }

  private isCountryAtAnyWar(countryId: number): boolean {
    if (countryId < 0) return false;
    this.syncDiploCacheIfNeeded();
    return countryId < 512 ? this.atWarFlags[countryId] === 1 : this.atWarExtraSet.has(countryId);
  }

  // O(1) 3x3 spatial bucket hostile scan
  private findNearestHostileUnit(u: TroopUnitState, radius: number): TroopUnitState | null {
    if (!this.isCountryAtAnyWar(u.ownerCountryId)) return null;
    const cx = Math.floor(u.position.x / SPATIAL_CELL_SIZE);
    const cz = Math.floor(u.position.z / SPATIAL_CELL_SIZE);
    let best: TroopUnitState | null = null;
    let bestD2 = radius * radius;
    const ux = u.position.x;
    const uz = u.position.z;
    const uOwner = u.ownerCountryId;

    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const bucket = this.spatialUnits.get(spatialKey(cx + dx, cz + dz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const other = bucket[i];
          if (other.ownerCountryId === uOwner || other.health <= 0 || other.id === u.id) continue;
          const ddx = other.position.x - ux;
          if (ddx > radius || ddx < -radius) continue;
          const ddz = other.position.z - uz;
          if (ddz > radius || ddz < -radius) continue;
          const d2 = ddx * ddx + ddz * ddz;
          if (d2 < bestD2 && this.isHostileTo(uOwner, other.ownerCountryId)) {
            bestD2 = d2;
            best = other;
          }
        }
      }
    }
    return best;
  }

  public isHostileTo(countryA: number, countryB: number): boolean {
    if (countryA < 0 || countryB < 0 || countryA === countryB) return false;
    this.syncDiploCacheIfNeeded();
    if (countryA < 512 && countryB < 512) {
      if (this.atWarFlags[countryA] === 0 || this.atWarFlags[countryB] === 0) return false;
      const idx = (countryA << 9) | countryB;
      const cached = this.hostileMatrix[idx];
      if (cached !== 0) return cached === 2;
      const res = this.diplomacy.areEffectivelyAtWar(countryA, countryB, this.alliances);
      const code = res ? 2 : 1;
      this.hostileMatrix[idx] = code;
      this.hostileMatrix[(countryB << 9) | countryA] = code;
      return res;
    }
    return this.diplomacy.areEffectivelyAtWar(countryA, countryB, this.alliances);
  }

  public canCountryTraverse(moverId: number, cellOwnerId: number): boolean {
    if (cellOwnerId < 0) return this.grid.blankWorld;
    if (cellOwnerId === moverId) return true;
    this.syncDiploCacheIfNeeded();
    if (moverId >= 0 && moverId < 512 && cellOwnerId < 512) {
      const idx = (moverId << 9) | cellOwnerId;
      const cached = this.traverseMatrix[idx];
      if (cached !== 0) return cached === 2;
      const ok =
        this.alliances.areAllied(moverId, cellOwnerId) ||
        this.diplomacy.getMaster(cellOwnerId) === moverId ||
        this.diplomacy.hasMilitaryAccess(cellOwnerId, moverId) ||
        this.isHostileTo(moverId, cellOwnerId);
      this.traverseMatrix[idx] = ok ? 2 : 1;
      return ok;
    }
    if (this.alliances.areAllied(moverId, cellOwnerId)) return true;
    if (this.diplomacy.getMaster(cellOwnerId) === moverId) return true;
    if (this.diplomacy.hasMilitaryAccess(cellOwnerId, moverId)) return true;
    if (this.isHostileTo(moverId, cellOwnerId)) return true;
    return false;
  }

  // ============================================================================
  // Selection, Direct Movement & "Send Troops to Border" Frontline System
  // ============================================================================
  public selectTroopIds(ids: string[], additive = false): void {
    const idSet = new Set(ids);
    let anySelected = false;
    for (const u of this.troops) {
      if (u.ownerCountryId !== this.playerCountryId) {
        u.isSelected = false;
        continue;
      }
      if (additive) {
        if (idSet.has(u.id)) {
          u.isSelected = true;
          anySelected = true;
        }
      } else {
        u.isSelected = idSet.has(u.id);
        if (u.isSelected) anySelected = true;
      }
    }
    if (anySelected && ids.length > 0) {
      this.onAudioEvent?.('select_unit');
    }
  }

  public selectAllPlayerTroops(): number {
    const ids = this.getPlayerTroops().map((u) => u.id);
    this.selectTroopIds(ids, false);
    return ids.length;
  }

  public clearTroopSelection(): void {
    this.selectTroopIds([], false);
  }

  public orderSelectedTroopsTo(targetWorld: Vec3, emitNet = true): boolean {
    const selected = this.getSelectedTroops();
    if (selected.length === 0) return false;

    const targetOwner = this.grid.getCountryIdAtWorldPoint(targetWorld);
    if (targetOwner >= 0 && !this.canCountryTraverse(this.playerCountryId, targetOwner)) {
      const targetName = this.grid.getCountry(targetOwner)?.name ?? 'neutral territory';
      this.showToast(`Blocked: cannot march through neutral ${targetName}. Declare war or Send to Border.`);
      return false;
    }

    const ok = this.moveTroopsToWorld(
      selected.map((u) => u.id),
      targetWorld,
      this.playerCountryId
    );
    if (ok) {
      const isAttack = targetOwner >= 0 && this.isHostileTo(this.playerCountryId, targetOwner);
      this.onAudioEvent?.(isAttack ? 'attack_order' : 'move_order');
      if (emitNet) {
        this.onLocalCommand?.({ type: 'moveTroops', troopIds: selected.map((u) => u.id), target: targetWorld });
      }
    } else {
      this.showToast('No legal sovereign land or sea route available around neutral territory.');
    }
    return ok;
  }

  private moveTroopsToWorld(troopIds: string[], targetWorld: Vec3, actorCountryId: number): boolean {
    const units = troopIds
      .map((id) => this.troops.find((u) => u.id === id && u.ownerCountryId === actorCountryId))
      .filter((u): u is TroopUnitState => Boolean(u));
    if (units.length === 0) return false;

    let movedCount = 0;
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      u.isGuardingBorder = false;
      u.isAutoInvading = false;
      const angle = (i / Math.max(1, units.length)) * Math.PI * 2;
      const spread = units.length > 1 ? 0.45 : 0;
      let dest: Vec3 = {
        x: targetWorld.x + Math.cos(angle) * spread,
        y: 0,
        z: targetWorld.z + Math.sin(angle) * spread,
      };
      const spreadOwner = this.grid.getCountryIdAtWorldPoint(dest);
      if (spreadOwner >= 0 && !this.canCountryTraverse(actorCountryId, spreadOwner)) {
        dest = { x: targetWorld.x, y: 0, z: targetWorld.z };
      }
      if (this.routeUnitTo(u, dest)) movedCount++;
    }
    return movedCount > 0;
  }

  /**
   * Sends specified divisions cleanly along the ordered frontier of actorCountryId
   * facing `targetCountryId` (-2 = all foreign borders, >= 0 = specific nation).
   */
  public sendTroopsToBorder(
    troopIds: string[],
    targetCountryId = -2,
    actorCountryId = this.playerCountryId,
    emitNet = true
  ): boolean {
    const units = troopIds
      .map((id) => this.troops.find((u) => u.id === id && u.ownerCountryId === actorCountryId))
      .filter((u): u is TroopUnitState => Boolean(u));
    if (units.length === 0) return false;

    const { stagingPoints, hasSharedLandBorder } = this.grid.getOrderedFrontierPoints(
      actorCountryId,
      targetCountryId,
      units.length
    );
    if (stagingPoints.length === 0) return false;

    let routed = 0;
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      const slotPt = stagingPoints[i % stagingPoints.length];
      u.isAutoInvading = false;
      u.isGuardingBorder = true;
      u.borderTargetCountryId = targetCountryId;
      if (this.routeUnitTo(u, slotPt)) {
        routed++;
      }
    }

    if (actorCountryId === this.playerCountryId) {
      const targetName =
        targetCountryId >= 0 ? this.grid.getCountry(targetCountryId)?.name ?? 'neighbor' : 'All Borders';
      this.showToast(
        hasSharedLandBorder
          ? `Deploying ${units.length} division(s) along ${targetName} border.`
          : `Staging ${units.length} division(s) on coastal embarkation line facing ${targetName}.`
      );
      if (routed > 0) {
        const isAttack = targetCountryId >= 0 && this.isHostileTo(actorCountryId, targetCountryId);
        this.onAudioEvent?.(isAttack ? 'attack_order' : 'move_order');
      }
    }

    if (emitNet && actorCountryId === this.playerCountryId) {
      this.onLocalCommand?.({ type: 'sendToBorder', troopIds: units.map((u) => u.id), targetCountryId });
    }
    return routed > 0;
  }

  /**
   * Convenience action from Selected Divisions Panel or Foreign Country Inspector:
   * sends selected divisions, or if none selected, deploys idle home divisions (up to 60%).
   */
  public sendSelectionToBorder(targetCountryId = -2): boolean {
    let chosen = this.getSelectedTroops();
    if (chosen.length === 0) {
      const all = this.getPlayerTroops();
      if (all.length === 0) {
        this.showToast('No divisions available to deploy.');
        return false;
      }
      const idle = all.filter((u) => u.state === TroopState.Idle || !u.isAutoInvading);
      const take = Math.max(1, Math.ceil((idle.length > 0 ? idle : all).length * 0.6));
      chosen = (idle.length > 0 ? idle : all).slice(0, take);
      this.selectTroopIds(
        chosen.map((u) => u.id),
        false
      );
    }
    return this.sendTroopsToBorder(
      chosen.map((u) => u.id),
      targetCountryId,
      this.playerCountryId,
      true
    );
  }

  public haltTroops(troopIds: string[], actorCountryId = this.playerCountryId, emitNet = true): void {
    let anyHalted = false;
    for (const tid of troopIds) {
      const u = this.troops.find((x) => x.id === tid && x.ownerCountryId === actorCountryId);
      if (!u) continue;
      if (u.waypoints.length > 0 || u.state === TroopState.Moving || u.state === TroopState.Combat) {
        anyHalted = true;
      }
      u.waypoints = [];
      u.waypointIndex = 0;
      u.targetDestination = null;
      u.isAutoInvading = false;
      u.state = u.isGuardingBorder ? TroopState.Garrison : TroopState.Idle;
    }
    if (anyHalted && actorCountryId === this.playerCountryId) {
      this.onAudioEvent?.('retreat_order');
    }
    if (emitNet && actorCountryId === this.playerCountryId) {
      this.onLocalCommand?.({ type: 'haltTroops', troopIds });
    }
  }

  public routeUnitTo(u: TroopUnitState, dest: Vec3): boolean {
    const destInWater = this.nav.isWaterWorldPoint(dest);
    if (destInWater) {
      const sea = this.nav.findSeaPath(u.position, dest);
      if (sea.length > 0) {
        u.waypoints = sea;
        u.waypointIndex = 0;
        u.targetDestination = dest;
        return true;
      }
      return false;
    }

    const { waypoints } = this.nav.tryGetInvasionWaypoint(
      u.position,
      dest,
      (cid) => this.canCountryTraverse(u.ownerCountryId, cid)
    );
    if (waypoints.length === 0) return false;
    u.waypoints = waypoints;
    u.waypointIndex = 0;
    u.targetDestination = dest;
    return true;
  }

  // ============================================================================
  // ArmyGroupManager + Frontline Stances & Battle Plans
  // ============================================================================
  public createArmyGroupFromSelection(emitNet = true): ArmyGroupState | null {
    const selected = this.getSelectedTroops();
    if (selected.length === 0) {
      this.showToast('Select 1 or more divisions first (click or drag box).');
      return null;
    }
    const grp = this.createArmyGroupForTroops(
      this.playerCountryId,
      selected.map((u) => u.id)
    );
    if (grp && emitNet) {
      this.onLocalCommand?.({ type: 'createArmyGroup', troopIds: grp.troopIds, name: grp.name });
    }
    return grp;
  }

  private createArmyGroupForTroops(ownerCountryId: number, troopIds: string[], customName?: string): ArmyGroupState | null {
    const units = troopIds
      .map((id) => this.troops.find((u) => u.id === id && u.ownerCountryId === ownerCountryId))
      .filter((u): u is TroopUnitState => Boolean(u));
    if (units.length === 0) return null;

    const id = this.nextGroupId++;
    const owner = this.grid.getCountry(ownerCountryId);
    const general = owner ? this.roster.getGeneralsFor(owner)[(id - 1) % 4] : null;
    const grp: ArmyGroupState = {
      id,
      ownerCountryId,
      name: customName ?? `Army Group ${id}`,
      troopIds: units.map((u) => u.id),
      general,
      task: GroupTask.None,
      stance: 'Balanced',
      targetCountryId: -1,
      targetName: '',
      planStatus: 'Ready',
      prepBonus: 0,
      frontlinePoints: [],
    };
    for (const u of units) {
      if (u.groupId !== null) {
        const old = this.armyGroups.find((g) => g.id === u.groupId);
        if (old) old.troopIds = old.troopIds.filter((tid) => tid !== u.id);
      }
      u.groupId = id;
      u.generalSkillBonus = general?.skillLevel ?? 0;
    }
    this.armyGroups.push(grp);
    return grp;
  }

  public selectArmyGroup(groupId: number): void {
    const grp = this.armyGroups.find((g) => g.id === groupId && g.ownerCountryId === this.playerCountryId);
    if (!grp) return;
    this.selectTroopIds(grp.troopIds, false);
  }

  public disbandArmyGroup(groupId: number, emitNet = true): void {
    const grp = this.armyGroups.find((g) => g.id === groupId);
    if (!grp) return;
    for (const tid of grp.troopIds) {
      const u = this.troops.find((x) => x.id === tid);
      if (u) {
        u.groupId = null;
        u.generalSkillBonus = 0;
        u.isAutoInvading = false;
        u.isGuardingBorder = false;
        u.borderTargetCountryId = -1;
      }
    }
    this.armyGroups = this.armyGroups.filter((g) => g.id !== groupId);
    if (emitNet && grp.ownerCountryId === this.playerCountryId) {
      this.onLocalCommand?.({ type: 'disbandArmyGroup', groupId });
    }
  }

  public setArmyGroupStance(groupId: number, stance: FrontlineStance, emitNet = true): void {
    const grp = this.armyGroups.find((g) => g.id === groupId);
    if (!grp) return;
    grp.stance = stance;
    if (emitNet && grp.ownerCountryId === this.playerCountryId) {
      this.onLocalCommand?.({ type: 'setGroupStance', groupId, stance });
    }
  }

  private resolveOrCreateOrderGroup(groupId?: number, actorCountryId = this.playerCountryId): ArmyGroupState | null {
    if (groupId !== undefined && groupId !== null) {
      const explicit = this.armyGroups.find((g) => g.id === groupId && g.ownerCountryId === actorCountryId);
      if (explicit) return explicit;
    }
    if (actorCountryId === this.playerCountryId) {
      const sel = this.getSelectedTroops();
      if (sel.length > 0) {
        if (sel[0].groupId !== null) {
          const existing = this.armyGroups.find((g) => g.id === sel[0].groupId && g.ownerCountryId === actorCountryId);
          if (existing) return existing;
        }
        return this.createArmyGroupFromSelection(true);
      }
      const ownedGroups = this.armyGroups.filter((g) => g.ownerCountryId === actorCountryId);
      if (ownedGroups.length > 0) return ownedGroups[0];
      const allPlayer = this.getPlayerTroops();
      if (allPlayer.length > 0) {
        const take = allPlayer.slice(0, Math.max(1, Math.ceil(allPlayer.length * 0.5)));
        this.selectTroopIds(take.map((u) => u.id), false);
        return this.createArmyGroupFromSelection(true);
      }
    }
    return null;
  }

  public setArmyGroupTask(groupId: number, task: GroupTask, targetCountryId = -1, emitNet = true): void {
    const grp = this.armyGroups.find((g) => g.id === groupId);
    if (!grp) return;
    const ownerId = grp.ownerCountryId;

    if (
      (task === GroupTask.Invade ||
        task === GroupTask.LandInvade ||
        task === GroupTask.NavalInvade ||
        task === GroupTask.Attack ||
        task === GroupTask.OffensiveLine) &&
      targetCountryId < 0
    ) {
      const enemies = this.diplomacy.getWarEnemies(ownerId);
      if (enemies.length > 0) targetCountryId = enemies[0];
      else if (ownerId === this.playerCountryId && this.selectedCountryId !== null && this.selectedCountryId !== ownerId) {
        targetCountryId = this.selectedCountryId;
      }
    }

    if (
      targetCountryId >= 0 &&
      (task === GroupTask.Invade || task === GroupTask.LandInvade || task === GroupTask.NavalInvade || task === GroupTask.Attack) &&
      !this.isHostileTo(ownerId, targetCountryId)
    ) {
      if (ownerId === this.playerCountryId) {
        this.showToast('Declare war on target nation first before ordering invasion.');
      }
      return;
    }

    grp.task = task;
    grp.targetCountryId = targetCountryId;
    grp.targetName =
      targetCountryId === -2
        ? 'All Borders'
        : targetCountryId >= 0
          ? this.grid.getCountry(targetCountryId)?.name ?? ''
          : '';

    const units = grp.troopIds
      .map((id) => this.troops.find((u) => u.id === id))
      .filter((u): u is TroopUnitState => Boolean(u));

    if (task === GroupTask.Garrison) {
      grp.frontlinePoints = [];
      grp.orderCenter = null;
      grp.planStatus = 'Garrisoning Key Hubs';
      const ownerRec = this.grid.getCountry(ownerId);
      const hubs: Vec3[] = [];
      if (ownerRec) hubs.push(ownerRec.capitalWorld);
      for (const b of this.buildings) {
        if (b.ownerCountryId === ownerId) hubs.push(b.position);
      }
      const coastalPort = ownerRec ? this.nav.getCoastalPortPoint(ownerRec.capitalWorld) : null;
      if (coastalPort && this.grid.getCountryIdAtWorldPoint(coastalPort) === ownerId) hubs.push(coastalPort);

      units.forEach((u, i) => {
        u.isAutoInvading = false;
        u.isGuardingBorder = true;
        u.borderTargetCountryId = -1;
        const p =
          hubs.length > 0 && i < hubs.length * 2
            ? {
                x: hubs[i % hubs.length].x + Math.cos(i * 1.3) * 0.65,
                y: 0,
                z: hubs[i % hubs.length].z + Math.sin(i * 1.3) * 0.65,
              }
            : this.findSafeLandSpotInCountry(ownerId, i * 11 + 3);
        if (p) this.routeUnitTo(u, p);
      });
    } else if (task === GroupTask.FallbackLine) {
      const anchor = grp.orderCenter ?? this.grid.getCountry(ownerId)?.capitalWorld ?? { x: 0, y: 0, z: 0 };
      this.applyFallbackLineGeometry(grp, units, anchor);
    } else if (task === GroupTask.BorderPatrol) {
      const resolvedTarget = targetCountryId === -1 ? -2 : targetCountryId;
      grp.targetCountryId = resolvedTarget;
      grp.targetName =
        resolvedTarget === -2 ? 'All Borders' : this.grid.getCountry(resolvedTarget)?.name ?? 'Border';
      const frontier = this.grid.getOrderedFrontierPoints(ownerId, resolvedTarget, Math.max(4, units.length));
      grp.frontlinePoints = frontier.linePoints;
      grp.orderCenter = null;
      grp.planStatus = `Frontline: ${grp.targetName}`;

      units.forEach((u, i) => {
        u.isAutoInvading = false;
        u.isGuardingBorder = true;
        u.borderTargetCountryId = resolvedTarget;
        const p =
          frontier.stagingPoints.length > 0
            ? frontier.stagingPoints[i % frontier.stagingPoints.length]
            : this.findSafeLandSpotInCountry(ownerId, i);
        if (p) this.routeUnitTo(u, p);
      });
    } else if (task === GroupTask.OffensiveLine && targetCountryId >= 0) {
      const frontier = this.grid.getOrderedFrontierPoints(ownerId, targetCountryId, Math.max(4, units.length));
      const tgtRec = this.grid.getCountry(targetCountryId);
      grp.frontlinePoints = frontier.linePoints;
      if (!grp.orderCenter && tgtRec) grp.orderCenter = { ...tgtRec.capitalWorld };
      grp.planStatus = `Offensive Plan: ${grp.targetName}`;

      units.forEach((u, i) => {
        u.isAutoInvading = false;
        u.isGuardingBorder = true;
        u.borderTargetCountryId = targetCountryId;
        const p =
          frontier.stagingPoints.length > 0
            ? frontier.stagingPoints[i % frontier.stagingPoints.length]
            : this.findSafeLandSpotInCountry(ownerId, i);
        if (p) this.routeUnitTo(u, p);
      });
    } else if (
      (task === GroupTask.Invade ||
        task === GroupTask.LandInvade ||
        task === GroupTask.NavalInvade ||
        task === GroupTask.Attack ||
        task === GroupTask.ConcentratedLine) &&
      targetCountryId >= 0
    ) {
      const frontier = this.grid.getOrderedFrontierPoints(ownerId, targetCountryId, Math.max(4, units.length));
      grp.frontlinePoints = frontier.linePoints;
      grp.planStatus = task === GroupTask.NavalInvade ? `Naval Invasion: ${grp.targetName}` : `Advancing: ${grp.targetName}`;
      units.forEach((u, i) => {
        u.isGuardingBorder = false;
        u.isAutoInvading = true;
        u.autoInvasionType =
          task === GroupTask.NavalInvade
            ? AutoInvasionType.NavalOnly
            : task === GroupTask.LandInvade
              ? AutoInvasionType.LandOnly
              : AutoInvasionType.Any;
        u.invadeTargetCountryId = targetCountryId;
        const targetPt =
          grp.orderCenter && i === 0
            ? grp.orderCenter
            : this.findSafeLandSpotInCountry(targetCountryId, i * 7 + 1);
        if (targetPt) this.routeUnitTo(u, targetPt);
      });
    } else {
      grp.frontlinePoints = [];
      grp.orderCenter = null;
      grp.planStatus = 'Standby';
      for (const u of units) {
        u.isAutoInvading = false;
        u.isGuardingBorder = false;
        u.waypoints = [];
        u.waypointIndex = 0;
      }
    }

    if (emitNet && ownerId === this.playerCountryId) {
      this.onLocalCommand?.({ type: 'setGroupTask', groupId, task, targetCountryId: grp.targetCountryId });
    }
  }

  private applyFallbackLineGeometry(grp: ArmyGroupState, units: TroopUnitState[], center: Vec3): void {
    const ownerId = grp.ownerCountryId;
    const cap = this.grid.getCountry(ownerId)?.capitalWorld ?? center;
    let dx = center.x - cap.x;
    let dz = center.z - cap.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.2) {
      dx = 0;
      dz = 1;
    } else {
      dx /= len;
      dz /= len;
    }
    // Line runs perpendicular to capital->center axis
    const tx = -dz;
    const tz = dx;
    const span = Math.max(3.6, Math.min(8.5, Math.max(3, units.length) * 0.95));
    const samples = 11;
    const pts: Vec3[] = [];
    for (let i = 0; i < samples; i++) {
      const frac = i / (samples - 1) - 0.5;
      const cand: Vec3 = { x: center.x + tx * span * frac, y: 0, z: center.z + tz * span * frac };
      const under = this.grid.getCountryIdAtWorldPoint(cand);
      if (under === ownerId || this.alliances.areAllied(ownerId, under)) {
        pts.push(cand);
      } else {
        pts.push({
          x: center.x + tx * span * frac * 0.45,
          y: 0,
          z: center.z + tz * span * frac * 0.45,
        });
      }
    }
    grp.frontlinePoints = pts;
    grp.orderCenter = { ...center };
    grp.planStatus = 'Defense Line (Entrenching)';
    units.forEach((u, i) => {
      u.isAutoInvading = false;
      u.isGuardingBorder = true;
      u.borderTargetCountryId = -1;
      u.entrenchment = Math.max(u.entrenchment, 0.55);
      const slot = pts[Math.min(pts.length - 1, Math.floor(((i + 0.5) / Math.max(1, units.length)) * pts.length))];
      if (slot) this.routeUnitTo(u, slot);
    });
  }

  public assignDefenseLine(
    centerWorld: Vec3,
    groupId?: number,
    actorCountryId = this.playerCountryId,
    emitNet = true
  ): boolean {
    const ownerAtPt = this.grid.getCountryIdAtWorldPoint(centerWorld);
    if (ownerAtPt !== actorCountryId && !this.alliances.areAllied(actorCountryId, ownerAtPt)) {
      if (actorCountryId === this.playerCountryId) {
        this.showToast('Defense Line must be drawn inside friendly or allied territory.');
      }
      return false;
    }
    const grp = this.resolveOrCreateOrderGroup(groupId, actorCountryId);
    if (!grp) {
      if (actorCountryId === this.playerCountryId) this.showToast('No divisions available for Defense Line.');
      return false;
    }
    grp.task = GroupTask.FallbackLine;
    grp.targetCountryId = -1;
    grp.targetName = 'Fallback Defense';
    const units = grp.troopIds
      .map((id) => this.troops.find((u) => u.id === id))
      .filter((u): u is TroopUnitState => Boolean(u));
    this.applyFallbackLineGeometry(grp, units, centerWorld);

    if (actorCountryId === this.playerCountryId) {
      this.planTargetingMode = null;
      this.onAudioEvent?.('retreat_order');
      this.showToast(`${grp.name}: Defense Line established (Fortifying).`);
      if (emitNet) {
        this.onLocalCommand?.({
          type: 'setFallbackLine',
          groupId: grp.id,
          center: centerWorld,
          troopIds: [...grp.troopIds],
        });
      }
    }
    return true;
  }

  public assignOffensiveLine(
    targetWorld: Vec3,
    groupId?: number,
    actorCountryId = this.playerCountryId,
    emitNet = true
  ): boolean {
    const grp = this.resolveOrCreateOrderGroup(groupId, actorCountryId);
    if (!grp) {
      if (actorCountryId === this.playerCountryId) this.showToast('No divisions available for Offensive Line.');
      return false;
    }
    let targetCountryId = this.grid.getCountryIdAtWorldPoint(targetWorld);
    if (targetCountryId < 0 || targetCountryId === actorCountryId) {
      // Pick nearest foreign capital to targetWorld if clicked on border/ocean edge
      let bestId = -1;
      let bestD2 = Infinity;
      for (const c of this.grid.getAllCountries()) {
        if (c.pixelCount <= 0 || c.id === actorCountryId) continue;
        const d2 = (c.capitalWorld.x - targetWorld.x) ** 2 + (c.capitalWorld.z - targetWorld.z) ** 2;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestId = c.id;
        }
      }
      targetCountryId = bestId;
    }
    if (targetCountryId < 0) return false;

    grp.orderCenter = { ...targetWorld };
    this.setArmyGroupTask(grp.id, GroupTask.OffensiveLine, targetCountryId, false);
    if (actorCountryId === this.playerCountryId) {
      this.planTargetingMode = null;
      this.showToast(`${grp.name}: Offensive spearhead plotted vs ${grp.targetName}. Press Execute (▶) when ready.`);
      if (emitNet) {
        this.onLocalCommand?.({
          type: 'setOffensiveLine',
          groupId: grp.id,
          target: targetWorld,
          troopIds: [...grp.troopIds],
        });
      }
    }
    return true;
  }

  public activateForceAttack(
    groupId?: number,
    actorCountryId = this.playerCountryId,
    emitNet = true
  ): boolean {
    const grp = this.resolveOrCreateOrderGroup(groupId, actorCountryId);
    if (!grp) return false;
    const actor = this.grid.getCountry(actorCountryId);
    const cost = 80_000_000;
    if (!actor || actor.treasury < cost) {
      if (actorCountryId === this.playerCountryId) this.showToast('Force Attack requires $80M command reserve.');
      return false;
    }
    actor.treasury -= cost;
    grp.forceAttackDays = 14;
    grp.lastStandDays = 0;
    for (const tid of grp.troopIds) {
      const u = this.troops.find((x) => x.id === tid);
      if (u) {
        u.forceAttackDays = 14;
        u.lastStandDays = 0;
      }
    }
    if (actorCountryId === this.playerCountryId) {
      this.showToast(`${grp.name}: FORCE ATTACK ordered (+40% Breakthrough, 14d).`);
      if (emitNet) {
        this.onLocalCommand?.({
          type: 'activateForceAttack',
          groupId: grp.id,
          troopIds: [...grp.troopIds],
        });
      }
    }
    return true;
  }

  public activateLastStand(
    groupId?: number,
    actorCountryId = this.playerCountryId,
    emitNet = true
  ): boolean {
    const grp = this.resolveOrCreateOrderGroup(groupId, actorCountryId);
    if (!grp) return false;
    const actor = this.grid.getCountry(actorCountryId);
    const cost = 80_000_000;
    if (!actor || actor.treasury < cost) {
      if (actorCountryId === this.playerCountryId) this.showToast('Last Stand requires $80M emergency reserve.');
      return false;
    }
    actor.treasury -= cost;
    grp.lastStandDays = 14;
    grp.forceAttackDays = 0;
    for (const tid of grp.troopIds) {
      const u = this.troops.find((x) => x.id === tid);
      if (u) {
        u.lastStandDays = 14;
        u.forceAttackDays = 0;
        u.entrenchment = Math.max(u.entrenchment, 0.65);
      }
    }
    if (actorCountryId === this.playerCountryId) {
      this.showToast(`${grp.name}: LAST STAND ordered (+45% Defense, Hold at all costs, 14d).`);
      if (emitNet) {
        this.onLocalCommand?.({
          type: 'activateLastStand',
          groupId: grp.id,
          troopIds: [...grp.troopIds],
        });
      }
    }
    return true;
  }

  public executeFrontlinePush(groupId: number, emitNet = true): boolean {
    const grp = this.armyGroups.find((g) => g.id === groupId);
    if (!grp) return false;
    let targetId = grp.targetCountryId;
    const ownerId = grp.ownerCountryId;
    if (targetId < 0) {
      const enemies = this.diplomacy.getWarEnemies(ownerId);
      if (enemies.length > 0) targetId = enemies[0];
    }
    if (targetId < 0 || !this.isHostileTo(ownerId, targetId)) {
      if (ownerId === this.playerCountryId) {
        this.showToast('No war target on frontline — Declare War before executing push.');
      }
      return false;
    }
    this.setArmyGroupTask(groupId, GroupTask.Attack, targetId, false);
    if (ownerId === this.playerCountryId) {
      this.onAudioEvent?.('attack_order');
      if (emitNet) {
        this.onLocalCommand?.({ type: 'executeFrontlinePush', groupId });
      }
    }
    return true;
  }

  private tickArmyGroupPlans(dt: number): void {
    let troopLookupBuilt = false;
    for (const grp of this.armyGroups) {
      if (grp.task === GroupTask.BorderPatrol || grp.task === GroupTask.FallbackLine) {
        grp.prepBonus = Math.min(30, grp.prepBonus + dt * 1.4);
      } else if (grp.task === GroupTask.OffensiveLine) {
        grp.prepBonus = Math.min(40, grp.prepBonus + dt * 1.8);
      }

      if (grp.targetCountryId < 0) continue;
      if (
        grp.task === GroupTask.Invade ||
        grp.task === GroupTask.LandInvade ||
        grp.task === GroupTask.NavalInvade ||
        grp.task === GroupTask.Attack
      ) {
        const target = this.grid.getCountry(grp.targetCountryId);
        if (!target || target.pixelCount <= 0 || !this.isHostileTo(grp.ownerCountryId, grp.targetCountryId)) {
          grp.task = GroupTask.None;
          grp.planStatus = 'Objective Complete';
          grp.frontlinePoints = [];
          grp.orderCenter = null;
          continue;
        }
        if (!troopLookupBuilt) {
          this.troopByIdScratch.clear();
          for (let ti = 0; ti < this.troops.length; ti++) {
            this.troopByIdScratch.set(this.troops[ti].id, this.troops[ti]);
          }
          troopLookupBuilt = true;
        }
        for (let i = 0; i < grp.troopIds.length; i++) {
          const u = this.troopByIdScratch.get(grp.troopIds[i]);
          if (!u) continue;
          if ((u.state === TroopState.Idle || u.state === TroopState.Garrison) && u.waypoints.length === 0) {
            if (this.simElapsedSec < (this.aiRouteCooldownUntilSec.get(u.id) ?? 0)) continue;
            const p = this.findSafeLandSpotInCountry(grp.targetCountryId, Math.floor(this.totalDays) + i * 5);
            const ok = p ? this.routeUnitTo(u, p) : false;
            this.aiRouteCooldownUntilSec.set(u.id, this.simElapsedSec + (ok ? 2.5 : 7.0));
          }
        }
      }
    }
  }

  public getBorderFrontlineOverlays(): BorderFrontlineOverlay[] {
    const out: BorderFrontlineOverlay[] = [];
    for (const grp of this.armyGroups) {
      if (grp.ownerCountryId !== this.playerCountryId) continue;
      if (grp.frontlinePoints.length < 2) continue;
      const isAttacking =
        grp.task === GroupTask.Invade ||
        grp.task === GroupTask.LandInvade ||
        grp.task === GroupTask.NavalInvade ||
        grp.task === GroupTask.Attack;
      const kind: BorderFrontlineOverlay['kind'] =
        grp.task === GroupTask.FallbackLine
          ? 'defense'
          : isAttacking || grp.task === GroupTask.OffensiveLine
            ? 'offense'
            : 'frontline';

      const unitPositions: Vec3[] = [];
      for (const tid of grp.troopIds) {
        const u = this.troops.find((x) => x.id === tid);
        if (u) unitPositions.push(u.position);
      }

      const fallbackArrowTarget =
        kind === 'offense' && grp.targetCountryId >= 0
          ? grp.orderCenter ?? this.grid.getCountry(grp.targetCountryId)?.capitalWorld ?? null
          : null;

      out.push({
        id: `grp_${grp.id}`,
        ownerCountryId: grp.ownerCountryId,
        targetCountryId: grp.targetCountryId,
        kind,
        stance: grp.stance,
        points: grp.frontlinePoints,
        unitPositions,
        arrowTarget: fallbackArrowTarget,
        isAttacking,
      });
    }
    return out;
  }

  // ============================================================================
  // Construction, Airforce, Navy, Nuclear & Intelligence Actions
  // ============================================================================
  public finishBuildingConstruction(
    ownerCountryId: number,
    kind: Exclude<BuildKind, BuildKind.None>,
    pos: Vec3
  ): BuildingEntity {
    const entity: BuildingEntity = {
      id: `bld_${this.nextEntityId++}`,
      kind,
      ownerCountryId,
      position: { x: pos.x, y: 0, z: pos.z },
      level: 1,
    };
    if (kind === BuildKind.Silo) {
      const triad = REAL_NUCLEAR_TRIAD_SPECS[ownerCountryId];
      entity.missileCount = 1;
      entity.missileCapacity = 8;
      entity.missileSystemName = triad?.siloSystem ?? 'Hardened ICBM';
      entity.hardenedLevel = 1;
    } else if (kind === BuildKind.Airbase) {
      entity.aircraftCount = 4;
      entity.maxAircraft = 6;
      entity.airStrikeCooldown = 0;
    } else if (kind === BuildKind.ADF) {
      entity.defenseRadius = 11;
      entity.interceptCharges = 3;
    } else if (kind === BuildKind.Turret) {
      entity.defenseRadius = 4.2;
      entity.turretCooldown = 0;
    } else if (kind === BuildKind.Radar) {
      entity.radarRadius = 16.0;
    } else if (kind === BuildKind.Bank) {
      entity.dailyIncomeBonus = 42_000_000;
    } else if (kind === BuildKind.CivFactory) {
      const c = this.grid.getCountry(ownerCountryId);
      if (c) c.civilianFactories += 1;
    } else if (kind === BuildKind.MilFactory) {
      this.production.addMilFactories(ownerCountryId, 1);
    } else if (kind === BuildKind.Spaceport) {
      const sp = this.spaceProgram.getState(ownerCountryId, this.scenario.year);
      sp.spaceportsBuilt += 1;
    } else if (kind === BuildKind.Railway) {
      // Connect nearest two cities owned by this country near the new rail hub
      const ownedCities = this.cities
        .filter((c) => c.countryId === ownerCountryId)
        .sort(
          (a, b) =>
            Math.hypot(a.position.x - pos.x, a.position.z - pos.z) -
            Math.hypot(b.position.x - pos.x, b.position.z - pos.z)
        );
      if (ownedCities.length >= 2) {
        const a = ownedCities[0];
        const b = ownedCities[1];
        const exists = this.railwayLinks.some(
          (r) => (r.cityAId === a.id && r.cityBId === b.id) || (r.cityAId === b.id && r.cityBId === a.id)
        );
        if (!exists) {
          this.railwayLinks.push(createRailwayLink(`rail_${this.nextEntityId++}`, a, b, ownerCountryId, 2));
        }
      }
    }
    this.buildings.push(entity);
    if (kind === BuildKind.Radar && ownerCountryId === this.playerCountryId) {
      this.updateFogOfWarVisibility();
    }
    if (ownerCountryId === this.playerCountryId) {
      this.showToast(`Construction Completed: ${BUILD_COSTS[kind].label}`);
    }
    return entity;
  }

  private tickDefenseTurrets(dt: number): void {
    const r = 4.2;
    const r2 = r * r;
    for (let bi = 0; bi < this.buildings.length; bi++) {
      const b = this.buildings[bi];
      if (b.kind !== BuildKind.Turret) continue;
      b.turretCooldown = Math.max(0, (b.turretCooldown ?? 0) - dt);
      if (b.turretCooldown > 0) continue;

      const cx = Math.floor(b.position.x / SPATIAL_CELL_SIZE);
      const cz = Math.floor(b.position.z / SPATIAL_CELL_SIZE);
      let target: TroopUnitState | null = null;
      let bestD2 = r2;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const bucket = this.spatialUnits.get(spatialKey(cx + dx, cz + dz));
          if (!bucket) continue;
          for (let i = 0; i < bucket.length; i++) {
            const u = bucket[i];
            if (u.health <= 0 || !this.isHostileTo(b.ownerCountryId, u.ownerCountryId)) continue;
            const ddx = u.position.x - b.position.x;
            const ddz = u.position.z - b.position.z;
            const d2 = ddx * ddx + ddz * ddz;
            if (d2 <= bestD2) {
              bestD2 = d2;
              target = u;
            }
          }
        }
      }

      if (target) {
        target.health -= 11.5;
        target.organization = Math.max(0, target.organization - 8.5);
        target.paintTimer = Math.max(target.paintTimer, 0.75);
        b.turretCooldown = 1.15;
        this.explosions.push({
          id: `exp_${this.nextEntityId++}`,
          position: { x: target.position.x, y: 0.25, z: target.position.z },
          age: 0,
          duration: 0.55,
          isNuclear: false,
        });
      }
    }
  }

  public placeBuilding(
    kind: Exclude<BuildKind, BuildKind.None>,
    pos: Vec3,
    actorCountryId = this.playerCountryId,
    emitNet = true
  ): { ok: boolean; reason?: string } {
    const actor = this.grid.getCountry(actorCountryId);
    if (!actor) return { ok: false, reason: 'No active nation.' };
    const queued = this.construction.getQueue(actor.id);
    const check = validateBuildingPlacement(this.grid, this.buildings, actor.id, kind, pos, actor.treasury, queued);
    if (!check.ok) {
      if (check.reason && actorCountryId === this.playerCountryId) this.showToast(check.reason);
      return check;
    }
    const cost = BUILD_COSTS[kind].cost;
    actor.treasury -= cost;

    if (this.sandboxInstantBuild && actor.id === this.playerCountryId) {
      this.finishBuildingConstruction(actor.id, kind, pos);
      if (actorCountryId === this.playerCountryId) {
        this.onAudioEvent?.('click');
        if (emitNet) this.onLocalCommand?.({ type: 'placeBuilding', kind, pos });
      }
      return { ok: true };
    }

    this.construction.enqueue(actor.id, kind, pos);
    if (actorCountryId === this.playerCountryId) {
      this.onAudioEvent?.('click');
      this.showToast(`Queued ${BUILD_COSTS[kind].label} in Construction Queue.`);
      if (emitNet) this.onLocalCommand?.({ type: 'placeBuilding', kind, pos });
    }
    return { ok: true };
  }

  public cancelConstruction(itemId: string, actorCountryId = this.playerCountryId, emitNet = true): boolean {
    const item = this.construction.cancel(actorCountryId, itemId);
    if (!item) return false;
    const actor = this.grid.getCountry(actorCountryId);
    if (actor) actor.treasury += Math.round(item.treasuryCost * 0.75);
    if (actorCountryId === this.playerCountryId) {
      this.showToast(`Cancelled ${item.label} (75% refunded).`);
      if (emitNet) this.onLocalCommand?.({ type: 'cancelConstruction', itemId });
    }
    return true;
  }

  public prioritizeConstruction(itemId: string, actorCountryId = this.playerCountryId, emitNet = true): boolean {
    const ok = this.construction.prioritize(actorCountryId, itemId);
    if (ok && actorCountryId === this.playerCountryId && emitNet) {
      this.onLocalCommand?.({ type: 'prioritizeConstruction', itemId });
    }
    return ok;
  }

  public launchAirStrike(
    targetWorld: Vec3,
    actorCountryId = this.playerCountryId,
    emitNet = true,
    airUnitClass: AirUnitClass = this.selectedAirUnitClass,
    airMission: AirMissionType = this.selectedAirMission
  ): boolean {
    const airbase = this.buildings.find(
      (b) =>
        b.ownerCountryId === actorCountryId &&
        b.kind === BuildKind.Airbase &&
        (b.aircraftCount ?? 0) > 0 &&
        (b.airStrikeCooldown ?? 0) <= 0
    );
    if (!airbase) {
      if (actorCountryId === this.playerCountryId) {
        this.showToast('No ready Strategic Airbase available (build an Airbase first).');
      }
      return false;
    }
    const targetOwner = this.grid.getCountryIdAtWorldPoint(targetWorld);
    const requiresHostile = airMission !== 'Recon' && airMission !== 'AirSuperiority';
    if (
      requiresHostile &&
      targetOwner >= 0 &&
      targetOwner !== actorCountryId &&
      !this.isHostileTo(actorCountryId, targetOwner)
    ) {
      if (actorCountryId === this.playerCountryId) {
        this.showToast('Strike missions can only target hostile nations at war.');
      }
      return false;
    }

    airbase.airStrikeCooldown = airUnitClass === 'ReconDrone' ? 3 : airUnitClass === 'Bomber' ? 6 : 4;
    this.airStrikes.push({
      id: `air_${this.nextEntityId++}`,
      ownerCountryId: actorCountryId,
      origin: { ...airbase.position },
      target: { x: targetWorld.x, y: 0, z: targetWorld.z },
      progress: 0,
      duration: airUnitClass === 'Fighter' ? 1.5 : airUnitClass === 'Bomber' ? 2.8 : 2.1,
      airUnitClass,
      airMission,
    });
    if (actorCountryId === this.playerCountryId) {
      this.airStrikeTargetingActive = false;
      this.showToast(`${airUnitClass} (${airMission}) wing scrambled toward target.`);
      if (emitNet) {
        this.onLocalCommand?.({
          type: 'launchAirStrike',
          target: targetWorld,
          airUnitClass,
          airMission,
        });
      }
    }
    return true;
  }

  public updateDefconFromTension(): void {
    const atWar = this.diplomacy.activeWars.size > 0;
    const t = this.diplomacy.worldTension;
    if (this.missiles.some((m) => m.isNuclear) || t >= 85) this.defconLevel = 1;
    else if (t >= 65) this.defconLevel = 2;
    else if (t >= 42 || atWar) this.defconLevel = 3;
    else if (t >= 20) this.defconLevel = 4;
    else this.defconLevel = 5;
  }

  public setDefconLevel(level: DefconLevel, emitNet = true): void {
    this.defconLevel = level;
    if (emitNet) this.onLocalCommand?.({ type: 'setDefcon', level });
  }

  public launchNuclearStrike(
    targetWorld: Vec3,
    attackerId = this.playerCountryId,
    emitNet = true,
    preferredPlatform?: NuclearPlatformType
  ): boolean {
    const platform = preferredPlatform ?? (attackerId === this.playerCountryId ? this.activeNuclearPlatform : 'Silo');
    if (platform === 'SSBN') {
      const sub = this.nuclearSubs.find((s) => s.ownerCountryId === attackerId && s.missilesReady > 0);
      if (sub) return this.launchSubmarineSLBM(sub.id, targetWorld, attackerId, emitNet);
    }
    if (platform === 'Bomber') {
      const wing = this.nuclearBombers.find(
        (b) => b.ownerCountryId === attackerId && b.nuclearPayloads > 0 && b.cooldownDays <= 0
      );
      if (wing) return this.launchBomberNuclearStrike(wing.id, targetWorld, attackerId, emitNet);
    }

    const nuc = this.nuclear.getState(attackerId);
    const silos = this.buildings.filter(
      (b) => b.ownerCountryId === attackerId && b.kind === BuildKind.Silo && (b.missileCount ?? 0) > 0
    );
    const readySub = this.nuclearSubs.find((s) => s.ownerCountryId === attackerId && s.missilesReady > 0);
    const readyBomber = this.nuclearBombers.find(
      (b) => b.ownerCountryId === attackerId && b.nuclearPayloads > 0 && b.cooldownDays <= 0
    );

    if (silos.length === 0 && !readySub && !readyBomber && nuc.warheadsReady <= 0) {
      if (attackerId === this.playerCountryId) {
        this.showToast('No nuclear warheads ready across Silos, SSBNs, or Strategic Bombers.');
      }
      return false;
    }

    if (silos.length === 0 && readySub) {
      return this.launchSubmarineSLBM(readySub.id, targetWorld, attackerId, emitNet);
    }
    if (silos.length === 0 && readyBomber) {
      return this.launchBomberNuclearStrike(readyBomber.id, targetWorld, attackerId, emitNet);
    }

    const targetCountryId = this.grid.getCountryIdAtWorldPoint(targetWorld);
    if (targetCountryId === attackerId) {
      if (attackerId === this.playerCountryId) this.showToast('Cannot target own sovereign territory.');
      return false;
    }

    let origin: Vec3;
    let systemName = REAL_NUCLEAR_TRIAD_SPECS[attackerId]?.siloSystem ?? 'ICBM';
    if (silos.length > 0) {
      silos[0].missileCount = Math.max(0, (silos[0].missileCount ?? 1) - 1);
      origin = { ...silos[0].position };
      if (silos[0].missileSystemName) systemName = silos[0].missileSystemName;
    } else {
      nuc.warheadsReady = Math.max(0, nuc.warheadsReady - 1);
      origin = { ...(this.grid.getCountry(attackerId)?.capitalWorld ?? { x: 0, y: 0, z: 0 }) };
    }

    if (targetCountryId >= 0 && !this.isHostileTo(attackerId, targetCountryId)) {
      this.diplomacy.declareWar(attackerId, targetCountryId, this.alliances);
    }
    const attName = this.grid.getCountry(attackerId)?.name ?? 'Power';
    this.diplomacy.addWorldTension(attName, `Strategic Nuclear Launch (${systemName})`, 18, Math.floor(this.totalDays));
    this.defconLevel = 1;

    this.missiles.push({
      id: `msl_${this.nextEntityId++}`,
      ownerCountryId: attackerId,
      targetCountryId,
      origin,
      target: { x: targetWorld.x, y: 0, z: targetWorld.z },
      progress: 0,
      duration: 4.5,
      isNuclear: true,
      intercepted: false,
      platform: 'Silo',
      systemName,
    });

    if (attackerId === this.playerCountryId) {
      this.nuclearTargetingActive = false;
      this.showToast(`DEFCON 1: ${systemName} ICBM launch confirmed.`);
      if (emitNet) this.onLocalCommand?.({ type: 'launchNuclear', target: targetWorld, platform: 'Silo' });
    }
    this.onAudioEvent?.('nuclear_launch');
    return true;
  }

  public launchSubmarineSLBM(
    subId: string,
    targetWorld: Vec3,
    attackerId = this.playerCountryId,
    emitNet = true
  ): boolean {
    const sub = this.nuclearSubs.find((s) => s.id === subId && s.ownerCountryId === attackerId);
    if (!sub || sub.missilesReady <= 0) {
      if (attackerId === this.playerCountryId) this.showToast('Selected SSBN submarine has no SLBMs loaded.');
      return false;
    }
    const targetCountryId = this.grid.getCountryIdAtWorldPoint(targetWorld);
    if (targetCountryId === attackerId) {
      if (attackerId === this.playerCountryId) this.showToast('Cannot target own sovereign territory.');
      return false;
    }
    sub.missilesReady -= 1;
    sub.detectedDays = 6; // Surfacing briefly reveals sonar ping
    if (targetCountryId >= 0 && !this.isHostileTo(attackerId, targetCountryId)) {
      this.diplomacy.declareWar(attackerId, targetCountryId, this.alliances);
    }
    const attName = this.grid.getCountry(attackerId)?.name ?? 'Power';
    this.diplomacy.addWorldTension(attName, `SSBN Submarine SLBM Launch (${sub.name})`, 18, Math.floor(this.totalDays));
    this.defconLevel = 1;

    this.missiles.push({
      id: `msl_${this.nextEntityId++}`,
      ownerCountryId: attackerId,
      targetCountryId,
      origin: { ...sub.position },
      target: { x: targetWorld.x, y: 0, z: targetWorld.z },
      progress: 0,
      duration: 3.4, // Sea-launched SLBMs have shorter depressed trajectory flight time
      isNuclear: true,
      intercepted: false,
      platform: 'SSBN',
      systemName: `${sub.className} SLBM`,
    });

    if (attackerId === this.playerCountryId) {
      this.nuclearTargetingActive = false;
      this.showToast(`SSBN ${sub.name} launched nuclear SLBM!`);
      if (emitNet) this.onLocalCommand?.({ type: 'launchSubSLBM', subId, target: targetWorld });
    }
    this.onAudioEvent?.('nuclear_launch');
    return true;
  }

  public moveNuclearSubmarine(
    subId: string,
    targetWorld: Vec3,
    actorId = this.playerCountryId,
    emitNet = true
  ): boolean {
    const sub = this.nuclearSubs.find((s) => s.id === subId && s.ownerCountryId === actorId);
    if (!sub) return false;
    if (!this.nav.isWaterWorldPoint(targetWorld)) {
      if (actorId === this.playerCountryId) this.showToast('Submarines can only navigate deep ocean patrol zones.');
      return false;
    }
    sub.target = { x: targetWorld.x, y: 0, z: targetWorld.z };
    if (actorId === this.playerCountryId && emitNet) {
      this.onLocalCommand?.({ type: 'moveNuclearSub', subId, target: targetWorld });
    }
    return true;
  }

  public commissionNuclearSubmarine(actorCountryId = this.playerCountryId, emitNet = true): boolean {
    const actor = this.grid.getCountry(actorCountryId);
    if (!actor) return false;
    const nuc = this.nuclear.getState(actorCountryId);
    if (!nuc.unlocked && !this.sandboxEnabled) {
      if (actorCountryId === this.playerCountryId) this.showToast('Unlock Nuclear Enrichment Program first.');
      return false;
    }
    const port = this.nav.getCoastalPortPoint(actor.capitalWorld);
    if (!port) {
      if (actorCountryId === this.playerCountryId) this.showToast('Requires coastal access for SSBN submarine.');
      return false;
    }
    const cost = this.sandboxEnabled ? 0 : 880_000_000;
    if (actor.treasury < cost) {
      if (actorCountryId === this.playerCountryId) this.showToast('Requires $880M to commission an SSBN submarine.');
      return false;
    }
    actor.treasury -= cost;
    const triad = REAL_NUCLEAR_TRIAD_SPECS[actorCountryId];
    const count = this.nuclearSubs.filter((s) => s.ownerCountryId === actorCountryId).length;
    this.nuclearSubs.push({
      id: `ssbn_${this.nextEntityId++}`,
      ownerCountryId: actorCountryId,
      className: triad?.subClass ?? 'Strategic SSBN',
      name: `${actor.name} SSBN-${count + 1}`,
      position: port,
      target: null,
      missilesReady: 6,
      maxMissiles: 12,
      stealthSubmerged: true,
      detectedDays: 0,
      patrolPhase: count * 1.4,
    });
    if (actorCountryId === this.playerCountryId) {
      this.showToast('Strategic SSBN Nuclear Submarine commissioned on sea patrol.');
      if (emitNet) this.onLocalCommand?.({ type: 'commissionNuclearSub' });
    }
    return true;
  }

  public launchBomberNuclearStrike(
    wingId: string,
    targetWorld: Vec3,
    attackerId = this.playerCountryId,
    emitNet = true
  ): boolean {
    const wing = this.nuclearBombers.find((b) => b.id === wingId && b.ownerCountryId === attackerId);
    if (!wing || wing.nuclearPayloads <= 0 || wing.cooldownDays > 0) {
      if (attackerId === this.playerCountryId) this.showToast('Strategic Bomber Wing unavailable or reloading.');
      return false;
    }
    const targetCountryId = this.grid.getCountryIdAtWorldPoint(targetWorld);
    if (targetCountryId === attackerId) {
      if (attackerId === this.playerCountryId) this.showToast('Cannot target own sovereign territory.');
      return false;
    }
    wing.nuclearPayloads -= 1;
    wing.cooldownDays = 8;
    wing.alertStatus = 'Sortie';
    wing.target = { x: targetWorld.x, y: 0, z: targetWorld.z };
    wing.pendingStrikeTarget = { x: targetWorld.x, y: 0, z: targetWorld.z };

    if (targetCountryId >= 0 && !this.isHostileTo(attackerId, targetCountryId)) {
      this.diplomacy.declareWar(attackerId, targetCountryId, this.alliances);
    }
    const attName = this.grid.getCountry(attackerId)?.name ?? 'Power';
    this.diplomacy.addWorldTension(attName, `Strategic Nuclear Bomber Sortie (${wing.aircraftModel})`, 16, Math.floor(this.totalDays));
    this.defconLevel = 1;

    if (attackerId === this.playerCountryId) {
      this.nuclearTargetingActive = false;
      this.showToast(`${wing.aircraftModel} (${wing.name}) scrambled with ALCM nuclear payload.`);
      if (emitNet) this.onLocalCommand?.({ type: 'launchBomberNuke', wingId, target: targetWorld });
    }
    this.onAudioEvent?.('nuclear_launch');
    return true;
  }

  public buildRailway(cityAId: string, cityBId: string, actorId = this.playerCountryId, emitNet = true): boolean {
    const cA = this.cities.find((c) => c.id === cityAId);
    const cB = this.cities.find((c) => c.id === cityBId);
    if (!cA || !cB || cA.id === cB.id) return false;
    if (cA.countryId !== actorId || cB.countryId !== actorId) {
      if (actorId === this.playerCountryId) this.showToast('Both cities must belong to your territory.');
      return false;
    }
    const dup = this.railwayLinks.some(
      (r) => (r.cityAId === cA.id && r.cityBId === cB.id) || (r.cityAId === cB.id && r.cityBId === cA.id)
    );
    if (dup) {
      if (actorId === this.playerCountryId) this.showToast('Strategic rail corridor already links these cities.');
      return false;
    }
    const actor = this.grid.getCountry(actorId);
    const cost = this.sandboxInstantBuild && actorId === this.playerCountryId ? 0 : 95_000_000;
    if (!actor || actor.treasury < cost) {
      if (actorId === this.playerCountryId) this.showToast('Requires $95M to lay trunk railway.');
      return false;
    }
    actor.treasury -= cost;
    this.railwayLinks.push(createRailwayLink(`rail_${this.nextEntityId++}`, cA, cB, actorId, 2));
    this.railBuildSourceCityId = null;
    if (actorId === this.playerCountryId) {
      this.showToast(`Railway constructed: ${cA.name} — ${cB.name}`);
      if (emitNet) this.onLocalCommand?.({ type: 'buildRailway', cityAId, cityBId });
    }
    return true;
  }

  public launchSpaceMission(kind: SpaceMissionKind, actorId = this.playerCountryId, emitNet = true): { ok: boolean; reason?: string } {
    const actor = this.grid.getCountry(actorId);
    if (!actor) return { ok: false, reason: 'Invalid country' };
    const spaceports = this.buildings.filter((b) => b.ownerCountryId === actorId && b.kind === BuildKind.Spaceport);
    const hasPort = spaceports.length > 0 || this.sandboxEnabled;
    const res = this.spaceProgram.queueMission(actor, kind, hasPort, this.sandboxInstantBuild && actorId === this.playerCountryId);
    if (!res.ok) {
      if (actorId === this.playerCountryId && res.reason) this.showToast(res.reason);
      return res;
    }
    const launchPad = spaceports[0]?.position ?? actor.capitalWorld;
    this.spaceLaunches.push({
      id: `rck_${this.nextEntityId++}`,
      ownerCountryId: actorId,
      origin: { ...launchPad },
      progress: 0,
      duration: 4.0,
      label: SPACE_MISSIONS[kind].name,
    });
    if (actorId === this.playerCountryId) {
      this.showToast(`Rocket Launch Scheduled: ${SPACE_MISSIONS[kind].name}`);
      if (emitNet) this.onLocalCommand?.({ type: 'launchSpaceMission', mission: kind });
    }
    return { ok: true };
  }

  public dropKineticRod(targetWorld: Vec3, actorId = this.playerCountryId, emitNet = true): boolean {
    const sp = this.spaceProgram.getState(actorId, this.scenario.year);
    if (sp.kineticRodsReady <= 0 && !(this.sandboxEnabled && actorId === this.playerCountryId)) {
      if (actorId === this.playerCountryId) this.showToast('No Project Thor kinetic rods charged in orbit.');
      return false;
    }
    const targetOwner = this.grid.getCountryIdAtWorldPoint(targetWorld);
    if (targetOwner === actorId) {
      if (actorId === this.playerCountryId) this.showToast('Cannot drop orbital tungsten rod on own territory.');
      return false;
    }
    if (!(this.sandboxEnabled && actorId === this.playerCountryId)) {
      sp.kineticRodsReady = Math.max(0, sp.kineticRodsReady - 1);
    }
    if (targetOwner >= 0 && !this.isHostileTo(actorId, targetOwner)) {
      this.diplomacy.declareWar(actorId, targetOwner, this.alliances);
    }
    this.onAudioEvent?.('explosion');
    this.explosions.push({
      id: `exp_${this.nextEntityId++}`,
      position: { x: targetWorld.x, y: 0, z: targetWorld.z },
      age: 0,
      duration: 2.2,
      isNuclear: false,
    });
    for (const u of this.troops) {
      if (u.ownerCountryId === actorId) continue;
      if (Math.hypot(u.position.x - targetWorld.x, u.position.z - targetWorld.z) <= 5.0) {
        u.health -= 92;
        u.organization = Math.max(0, u.organization - 65);
      }
    }
    const bIdx = this.buildings.findIndex(
      (b) => b.ownerCountryId !== actorId && Math.hypot(b.position.x - targetWorld.x, b.position.z - targetWorld.z) <= 4.0
    );
    if (bIdx >= 0) this.buildings.splice(bIdx, 1);

    const actorName = this.grid.getCountry(actorId)?.name ?? 'Orbital Command';
    this.diplomacy.addWorldTension(actorName, 'Project Thor Orbital Kinetic Strike', 7, Math.floor(this.totalDays));
    if (actorId === this.playerCountryId) {
      this.kineticTargetingActive = false;
      this.showToast('PROJECT THOR: Tungsten Rod Impact Confirmed (Zero Fallout).');
      this.pushBanner({
        title: 'PROJECT THOR: RODS FROM GOD IMPACT',
        subtitle: `${actorName} dropped a Mach-10 tungsten penetrator from orbit (zero radiation).`,
        tone: 'war',
      });
      if (emitNet) this.onLocalCommand?.({ type: 'dropKineticRod', target: targetWorld });
    }
    return true;
  }

  public launchMoonLiberation(landingPos?: Vec3, actorId = this.playerCountryId, emitNet = true): boolean {
    const sp = this.spaceProgram.getState(actorId, this.scenario.year);
    const actor = this.grid.getCountry(actorId);
    if (!actor || !sp.moonBaseCompleted) return false;
    const pos = landingPos ?? actor.capitalWorld;
    this.grid.paintTerritoryBrush(actorId, pos, 5);
    for (let i = 0; i < 4; i++) {
      const p = this.findSafeLandSpotInCountry(actorId, i * 7 + 3) ?? pos;
      this.spawnTroopUnit(actorId, i < 2 ? DivisionType.Tank : DivisionType.Infantry, p);
    }
    if (actorId === this.playerCountryId) {
      this.lunarExileMode = false;
      this.onAudioEvent?.('explosion');
      this.showToast(`Moon Base Alpha drop pods landed! ${actor.name} reclaimed an Earth beachhead.`);
      this.pushBanner({
        title: `OPERATION LUNAR DROP: ${actor.name.toUpperCase()}`,
        subtitle: 'Orbital drop divisions re-established sovereign control on Earth from Moon Base Alpha!',
        tone: 'war',
      });
      if (emitNet) this.onLocalCommand?.({ type: 'launchMoonLiberation', target: pos });
    }
    return true;
  }

  private tickNuclearSubsAndBombers(dt: number): void {
    for (const s of this.nuclearSubs) {
      s.patrolPhase += dt * 0.6;
      if (!s.target) continue;
      const dx = s.target.x - s.position.x;
      const dz = s.target.z - s.position.z;
      const d = Math.hypot(dx, dz);
      const speed = 3.2;
      if (d <= speed * dt + 0.15) {
        s.position.x = s.target.x;
        s.position.z = s.target.z;
        s.target = null;
      } else {
        s.position.x += (dx / d) * speed * dt;
        s.position.z += (dz / d) * speed * dt;
      }
    }
    for (const b of this.nuclearBombers) {
      if (b.alertStatus !== 'Sortie' || !b.target) continue;
      const dx = b.target.x - b.position.x;
      const dz = b.target.z - b.position.z;
      const d = Math.hypot(dx, dz);
      const speed = 13.5;
      if (d <= speed * dt + 0.4) {
        if (b.pendingStrikeTarget) {
          // Release ALCM warhead onto target and return to base
          const target = b.pendingStrikeTarget;
          b.pendingStrikeTarget = null;
          const targetCountryId = this.grid.getCountryIdAtWorldPoint(target);
          this.missiles.push({
            id: `msl_${this.nextEntityId++}`,
            ownerCountryId: b.ownerCountryId,
            targetCountryId,
            origin: { ...b.position },
            target: { ...target },
            progress: 0.78, // Close-range standoff ALCM release
            duration: 1.6,
            isNuclear: true,
            intercepted: false,
            platform: 'Bomber',
            systemName: `${b.aircraftModel} ALCM`,
          });
          const home = this.buildings.find((x) => x.id === b.homeAirbaseId)?.position ??
            this.grid.getCountry(b.ownerCountryId)?.capitalWorld;
          b.target = home ? { ...home } : null;
        } else {
          b.position.x = b.target.x;
          b.position.z = b.target.z;
          b.target = null;
          b.alertStatus = 'Standby';
        }
      } else {
        b.position.x += (dx / d) * speed * dt;
        b.position.z += (dz / d) * speed * dt;
      }
    }
  }

  private tickSpaceLaunchesAndTrains(dt: number): void {
    for (let i = this.spaceLaunches.length - 1; i >= 0; i--) {
      const l = this.spaceLaunches[i];
      l.progress += dt / l.duration;
      if (l.progress >= 1.0) this.spaceLaunches.splice(i, 1);
    }
    for (const r of this.railwayLinks) {
      r.trainPhase = (r.trainPhase + dt * (0.09 * r.level)) % 1.0;
    }
    // Sync city ownership only when map territory actually changed
    if (this.lastCitySyncOwnershipVersion !== this.grid.ownershipVersion) {
      this.lastCitySyncOwnershipVersion = this.grid.ownershipVersion;
      for (let i = 0; i < this.cities.length; i++) {
        const ct = this.cities[i];
        const ownerNow = this.grid.getCountryIdAtWorldPoint(ct.position);
        if (ownerNow >= 0) ct.countryId = ownerNow;
      }
    }
  }

  private tickMissiles(dt: number): void {
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      m.progress += dt / m.duration;

      if (!m.intercepted && m.progress >= 0.72) {
        const adf = this.buildings.find(
          (b) =>
            b.kind === BuildKind.ADF &&
            b.ownerCountryId !== m.ownerCountryId &&
            (b.interceptCharges ?? 0) > 0 &&
            Math.hypot(b.position.x - m.target.x, b.position.z - m.target.z) <= (b.defenseRadius ?? 11)
        );
        if (adf) {
          adf.interceptCharges = Math.max(0, (adf.interceptCharges ?? 1) - 1);
          m.intercepted = true;
          this.explosions.push({
            id: `exp_${this.nextEntityId++}`,
            position: {
              x: m.origin.x + (m.target.x - m.origin.x) * m.progress,
              y: 3,
              z: m.origin.z + (m.target.z - m.origin.z) * m.progress,
            },
            age: 0,
            duration: 1.2,
            isNuclear: false,
          });
          this.showToast('Incoming ballistic warhead intercepted by ADF Battery!');
          this.missiles.splice(i, 1);
          continue;
        }
      }

      if (m.progress >= 1.0) {
        this.detonateMissile(m);
        this.missiles.splice(i, 1);
      }
    }
  }

  private detonateMissile(m: MissileFlight): void {
    this.onAudioEvent?.('explosion');
    this.explosions.push({
      id: `exp_${this.nextEntityId++}`,
      position: { ...m.target },
      age: 0,
      duration: 2.8,
      isNuclear: m.isNuclear,
    });

    const blastRadius = m.isNuclear ? 6.5 : 2.5;
    for (const u of this.troops) {
      const d = Math.hypot(u.position.x - m.target.x, u.position.z - m.target.z);
      if (d <= blastRadius) {
        u.health -= m.isNuclear ? 75 : 38;
        u.organization = Math.max(0, u.organization - 35);
      }
    }
    this.buildings = this.buildings.filter((b) => {
      const d = Math.hypot(b.position.x - m.target.x, b.position.z - m.target.z);
      if (d > (m.isNuclear ? 3.5 : 1.4)) return true;
      // Hardened silos withstand first indirect blast
      if (b.kind === BuildKind.Silo && (b.hardenedLevel ?? 1) >= 2 && d > 1.2) {
        b.hardenedLevel = 1;
        return true;
      }
      return false;
    });
    if (m.isNuclear) {
      this.recentNuclearDetonation = true;
      this.radiationZones.push({
        id: `rad_${this.nextEntityId++}`,
        position: { ...m.target },
        radius: 4.8,
        remainingDays: 45,
      });
    }

    if (m.isNuclear && m.targetCountryId >= 0) {
      const targetNuc = this.nuclear.getState(m.targetCountryId);
      const targetRec = this.grid.getCountry(m.targetCountryId);
      if (targetRec) {
        this.politics.adjustStability(m.targetCountryId, -18);
        if (
          targetNuc.unlocked &&
          !targetNuc.deadHandFired &&
          (targetNuc.doctrine === NuclearDoctrine.MAD || targetNuc.deadHandArmed)
        ) {
          targetNuc.deadHandFired = true;
          const attRec = this.grid.getCountry(m.ownerCountryId);
          if (attRec) {
            this.launchNuclearStrike(attRec.capitalWorld, m.targetCountryId, false);
            this.pushBanner({
              title: 'DEAD HAND PROTOCOL TRIGGERED',
              subtitle: `${targetRec.name} launched automated nuclear retaliation against ${attRec.name}!`,
              tone: 'nuclear',
            });
          }
        }
      }
    }
  }

  private tickAirStrikes(dt: number): void {
    for (let i = this.airStrikes.length - 1; i >= 0; i--) {
      const a = this.airStrikes[i];
      a.progress += dt / a.duration;
      if (a.progress >= 1.0) {
        const unitClass = a.airUnitClass ?? 'CAS';
        if (unitClass === 'ReconDrone') {
          this.reconSectors.push({
            ownerCountryId: a.ownerCountryId,
            position: { ...a.target },
            radius: 18,
            expiresDay: this.totalDays + 45,
          });
          this.updateFogOfWarVisibility();
          if (a.ownerCountryId === this.playerCountryId) {
            this.showToast('UAV Recon Scan active: Fog of War cleared for 45 days.');
          }
          this.airStrikes.splice(i, 1);
          continue;
        }

        if (unitClass === 'Fighter') {
          // Intercept any hostile active air sorties near target sector
          let downed = 0;
          for (let j = this.airStrikes.length - 1; j >= 0; j--) {
            if (j === i) continue;
            const other = this.airStrikes[j];
            if (!this.isHostileTo(a.ownerCountryId, other.ownerCountryId)) continue;
            const ox = other.origin.x + (other.target.x - other.origin.x) * other.progress;
            const oz = other.origin.z + (other.target.z - other.origin.z) * other.progress;
            if (Math.hypot(ox - a.target.x, oz - a.target.z) <= 14) {
              this.airStrikes.splice(j, 1);
              if (j < i) i--;
              downed++;
            }
          }
          if (downed > 0 && a.ownerCountryId === this.playerCountryId) {
            this.showToast(`Interceptor wing shot down ${downed} enemy air sortie(s).`);
          }
        }

        this.onAudioEvent?.('explosion');
        this.explosions.push({
          id: `exp_${this.nextEntityId++}`,
          position: { ...a.target },
          age: 0,
          duration: unitClass === 'Bomber' ? 1.8 : 1.3,
          isNuclear: false,
        });

        const strikeRadius = unitClass === 'Bomber' ? 5.6 : unitClass === 'CAS' ? 4.6 : 3.2;
        const hpDmg = unitClass === 'CAS' ? 54 : unitClass === 'Bomber' ? 36 : 18;
        const orgDmg = unitClass === 'CAS' ? 34 : unitClass === 'Bomber' ? 22 : 14;
        for (const u of this.troops) {
          if (u.ownerCountryId === a.ownerCountryId) continue;
          if (!this.isHostileTo(a.ownerCountryId, u.ownerCountryId)) continue;
          const d = Math.hypot(u.position.x - a.target.x, u.position.z - a.target.z);
          if (d <= strikeRadius) {
            u.health -= hpDmg;
            u.organization = Math.max(0, u.organization - orgDmg);
          }
        }

        if (unitClass === 'Bomber') {
          const bIdx = this.buildings.findIndex(
            (b) =>
              b.ownerCountryId !== a.ownerCountryId &&
              this.isHostileTo(a.ownerCountryId, b.ownerCountryId) &&
              Math.hypot(b.position.x - a.target.x, b.position.z - a.target.z) <= 6.5
          );
          if (bIdx >= 0) {
            this.buildings.splice(bIdx, 1);
            this.lastSpatialInfraCount = -1;
          }
        }

        this.airStrikes.splice(i, 1);
      }
    }
  }

  private deliverCompletedShip(c: CountryRecord, shipClass: ShipClassType, targetFleetId: string | null): void {
    let fleet = targetFleetId
      ? this.fleets.find((f) => f.id === targetFleetId && f.ownerCountryId === c.id)
      : undefined;
    if (!fleet) {
      fleet = this.fleets.find((f) => f.ownerCountryId === c.id);
    }
    if (!fleet) {
      const port = this.nav.getCoastalPortPoint(c.capitalWorld);
      if (!port) return;
      const comp = createEmptyComposition();
      comp[shipClass] = 1;
      const maxHp = computeFleetMaxHp(comp);
      this.fleets.push({
        id: `flt_${this.nextEntityId++}`,
        ownerCountryId: c.id,
        name: `${c.name} Task Force ${this.fleets.filter((f) => f.ownerCountryId === c.id).length + 1}`,
        position: port,
        target: null,
        ships: 1,
        composition: comp,
        flagshipClass: shipClass,
        mission: 'Patrol',
        hp: maxHp,
        maxHp,
        status: 'Docked',
      });
    } else {
      fleet.composition[shipClass] = (fleet.composition[shipClass] ?? 0) + 1;
      fleet.ships = sumFleetShips(fleet.composition);
      fleet.flagshipClass = pickFlagshipClass(fleet.composition);
      const addedHp = SHIP_CLASS_SPECS[shipClass].hp;
      fleet.maxHp = computeFleetMaxHp(fleet.composition);
      fleet.hp = Math.min(fleet.maxHp, fleet.hp + addedHp);
    }
    if (c.id === this.playerCountryId) {
      this.showToast(`Naval Hull Commissioned: ${SHIP_CLASS_SPECS[shipClass].label}`);
    }
  }

  private tickFleets(dt: number): void {
    const deadFleetIds = new Set<string>();
    this.syncDiploCacheIfNeeded();

    for (const f of this.fleets) {
      if (f.hp <= 0 || f.ships <= 0) {
        deadFleetIds.add(f.id);
        continue;
      }
      const atWar = this.isCountryAtAnyWar(f.ownerCountryId);

      if (!atWar && f.mission !== 'ASWHunt') {
        if (!f.target) {
          f.status = 'Docked';
          continue;
        }
        const stats = computeFleetStats(f.composition);
        f.status = 'Patrolling';
        const dx = f.target.x - f.position.x;
        const dz = f.target.z - f.position.z;
        const d = Math.hypot(dx, dz);
        const speed = stats.speed;
        if (d <= speed * dt + 0.2) {
          f.position.x = f.target.x;
          f.position.z = f.target.z;
          f.target = null;
        } else {
          f.position.x += (dx / d) * speed * dt;
          f.position.z += (dz / d) * speed * dt;
        }
        continue;
      }

      const stats = computeFleetStats(f.composition);

      // 1. ASW Sonar Sweep: Destroyers, AttackSubs & ASWHunt fleets detect enemy SSBNs
      const aswRadius = f.mission === 'ASWHunt' ? 12.5 : stats.aswPower > 35 ? 6.5 : 3.5;
      if (stats.aswPower > 0 && this.nuclearSubs.length > 0) {
        const aswR2 = aswRadius * aswRadius;
        for (const sub of this.nuclearSubs) {
          if (sub.ownerCountryId === f.ownerCountryId) continue;
          const dx = sub.position.x - f.position.x;
          const dz = sub.position.z - f.position.z;
          if (dx * dx + dz * dz > aswR2) continue;
          const hostile = this.isHostileTo(f.ownerCountryId, sub.ownerCountryId);
          if (!hostile && f.mission !== 'ASWHunt') continue;
          sub.detectedDays = Math.max(sub.detectedDays, 6);
          if (hostile && Math.random() < dt * 0.08) {
            sub.missilesReady = Math.max(0, sub.missilesReady - 1);
          }
        }
      }

      // 2. Hostile Naval Engagement (surface / carrier strikes vs nearby hostile fleets)
      let engaging = false;
      if (atWar) {
        const engageRange = stats.carrierAir > 0 ? 6.2 : 3.8;
        const engageR2 = engageRange * engageRange;
        for (const other of this.fleets) {
          if (other.id === f.id || deadFleetIds.has(other.id)) continue;
          if (!this.isCountryAtAnyWar(other.ownerCountryId)) continue;
          const dx = other.position.x - f.position.x;
          if (dx > engageRange || dx < -engageRange) continue;
          const dz = other.position.z - f.position.z;
          if (dz > engageRange || dz < -engageRange) continue;
          if (dx * dx + dz * dz > engageR2) continue;
          if (!this.isHostileTo(f.ownerCountryId, other.ownerCountryId)) continue;

          engaging = true;
          const dmg = (stats.attack * 0.28 + stats.carrierAir * 0.35 + stats.aswPower * 0.1) * dt;
          other.hp -= dmg;
          if (other.hp <= 0) {
            deadFleetIds.add(other.id);
            this.explosions.push({
              id: `exp_${this.nextEntityId++}`,
              position: { ...other.position },
              age: 0,
              duration: 1.5,
              isNuclear: false,
            });
          } else {
            // Prune lost hulls proportionally as fleet takes damage
            const ratio = Math.max(0.1, other.hp / Math.max(1, other.maxHp));
            const targetTotal = Math.max(1, Math.ceil(sumFleetShips(other.composition) * ratio));
            let curTotal = sumFleetShips(other.composition);
            for (const cls of ['Frigate', 'Destroyer', 'AttackSub', 'Cruiser', 'Carrier'] as ShipClassType[]) {
              while (curTotal > targetTotal && other.composition[cls] > 0) {
                other.composition[cls]--;
                curTotal--;
              }
            }
            other.ships = Math.max(1, curTotal);
            other.flagshipClass = pickFlagshipClass(other.composition);
          }
          break;
        }
      }

      // 3. Shore Bombardment Mission: Spatial O(1) lookup around fleet
      let bombarding = false;
      if (atWar && !engaging && (f.mission === 'ShoreBombardment' || stats.shoreBombard > 0)) {
        const range = f.mission === 'ShoreBombardment' ? 7.0 : 4.2;
        const rangeSq = range * range;
        const pow = (f.mission === 'ShoreBombardment' ? 1.0 : 0.45) * stats.shoreBombard;
        if (pow > 0) {
          const cx = Math.floor(f.position.x / SPATIAL_CELL_SIZE);
          const cz = Math.floor(f.position.z / SPATIAL_CELL_SIZE);
          const cellRad = f.mission === 'ShoreBombardment' ? 2 : 1;
          for (let dzCell = -cellRad; dzCell <= cellRad && !bombarding; dzCell++) {
            for (let dxCell = -cellRad; dxCell <= cellRad && !bombarding; dxCell++) {
              const bucket = this.spatialUnits.get(spatialKey(cx + dxCell, cz + dzCell));
              if (!bucket) continue;
              for (let i = 0; i < bucket.length; i++) {
                const u = bucket[i];
                if (u.health <= 0 || u.ownerCountryId === f.ownerCountryId) continue;
                const ddx = u.position.x - f.position.x;
                const ddz = u.position.z - f.position.z;
                if (ddx * ddx + ddz * ddz <= rangeSq && this.isHostileTo(f.ownerCountryId, u.ownerCountryId)) {
                  u.health -= pow * 0.14 * dt;
                  u.organization = Math.max(0, u.organization - pow * 0.08 * dt);
                  bombarding = true;
                  break;
                }
              }
            }
          }
        }
      }

      // 4. Convoy Raid Mission: Spatial O(1) lookup around fleet
      if (atWar && f.mission === 'ConvoyRaid') {
        const cx = Math.floor(f.position.x / SPATIAL_CELL_SIZE);
        const cz = Math.floor(f.position.z / SPATIAL_CELL_SIZE);
        const raidR2 = 5.5 * 5.5;
        for (let dzCell = -2; dzCell <= 2; dzCell++) {
          for (let dxCell = -2; dxCell <= 2; dxCell++) {
            const bucket = this.spatialUnits.get(spatialKey(cx + dxCell, cz + dzCell));
            if (!bucket) continue;
            for (let i = 0; i < bucket.length; i++) {
              const u = bucket[i];
              if (!u.isAtSea || u.health <= 0 || u.ownerCountryId === f.ownerCountryId) continue;
              const ddx = u.position.x - f.position.x;
              const ddz = u.position.z - f.position.z;
              if (ddx * ddx + ddz * ddz <= raidR2 && this.isHostileTo(f.ownerCountryId, u.ownerCountryId)) {
                u.health -= (stats.attack * 0.3 + stats.aswPower * 0.15) * dt;
                engaging = true;
              }
            }
          }
        }
      }

      // 5. Movement along sea waypoints
      if (!f.target) {
        f.status = engaging ? 'Engaging' : bombarding ? 'Bombarding' : 'Docked';
        continue;
      }
      f.status = engaging ? 'Engaging' : bombarding ? 'Bombarding' : 'Patrolling';
      const dx = f.target.x - f.position.x;
      const dz = f.target.z - f.position.z;
      const d = Math.hypot(dx, dz);
      const speed = stats.speed;
      if (d <= speed * dt + 0.2) {
        f.position.x = f.target.x;
        f.position.z = f.target.z;
        f.target = null;
      } else {
        f.position.x += (dx / d) * speed * dt;
        f.position.z += (dz / d) * speed * dt;
      }
    }

    if (deadFleetIds.size > 0) {
      this.fleets = this.fleets.filter((f) => !deadFleetIds.has(f.id));
    }
  }

  public queueNavalShip(
    shipClass: ShipClassType,
    targetFleetId: string | null = null,
    actorCountryId = this.playerCountryId,
    emitNet = true
  ): boolean {
    const actor = this.grid.getCountry(actorCountryId);
    if (!actor) return false;
    if (!actor.isCoastal) {
      if (actorCountryId === this.playerCountryId) this.showToast('Nation has no coastal dockyard access.');
      return false;
    }
    const instant = this.sandboxEnabled && this.sandboxInstantBuild && actorCountryId === this.playerCountryId;
    const res = this.navyManager.queueShip(actor, shipClass, targetFleetId, instant);
    if (!res.ok) {
      if (actorCountryId === this.playerCountryId && res.reason) this.showToast(res.reason);
      return false;
    }
    if (instant) {
      const q = this.navyManager.getQueue(actor.id);
      const done = q.pop();
      if (done) this.deliverCompletedShip(actor, done.shipClass, done.targetFleetId);
    } else if (actorCountryId === this.playerCountryId) {
      this.showToast(`Laid Keel: ${SHIP_CLASS_SPECS[shipClass].label}`);
    }
    if (emitNet && actorCountryId === this.playerCountryId) {
      this.onLocalCommand?.({ type: 'queueNavalShip', shipClass, targetFleetId });
    }
    return true;
  }

  public cancelNavalOrder(orderId: string, actorCountryId = this.playerCountryId, emitNet = true): boolean {
    const actor = this.grid.getCountry(actorCountryId);
    const ok = this.navyManager.cancelOrder(actorCountryId, orderId, actor);
    if (ok && actorCountryId === this.playerCountryId) {
      this.showToast('Shipyard order canceled (75% hull refund).');
      if (emitNet) this.onLocalCommand?.({ type: 'cancelNavalOrder', orderId });
    }
    return ok;
  }

  public setFleetMission(
    fleetId: string,
    mission: NavalMissionType,
    actorCountryId = this.playerCountryId,
    emitNet = true
  ): boolean {
    const f = this.fleets.find((fl) => fl.id === fleetId && fl.ownerCountryId === actorCountryId);
    if (!f) return false;
    f.mission = mission;
    if (actorCountryId === this.playerCountryId) {
      this.showToast(`${f.name} assigned mission: ${mission}`);
      if (emitNet) this.onLocalCommand?.({ type: 'setFleetMission', fleetId, mission });
    }
    return true;
  }

  public moveFleet(
    fleetId: string,
    target: Vec3,
    actorCountryId = this.playerCountryId,
    emitNet = true
  ): boolean {
    const f = this.fleets.find((fl) => fl.id === fleetId && fl.ownerCountryId === actorCountryId);
    if (!f) return false;
    const seaPt = this.nav.isWaterWorldPoint(target) ? target : this.nav.getCoastalPortPoint(target);
    if (!seaPt) {
      if (actorCountryId === this.playerCountryId) this.showToast('Select an ocean zone or coastal waters.');
      return false;
    }
    f.target = { x: seaPt.x, y: 0, z: seaPt.z };
    if (actorCountryId === this.playerCountryId) {
      this.showToast(`${f.name} steaming to designated sea sector.`);
      if (emitNet) this.onLocalCommand?.({ type: 'moveFleet', fleetId, target: f.target });
    }
    return true;
  }

  public spawnPlayerFleet(actorCountryId = this.playerCountryId, emitNet = true): boolean {
    const actor = this.grid.getCountry(actorCountryId);
    if (!actor) return false;
    const cost = 500_000_000;
    if (!this.sandboxEnabled && actor.treasury < cost) {
      if (actorCountryId === this.playerCountryId) this.showToast('Needs $500M to commission a Naval Task Force.');
      return false;
    }
    const port = this.nav.getCoastalPortPoint(actor.capitalWorld);
    if (!port) {
      if (actorCountryId === this.playerCountryId) this.showToast('No coastal access for naval deployment.');
      return false;
    }
    if (!this.sandboxEnabled) actor.treasury -= cost;
    const comp = createEmptyComposition();
    comp.Cruiser = 1;
    comp.Destroyer = 2;
    comp.Frigate = 1;
    const maxHp = computeFleetMaxHp(comp);
    this.fleets.push({
      id: `flt_${this.nextEntityId++}`,
      ownerCountryId: actor.id,
      name: `Task Force ${this.fleets.filter((f) => f.ownerCountryId === actor.id).length + 1}`,
      position: port,
      target: null,
      ships: sumFleetShips(comp),
      composition: comp,
      flagshipClass: 'Cruiser',
      mission: 'Patrol',
      hp: maxHp,
      maxHp,
      status: 'Docked',
    });
    if (actorCountryId === this.playerCountryId) {
      this.showToast('Balanced Naval Task Force (1 CG · 2 DDG · 1 FFG) commissioned at port.');
      if (emitNet) this.onLocalCommand?.({ type: 'spawnFleet' });
    }
    return true;
  }

  public runIntelOp(
    targetCountryId: number,
    opType: IntelOpType,
    actorCountryId = this.playerCountryId,
    emitNet = true
  ): boolean {
    const actor = this.grid.getCountry(actorCountryId);
    const target = this.grid.getCountry(targetCountryId);
    if (!actor || !target || target.id === actor.id) return false;
    const spec = INTEL_OP_SPECS.find((s) => s.type === opType);
    if (!spec) return false;
    const cd = this.intel.getCooldown(actor.id, target.id, opType);
    if (cd > 0) {
      if (actorCountryId === this.playerCountryId) this.showToast(`Operation cooling down (${Math.ceil(cd)}d left).`);
      return false;
    }
    if (actor.treasury < spec.cost) {
      if (actorCountryId === this.playerCountryId) this.showToast(`Requires $${Math.round(spec.cost / 1e6)}M.`);
      return false;
    }
    actor.treasury -= spec.cost;
    this.intel.cooldowns.set(`${actor.id}:${target.id}:${opType}`, spec.cooldownDays);

    const entry = this.intel.getEntry(actor.id, target.id);
    entry.intelLevel = Math.min(100, entry.intelLevel + spec.intelGain);
    if (opType === IntelOpType.Network) entry.networkActive = true;
    if (opType === IntelOpType.Satellite) {
      entry.satelliteActive = true;
      entry.revealedOnMap = true;
    }
    if (opType === IntelOpType.Signals) entry.signalsActive = true;
    if (opType === IntelOpType.RaidMilitaryHQ) {
      entry.revealedOnMap = true;
      for (const u of this.troops) {
        if (u.ownerCountryId === target.id) {
          u.organization = Math.max(8, u.organization - 22);
        }
      }
      this.doctrines.addXp(actor.id, 15);
      this.pushBanner({
        title: `COMMAND RAID: ${target.name} Military HQ`,
        subtitle: `${actor.name} special forces struck ${target.name} command bunkers (-22 Org, +15 Army XP).`,
        tone: 'war',
      });
    }
    if (opType === IntelOpType.NeutralizeGeneral) {
      const wounded = this.roster.woundActiveGeneral(target.id, this.totalDays, 45);
      this.politics.adjustWarSupport(target.id, -8);
      const effBonus = this.roster.getEffectiveGeneralSkillBonus(target.id, this.totalDays);
      for (const u of this.troops) {
        if (u.ownerCountryId === target.id) {
          u.generalSkillBonus = effBonus;
        }
      }
      this.pushBanner({
        title: `GENERAL INCAPACITATED: ${wounded?.name ?? target.name}`,
        subtitle: `Strike against ${target.name} command staff incapacitated ${wounded?.name ?? 'senior commander'} for 45 days (-8% War Support).`,
        tone: 'war',
      });
    }
    if (opType === IntelOpType.SabotageSilo) {
      const silo = this.buildings.find((b) => b.ownerCountryId === target.id && b.kind === BuildKind.Silo && (b.missileCount ?? 0) > 0);
      if (silo) silo.missileCount = Math.max(0, (silo.missileCount ?? 1) - 1);
    }
    if (opType === IntelOpType.SabotageBank) {
      const steal = Math.min(target.treasury, 250_000_000);
      target.treasury -= steal;
      actor.treasury += steal;
    }
    if (opType === IntelOpType.Destabilize) {
      this.politics.adjustStability(target.id, -16);
    }
    if (opType === IntelOpType.SponsorCoup) {
      this.politics.adjustStability(target.id, -28);
      if (this.politics.getState(target.id).stability < 28) {
        this.triggerCivilWar(target.id, CwIdeology.Fascist);
      }
    }
    if (opType === IntelOpType.SponsorPmcMutiny) {
      const pmcId = this.spawnRoguePmcMutiny(target.id, actor.id);
      if (pmcId === null) {
        this.politics.adjustStability(target.id, -15);
      }
    }
    if (opType === IntelOpType.GpsSpoofing) {
      for (const u of this.troops) {
        if (u.ownerCountryId === target.id) {
          u.gpsSpoofedUntilDay = this.totalDays + 12;
          u.waypoints = [
            {
              x: u.position.x + Math.sin(u.position.z + this.totalDays) * 4.5,
              y: 0,
              z: u.position.z + Math.cos(u.position.x + this.totalDays) * 4.5,
            },
          ];
          u.waypointIndex = 0;
        }
      }
      this.pushBanner({
        title: `GPS SPOOFING: ${target.name.toUpperCase()}`,
        subtitle: `Covert electronic warfare scrambled ${target.name} satellite navigation — divisions are marching in circles for 12 days!`,
        tone: 'politics',
      });
    }
    if (opType === IntelOpType.LeakDossier) {
      this.politics.adjustStability(target.id, -14);
      this.diplomacy.adjustRelation(actor.id, target.id, -15);
      this.pushBanner({
        title: `CLASSIFIED DOSSIER LEAKED: ${target.name}`,
        subtitle: `Viral leaked defense receipts & secret yacht invoices rocked ${target.name} (-14% Stability, -15 Relations).`,
        tone: 'politics',
      });
    }
    if (opType === IntelOpType.FakeNukeAlert) {
      this.onAudioEvent?.('nuclear_launch');
      this.politics.adjustWarSupport(target.id, -12);
      for (const u of this.troops) {
        if (u.ownerCountryId === target.id) {
          u.isAutoInvading = false;
          this.routeUnitTo(u, target.capitalWorld);
        }
      }
      this.pushBanner({
        title: `DECOY BALLISTIC ALERT IN ${target.name.toUpperCase()}`,
        subtitle: `Spoofed early-warning radar triggered a nationwide panic drill (-12% War Support, units retreating to capital).`,
        tone: 'nuclear',
      });
    }
    this.updateFogOfWarVisibility();
    if (actorCountryId === this.playerCountryId) {
      this.showToast(`Intel Op Executed: ${spec.label} vs ${target.name}`);
      if (emitNet) this.onLocalCommand?.({ type: 'runIntelOp', targetCountryId, opType });
    }
    return true;
  }

  // ============================================================================
  // Diplomacy, Alliances, Decisions, & Division Recruitment
  // ============================================================================
  public declareWar(targetCountryId: number, attackerId = this.playerCountryId, emitNet = true): boolean {
    const attacker = this.grid.getCountry(attackerId);
    const target = this.grid.getCountry(targetCountryId);
    if (!attacker || !target || target.id === attacker.id) return false;
    const ok = this.diplomacy.declareWar(attacker.id, target.id, this.alliances);
    if (!ok) return false;
    this.resources.clearHostileDeals(attacker.id, target.id);
    this.grid.snapshotBeforeWar(target.id);
    this.grid.snapshotBeforeWar(attacker.id);

    // If a NATO member initiates a major war against a non-NATO state, establish unified NATO Occupation Zone readiness
    const natoInvolved =
      (this.isNatoMember(attacker.id) && !this.isNatoMember(target.id)) ||
      (this.isNatoMember(target.id) && !this.isNatoMember(attacker.id));

    this.diplomacy.addWorldTension(attacker.name, `Declared War on ${target.name}`, 9, Math.floor(this.totalDays));
    if (attacker.id === this.playerCountryId) {
      this.onAudioEvent?.('war_declared');
    }
    this.pushBanner({
      title: `WAR DECLARED: ${attacker.name} vs ${target.name}`,
      subtitle: natoInvolved
        ? 'NATO Joint Command activated: captured ground routes to unified NATO Occupation Zone.'
        : 'Armed forces are authorized for border crossing and amphibious assault.',
      tone: 'war',
      badgeType: natoInvolved ? 'nato' : undefined,
    });
    if (emitNet && attackerId === this.playerCountryId) {
      this.onLocalCommand?.({ type: 'declareWar', targetCountryId });
    }
    return true;
  }

  public callNatoAllies(targetCountryId: number, callerId = this.playerCountryId): number {
    if (!this.isNatoMember(callerId) || this.isNatoMember(targetCountryId)) return 0;
    const target = this.grid.getCountry(targetCountryId);
    const nato = this.alliances.getAllianceOf(callerId);
    if (!target || !nato) return 0;
    let joined = 0;
    for (const memberId of nato.memberIds) {
      if (memberId === callerId || memberId === targetCountryId) continue;
      const mRec = this.grid.getCountry(memberId);
      if (!mRec || mRec.pixelCount <= 0 || mRec.isOccupationZone || mRec.isUnForce) continue;
      if (!this.diplomacy.isAtWar(memberId, targetCountryId)) {
        if (this.diplomacy.declareWar(memberId, targetCountryId)) {
          joined++;
        }
      }
    }
    if (joined > 0) {
      this.getOrCreateNatoOccupationZone(targetCountryId);
      if (callerId === this.playerCountryId) {
        this.onAudioEvent?.('war_declared');
      }
      this.pushBanner({
        title: `NATO ARTICLE COALITION ACTIVATED`,
        subtitle: `${joined} NATO member states joined operations against ${target.name} under unified NATO Occupation Zone.`,
        tone: 'war',
        badgeType: 'nato',
      });
    }
    return joined;
  }

  public offerPeace(targetCountryId: number, actorCountryId = this.playerCountryId, emitNet = true): boolean {
    if (!this.diplomacy.isAtWar(actorCountryId, targetCountryId)) return false;
    this.diplomacy.makeLastingPeace(actorCountryId, targetCountryId);
    const aName = this.grid.getCountry(actorCountryId)?.name ?? 'Nation';
    const tName = this.grid.getCountry(targetCountryId)?.name ?? 'Nation';
    this.diplomacy.addWorldTension(aName, `Signed Peace Treaty with ${tName}`, -4, Math.floor(this.totalDays));
    this.onAudioEvent?.('peace_signed');
    this.pushBanner({
      title: `Peace Signed: ${aName} & ${tName}`,
      subtitle: 'Hostilities ceased along current lines of control.',
      tone: 'peace',
    });
    if (emitNet && actorCountryId === this.playerCountryId) {
      this.onLocalCommand?.({ type: 'offerPeace', targetCountryId });
    }
    return true;
  }

  public signNonAggressionPact(targetCountryId: number, actorCountryId = this.playerCountryId, emitNet = true): boolean {
    const ok = this.diplomacy.signNonAggressionPact(actorCountryId, targetCountryId);
    if (ok && actorCountryId === this.playerCountryId) {
      const tName = this.grid.getCountry(targetCountryId)?.name ?? 'Nation';
      this.showToast(`Signed Non-Aggression Pact with ${tName}.`);
      if (emitNet) this.onLocalCommand?.({ type: 'signNap', targetCountryId });
    }
    return ok;
  }

  public createPlayerAlliance(name: string, actorCountryId = this.playerCountryId, emitNet = true): boolean {
    const blk = this.alliances.createCustomAlliance(name, actorCountryId);
    if (actorCountryId === this.playerCountryId) {
      this.showToast(`Formed Alliance: ${blk.name}`);
      if (emitNet) this.onLocalCommand?.({ type: 'createAlliance', name: blk.name });
    }
    return true;
  }

  public inviteCountryToAlliance(targetCountryId: number, actorCountryId = this.playerCountryId, emitNet = true): boolean {
    if (this.isHostileTo(actorCountryId, targetCountryId)) return false;
    let blk = this.alliances.getAllianceOf(actorCountryId);
    if (!blk) {
      const actor = this.grid.getCountry(actorCountryId);
      blk = this.alliances.createCustomAlliance(`${actor?.name ?? 'Sovereign'} Pact`, actorCountryId);
    }
    this.alliances.joinAlliance(targetCountryId, blk.id);
    if (actorCountryId === this.playerCountryId) {
      const tName = this.grid.getCountry(targetCountryId)?.name ?? 'Nation';
      this.showToast(`${tName} joined ${blk.name}.`);
      if (emitNet) this.onLocalCommand?.({ type: 'inviteAlliance', targetCountryId });
    }
    return true;
  }

  public leaveCurrentAlliance(actorCountryId = this.playerCountryId, emitNet = true): void {
    this.alliances.leaveAlliance(actorCountryId);
    if (actorCountryId === this.playerCountryId) {
      this.showToast('Left military alliance.');
      if (emitNet) this.onLocalCommand?.({ type: 'leaveAlliance' });
    }
  }

  public improveRelations(targetCountryId: number, actorCountryId = this.playerCountryId, emitNet = true): boolean {
    const target = this.grid.getCountry(targetCountryId);
    if (!target || targetCountryId === actorCountryId) return false;
    const pp = this.focus.politicalPower.get(actorCountryId) ?? 0;
    if (pp < 15) {
      if (actorCountryId === this.playerCountryId) this.showToast('Needs 15 Political Power to launch diplomatic mission.');
      return false;
    }
    this.focus.politicalPower.set(actorCountryId, pp - 15);
    const next = this.diplomacy.adjustRelation(actorCountryId, targetCountryId, 24);
    if (actorCountryId === this.playerCountryId) {
      this.showToast(`Relations with ${target.name} improved (${next > 0 ? `+${next}` : next}).`);
      if (emitNet) this.onLocalCommand?.({ type: 'improveRelations', targetCountryId });
    }
    return true;
  }

  public toggleGuarantee(targetCountryId: number, actorCountryId = this.playerCountryId, emitNet = true): boolean {
    const target = this.grid.getCountry(targetCountryId);
    if (!target || targetCountryId === actorCountryId || this.isHostileTo(actorCountryId, targetCountryId)) return false;
    const isNow = this.diplomacy.isGuaranteeing(actorCountryId, targetCountryId);
    if (!isNow) {
      const pp = this.focus.politicalPower.get(actorCountryId) ?? 0;
      if (pp < 25) {
        if (actorCountryId === this.playerCountryId) this.showToast('Needs 25 Political Power to Guarantee Independence.');
        return false;
      }
      this.focus.politicalPower.set(actorCountryId, pp - 25);
    }
    const active = this.diplomacy.toggleGuarantee(actorCountryId, targetCountryId);
    if (actorCountryId === this.playerCountryId) {
      this.showToast(active ? `Guaranteed Independence of ${target.name}.` : `Revoked guarantee on ${target.name}.`);
      if (emitNet) this.onLocalCommand?.({ type: 'toggleGuarantee', targetCountryId });
    }
    return true;
  }

  public toggleEmbargo(targetCountryId: number, actorCountryId = this.playerCountryId, emitNet = true): boolean {
    const target = this.grid.getCountry(targetCountryId);
    if (!target || targetCountryId === actorCountryId) return false;
    const active = this.diplomacy.toggleEmbargo(actorCountryId, targetCountryId);
    if (active) {
      this.resources.clearHostileDeals(actorCountryId, targetCountryId);
      const actor = this.grid.getCountry(actorCountryId);
      this.diplomacy.addWorldTension(actor?.name ?? 'Power', `Embargoed ${target.name}`, 1.5, Math.floor(this.totalDays));
    }
    if (actorCountryId === this.playerCountryId) {
      this.showToast(active ? `Trade Embargo imposed on ${target.name}.` : `Lifted Embargo on ${target.name}.`);
      if (emitNet) this.onLocalCommand?.({ type: 'toggleEmbargo', targetCountryId });
    }
    return true;
  }

  public sendLendLease(targetCountryId: number, actorCountryId = this.playerCountryId, emitNet = true): boolean {
    const actor = this.grid.getCountry(actorCountryId);
    const target = this.grid.getCountry(targetCountryId);
    if (!actor || !target || actor.id === target.id || this.isHostileTo(actor.id, target.id)) return false;
    const cost = 250_000_000;
    if (actor.treasury < cost) {
      if (actorCountryId === this.playerCountryId) this.showToast('Needs $250M to dispatch Lend-Lease convoy.');
      return false;
    }
    actor.treasury -= cost;
    target.treasury += 200_000_000;
    const targetPool = this.equipment.getPool(target.id);
    const actorPool = this.equipment.getPool(actor.id);
    const tanks = Math.min(24, Math.floor(actorPool.tanks * 0.15));
    const artillery = Math.min(24, Math.floor(actorPool.artillery * 0.15));
    actorPool.tanks -= tanks;
    actorPool.artillery -= artillery;
    targetPool.tanks += tanks + 8;
    targetPool.artillery += artillery + 8;
    this.diplomacy.adjustRelation(actor.id, target.id, 18);
    if (actorCountryId === this.playerCountryId) {
      this.showToast(`Dispatched Lend-Lease aid ($200M + ${tanks + 8} armor) to ${target.name}.`);
      if (emitNet) this.onLocalCommand?.({ type: 'sendLendLease', targetCountryId });
    }
    return true;
  }

  public demandSubjugation(targetCountryId: number, actorCountryId = this.playerCountryId, emitNet = true): boolean {
    const actor = this.grid.getCountry(actorCountryId);
    const target = this.grid.getCountry(targetCountryId);
    if (!actor || !target || actor.id === target.id || this.diplomacy.getMaster(target.id) === actor.id) return false;
    const pp = this.focus.politicalPower.get(actor.id) ?? 0;
    if (pp < 50) {
      if (actorCountryId === this.playerCountryId) this.showToast('Needs 50 Political Power to issue Subjugation Ultimatum.');
      return false;
    }
    this.focus.politicalPower.set(actor.id, pp - 50);
    const rel = this.diplomacy.getRelation(actor.id, target.id);
    const actorPower = this.troops.filter((u) => u.ownerCountryId === actor.id).length * 25 + actor.gdpBillions * 0.05;
    const targetPower = this.troops.filter((u) => u.ownerCountryId === target.id).length * 25 + target.gdpBillions * 0.05;
    const accepts = actorPower > targetPower * 2.2 && rel >= -15;

    if (accepts) {
      this.diplomacy.registerPuppet(target.id, actor.id);
      target.puppetMasterId = actor.id;
      this.diplomacy.addWorldTension(actor.name, `Subjugated ${target.name}`, 5, Math.floor(this.totalDays));
      this.pushBanner({
        title: `${target.name} Accepted Protectorate Status`,
        subtitle: `Became a tributary puppet state of ${actor.name}.`,
        tone: 'politics',
      });
    } else {
      this.diplomacy.adjustRelation(actor.id, target.id, -55);
      this.diplomacy.addWorldTension(actor.name, `Subjugation Ultimatum to ${target.name}`, 4, Math.floor(this.totalDays));
      this.declareWar(target.id, actor.id, false);
    }
    if (emitNet && actorCountryId === this.playerCountryId) {
      this.onLocalCommand?.({ type: 'demandSubjugation', targetCountryId });
    }
    return true;
  }

  public spreadInfluence(targetCountryId: number, actorCountryId = this.playerCountryId, emitNet = true): boolean {
    const actor = this.grid.getCountry(actorCountryId);
    const target = this.grid.getCountry(targetCountryId);
    if (!actor || !target || actor.id === target.id || this.isHostileTo(actor.id, target.id)) return false;
    const pp = this.focus.politicalPower.get(actor.id) ?? 0;
    if (pp < 20) {
      if (actorCountryId === this.playerCountryId) this.showToast('Needs 20 Political Power to Spread Influence.');
      return false;
    }
    this.focus.politicalPower.set(actor.id, pp - 20);
    const nextInf = this.diplomacy.addInfluence(actor.id, target.id, 12);
    this.diplomacy.adjustRelation(actor.id, target.id, 5);
    if (actorCountryId === this.playerCountryId) {
      this.showToast(`Influence in ${target.name} raised to ${nextInf.toFixed(0)}%.`);
      if (emitNet) this.onLocalCommand?.({ type: 'spreadInfluence', targetCountryId });
    }
    return true;
  }

  public investEconomicAid(targetCountryId: number, actorCountryId = this.playerCountryId, emitNet = true): boolean {
    const actor = this.grid.getCountry(actorCountryId);
    const target = this.grid.getCountry(targetCountryId);
    if (!actor || !target || actor.id === target.id || this.isHostileTo(actor.id, target.id)) return false;
    const cost = 350_000_000;
    if (actor.treasury < cost) {
      if (actorCountryId === this.playerCountryId) this.showToast('Needs $350M Treasury for Economic Investment.');
      return false;
    }
    actor.treasury -= cost;
    target.treasury += 300_000_000;
    const nextInf = this.diplomacy.addInfluence(actor.id, target.id, 16);
    this.diplomacy.adjustRelation(actor.id, target.id, 14);
    if (actorCountryId === this.playerCountryId) {
      this.showToast(`Invested $350M in ${target.name} (Influence now ${nextInf.toFixed(0)}%).`);
      if (emitNet) this.onLocalCommand?.({ type: 'investEconomicAid', targetCountryId });
    }
    return true;
  }

  public giveArmsAid(
    targetCountryId: number,
    equipmentKind: 'manpower' | 'tanks' | 'artillery' | 'motorized' | 'helis',
    actorCountryId = this.playerCountryId,
    emitNet = true
  ): boolean {
    const actor = this.grid.getCountry(actorCountryId);
    const target = this.grid.getCountry(targetCountryId);
    if (!actor || !target || actor.id === target.id || this.isHostileTo(actor.id, target.id)) return false;
    if (this.diplomacy.isEmbargoed(actor.id, target.id)) {
      if (actorCountryId === this.playerCountryId) this.showToast(`Cannot send arms while an embargo is active.`);
      return false;
    }
    const actorPool = this.equipment.getPool(actor.id);
    const targetPool = this.equipment.getPool(target.id);
    let sentQty = 0;
    let infGain = 12;
    if (equipmentKind === 'manpower') {
      if (actorPool.manpower < 1500) {
        if (actorCountryId === this.playerCountryId) this.showToast('Insufficient reserve manpower to send expeditionary volunteers.');
        return false;
      }
      sentQty = Math.min(5000, Math.max(1200, Math.floor(actorPool.manpower * 0.1)));
      actorPool.manpower -= sentQty;
      targetPool.manpower += sentQty;
      infGain = 9;
    } else if (equipmentKind === 'tanks') {
      if (actorPool.tanks < 10) {
        if (actorCountryId === this.playerCountryId) this.showToast('Needs at least 10 Tanks in stockpile to gift armor.');
        return false;
      }
      sentQty = Math.min(40, Math.max(10, Math.floor(actorPool.tanks * 0.2)));
      actorPool.tanks -= sentQty;
      targetPool.tanks += sentQty;
      infGain = 15;
    } else if (equipmentKind === 'artillery') {
      if (actorPool.artillery < 10) {
        if (actorCountryId === this.playerCountryId) this.showToast('Needs at least 10 Artillery in stockpile to gift.');
        return false;
      }
      sentQty = Math.min(40, Math.max(10, Math.floor(actorPool.artillery * 0.2)));
      actorPool.artillery -= sentQty;
      targetPool.artillery += sentQty;
      infGain = 13;
    } else if (equipmentKind === 'motorized') {
      if (actorPool.motorizedVehicles < 12) {
        if (actorCountryId === this.playerCountryId) this.showToast('Needs at least 12 Motorized vehicles in stockpile.');
        return false;
      }
      sentQty = Math.min(50, Math.max(12, Math.floor(actorPool.motorizedVehicles * 0.2)));
      actorPool.motorizedVehicles -= sentQty;
      targetPool.motorizedVehicles += sentQty;
      infGain = 11;
    } else {
      if (actorPool.helis < 6) {
        if (actorCountryId === this.playerCountryId) this.showToast('Needs at least 6 Helicopters in stockpile to gift.');
        return false;
      }
      sentQty = Math.min(24, Math.max(6, Math.floor(actorPool.helis * 0.22)));
      actorPool.helis -= sentQty;
      targetPool.helis += sentQty;
      infGain = 16;
    }
    const nextInf = this.diplomacy.addInfluence(actor.id, target.id, infGain);
    this.diplomacy.adjustRelation(actor.id, target.id, 14);
    if (actorCountryId === this.playerCountryId) {
      this.showToast(`Gifted ${sentQty.toLocaleString()} ${equipmentKind} to ${target.name} (+${infGain}% Inf → ${nextInf.toFixed(0)}%).`);
      if (emitNet) this.onLocalCommand?.({ type: 'giveArmsAid', targetCountryId, equipmentKind });
    }
    return true;
  }

  public boostIdeologyInfluence(targetCountryId: number, actorCountryId = this.playerCountryId, emitNet = true): boolean {
    const actor = this.grid.getCountry(actorCountryId);
    const target = this.grid.getCountry(targetCountryId);
    if (!actor || !target || actor.id === target.id) return false;
    const pp = this.focus.politicalPower.get(actor.id) ?? 0;
    if (pp < 25) {
      if (actorCountryId === this.playerCountryId) this.showToast('Needs 25 Political Power to boost ideology.');
      return false;
    }
    this.focus.politicalPower.set(actor.id, pp - 25);
    const actorPol = this.politics.getState(actor.id);
    this.politics.addIdeologySupport(target.id, actorPol.rulingIdeology, 18);
    const nextInf = this.diplomacy.addInfluence(actor.id, target.id, 8);
    if (actorCountryId === this.playerCountryId) {
      this.showToast(`Aligned ${target.name} toward ${IDEOLOGY_NAMES[actorPol.rulingIdeology]} (${nextInf.toFixed(0)}% Inf).`);
      if (emitNet) this.onLocalCommand?.({ type: 'boostIdeologyInfluence', targetCountryId });
    }
    return true;
  }

  public puppetViaInfluence(targetCountryId: number, actorCountryId = this.playerCountryId, emitNet = true): boolean {
    const actor = this.grid.getCountry(actorCountryId);
    const target = this.grid.getCountry(targetCountryId);
    if (!actor || !target || actor.id === target.id || this.diplomacy.getMaster(target.id) === actor.id) return false;
    const inf = this.diplomacy.getInfluence(actor.id, target.id);
    if (inf < 55) {
      if (actorCountryId === this.playerCountryId) this.showToast(`Requires 55% Influence in ${target.name} (currently ${inf.toFixed(0)}%).`);
      return false;
    }
    const pp = this.focus.politicalPower.get(actor.id) ?? 0;
    if (pp < 40) {
      if (actorCountryId === this.playerCountryId) this.showToast('Needs 40 Political Power to formalize Satellite Puppet status.');
      return false;
    }
    this.focus.politicalPower.set(actor.id, pp - 40);
    this.diplomacy.registerPuppet(target.id, actor.id);
    target.puppetMasterId = actor.id;
    this.diplomacy.addWorldTension(actor.name, `Subjugated ${target.name} via Political Influence`, 4, Math.floor(this.totalDays));
    this.onAudioEvent?.('peace_signed');
    this.pushBanner({
      title: `INFLUENCE COUP: ${target.name} Puppeted`,
      subtitle: `${actor.name} leveraged ${inf.toFixed(0)}% foreign influence to install a compliant satellite government in ${target.name}.`,
      tone: 'politics',
    });
    if (emitNet && actorCountryId === this.playerCountryId) {
      this.onLocalCommand?.({ type: 'puppetViaInfluence', targetCountryId });
    }
    return true;
  }

  public proposeTerritoryPurchase(
    targetCountryId: number,
    actorCountryId = this.playerCountryId,
    emitNet = true
  ): boolean {
    const actor = this.grid.getCountry(actorCountryId);
    const target = this.grid.getCountry(targetCountryId);
    if (!actor || !target || actor.id === target.id || this.isHostileTo(actor.id, target.id)) return false;
    const cost = 800_000_000;
    if (actor.treasury < cost) {
      if (actorCountryId === this.playerCountryId) this.showToast('Needs $800M Treasury to offer Territory Purchase.');
      return false;
    }
    const rel = this.diplomacy.getRelation(actor.id, target.id);
    const accepts = target.pixelCount >= 18 && (rel >= 15 || target.treasury < 300_000_000);
    if (!accepts) {
      this.diplomacy.adjustRelation(actor.id, target.id, -8);
      this.pushBanner({
        title: `${target.name}: "NOT FOR SALE!"`,
        subtitle: `${target.name} scoffed at ${actor.name}'s $800M real-estate acquisition offer (-8 Relations).`,
        tone: 'politics',
      });
      if (actorCountryId === this.playerCountryId) {
        this.showToast(`${target.name} rejected the $800M territory purchase offer.`);
      }
      return false;
    }

    const targetPixels = this.grid.getCountryPixels(target.id);
    const w = this.grid.gridW;
    const sorted = [...targetPixels].sort((a, b) => {
      const wa = this.grid.pixelToWorld(a % w, Math.floor(a / w));
      const wb = this.grid.pixelToWorld(b % w, Math.floor(b / w));
      const da = (wa.x - actor.capitalWorld.x) ** 2 + (wa.z - actor.capitalWorld.z) ** 2;
      const db = (wb.x - actor.capitalWorld.x) ** 2 + (wb.z - actor.capitalWorld.z) ** 2;
      return da - db;
    });
    const buyCount = Math.min(25, Math.max(8, Math.floor(targetPixels.length * 0.14)));
    const purchased = sorted.slice(0, buyCount);
    actor.treasury -= cost;
    target.treasury += cost;
    this.grid.transferPixelIndices(purchased, actor.id);
    this.diplomacy.adjustRelation(actor.id, target.id, 10);
    this.onAudioEvent?.('peace_signed');
    this.pushBanner({
      title: `HISTORIC REAL ESTATE DEAL: ${actor.name}`,
      subtitle: `${actor.name} purchased ${purchased.length} strategic frontier districts from ${target.name} for $800M!`,
      tone: 'peace',
    });
    if (actorCountryId === this.playerCountryId) {
      this.showToast(`Purchased ${purchased.length} districts from ${target.name} for $800M!`);
      if (emitNet) this.onLocalCommand?.({ type: 'proposeTerritoryPurchase', targetCountryId });
    }
    return true;
  }

  public activateCyberTechnocracy(actorCountryId = this.playerCountryId, emitNet = true): boolean {
    const actor = this.grid.getCountry(actorCountryId);
    if (!actor || this.aiTechnocracyCountries.has(actor.id)) return false;
    const pp = this.focus.politicalPower.get(actor.id) ?? 0;
    const cost = this.sandboxEnabled && actorCountryId === this.playerCountryId ? 0 : 75;
    if (pp < cost) {
      if (actorCountryId === this.playerCountryId) this.showToast('Needs 75 Political Power to install Algorithm-01.');
      return false;
    }
    this.focus.politicalPower.set(actor.id, pp - cost);
    this.aiTechnocracyCountries.add(actor.id);
    const st = this.politics.getState(actor.id);
    st.rulingIdeology = CwIdeology.Neutrality;
    this.politics.adjustStability(actor.id, 12);
    this.onAudioEvent?.('focus_done');
    this.pushBanner({
      title: `SECRET COUP: ALGORITHM-01 ONLINE`,
      subtitle: `${actor.name} installed an omniscient governance AI (+25% Industry & Research, Zero War Weariness).`,
      tone: 'focus',
    });
    if (actorCountryId === this.playerCountryId) {
      this.showToast('Algorithm-01 Cyber-Technocracy installed!');
      if (emitNet) this.onLocalCommand?.({ type: 'activateCyberTechnocracy' });
    }
    return true;
  }

  public setTradeDeal(
    exporterId: number,
    resource: ResourceType,
    civFactories: number,
    actorCountryId = this.playerCountryId,
    emitNet = true
  ): boolean {
    if (exporterId === actorCountryId) return false;
    if (this.diplomacy.isEmbargoed(actorCountryId, exporterId) || this.isHostileTo(actorCountryId, exporterId)) {
      if (actorCountryId === this.playerCountryId) this.showToast('Cannot trade under embargo or state of war.');
      return false;
    }
    this.resources.setTradeDeal(actorCountryId, exporterId, resource, civFactories);
    this.diplomacy.adjustRelation(actorCountryId, exporterId, civFactories > 0 ? 4 : -1);
    if (actorCountryId === this.playerCountryId) {
      const expName = this.grid.getCountry(exporterId)?.name ?? 'Exporter';
      this.showToast(
        civFactories > 0
          ? `Importing ${civFactories * 8} ${resource} from ${expName} (${civFactories} Civ).`
          : `Cancelled ${resource} import from ${expName}.`
      );
      if (emitNet) this.onLocalCommand?.({ type: 'setTradeDeal', exporterId, resource, civFactories });
    }
    return true;
  }

  public setConscriptionLaw(lawId: ConscriptionLawId, actorCountryId = this.playerCountryId, emitNet = true): boolean {
    const spec = CONSCRIPTION_LAWS.find((l) => l.id === lawId);
    if (!spec) return false;
    const pol = this.politics.getState(actorCountryId);
    const atWar = this.diplomacy.getWarEnemies(actorCountryId).length > 0;
    if (spec.requiresAtWar && !atWar) {
      if (actorCountryId === this.playerCountryId) this.showToast(`${spec.label} requires being at war.`);
      return false;
    }
    if (spec.requiresWarSupport && pol.warSupport < spec.requiresWarSupport) {
      if (actorCountryId === this.playerCountryId) this.showToast(`Requires ${spec.requiresWarSupport}% War Support.`);
      return false;
    }
    const pp = this.focus.politicalPower.get(actorCountryId) ?? 0;
    if (pp < spec.ppCost) {
      if (actorCountryId === this.playerCountryId) this.showToast(`Requires ${spec.ppCost} Political Power.`);
      return false;
    }
    this.focus.politicalPower.set(actorCountryId, pp - spec.ppCost);
    this.laws.getLaws(actorCountryId).conscription = lawId;
    if (spec.stabilityDelta) this.politics.adjustStability(actorCountryId, spec.stabilityDelta);
    if (actorCountryId === this.playerCountryId) {
      this.showToast(`Enacted Conscription Law: ${spec.label}`);
      if (emitNet) this.onLocalCommand?.({ type: 'setConscriptionLaw', lawId });
    }
    return true;
  }

  public setEconomyLaw(lawId: EconomyLawId, actorCountryId = this.playerCountryId, emitNet = true): boolean {
    const spec = ECONOMY_LAWS.find((l) => l.id === lawId);
    if (!spec) return false;
    const pol = this.politics.getState(actorCountryId);
    const atWar = this.diplomacy.getWarEnemies(actorCountryId).length > 0;
    if (spec.requiresAtWar && !atWar) {
      if (actorCountryId === this.playerCountryId) this.showToast(`${spec.label} requires being at war.`);
      return false;
    }
    if (spec.requiresWarSupport && pol.warSupport < spec.requiresWarSupport) {
      if (actorCountryId === this.playerCountryId) this.showToast(`Requires ${spec.requiresWarSupport}% War Support.`);
      return false;
    }
    const pp = this.focus.politicalPower.get(actorCountryId) ?? 0;
    if (pp < spec.ppCost) {
      if (actorCountryId === this.playerCountryId) this.showToast(`Requires ${spec.ppCost} Political Power.`);
      return false;
    }
    this.focus.politicalPower.set(actorCountryId, pp - spec.ppCost);
    this.laws.getLaws(actorCountryId).economy = lawId;
    if (actorCountryId === this.playerCountryId) {
      this.showToast(`Enacted Economy Law: ${spec.label}`);
      if (emitNet) this.onLocalCommand?.({ type: 'setEconomyLaw', lawId });
    }
    return true;
  }

  public setTradeLaw(lawId: TradeLawId, actorCountryId = this.playerCountryId, emitNet = true): boolean {
    const spec = TRADE_LAWS.find((l) => l.id === lawId);
    if (!spec) return false;
    const pp = this.focus.politicalPower.get(actorCountryId) ?? 0;
    if (pp < spec.ppCost) {
      if (actorCountryId === this.playerCountryId) this.showToast(`Requires ${spec.ppCost} Political Power.`);
      return false;
    }
    this.focus.politicalPower.set(actorCountryId, pp - spec.ppCost);
    this.laws.getLaws(actorCountryId).trade = lawId;
    if (actorCountryId === this.playerCountryId) {
      this.showToast(`Enacted Trade Policy: ${spec.label}`);
      if (emitNet) this.onLocalCommand?.({ type: 'setTradeLaw', lawId });
    }
    return true;
  }

  public hireAdvisor(advisorId: string, actorCountryId = this.playerCountryId, emitNet = true): boolean {
    const adv = CABINET_ADVISORS.find((a) => a.id === advisorId);
    if (!adv) return false;
    const pp = this.focus.politicalPower.get(actorCountryId) ?? 0;
    if (pp < adv.ppCost) {
      if (actorCountryId === this.playerCountryId) this.showToast(`Requires ${adv.ppCost} Political Power.`);
      return false;
    }
    if (!this.politics.hireAdvisor(actorCountryId, advisorId)) {
      if (actorCountryId === this.playerCountryId) this.showToast('Cabinet slots full (max 3 advisors) or already appointed.');
      return false;
    }
    this.focus.politicalPower.set(actorCountryId, pp - adv.ppCost);
    if (actorCountryId === this.playerCountryId) {
      this.showToast(`Appointed ${adv.name} (${adv.role}).`);
      if (emitNet) this.onLocalCommand?.({ type: 'hireAdvisor', advisorId });
    }
    return true;
  }

  public fireAdvisor(advisorId: string, actorCountryId = this.playerCountryId, emitNet = true): boolean {
    const ok = this.politics.fireAdvisor(actorCountryId, advisorId);
    if (ok && actorCountryId === this.playerCountryId) {
      this.showToast('Dismissed cabinet advisor.');
      if (emitNet) this.onLocalCommand?.({ type: 'fireAdvisor', advisorId });
    }
    return ok;
  }

  public toggleSupportCompany(
    templateId: string,
    support: SupportCompanyType,
    actorCountryId = this.playerCountryId,
    emitNet = true
  ): boolean {
    const res = this.templates.toggleSupportCompany(actorCountryId, templateId, support);
    if (!res) return false;
    if (actorCountryId === this.playerCountryId && emitNet) {
      this.onLocalCommand?.({ type: 'toggleSupportCompany', templateId, support });
    }
    return true;
  }

  public resolveCrisisEvent(choiceId: string, actorCountryId = this.playerCountryId, emitNet = true): boolean {
    const evt = this.events.pendingEvent;
    if (!evt) return false;
    const choice = evt.choices.find((c) => c.id === choiceId);
    if (!choice) return false;
    const actor = this.grid.getCountry(actorCountryId);
    if (!actor) return false;

    if (choice.ppDelta) {
      this.focus.politicalPower.set(actor.id, Math.max(0, (this.focus.politicalPower.get(actor.id) ?? 0) + choice.ppDelta));
    }
    if (choice.treasuryDelta) {
      actor.treasury = Math.max(0, actor.treasury + choice.treasuryDelta);
    }
    if (choice.stabilityDelta) this.politics.adjustStability(actor.id, choice.stabilityDelta);
    if (choice.warSupportDelta) this.politics.adjustWarSupport(actor.id, choice.warSupportDelta);
    if (choice.tensionDelta) {
      this.diplomacy.addWorldTension(actor.name, evt.title, choice.tensionDelta, Math.floor(this.totalDays));
    }
    if (choice.ideologyShift) {
      this.politics.addIdeologySupport(actor.id, choice.ideologyShift.ideology, choice.ideologyShift.delta);
    }
    if (evt.targetCountryId !== undefined && choice.targetRelationDelta) {
      this.diplomacy.adjustRelation(actor.id, evt.targetCountryId, choice.targetRelationDelta);
    }
    if (choice.grantResources) {
      const base = this.resources.baseResourcesByCountry.get(actor.id);
      if (base) {
        base.steel += choice.grantResources.steel ?? 0;
        base.oil += choice.grantResources.oil ?? 0;
        base.tungsten += choice.grantResources.tungsten ?? 0;
        base.aluminum += choice.grantResources.aluminum ?? 0;
        base.rubber += choice.grantResources.rubber ?? 0;
      }
    }
    const targetId = evt.targetCountryId;
    const unAction = choice.unAction;
    const vassalizeToCombine = choice.vassalizeToCombine;
    const spawnLambdaCell = choice.spawnLambdaCell;
    this.events.clearPending(choice.label, Math.floor(this.totalDays));
    if (choice.triggerWarWithTarget && targetId !== undefined) {
      this.declareWar(targetId, actor.id, false);
    }
    if (vassalizeToCombine) {
      const combine = this.grid.getAllCountries().find((c) => c.isCombineFaction && c.pixelCount > 0);
      if (combine && combine.id !== actor.id) {
        this.diplomacy.makeLastingPeace(actor.id, combine.id);
        this.diplomacy.registerPuppet(actor.id, combine.id);
        actor.puppetMasterId = combine.id;
        this.syncDiploCacheIfNeeded();
        this.pushBanner({
          title: 'EARTH OVERWATCH PROTECTORATE SIGNED',
          subtitle: `${actor.name} accepted Dr. Wallace Breen's terms and swore vassalage to the Combine Universal Union.`,
          tone: 'peace',
        });
      }
    }
    if (spawnLambdaCell) {
      for (let i = 0; i < 4; i++) {
        const sp = this.findSafeLandSpotInCountry(actor.id, i + Math.floor(this.totalDays)) ?? actor.capitalWorld;
        const unit = this.spawnTroopUnit(actor.id, i % 2 === 0 ? DivisionType.Infantry : DivisionType.Tank, sp);
        unit.health = 120;
        unit.maxHealth = 120;
        unit.organization = 85;
      }
    }
    if (unAction === 'peacekeepers') {
      this.executeUnPeacekeepingIntervention(actor.id, undefined, false);
    } else if (unAction === 'ceasefire') {
      this.executeUnPeacekeepingIntervention(actor.id, undefined, true);
    } else if (unAction === 'letter') {
      for (const eId of this.diplomacy.getWarEnemies(actor.id)) {
        this.politics.adjustWarSupport(eId, -3);
      }
      this.onAudioEvent?.('un_intervention');
      this.pushBanner({
        title: 'UN DISPATCHED STRONGLY WORDED LETTER',
        subtitle: 'Security Council expressed "grave concern" over global hostilities (-3% enemy War Support).',
        tone: 'politics',
        badgeType: 'un',
      });
    } else if (unAction === 'sanctions') {
      for (const eId of this.diplomacy.getWarEnemies(actor.id)) {
        const er = this.grid.getCountry(eId);
        if (er) er.treasury = Math.max(0, er.treasury - Math.min(250_000_000, Math.round(er.treasury * 0.12)));
      }
      this.onAudioEvent?.('un_intervention');
      this.pushBanner({
        title: 'UN BILATERAL SANCTIONS ENACTED',
        subtitle: `${actor.name} backed Security Council financial freezes against hostile powers.`,
        tone: 'politics',
        badgeType: 'un',
      });
    } else if (unAction === 'veto' || unAction === 'defy') {
      if (unAction === 'defy') {
        for (const other of this.grid.getAllCountries()) {
          if (other.pixelCount > 0 && other.id !== actor.id && !this.alliances.areAllied(actor.id, other.id)) {
            this.diplomacy.adjustRelation(actor.id, other.id, -15);
          }
        }
      }
      this.onAudioEvent?.('un_intervention');
      this.pushBanner({
        title: 'UN RESOLUTION STAMPED: VETOED',
        subtitle: `${actor.name} exercised Security Council veto power; military operations proceed unchecked.`,
        tone: 'politics',
        badgeType: 'un',
      });
    }
    if (actorCountryId === this.playerCountryId) {
      this.showToast(`Crisis Resolved: ${choice.label}`);
      if (emitNet) this.onLocalCommand?.({ type: 'resolveCrisisEvent', choiceId });
    }
    return true;
  }

  public applySandboxAction(payload: SandboxActionPayload, actorCountryId = this.playerCountryId, emitNet = true): void {
    const actor = this.grid.getCountry(actorCountryId);
    switch (payload.kind) {
      case 'grantFunds':
        if (actor) actor.treasury += payload.amount;
        if (actorCountryId === this.playerCountryId) this.showToast(`Sandbox: +$${Math.round(payload.amount / 1e6)}M Treasury`);
        break;
      case 'grantPp':
        this.focus.politicalPower.set(actorCountryId, (this.focus.politicalPower.get(actorCountryId) ?? 0) + payload.amount);
        if (actorCountryId === this.playerCountryId) this.showToast(`Sandbox: +${payload.amount} Political Power`);
        break;
      case 'refillAllSupplies': {
        const pool = this.equipment.getPool(actorCountryId);
        pool.manpower += 250_000;
        pool.tanks += 200;
        pool.artillery += 200;
        pool.motorizedVehicles += 400;
        pool.helis += 120;
        this.resources.fuelByCountry.set(actorCountryId, 100);
        if (actorCountryId === this.playerCountryId) this.showToast('Sandbox: Equipment & Fuel Reserves Restocked.');
        break;
      }
      case 'toggleInstantBuild':
        this.sandboxInstantBuild = payload.enabled;
        break;
      case 'toggleInstantResearch':
        this.sandboxInstantResearch = payload.enabled;
        break;
      case 'togglePauseAi':
        this.sandboxAiPaused = payload.paused;
        break;
      case 'setWorldTension':
        this.diplomacy.worldTension = Math.max(0, Math.min(100, payload.value));
        this.updateDefconFromTension();
        break;
      case 'forceWar':
        this.declareWar(payload.countryB, payload.countryA, false);
        break;
      case 'forcePeace':
        this.diplomacy.makeLastingPeace(payload.countryA, payload.countryB);
        break;
      case 'forcePuppet':
        this.diplomacy.registerPuppet(payload.puppetId, payload.masterId);
        {
          const rec = this.grid.getCountry(payload.puppetId);
          if (rec) rec.puppetMasterId = payload.masterId;
        }
        break;
      case 'spawnDivision': {
        if (emitNet && this.isRtsMode) {
          this.showToast('Adding troops is disabled in RTS Mode — switch to GS Mode first.');
          return;
        }
        const pos =
          this.findSafeLandSpotInCountry(payload.countryId, Math.floor(this.totalDays + this.troops.length)) ??
          this.grid.getCountry(payload.countryId)?.capitalWorld;
        if (pos) this.spawnTroopUnit(payload.countryId, payload.divisionType, pos);
        break;
      }
      case 'spawnShip': {
        const rec = this.grid.getCountry(payload.countryId);
        if (rec) this.deliverCompletedShip(rec, payload.shipClass, null);
        break;
      }
      case 'spawnNuclearSub': {
        const prevMode = this.sandboxEnabled;
        this.sandboxEnabled = true;
        this.commissionNuclearSubmarine(payload.countryId, false);
        this.sandboxEnabled = prevMode;
        break;
      }
      case 'annexCountry':
        if (payload.victorId !== payload.targetId) {
          this.grid.fullyAnnexCountry(payload.targetId, payload.victorId);
          this.cleanupDefeatedCountry(payload.targetId, payload.victorId, false);
        }
        break;
      case 'paintTerritoryPixel':
        this.grid.paintTerritoryBrush(payload.countryId, payload.pos, payload.radius);
        break;
      case 'setCountryIdeology': {
        const st = this.politics.getState(payload.countryId);
        st.rulingIdeology = payload.ideology;
        this.politics.addIdeologySupport(payload.countryId, payload.ideology, 35);
        break;
      }
    }
    if (emitNet && actorCountryId === this.playerCountryId) {
      this.onLocalCommand?.({ type: 'sandboxAction', payload });
    }
  }

  public enactDecision(decisionId: string, actorCountryId = this.playerCountryId, emitNet = true): boolean {
    const actor = this.grid.getCountry(actorCountryId);
    if (!actor) return false;
    const list = this.focus.decisionsByCountry.get(actor.id) ?? [];
    const dec: NationalDecision | undefined = list.find((d) => d.id === decisionId);
    if (!dec || (dec.isOneTime && dec.completed)) return false;
    const pp = this.focus.politicalPower.get(actor.id) ?? 0;
    if (pp < dec.politicalPowerCost) {
      if (actorCountryId === this.playerCountryId) this.showToast(`Needs ${dec.politicalPowerCost} Political Power.`);
      return false;
    }
    this.focus.politicalPower.set(actor.id, pp - dec.politicalPowerCost);
    this.politics.adjustStability(actor.id, dec.stabilityChange);
    this.politics.adjustWarSupport(actor.id, dec.warSupportChange);
    if (dec.treasuryBonus) actor.treasury += dec.treasuryBonus;
    if (dec.manpowerBonus) this.equipment.getPool(actor.id).manpower += dec.manpowerBonus;
    if (dec.milFactoryBonus) this.production.addMilFactories(actor.id, dec.milFactoryBonus);
    if (dec.isOneTime) dec.completed = true;
    if (actorCountryId === this.playerCountryId) {
      this.showToast(`Enacted Decision: ${dec.title}`);
      if (emitNet) this.onLocalCommand?.({ type: 'enactDecision', decisionId });
    }
    return true;
  }

  public recruitDivision(templateId: string, actorCountryId = this.playerCountryId, emitNet = true): boolean {
    if (actorCountryId === this.playerCountryId && emitNet && this.isRtsMode) {
      this.showToast('Adding troops is only available in GS Mode — zoom out to GS Mode.');
      return false;
    }
    const actor = this.grid.getCountry(actorCountryId);
    if (!actor) return false;
    const tpl = this.templates.getTemplate(actor.id, templateId);
    const cost = getTemplateEquipmentCost(tpl);
    if (!this.equipment.canAfford(actor.id, cost)) {
      if (actorCountryId === this.playerCountryId) this.showToast('Insufficient equipment or manpower in reserves.');
      return false;
    }
    const item = this.production.queueDivisionTraining(actor.id, this.templates, templateId, actor.capitalWorld);
    if (!item) {
      if (actorCountryId === this.playerCountryId) this.showToast('Training queue full (max 8 divisions).');
      return false;
    }
    this.equipment.consume(actor.id, cost);
    if (actorCountryId === this.playerCountryId) {
      this.showToast(`Queued training: ${tpl.templateName}`);
      if (emitNet) this.onLocalCommand?.({ type: 'recruitDivision', templateId });
    }
    return true;
  }

  public deployTrainingEarly(itemId: string, actorCountryId = this.playerCountryId, emitNet = true): boolean {
    if (actorCountryId === this.playerCountryId && emitNet && this.isRtsMode) {
      this.showToast('Deploying troops is only available in GS Mode — zoom out to GS Mode.');
      return false;
    }
    const queue = this.production.trainingByCountry.get(actorCountryId);
    if (!queue) return false;
    const idx = queue.findIndex((i) => i.id === itemId);
    if (idx < 0 || queue[idx].progress < 0.2) {
      if (actorCountryId === this.playerCountryId) {
        this.showToast('Training must reach at least 20% for early field deployment.');
      }
      return false;
    }
    const [item] = queue.splice(idx, 1);
    const actor = this.grid.getCountry(actorCountryId);
    const pos = this.findSafeLandSpotInCountry(actorCountryId, this.totalDays + 7) ?? actor?.capitalWorld ?? { x: 0, y: 0, z: 0 };
    const unit = this.spawnTroopUnit(actorCountryId, item.primaryType, pos, item.templateId);
    unit.organization *= Math.max(0.45, item.progress);
    if (actorCountryId === this.playerCountryId) {
      this.showToast(`Early deployed ${item.templateName} at ${Math.round(item.progress * 100)}% readiness.`);
      if (emitNet) this.onLocalCommand?.({ type: 'deployTrainingEarly', itemId });
    }
    return true;
  }

  // ============================================================================
  // Civil War Trigger, Voronoi Split, Faction Picker & Reunification
  // ============================================================================
  public triggerCivilWar(countryId: number, rebelIdeology: CwIdeology): void {
    const parent = this.grid.getCountry(countryId);
    const pol = this.politics.getState(countryId);
    if (!parent || pol.inCivilWar || parent.pixelCount < 8) return;

    pol.inCivilWar = true;
    const rebelId = this.nextDynamicCountryId++;
    const rebelIdeologyName = IDEOLOGY_NAMES[rebelIdeology];
    const rebelName = `${parent.name} (${rebelIdeologyName} Front)`;

    const rebelColor: [number, number, number] = [
      Math.max(40, Math.min(245, 255 - parent.colorRgb[0])),
      Math.max(40, Math.min(245, Math.round(parent.colorRgb[1] * 0.5 + 80))),
      Math.max(40, Math.min(245, 255 - parent.colorRgb[2])),
    ];

    const rebelCountry: CountryRecord = {
      id: rebelId,
      name: rebelName,
      colorRgb: rebelColor,
      capitalWorld: { ...parent.capitalWorld },
      pixelCount: 0,
      initialPixelCount: 0,
      isCoastal: parent.isCoastal,
      population: Math.round(parent.population * 0.45),
      gdpBillions: Math.round(parent.gdpBillions * 0.45),
      treasury: Math.round(parent.treasury * 0.45),
      civilianFactories: Math.max(2, Math.floor(parent.civilianFactories * 0.45)),
      developmentScore: parent.developmentScore,
      isCivilWarFaction: true,
      parentCountryId: countryId,
      puppetMasterId: null,
    };
    parent.treasury *= 0.55;
    this.grid.registerDynamicCountry(rebelCountry);

    const rebelWeight = Math.max(30, Math.min(65, Math.round(pol.support[rebelIdeology] + 22)));
    const loyalistWeight = 100 - rebelWeight;
    const counts = this.grid.splitTerritoryForCivilWar(countryId, [
      { factionId: countryId, weight: loyalistWeight },
      { factionId: rebelId, weight: rebelWeight },
    ]);
    rebelCountry.initialPixelCount = counts.get(rebelId) ?? rebelCountry.pixelCount;

    const rebelProf = getMilitaryProfile(rebelCountry);
    this.profiles.set(rebelId, rebelProf);
    this.equipment.initCountry(rebelId, rebelProf);
    this.doctrines.initCountry(rebelId);
    this.production.initCountry(rebelId, rebelProf.militaryFactories);
    this.laws.initCountry(rebelId, true);
    this.resources.initCountry(rebelCountry);
    this.research.initCountry(rebelId);
    this.politics.initCountry(rebelId, rebelIdeology);
    this.nuclear.initCountry(rebelId, new Set(this.scenario.nuclearPowers));
    this.focus.initCountry(rebelId, rebelCountry.name);

    let toggle = false;
    for (const u of this.troops) {
      if (u.ownerCountryId === countryId) {
        const cellOwner = this.grid.getCountryIdAtWorldPoint(u.position);
        if (cellOwner === rebelId || (toggle && cellOwner !== countryId)) {
          u.ownerCountryId = rebelId;
        }
        toggle = !toggle;
      }
    }
    for (let i = 0; i < 3; i++) {
      const p = this.findSafeLandSpotInCountry(rebelId, i * 5 + 2);
      if (p) this.spawnTroopUnit(rebelId, i === 0 ? DivisionType.Tank : DivisionType.Infantry, p);
    }

    pol.civilWarRebelIds.push(rebelId);
    this.diplomacy.declareWar(countryId, rebelId);

    this.pushBanner({
      title: `CIVIL WAR IN ${parent.name.toUpperCase()}`,
      subtitle: `${rebelName} has seized ${rebelWeight}% of the country!`,
      tone: 'politics',
    });

    if (countryId === this.playerCountryId) {
      this.pushPauseReason('civilwar');
      this.pendingCivilWarChoice = {
        parentCountryId: countryId,
        parentCountryName: parent.name,
        loyalistId: countryId,
        loyalistName: `${parent.name} Loyalists`,
        loyalistPercent: loyalistWeight,
        rebelId,
        rebelName,
        rebelIdeologyName,
        rebelPercent: rebelWeight,
      };
    }
  }

  public chooseCivilWarFaction(factionId: number): void {
    if (!this.pendingCivilWarChoice) return;
    this.playerCountryId = factionId;
    this.selectedCountryId = factionId;
    this.pendingCivilWarChoice = null;
    this.popPauseReason('civilwar');
    this.updateFogOfWarVisibility();
  }

  // ============================================================================
  // NATO Occupation Zones, NATO-[Country] Consolidation & UN Interventions
  // ============================================================================
  public isNatoMember(countryId: number): boolean {
    const al = this.alliances.getAllianceOf(countryId);
    return Boolean(al && (al.id === 'NATO' || /\bnato\b/i.test(al.name)));
  }

  public hasNatoWarAgainst(targetId: number): boolean {
    const targetRec = this.grid.getCountry(targetId);
    if (!targetRec || targetRec.isOccupationZone || targetRec.isUnForce || this.isNatoMember(targetId)) {
      return false;
    }
    if (this.natoOccZoneByTarget.has(targetId)) return true;
    for (const enemyId of this.diplomacy.getWarEnemies(targetId)) {
      if (this.isNatoMember(enemyId)) return true;
    }
    return false;
  }

  private ensureDynamicCountryInfra(rec: CountryRecord, ideology = CwIdeology.Democratic): void {
    this.grid.registerDynamicCountry(rec);
    const prof = getMilitaryProfile(rec);
    this.profiles.set(rec.id, prof);
    this.equipment.initCountry(rec.id, prof);
    this.doctrines.initCountry(rec.id);
    this.production.initCountry(rec.id, prof.militaryFactories);
    this.laws.initCountry(rec.id, true);
    this.resources.initCountry(rec);
    this.research.initCountry(rec.id);
    this.politics.initCountry(rec.id, ideology);
    this.nuclear.initCountry(rec.id, new Set());
    this.focus.initCountry(rec.id, rec.name);
  }

  public getOrCreateNatoOccupationZone(targetCountryId: number): number {
    const existing = this.natoOccZoneByTarget.get(targetCountryId);
    if (existing !== undefined && this.grid.getCountry(existing)) {
      return existing;
    }
    const target = this.grid.getCountry(targetCountryId);
    if (!target || target.isOccupationZone || target.isNatoMandate || target.isUnForce || this.isNatoMember(targetCountryId)) {
      return targetCountryId;
    }

    const occId = this.nextDynamicCountryId++;
    const occRec: CountryRecord = {
      id: occId,
      name: `NATO Occupation (${target.name})`,
      colorRgb: [46, 125, 232],
      capitalWorld: { ...target.capitalWorld },
      pixelCount: 0,
      initialPixelCount: 0,
      isCoastal: target.isCoastal,
      population: Math.max(500_000, Math.round(target.population * 0.15)),
      gdpBillions: Math.max(20, Math.round(target.gdpBillions * 0.2)),
      treasury: 300_000_000,
      civilianFactories: 2,
      developmentScore: target.developmentScore,
      isOccupationZone: true,
      occupationTargetId: targetCountryId,
      puppetMasterId: null,
    };
    this.ensureDynamicCountryInfra(occRec, CwIdeology.Democratic);

    // Join NATO block (or create NATO block if custom mod removed it)
    let natoBlock = this.alliances.alliances.get('NATO');
    if (!natoBlock) {
      for (const blk of this.alliances.alliances.values()) {
        if (/\bnato\b/i.test(blk.name)) {
          natoBlock = blk;
          break;
        }
      }
    }
    if (natoBlock) {
      this.alliances.joinAlliance(occId, natoBlock.id);
    }

    this.diplomacy.declareWar(occId, targetCountryId);
    this.natoOccZoneByTarget.set(targetCountryId, occId);
    this.onAudioEvent?.('occupation_zone');
    this.pushBanner({
      title: `NATO OCCUPATION ZONE: ${target.name}`,
      subtitle: `All territory captured by NATO forces against ${target.name} is assigned to a unified NATO Temporary Occupation Zone.`,
      tone: 'info',
      badgeType: 'nato',
    });
    return occId;
  }

  public resolveCaptureBeneficiary(attackerId: number, victimId: number): number {
    if (victimId < 0 || attackerId === victimId) return attackerId;
    const victim = this.grid.getCountry(victimId);
    if (!victim || victim.isOccupationZone || victim.isUnForce) return attackerId;
    if (this.isNatoMember(attackerId) && !this.isNatoMember(victimId)) {
      return this.getOrCreateNatoOccupationZone(victimId);
    }
    return attackerId;
  }

  private getNatoLeadCountryId(): number {
    if (this.isNatoMember(this.playerCountryId)) {
      const p = this.grid.getCountry(this.playerCountryId);
      if (p && p.pixelCount > 0 && !p.isOccupationZone) return p.id;
    }
    const usa = this.grid.getCountry(77);
    if (usa && usa.pixelCount > 0 && this.isNatoMember(77)) return 77;
    let bestId = this.playerCountryId;
    let bestGdp = -1;
    for (const c of this.grid.getAllCountries()) {
      if (c.pixelCount > 0 && !c.isOccupationZone && !c.isNatoMandate && this.isNatoMember(c.id) && c.gdpBillions > bestGdp) {
        bestGdp = c.gdpBillions;
        bestId = c.id;
      }
    }
    return bestId;
  }

  public consolidateNatoMandate(defeatedId: number, explicitMasterId?: number): number | null {
    const defeated = this.grid.getCountry(defeatedId);
    if (!defeated) return null;

    const masterId =
      explicitMasterId && this.isNatoMember(explicitMasterId)
        ? explicitMasterId
        : this.getNatoLeadCountryId();
    const occId = this.natoOccZoneByTarget.get(defeatedId);

    const mandateId = occId ?? this.nextDynamicCountryId++;
    const cleanBaseName = defeated.name.replace(/^NATO[-\s]+/i, '');
    const mandateName = `NATO-${cleanBaseName}`;

    let mandateRec = this.grid.getCountry(mandateId);
    if (!mandateRec) {
      mandateRec = {
        id: mandateId,
        name: mandateName,
        colorRgb: [46, 125, 232],
        capitalWorld: { ...defeated.capitalWorld },
        pixelCount: 0,
        initialPixelCount: 0,
        isCoastal: defeated.isCoastal,
        population: Math.max(1_000_000, Math.round(defeated.population * 0.85)),
        gdpBillions: Math.max(25, Math.round(defeated.gdpBillions * 0.75)),
        treasury: Math.max(400_000_000, Math.round(defeated.treasury * 0.5)),
        civilianFactories: Math.max(2, defeated.civilianFactories),
        developmentScore: defeated.developmentScore,
        isOccupationZone: false,
        isNatoMandate: true,
        occupationTargetId: defeatedId,
        puppetMasterId: masterId,
      };
      this.ensureDynamicCountryInfra(mandateRec, CwIdeology.Democratic);
    } else {
      mandateRec.name = mandateName;
      mandateRec.colorRgb = [46, 125, 232];
      mandateRec.capitalWorld = { ...defeated.capitalWorld };
      mandateRec.isOccupationZone = false;
      mandateRec.isNatoMandate = true;
      mandateRec.occupationTargetId = defeatedId;
      mandateRec.puppetMasterId = masterId;
      mandateRec.population = Math.max(mandateRec.population, Math.round(defeated.population * 0.85));
      mandateRec.gdpBillions = Math.max(mandateRec.gdpBillions, Math.round(defeated.gdpBillions * 0.75));
      mandateRec.civilianFactories = Math.max(mandateRec.civilianFactories, defeated.civilianFactories);
    }

    // Consolidate all remaining defeated pixels, NATO occupation zone pixels, AND any NATO-occupied home pixels
    const owners = this.grid.owners;
    const baseOwners = this.grid.baseOwners;
    for (let i = 0; i < owners.length; i++) {
      const cur = owners[i];
      if (cur === defeatedId || cur === occId) {
        owners[i] = mandateId;
      } else if (baseOwners[i] === defeatedId && this.isNatoMember(cur)) {
        owners[i] = mandateId;
      }
    }
    this.grid.rebuildCaches();
    mandateRec.initialPixelCount = Math.max(1, mandateRec.pixelCount);

    // Transfer cities & buildings from defeated state into NATO-[Country]
    for (const ct of this.cities) {
      if (ct.countryId === defeatedId || ct.countryId === occId) {
        ct.countryId = mandateId;
      }
    }
    for (const b of this.buildings) {
      if (b.ownerCountryId === defeatedId || b.ownerCountryId === occId) {
        b.ownerCountryId = mandateId;
      }
    }

    this.natoOccZoneByTarget.delete(defeatedId);
    this.diplomacy.clearAllWarsFor(defeatedId);
    this.diplomacy.clearAllWarsFor(mandateId);
    this.troops = this.troops.filter((u) => u.ownerCountryId !== defeatedId);

    const natoBlock =
      this.alliances.alliances.get('NATO') ??
      Array.from(this.alliances.alliances.values()).find((b) => /\bnato\b/i.test(b.name));
    if (natoBlock) {
      this.alliances.joinAlliance(mandateId, natoBlock.id);
    }
    if (masterId !== mandateId) {
      this.diplomacy.registerPuppet(mandateId, masterId);
    }

    for (let i = 0; i < 3; i++) {
      const p = this.findSafeLandSpotInCountry(mandateId, i * 11 + 3);
      if (p) this.spawnTroopUnit(mandateId, DivisionType.Infantry, p);
    }

    this.diplomacy.addWorldTension('NATO', `Established ${mandateName} Mandate`, -6, Math.floor(this.totalDays));
    this.onAudioEvent?.('peace_signed');
    this.pushBanner({
      title: `NATO MANDATE ESTABLISHED: ${mandateName}`,
      subtitle: `${defeated.name} capitulated — all NATO occupation sectors consolidated into ${mandateName}.`,
      tone: 'peace',
      badgeType: 'nato',
    });
    return mandateId;
  }

  private getOrCreateUnPeacekeepers(anchor: Vec3): number {
    if (this.unPeacekeeperCountryId !== null && this.grid.getCountry(this.unPeacekeeperCountryId)) {
      return this.unPeacekeeperCountryId;
    }
    const unId = this.nextDynamicCountryId++;
    const unRec: CountryRecord = {
      id: unId,
      name: 'UN Peacekeepers',
      colorRgb: [34, 158, 217],
      capitalWorld: { ...anchor },
      pixelCount: 0,
      initialPixelCount: 0,
      isCoastal: false,
      population: 120_000,
      gdpBillions: 40,
      treasury: 600_000_000,
      civilianFactories: 2,
      developmentScore: 0.85,
      isUnForce: true,
      puppetMasterId: null,
    };
    this.ensureDynamicCountryInfra(unRec, CwIdeology.Democratic);
    this.unPeacekeeperCountryId = unId;
    return unId;
  }

  public executeUnPeacekeepingIntervention(
    focusCountryA?: number,
    focusCountryB?: number,
    enforceCeasefire = false
  ): boolean {
    let pairA = focusCountryA ?? -1;
    let pairB = focusCountryB ?? -1;

    if (pairA < 0 || pairB < 0 || !this.diplomacy.isAtWar(pairA, pairB)) {
      // Find a real war pair to mediate (skipping occupation zones)
      let found: [number, number] | null = null;
      for (const k of this.diplomacy.activeWars) {
        const [a, b] = k.split(':').map(Number);
        const recA = this.grid.getCountry(a);
        const recB = this.grid.getCountry(b);
        if (!recA || !recB || recA.isOccupationZone || recB.isOccupationZone) continue;
        if (focusCountryA !== undefined && a !== focusCountryA && b !== focusCountryA) continue;
        found = [a, b];
        break;
      }
      if (!found) {
        for (const k of this.diplomacy.activeWars) {
          const [a, b] = k.split(':').map(Number);
          const recA = this.grid.getCountry(a);
          const recB = this.grid.getCountry(b);
          if (!recA || !recB || recA.isOccupationZone || recB.isOccupationZone) continue;
          found = [a, b];
          break;
        }
      }
      if (found) {
        pairA = found[0];
        pairB = found[1];
      }
    }

    const recA = pairA >= 0 ? this.grid.getCountry(pairA) : this.getPlayerCountry();
    const recB = pairB >= 0 ? this.grid.getCountry(pairB) : undefined;
    const anchor = recB?.capitalWorld ?? recA?.capitalWorld ?? { x: 0, y: 0, z: 0 };
    const unId = this.getOrCreateUnPeacekeepers(anchor);

    // Deploy Blue Helmet UN Buffer Zone / Peacekeeper divisions along contested border
    if (recA && recB) {
      const borderPts = this.grid.getBorderPointsBetween(recA.id, recB.id, 4);
      const deploySpots =
        borderPts.length > 0
          ? borderPts.slice(0, 3)
          : [this.findSafeLandSpotInCountry(recB.id, Math.floor(this.totalDays)) ?? recB.capitalWorld];
      for (const pt of deploySpots) {
        this.grid.paintInvasionTerritory(
          pt,
          unId,
          2,
          (vic) => vic === recA.id || vic === recB.id
        );
        this.spawnTroopUnit(unId, DivisionType.Motorized, pt);
      }

      if (enforceCeasefire) {
        this.diplomacy.makeLastingPeace(recA.id, recB.id);
        this.diplomacy.signNonAggressionPact(recA.id, recB.id);
        this.onAudioEvent?.('peace_signed');
        this.pushBanner({
          title: `UN CEASEFIRE MANDATE: ${recA.name} & ${recB.name}`,
          subtitle: 'UN Security Council enforced an immediate ceasefire and stationed Blue Helmet observers.',
          tone: 'peace',
          badgeType: 'un',
        });
      } else {
        this.onAudioEvent?.('un_intervention');
        this.pushBanner({
          title: `UN PEACEKEEPERS DEPLOYED`,
          subtitle: `Blue Helmet units established a UN Buffer Mandate along the ${recA.name}–${recB.name} flashpoint.`,
          tone: 'info',
          badgeType: 'un',
        });
      }
      return true;
    }

    const spot = this.findSafeLandSpotInCountry(this.playerCountryId, 5) ?? anchor;
    this.spawnTroopUnit(unId, DivisionType.Infantry, spot);
    this.onAudioEvent?.('un_intervention');
    this.pushBanner({
      title: 'UN PEACEKEEPING OBSERVER FORCE DEPLOYED',
      subtitle: 'United Nations observers stationed to stabilize global security.',
      tone: 'info',
      badgeType: 'un',
    });
    return true;
  }

  private evaluateAutonomousUnIntervention(): void {
    if (this.grid.mapPreset === 'leonida') return;
    if (this.totalDays - this.lastAiUnInterventionDay < 32) return;
    if (this.diplomacy.activeWars.size === 0) return;
    if (this.diplomacy.worldTension < 60 && !this.recentNuclearDetonation) return;

    // Intervene in a protracted AI-vs-AI war so UN visibly shapes global affairs
    for (const k of this.diplomacy.activeWars) {
      const [a, b] = k.split(':').map(Number);
      if (
        a === this.playerCountryId ||
        b === this.playerCountryId ||
        this.humanControlledCountryIds.has(a) ||
        this.humanControlledCountryIds.has(b)
      ) {
        continue;
      }
      const recA = this.grid.getCountry(a);
      const recB = this.grid.getCountry(b);
      if (!recA || !recB || recA.isOccupationZone || recB.isOccupationZone || recA.isUnForce || recB.isUnForce) {
        continue;
      }
      this.lastAiUnInterventionDay = this.totalDays;
      this.recentNuclearDetonation = false;
      const shouldCeasefire = this.diplomacy.worldTension >= 74 && !this.hasNatoWarAgainst(a) && !this.hasNatoWarAgainst(b);
      this.diplomacy.addWorldTension('United Nations', 'UN Security Council Intervention', shouldCeasefire ? -10 : -5, Math.floor(this.totalDays));
      this.executeUnPeacekeepingIntervention(a, b, shouldCeasefire);
      break;
    }
  }

  public consolidateUnMandate(defeatedId: number): number | null {
    const defeated = this.grid.getCountry(defeatedId);
    if (!defeated) return null;
    const mandateId = this.nextDynamicCountryId++;
    const cleanName = defeated.name.replace(/^(UN Mandate of|NATO[-\s]+)\s*/i, '');
    const mandateName = `UN Mandate of ${cleanName}`;
    const mandateRec: CountryRecord = {
      id: mandateId,
      name: mandateName,
      colorRgb: [34, 158, 217],
      capitalWorld: { ...defeated.capitalWorld },
      pixelCount: 0,
      initialPixelCount: 0,
      isCoastal: defeated.isCoastal,
      population: Math.max(500_000, Math.round(defeated.population * 0.75)),
      gdpBillions: Math.max(20, Math.round(defeated.gdpBillions * 0.65)),
      treasury: 500_000_000,
      civilianFactories: Math.max(2, defeated.civilianFactories),
      developmentScore: defeated.developmentScore,
      isUnForce: true,
      occupationTargetId: defeatedId,
      puppetMasterId: null,
    };
    this.ensureDynamicCountryInfra(mandateRec, CwIdeology.Democratic);
    this.grid.fullyAnnexCountry(defeatedId, mandateId);
    mandateRec.initialPixelCount = Math.max(1, mandateRec.pixelCount);
    this.diplomacy.clearAllWarsFor(defeatedId);
    this.troops = this.troops.filter((u) => u.ownerCountryId !== defeatedId);
    for (let i = 0; i < 3; i++) {
      const p = this.findSafeLandSpotInCountry(mandateId, i * 9 + 3);
      if (p) this.spawnTroopUnit(mandateId, DivisionType.Motorized, p);
    }
    this.onAudioEvent?.('peace_signed');
    this.pushBanner({
      title: `UN TRUSTEESHIP: ${mandateName.toUpperCase()}`,
      subtitle: `UN Peacekeepers assumed temporary administration over former ${defeated.name}.`,
      tone: 'peace',
      badgeType: 'un',
    });
    return mandateId;
  }

  public spawnRoguePmcMutiny(hostCountryId: number, _sponsoredById?: number): number | null {
    const host = this.grid.getCountry(hostCountryId);
    if (!host || host.pixelCount < 10 || host.isRoguePmc || host.isOccupationZone || host.isUnForce) {
      return null;
    }
    const alreadyMutinying = this.grid
      .getAllCountries()
      .some((c) => c.isRoguePmc && c.pmcHostCountryId === hostCountryId && c.pixelCount > 0);
    if (alreadyMutinying) return null;

    const pmcId = this.nextDynamicCountryId++;
    let pmcName = `${host.name} Free Militia`;
    let colorRgb: [number, number, number] = [46, 138, 62];
    let badgeType: WorldEventBanner['badgeType'] = 'pmc_militia';
    if (hostCountryId === 35) {
      pmcName = 'Wagner PMC (Mutiny)';
      colorRgb = [34, 34, 38];
      badgeType = 'pmc_ru';
    } else if (hostCountryId === 77) {
      pmcName = 'Blackpaw PMC (Mutiny)';
      colorRgb = [68, 22, 30];
      badgeType = 'pmc_us';
    }

    const hostPixels = this.grid.getCountryPixels(hostCountryId);
    if (hostPixels.length < 8) return null;
    const w = this.grid.gridW;
    let seedIdx = hostPixels[Math.floor(hostPixels.length * 0.25)];
    let bestDist = -1;
    const stride = Math.max(1, Math.floor(hostPixels.length / 40));
    for (let i = 0; i < hostPixels.length; i += stride) {
      const idx = hostPixels[i];
      const wp = this.grid.pixelToWorld(idx % w, Math.floor(idx / w));
      const d = (wp.x - host.capitalWorld.x) ** 2 + (wp.z - host.capitalWorld.z) ** 2;
      if (d > bestDist) {
        bestDist = d;
        seedIdx = idx;
      }
    }
    const seedWorld = this.grid.pixelToWorld(seedIdx % w, Math.floor(seedIdx / w));

    const pmcRec: CountryRecord = {
      id: pmcId,
      name: pmcName,
      colorRgb,
      capitalWorld: { ...seedWorld },
      pixelCount: 0,
      initialPixelCount: 0,
      isCoastal: host.isCoastal,
      population: Math.max(250_000, Math.round(host.population * 0.12)),
      gdpBillions: Math.max(15, Math.round(host.gdpBillions * 0.15)),
      treasury: 480_000_000,
      civilianFactories: 2,
      developmentScore: host.developmentScore,
      isRoguePmc: true,
      pmcHostCountryId: hostCountryId,
      parentCountryId: hostCountryId,
      puppetMasterId: null,
    };
    this.ensureDynamicCountryInfra(pmcRec, CwIdeology.Fascist);

    // Transfer a mutiny enclave radius around seedWorld without taking more than 35% of host
    const mutinyPx: number[] = [];
    const maxTake = Math.max(4, Math.floor(hostPixels.length * 0.3));
    const sortedHost = [...hostPixels].sort((a, b) => {
      const wa = this.grid.pixelToWorld(a % w, Math.floor(a / w));
      const wb = this.grid.pixelToWorld(b % w, Math.floor(b / w));
      const da = (wa.x - seedWorld.x) ** 2 + (wa.z - seedWorld.z) ** 2;
      const db = (wb.x - seedWorld.x) ** 2 + (wb.z - seedWorld.z) ** 2;
      return da - db;
    });
    for (let i = 0; i < Math.min(maxTake, Math.max(6, Math.min(24, sortedHost.length - 4))); i++) {
      mutinyPx.push(sortedHost[i]);
    }
    this.grid.transferPixelIndices(mutinyPx, pmcId);
    pmcRec.initialPixelCount = Math.max(1, pmcRec.pixelCount);

    this.diplomacy.declareWar(pmcId, hostCountryId);
    for (let i = 0; i < 4; i++) {
      const pos = this.findSafeLandSpotInCountry(pmcId, i * 5 + 1) ?? seedWorld;
      const u = this.spawnTroopUnit(pmcId, i < 2 ? DivisionType.Tank : DivisionType.Infantry, pos);
      this.routeUnitTo(u, host.capitalWorld);
    }

    this.pushBanner({
      title: `ROGUE MUTINY: ${pmcName.toUpperCase()}`,
      subtitle: `${pmcName} turned against ${host.name} and launched an armored "March for Justice" toward the capital!`,
      tone: 'war',
      badgeType,
    });
    return pmcId;
  }

  // ============================================================================
  // Peace Conference (ConferenceManager.cs)
  // ============================================================================
  public openPeaceConference(defeatedId: number, victorId: number): void {
    const def = this.grid.getCountry(defeatedId);
    if (!def) return;
    this.pushPauseReason('conference');
    this.activeConference = {
      defeatedCountryId: defeatedId,
      defeatedCountryName: def.name,
      victorCountryId: victorId,
      mode: 'Menu',
      selectedPixelIndices: [],
    };
  }

  public resolveConferenceNatoMandate(): void {
    if (!this.activeConference) return;
    const { defeatedCountryId, victorCountryId } = this.activeConference;
    this.consolidateNatoMandate(defeatedCountryId, victorCountryId);
    this.activeConference = null;
    this.popPauseReason('conference');
  }

  public resolveConferenceAnnexAll(): void {
    if (!this.activeConference) return;
    const { defeatedCountryId, victorCountryId, defeatedCountryName } = this.activeConference;
    const occId = this.natoOccZoneByTarget.get(defeatedCountryId);
    if (occId !== undefined) {
      this.grid.fullyAnnexCountry(occId, victorCountryId);
      this.diplomacy.clearAllWarsFor(occId);
      this.natoOccZoneByTarget.delete(defeatedCountryId);
    }
    this.grid.fullyAnnexCountry(defeatedCountryId, victorCountryId);
    this.cleanupDefeatedCountry(defeatedCountryId, victorCountryId, false);
    this.activeConference = null;
    this.popPauseReason('conference');
    this.onAudioEvent?.('peace_signed');
    this.pushBanner({
      title: `Treaty Signed: ${defeatedCountryName} Annexed`,
      subtitle: 'All remaining territories have been integrated.',
      tone: 'peace',
    });
  }

  public resolveConferencePuppet(): void {
    if (!this.activeConference) return;
    const { defeatedCountryId, victorCountryId, defeatedCountryName } = this.activeConference;
    const occId = this.natoOccZoneByTarget.get(defeatedCountryId);
    if (occId !== undefined) {
      this.grid.fullyAnnexCountry(occId, defeatedCountryId);
      this.diplomacy.clearAllWarsFor(occId);
      this.natoOccZoneByTarget.delete(defeatedCountryId);
    }
    const snap = this.grid.getPreWarSnapshot(defeatedCountryId);
    if (snap) {
      for (let i = 0; i < snap.length; i++) {
        if (snap[i] === defeatedCountryId && this.grid.landMask[i] === 1) {
          this.grid.owners[i] = defeatedCountryId;
        }
      }
      this.grid.rebuildCaches();
    }
    this.cleanupDefeatedCountry(defeatedCountryId, victorCountryId, true);
    this.activeConference = null;
    this.popPauseReason('conference');
    this.onAudioEvent?.('peace_signed');
    this.pushBanner({
      title: `Client State Established: ${defeatedCountryName}`,
      subtitle: 'Installed compliant regime paying 20% daily tax tribute.',
      tone: 'peace',
    });
  }

  public paintConferenceBrush(worldPos: Vec3, radiusPx = 4): void {
    if (!this.activeConference || this.activeConference.mode !== 'DrawZone') return;
    const { px, py } = this.grid.worldToPixel(worldPos);
    const { defeatedCountryId } = this.activeConference;
    const existing = new Set(this.activeConference.selectedPixelIndices);
    const r2 = radiusPx * radiusPx;
    for (let dy = -radiusPx; dy <= radiusPx; dy++) {
      const y = py + dy;
      if (y < 0 || y >= this.grid.gridH) continue;
      for (let dx = -radiusPx; dx <= radiusPx; dx++) {
        if (dx * dx + dy * dy > r2) continue;
        const x = px + dx;
        if (x < 0 || x >= this.grid.gridW) continue;
        const idx = y * this.grid.gridW + x;
        if (this.grid.owners[idx] === defeatedCountryId) {
          existing.add(idx);
        }
      }
    }
    this.activeConference.selectedPixelIndices = Array.from(existing);
  }

  public confirmConferenceDrawZone(): void {
    if (!this.activeConference) return;
    const { defeatedCountryId, victorCountryId, selectedPixelIndices, defeatedCountryName } = this.activeConference;
    if (selectedPixelIndices.length > 0) {
      this.grid.transferPixelIndices(selectedPixelIndices, victorCountryId);
    }
    const remaining = this.grid.getCountryPixels(defeatedCountryId).length;
    this.cleanupDefeatedCountry(defeatedCountryId, victorCountryId, remaining > 0);
    this.activeConference = null;
    this.popPauseReason('conference');
    this.onAudioEvent?.('peace_signed');
    this.pushBanner({
      title: `Partition Treaty: ${defeatedCountryName}`,
      subtitle: `Claimed ${selectedPixelIndices.length} border districts; remainder pacified.`,
      tone: 'peace',
    });
  }

  private cleanupDefeatedCountry(defeatedId: number, victorId: number, asPuppet: boolean): void {
    this.diplomacy.clearAllWarsFor(defeatedId);
    this.troops = this.troops.filter((u) => u.ownerCountryId !== defeatedId);
    if (asPuppet) {
      this.diplomacy.registerPuppet(defeatedId, victorId);
      const rec = this.grid.getCountry(defeatedId);
      if (rec) rec.puppetMasterId = victorId;
    } else {
      this.buildings = this.buildings.filter((b) => b.ownerCountryId !== defeatedId);
    }
    const defRec = this.grid.getCountry(defeatedId);
    if (defRec?.isCivilWarFaction && defRec.parentCountryId !== undefined) {
      const parentPol = this.politics.getState(defRec.parentCountryId);
      parentPol.inCivilWar = false;
      this.grid.reunifyTerritory([defeatedId], victorId);
    }
  }

  // ============================================================================
  // Tactical AI Manager, Spatial Fog-of-War & Capitulation Checks
  // ============================================================================
  private tickAI(): void {
    const troopsByCountry = this.tickAiTroopsByCountry;
    for (const arr of troopsByCountry.values()) {
      arr.length = 0;
    }
    for (let i = 0; i < this.troops.length; i++) {
      const u = this.troops[i];
      let arr = troopsByCountry.get(u.ownerCountryId);
      if (!arr) {
        arr = [];
        troopsByCountry.set(u.ownerCountryId, arr);
      }
      arr.push(u);
    }

    const allCountries = this.grid.getAllCountries();
    const total = allCountries.length;
    if (total === 0) return;

    // Adaptive AI crowd scaling: time-slices massive wars cleanly on Galaxy A06 / Potato PCs
    const crowd = this.troops.length;
    const isTurbo = this.simScalingMode === 'turbo';
    const isHeavyCrowd = this.simScalingMode === 'auto' && crowd >= 350;
    const isExtremeCrowd = this.simScalingMode === 'auto' && crowd >= 750;

    let pathsComputed = 0;
    const maxPathsPerTick = isTurbo || isExtremeCrowd ? 3 : isHeavyCrowd ? 4 : 6;
    const maxPeaceVisits = isTurbo || isExtremeCrowd ? 8 : isHeavyCrowd ? 12 : 20;
    let peaceVisited = 0;

    // 1. Active War AI nations first (staggered when massive global wars or turbo mode active)
    let combinePaths = 0;
    const combinePathCap = isTurbo || isExtremeCrowd ? 14 : isHeavyCrowd ? 20 : 28;
    const warVisitBudget = isTurbo ? 12 : isExtremeCrowd ? 16 : total;
    let warVisited = 0;
    const startWarIdx = warVisitBudget < total ? this.aiWarRoundRobinCursor % total : 0;

    for (let stepWar = 0; stepWar < total && warVisited < warVisitBudget; stepWar++) {
      const ci = (startWarIdx + stepWar) % total;
      if (warVisitBudget < total) {
        this.aiWarRoundRobinCursor = (ci + 1) % total;
      }
      const c = allCountries[ci];
      if (c.id === this.playerCountryId || this.humanControlledCountryIds.has(c.id) || c.pixelCount <= 0) continue;
      const enemies = this.diplomacy.getWarEnemies(c.id);
      if (enemies.length === 0) continue;
      warVisited++;
      const aiUnits = troopsByCountry.get(c.id);
      if (!aiUnits || aiUnits.length === 0) continue;

      const isCombineAi = Boolean(c.isCombineFaction);
      const activeEnemies = enemies
        .map((eid) => this.grid.getCountry(eid))
        .filter((r): r is CountryRecord => Boolean(r && r.pixelCount > 0));
      if (activeEnemies.length === 0) continue;

      const defaultEnemy = activeEnemies[0];
      let cachedBorderPts: Vec3[] | null = null;
      const combineNeighbors = isCombineAi
        ? this.grid
            .getLandNeighbors(c.id)
            .map((nid) => this.grid.getCountry(nid))
            .filter((r): r is CountryRecord => Boolean(r && r.pixelCount > 0 && this.isHostileTo(c.id, r.id)))
        : [];
      for (let i = 0; i < aiUnits.length; i++) {
        if (isCombineAi) {
          if (combinePaths >= combinePathCap) break;
        } else if (pathsComputed >= maxPathsPerTick) {
          break;
        }
        const u = aiUnits[i];
        if ((u.state === TroopState.Idle || u.state === TroopState.Garrison) && u.waypoints.length === 0) {
          if (this.simElapsedSec < (this.aiRouteCooldownUntilSec.get(u.id) ?? 0)) continue;
          if (!isCombineAi && i % 3 === 0) {
            if (!cachedBorderPts) {
              cachedBorderPts = this.grid.getBorderPointsBetween(c.id, defaultEnemy.id, 8);
            }
            const defPt =
              cachedBorderPts.length > 0
                ? cachedBorderPts[i % cachedBorderPts.length]
                : this.findSafeLandSpotInCountry(c.id, Math.floor(this.totalDays) + i);
            const dxD = defPt ? u.position.x - defPt.x : 0;
            const dzD = defPt ? u.position.z - defPt.z : 0;
            if (defPt && dxD * dxD + dzD * dzD > 2.2 * 2.2) {
              u.isGuardingBorder = true;
              const ok = this.routeUnitTo(u, defPt);
              pathsComputed++;
              this.aiRouteCooldownUntilSec.set(u.id, this.simElapsedSec + (ok ? 3.5 : 8.0));
            } else {
              this.aiRouteCooldownUntilSec.set(u.id, this.simElapsedSec + 5.0);
            }
          } else {
            // Multi-front nearest-frontier selection for Combine so every Citadel crushes its local continent
            let targetRec = defaultEnemy;
            const searchPool = combineNeighbors.length > 0 ? combineNeighbors : activeEnemies;
            if (isCombineAi && searchPool.length > 0) {
              let bestD2 = Infinity;
              for (const cand of searchPool) {
                const dx = cand.capitalWorld.x - u.position.x;
                const dz = cand.capitalWorld.z - u.position.z;
                const d2 = dx * dx + dz * dz;
                if (d2 < bestD2) {
                  bestD2 = d2;
                  targetRec = cand;
                }
              }
            }
            u.isGuardingBorder = false;
            u.isAutoInvading = true;
            let invPt: Vec3 | null = null;
            if (isCombineAi) {
              const frontier = this.grid.getBorderPointsBetween(c.id, targetRec.id, 6);
              if (frontier.length > 0) {
                invPt = frontier[(i + Math.floor(this.totalDays)) % frontier.length];
              }
            }
            if (!invPt) {
              invPt = this.findSafeLandSpotInCountry(targetRec.id, Math.floor(this.totalDays) + i * 3);
            }
            if (invPt) {
              const ok = this.routeUnitTo(u, invPt);
              if (isCombineAi) combinePaths++;
              else pathsComputed++;
              this.aiRouteCooldownUntilSec.set(
                u.id,
                this.simElapsedSec + (isCombineAi ? (ok ? 0.75 : 1.8) : ok ? 3.5 : 8.5)
              );
            }
          }
        }
      }

      const prof = this.profiles.get(c.id);
      const capBonus = this.difficulty === 'marshal' ? 6 : this.difficulty === 'recruit' ? -2 : 0;
      const scaledMaxDivs = prof ? Math.max(4, Math.round((prof.maxDivisions + capBonus) * this.aiEconomyScale)) : 6;
      if (prof && aiUnits.length < scaledMaxDivs && c.treasury > 500_000_000) {
        const pool = this.equipment.getPool(c.id);
        if (pool.manpower >= 9000) {
          pool.manpower -= 9000;
          c.treasury -= 180_000_000;
          const sp = this.findSafeLandSpotInCountry(c.id, Math.floor(this.totalDays));
          if (sp) this.spawnTroopUnit(c.id, DivisionType.Infantry, sp);
        }
      }
    }

    // 2. Staggered peacetime AI slice (spread evenly across frames instead of 30 nations spiking at once)
    for (let stepIdx = 0; stepIdx < total && peaceVisited < maxPeaceVisits; stepIdx++) {
      const idx = (this.aiRoundRobinCursor + stepIdx) % total;
      const c = allCountries[idx];
      this.aiRoundRobinCursor = (idx + 1) % total;

      if (c.id === this.playerCountryId || this.humanControlledCountryIds.has(c.id) || c.pixelCount <= 0) continue;

      if (this.grid.blankWorld && (this.territoryExpansionCharge.get(c.id) ?? 0) >= 25) {
        this.expandTerritory(c.id, false);
      }

      if (this.diplomacy.getWarEnemies(c.id).length > 0) continue;
      const aiUnits = troopsByCountry.get(c.id);
      if (!aiUnits || aiUnits.length === 0) continue;

      peaceVisited++;
      const neighbors = this.grid.getLandNeighbors(c.id);
      if (neighbors.length > 0 && pathsComputed < maxPathsPerTick) {
        const borderReady: string[] = [];
        for (let i = 0; i < aiUnits.length; i++) {
          const u = aiUnits[i];
          if (
            !u.isGuardingBorder &&
            u.state === TroopState.Idle &&
            this.simElapsedSec >= (this.aiRouteCooldownUntilSec.get(u.id) ?? 0)
          ) {
            borderReady.push(u.id);
          }
        }
        if (borderReady.length >= 2) {
          const takeCount = Math.min(Math.ceil(borderReady.length * 0.5), maxPathsPerTick - pathsComputed);
          if (takeCount > 0) {
            const takeIds = borderReady.slice(0, takeCount);
            this.sendTroopsToBorder(takeIds, -2, c.id, false);
            pathsComputed += takeCount;
            for (const tid of takeIds) {
              this.aiRouteCooldownUntilSec.set(tid, this.simElapsedSec + 12.0);
            }
          }
        }
      }

      const warMod = this.aiAggression === 'chaotic' ? 19 : this.aiAggression === 'aggressive' ? 29 : 47;
      const canAiDeclareWar =
        this.aiAggression !== 'passive' &&
        (this.aiAggression === 'aggressive' ||
          this.aiAggression === 'chaotic' ||
          this.grid.blankWorld ||
          (this.aiAggression === 'balanced' && this.diplomacy.worldTension >= 55));
      if (
        canAiDeclareWar &&
        this.totalDays > (this.grid.blankWorld ? 18 : 25) &&
        neighbors.length > 0 &&
        aiUnits.length >= (this.grid.blankWorld ? 2 : 7) &&
        Math.floor(this.totalDays) % warMod === c.id % warMod
      ) {
        const candidate = neighbors.find(
          (n) =>
            n !== this.playerCountryId &&
            !this.alliances.areAllied(c.id, n) &&
            (this.aiAggression === 'chaotic' || !this.diplomacy.hasNap(c.id, n))
        );
        if (candidate !== undefined) {
          const cTroops = troopsByCountry.get(candidate)?.length ?? 0;
          const forceRatio = this.aiAggression === 'chaotic' ? 1.1 : this.aiAggression === 'aggressive' ? 1.35 : 1.75;
          if (aiUnits.length >= cTroops * forceRatio) {
            this.declareWar(candidate, c.id, false);
          }
        }
      }
    }
  }

  public updateFogOfWarVisibility(): void {
    if (!this.fogOfWarEnabled) {
      for (let i = 0; i < this.troops.length; i++) {
        this.troops[i].revealedToPlayer = true;
        this.troops[i].detailedIntelToPlayer = true;
      }
      return;
    }

    const playerId = this.playerCountryId;
    const isDeep = this.fogIntensity === 'deep';
    const unitVisionR = isDeep ? 7.5 : 10.5;
    const unitVisionSq = unitVisionR * unitVisionR;
    const unitSharpReconSq = 5.0 * 5.0;
    const cityVisionR = isDeep ? 5.5 : 7.0;
    const cityVisionSq = cityVisionR * cityVisionR;
    const radarVisionR = 16.0;
    const radarVisionSq = radarVisionR * radarVisionR;
    const satIntelBonus = this.spaceProgram.getCountryBonuses(playerId).intelRangeBonus;
    const hasGlobalSatRecon = satIntelBonus >= 42;

    const isFriendly = (cid: number) =>
      cid === playerId ||
      this.alliances.areAllied(playerId, cid) ||
      this.diplomacy.getMaster(cid) === playerId;

    // Spatial hash of player & allied units
    const observerCells = new Map<number, TroopUnitState[]>();
    for (let i = 0; i < this.troops.length; i++) {
      const u = this.troops[i];
      if (isFriendly(u.ownerCountryId)) {
        const cx = Math.floor(u.position.x / SPATIAL_CELL_SIZE);
        const cz = Math.floor(u.position.z / SPATIAL_CELL_SIZE);
        const k = spatialKey(cx, cz);
        let bucket = observerCells.get(k);
        if (!bucket) {
          bucket = [];
          observerCells.set(k, bucket);
        }
        bucket.push(u);
      }
    }

    // Collect owned/allied Radar installations & cities
    const radars: BuildingEntity[] = [];
    for (let i = 0; i < this.buildings.length; i++) {
      const b = this.buildings[i];
      if (b.kind === BuildKind.Radar && isFriendly(b.ownerCountryId)) {
        radars.push(b);
      }
    }
    const friendlyCities: CityRecord[] = [];
    for (let i = 0; i < this.cities.length; i++) {
      if (isFriendly(this.cities[i].countryId)) {
        friendlyCities.push(this.cities[i]);
      }
    }

    // Direct land neighbor territories allow coarse spotting at frontier range (count stays "?")
    const neighborCountrySet = new Set<number>(this.grid.getLandNeighbors(playerId));

    // Reveal hostile submarines inside Radar coverage
    if (radars.length > 0) {
      for (let i = 0; i < this.nuclearSubs.length; i++) {
        const s = this.nuclearSubs[i];
        if (isFriendly(s.ownerCountryId)) continue;
        for (let ri = 0; ri < radars.length; ri++) {
          const rb = radars[ri];
          const dx = s.position.x - rb.position.x;
          const dz = s.position.z - rb.position.z;
          if (dx * dx + dz * dz <= radarVisionSq) {
            s.detectedDays = Math.max(s.detectedDays, 1);
            break;
          }
        }
      }
    }

    const cellDelta = Math.ceil(unitVisionR / SPATIAL_CELL_SIZE);
    for (let i = 0; i < this.troops.length; i++) {
      const u = this.troops[i];
      if (isFriendly(u.ownerCountryId)) {
        u.revealedToPlayer = true;
        u.detailedIntelToPlayer = true;
        continue;
      }

      if (this.intel.isCountryRevealedTo(playerId, u.ownerCountryId) || hasGlobalSatRecon) {
        u.revealedToPlayer = true;
        u.detailedIntelToPlayer = true;
        continue;
      }

      // Check owned Radar arrays and active UAV Recon sectors (clears FOW + grants exact unit numbers)
      let inRadarOrRecon = false;
      for (let ri = 0; ri < radars.length; ri++) {
        const rb = radars[ri];
        const dx = rb.position.x - u.position.x;
        const dz = rb.position.z - u.position.z;
        if (dx * dx + dz * dz <= radarVisionSq) {
          inRadarOrRecon = true;
          break;
        }
      }
      if (!inRadarOrRecon && this.reconSectors.length > 0) {
        for (let si = 0; si < this.reconSectors.length; si++) {
          const rs = this.reconSectors[si];
          if (rs.expiresDay <= this.totalDays || !isFriendly(rs.ownerCountryId)) continue;
          const dx = rs.position.x - u.position.x;
          const dz = rs.position.z - u.position.z;
          if (dx * dx + dz * dz <= rs.radius * rs.radius) {
            inRadarOrRecon = true;
            break;
          }
        }
      }
      if (inRadarOrRecon) {
        u.revealedToPlayer = true;
        u.detailedIntelToPlayer = true;
        continue;
      }

      // Check nearby friendly units
      const cx = Math.floor(u.position.x / SPATIAL_CELL_SIZE);
      const cz = Math.floor(u.position.z / SPATIAL_CELL_SIZE);
      let nearUnit = false;
      let sharpUnit = false;
      for (let dz = -cellDelta; dz <= cellDelta; dz++) {
        for (let dx = -cellDelta; dx <= cellDelta; dx++) {
          const bucket = observerCells.get(spatialKey(cx + dx, cz + dz));
          if (!bucket) continue;
          for (let j = 0; j < bucket.length; j++) {
            const pu = bucket[j];
            const ddx = pu.position.x - u.position.x;
            const ddz = pu.position.z - u.position.z;
            const d2 = ddx * ddx + ddz * ddz;
            if (d2 <= unitSharpReconSq) {
              nearUnit = true;
              sharpUnit = true;
              break;
            }
            if (d2 <= unitVisionSq) {
              nearUnit = true;
            }
          }
          if (sharpUnit) break;
        }
        if (sharpUnit) break;
      }

      if (nearUnit) {
        u.revealedToPlayer = true;
        u.detailedIntelToPlayer = sharpUnit;
        continue;
      }

      // Check friendly city horizon OR adjacent border neighbor (spotted with "?")
      let nearCity = false;
      for (let ci = 0; ci < friendlyCities.length; ci++) {
        const fc = friendlyCities[ci];
        const ddx = fc.position.x - u.position.x;
        const ddz = fc.position.z - u.position.z;
        if (ddx * ddx + ddz * ddz <= cityVisionSq) {
          nearCity = true;
          break;
        }
      }
      if (nearCity || neighborCountrySet.has(u.ownerCountryId)) {
        u.revealedToPlayer = true;
        u.detailedIntelToPlayer = false;
        continue;
      }

      u.revealedToPlayer = false;
      u.detailedIntelToPlayer = false;
    }
  }

  public isWorldPointScoutedByPlayer(pos: Vec3): boolean {
    if (!this.fogOfWarEnabled || !this.hasPickedCountry) return true;
    const playerId = this.playerCountryId;
    const satIntelBonus = this.spaceProgram.getCountryBonuses(playerId).intelRangeBonus;
    if (satIntelBonus >= 42) return true;

    const cid = this.grid.getCountryIdAtWorldPoint(pos);
    if (cid < 0) {
      // Unclaimed land still needs nearby recon; ocean stays clear
      if (!this.grid.isLandAtWorldPoint(pos)) return true;
    } else if (
      cid === playerId ||
      this.alliances.areAllied(playerId, cid) ||
      this.diplomacy.getMaster(cid) === playerId ||
      this.intel.isCountryRevealedTo(playerId, cid)
    ) {
      return true;
    }

    const isFriendly = (ownerId: number) =>
      ownerId === playerId ||
      this.alliances.areAllied(playerId, ownerId) ||
      this.diplomacy.getMaster(ownerId) === playerId;

    const isDeep = this.fogIntensity === 'deep';
    const unitVisionSq = (isDeep ? 7.5 : 10.5) ** 2;
    const cityVisionSq = (isDeep ? 5.5 : 7.0) ** 2;
    const radarVisionSq = 16.0 * 16.0;

    for (let i = 0; i < this.reconSectors.length; i++) {
      const rs = this.reconSectors[i];
      if (rs.expiresDay <= this.totalDays || !isFriendly(rs.ownerCountryId)) continue;
      const dx = rs.position.x - pos.x;
      const dz = rs.position.z - pos.z;
      if (dx * dx + dz * dz <= rs.radius * rs.radius) return true;
    }
    for (let i = 0; i < this.buildings.length; i++) {
      const b = this.buildings[i];
      if (b.kind !== BuildKind.Radar || !isFriendly(b.ownerCountryId)) continue;
      const dx = b.position.x - pos.x;
      const dz = b.position.z - pos.z;
      if (dx * dx + dz * dz <= radarVisionSq) return true;
    }
    for (let i = 0; i < this.cities.length; i++) {
      const ct = this.cities[i];
      if (!isFriendly(ct.countryId)) continue;
      const dx = ct.position.x - pos.x;
      const dz = ct.position.z - pos.z;
      if (dx * dx + dz * dz <= cityVisionSq) return true;
    }
    for (let i = 0; i < this.troops.length; i++) {
      const u = this.troops[i];
      if (!isFriendly(u.ownerCountryId)) continue;
      const dx = u.position.x - pos.x;
      const dz = u.position.z - pos.z;
      if (dx * dx + dz * dz <= unitVisionSq) return true;
    }
    return false;
  }

  public getPermanentUsaBasePosition(): Vec3 {
    if (this.grid.mapPreset === 'leonida') {
      // Southern Leonida / Gator Keys forward USA joint outpost
      const candidates: Array<{ lat: number; lon: number }> = [
        { lat: 18.0, lon: -12.0 },
        { lat: 5.0, lon: -6.0 },
      ];
      for (const c of candidates) {
        const pt = latLonToWorldXZ(c.lat, c.lon);
        const v: Vec3 = { x: pt.x, y: 0, z: pt.z };
        if (this.grid.isLandAtWorldPoint(v)) return v;
      }
      const fallbackSpot = this.findSafeLandSpotInCountry(0, 17);
      return fallbackSpot ?? { x: 4, y: 0, z: 6 };
    }

    const usa = this.grid.getCountry(77);
    if (usa && usa.pixelCount > 0) {
      const usaBase = this.buildings.find(
        (b) => b.ownerCountryId === 77 && (b.kind === BuildKind.Airbase || b.kind === BuildKind.Bunker || b.kind === BuildKind.Silo)
      );
      if (usaBase) {
        return { x: usaBase.position.x + 0.9, y: 0, z: usaBase.position.z + 0.6 };
      }
      return { x: usa.capitalWorld.x, y: 0, z: usa.capitalWorld.z };
    }

    // Even in blank world / after annexation, maintain the permanent USA overseas expeditionary base
    const norfolk = latLonToWorldXZ(36.9, -76.3);
    const v: Vec3 = { x: norfolk.x, y: 0, z: norfolk.z };
    if (this.grid.isLandAtWorldPoint(v)) return v;
    const anyLand = this.grid.getAllCountries().find((c) => c.pixelCount > 0);
    return anyLand ? { x: anyLand.capitalWorld.x, y: 0, z: anyLand.capitalWorld.z } : { x: -70, y: 0, z: -18 };
  }

  private checkEndAndCapitulationStates(): void {
    if (this.activeConference || this.gameOverOutcome) return;

    const player = this.getPlayerCountry();
    if (this.hasPickedCountry && player && this.diplomacy.isCapitulated(player)) {
      if (this.spaceProgram.getState(player.id, this.scenario.year).moonBaseCompleted) {
        if (!this.lunarExileMode) {
          this.lunarExileMode = true;
          this.pushBanner({
            title: 'MOON BASE ALPHA: GOVERNMENT IN EXILE',
            subtitle: `${player.name} lost all Earth territory, but command survives on the Moon! Use Space Command to drop liberation pods.`,
            tone: 'info',
          });
        }
      } else {
        this.pushPauseReason('gameover');
        this.gameOverOutcome = {
          victory: false,
          title: `${player.name} Capitulated`,
          summary: 'Enemy forces occupied over 80% of sovereign national territory.',
        };
        return;
      }
    }

    const playerEnemies = this.diplomacy.getWarEnemies(this.playerCountryId);
    for (const enemyId of playerEnemies) {
      const enemy = this.grid.getCountry(enemyId);
      if (enemy && !enemy.isOccupationZone && !enemy.isUnForce && this.diplomacy.isCapitulated(enemy)) {
        this.openPeaceConference(enemyId, this.playerCountryId);
        return;
      }
    }

    // Check AI-vs-AI & NATO coalition wars so capitulated enemies consolidate cleanly
    for (const warKey of Array.from(this.diplomacy.activeWars)) {
      const [aId, bId] = warKey.split(':').map(Number);
      const recA = this.grid.getCountry(aId);
      const recB = this.grid.getCountry(bId);
      if (!recA || !recB) continue;

      const pairCheck: Array<[CountryRecord, CountryRecord]> = [
        [recA, recB],
        [recB, recA],
      ];
      for (const [defRec, attRec] of pairCheck) {
        if (defRec.isOccupationZone || defRec.isUnForce) continue;
        if (
          defRec.id === this.playerCountryId ||
          this.humanControlledCountryIds.has(defRec.id) ||
          attRec.id === this.playerCountryId ||
          this.humanControlledCountryIds.has(attRec.id)
        ) {
          continue;
        }
        const isCombineShockCap =
          Boolean(attRec.isCombineFaction) &&
          defRec.initialPixelCount > 0 &&
          defRec.pixelCount <= Math.floor(defRec.initialPixelCount * 0.62);
        if (this.diplomacy.isCapitulated(defRec) || isCombineShockCap) {
          if (attRec.isUnForce) {
            this.consolidateUnMandate(defRec.id);
          } else if (!attRec.isCombineFaction && (this.hasNatoWarAgainst(defRec.id) || this.isNatoMember(attRec.id))) {
            this.consolidateNatoMandate(defRec.id);
          } else {
            const capPos = { x: defRec.capitalWorld.x, y: 0, z: defRec.capitalWorld.z };
            this.grid.fullyAnnexCountry(defRec.id, attRec.id);
            this.cleanupDefeatedCountry(defRec.id, attRec.id, false);
            if (attRec.isCombineFaction) {
              this.combinePortalSpawnPoints.push(capPos);
              this.buildings.push({
                id: `bld_${this.nextEntityId++}`,
                kind: BuildKind.Turret,
                ownerCountryId: attRec.id,
                position: capPos,
                level: 2,
                defenseRadius: 4.2,
                turretCooldown: 0,
              });
            }
            this.onAudioEvent?.('peace_signed');
            this.pushBanner({
              title: attRec.isCombineFaction
                ? `Combine Assimilation: ${defRec.name}`
                : `Capitulation: ${defRec.name}`,
              subtitle: attRec.isCombineFaction
                ? `Overwatch Citadel forces crushed ${defRec.name} and absorbed its sector into the Universal Union!`
                : `${attRec.name} integrated all territories following military collapse.`,
              tone: 'peace',
            });
          }
          break;
        }
      }
    }
  }

  // ============================================================================
  // Multiplayer Authoritative Command Execution & Snapshot Sync
  // ============================================================================
  public applyRemoteCommand(actorCountryId: number, cmd: GameCommandPayload): void {
    switch (cmd.type) {
      case 'declareWar':
        this.declareWar(cmd.targetCountryId, actorCountryId, false);
        break;
      case 'offerPeace':
        this.offerPeace(cmd.targetCountryId, actorCountryId, false);
        break;
      case 'signNap':
        this.signNonAggressionPact(cmd.targetCountryId, actorCountryId, false);
        break;
      case 'createAlliance':
        this.createPlayerAlliance(cmd.name, actorCountryId, false);
        break;
      case 'inviteAlliance':
        this.inviteCountryToAlliance(cmd.targetCountryId, actorCountryId, false);
        break;
      case 'leaveAlliance':
        this.leaveCurrentAlliance(actorCountryId, false);
        break;
      case 'moveTroops':
        this.moveTroopsToWorld(cmd.troopIds, cmd.target, actorCountryId);
        break;
      case 'sendToBorder':
        this.sendTroopsToBorder(cmd.troopIds, cmd.targetCountryId, actorCountryId, false);
        break;
      case 'haltTroops':
        this.haltTroops(cmd.troopIds, actorCountryId, false);
        break;
      case 'createArmyGroup':
        this.createArmyGroupForTroops(actorCountryId, cmd.troopIds, cmd.name);
        break;
      case 'disbandArmyGroup':
        this.disbandArmyGroup(cmd.groupId, false);
        break;
      case 'setGroupTask':
        this.setArmyGroupTask(cmd.groupId, cmd.task, cmd.targetCountryId, false);
        break;
      case 'setGroupStance':
        this.setArmyGroupStance(cmd.groupId, cmd.stance, false);
        break;
      case 'executeFrontlinePush':
        this.executeFrontlinePush(cmd.groupId, false);
        break;
      case 'setFallbackLine':
        this.assignDefenseLine(cmd.center, cmd.groupId, actorCountryId, false);
        break;
      case 'setOffensiveLine':
        this.assignOffensiveLine(cmd.target, cmd.groupId, actorCountryId, false);
        break;
      case 'activateForceAttack':
        this.activateForceAttack(cmd.groupId, actorCountryId, false);
        break;
      case 'activateLastStand':
        this.activateLastStand(cmd.groupId, actorCountryId, false);
        break;
      case 'placeBuilding':
        this.placeBuilding(cmd.kind, cmd.pos, actorCountryId, false);
        break;
      case 'launchAirStrike':
        this.launchAirStrike(cmd.target, actorCountryId, false, cmd.airUnitClass, cmd.airMission);
        break;
      case 'launchNuclear':
        this.launchNuclearStrike(cmd.target, actorCountryId, false, cmd.platform);
        break;
      case 'launchSubSLBM':
        this.launchSubmarineSLBM(cmd.subId, cmd.target, actorCountryId, false);
        break;
      case 'moveNuclearSub':
        this.moveNuclearSubmarine(cmd.subId, cmd.target, actorCountryId, false);
        break;
      case 'launchBomberNuke':
        this.launchBomberNuclearStrike(cmd.wingId, cmd.target, actorCountryId, false);
        break;
      case 'commissionNuclearSub':
        this.commissionNuclearSubmarine(actorCountryId, false);
        break;
      case 'setDefcon':
        this.setDefconLevel(cmd.level, false);
        break;
      case 'buildRailway':
        this.buildRailway(cmd.cityAId, cmd.cityBId, actorCountryId, false);
        break;
      case 'launchSpaceMission':
        this.launchSpaceMission(cmd.mission, actorCountryId, false);
        break;
      case 'recruitDivision':
        this.recruitDivision(cmd.templateId, actorCountryId, false);
        break;
      case 'deployTrainingEarly':
        this.deployTrainingEarly(cmd.itemId, actorCountryId, false);
        break;
      case 'runIntelOp':
        this.runIntelOp(cmd.targetCountryId, cmd.opType, actorCountryId, false);
        break;
      case 'enactDecision':
        this.enactDecision(cmd.decisionId, actorCountryId, false);
        break;
      case 'spawnFleet':
        this.spawnPlayerFleet(actorCountryId, false);
        break;
      case 'queueNavalShip':
        this.queueNavalShip(cmd.shipClass, cmd.targetFleetId ?? null, actorCountryId, false);
        break;
      case 'cancelNavalOrder':
        this.cancelNavalOrder(cmd.orderId, actorCountryId, false);
        break;
      case 'setFleetMission':
        this.setFleetMission(cmd.fleetId, cmd.mission, actorCountryId, false);
        break;
      case 'moveFleet':
        this.moveFleet(cmd.fleetId, cmd.target, actorCountryId, false);
        break;
      case 'setSpeed':
        this.setSpeed(cmd.speed, false);
        break;
      case 'togglePause':
        if (cmd.paused === true) this.pushPauseReason('manual');
        else if (cmd.paused === false) this.popPauseReason('manual');
        else this.toggleManualPause(false);
        break;
      case 'improveRelations':
        this.improveRelations(cmd.targetCountryId, actorCountryId, false);
        break;
      case 'toggleGuarantee':
        this.toggleGuarantee(cmd.targetCountryId, actorCountryId, false);
        break;
      case 'toggleEmbargo':
        this.toggleEmbargo(cmd.targetCountryId, actorCountryId, false);
        break;
      case 'sendLendLease':
        this.sendLendLease(cmd.targetCountryId, actorCountryId, false);
        break;
      case 'demandSubjugation':
        this.demandSubjugation(cmd.targetCountryId, actorCountryId, false);
        break;
      case 'spreadInfluence':
        this.spreadInfluence(cmd.targetCountryId, actorCountryId, false);
        break;
      case 'investEconomicAid':
        this.investEconomicAid(cmd.targetCountryId, actorCountryId, false);
        break;
      case 'giveArmsAid':
        this.giveArmsAid(cmd.targetCountryId, cmd.equipmentKind, actorCountryId, false);
        break;
      case 'boostIdeologyInfluence':
        this.boostIdeologyInfluence(cmd.targetCountryId, actorCountryId, false);
        break;
      case 'puppetViaInfluence':
        this.puppetViaInfluence(cmd.targetCountryId, actorCountryId, false);
        break;
      case 'cancelConstruction':
        this.cancelConstruction(cmd.itemId, actorCountryId, false);
        break;
      case 'prioritizeConstruction':
        this.prioritizeConstruction(cmd.itemId, actorCountryId, false);
        break;
      case 'setTradeDeal':
        this.setTradeDeal(cmd.exporterId, cmd.resource, cmd.civFactories, actorCountryId, false);
        break;
      case 'setConscriptionLaw':
        this.setConscriptionLaw(cmd.lawId, actorCountryId, false);
        break;
      case 'setEconomyLaw':
        this.setEconomyLaw(cmd.lawId, actorCountryId, false);
        break;
      case 'setTradeLaw':
        this.setTradeLaw(cmd.lawId, actorCountryId, false);
        break;
      case 'hireAdvisor':
        this.hireAdvisor(cmd.advisorId, actorCountryId, false);
        break;
      case 'fireAdvisor':
        this.fireAdvisor(cmd.advisorId, actorCountryId, false);
        break;
      case 'toggleSupportCompany':
        this.toggleSupportCompany(cmd.templateId, cmd.support, actorCountryId, false);
        break;
      case 'resolveCrisisEvent':
        this.resolveCrisisEvent(cmd.choiceId, actorCountryId, false);
        break;
      case 'sandboxAction':
        this.applySandboxAction(cmd.payload, actorCountryId, false);
        break;
      case 'expandTerritory':
        this.expandTerritory(actorCountryId, false);
        break;
      case 'dropKineticRod':
        this.dropKineticRod(cmd.target, actorCountryId, false);
        break;
      case 'launchMoonLiberation':
        this.launchMoonLiberation(cmd.target, actorCountryId, false);
        break;
      case 'proposeTerritoryPurchase':
        this.proposeTerritoryPurchase(cmd.targetCountryId, actorCountryId, false);
        break;
      case 'activateCyberTechnocracy':
        this.activateCyberTechnocracy(actorCountryId, false);
        break;
      case 'claimBlankSpot':
        this.playerCountryId = actorCountryId;
        this.playerClaimBlankSpot(cmd.pos, cmd.customName, cmd.customColor, false);
        break;
    }
  }

  public exportNetworkSnapshot(): string {
    const treasuries: Array<[number, number]> = [];
    for (const c of this.grid.getAllCountries()) {
      if (c.pixelCount > 0) treasuries.push([c.id, Math.round(c.treasury)]);
    }
    return JSON.stringify({
      totalDays: this.totalDays,
      timeSpeed: this.timeSpeed,
      paused: this.pauseReasons.has('manual'),
      worldTension: this.diplomacy.worldTension,
      activeWars: Array.from(this.diplomacy.activeWars),
      naps: Array.from(this.diplomacy.nonAggressionPacts),
      guarantees: Array.from(this.diplomacy.guarantees),
      embargoes: Array.from(this.diplomacy.embargoes),
      puppets: Array.from(this.diplomacy.puppets.entries()),
      influence: Array.from(this.diplomacy.influence.entries()),
      troops: this.troops,
      buildings: this.buildings,
      armyGroups: this.armyGroups,
      treasuries,
    });
  }

  public importNetworkSnapshot(json: string): void {
    try {
      const data = JSON.parse(json) as {
        totalDays?: number;
        timeSpeed?: 1 | 2 | 5;
        paused?: boolean;
        worldTension?: number;
        activeWars?: string[];
        naps?: string[];
        guarantees?: string[];
        embargoes?: string[];
        puppets?: Array<[number, number]>;
        influence?: Array<[string, number]>;
        troops?: TroopUnitState[];
        buildings?: BuildingEntity[];
        armyGroups?: ArmyGroupState[];
        treasuries?: Array<[number, number]>;
      };
      if (typeof data.totalDays === 'number') this.totalDays = data.totalDays;
      if (data.timeSpeed === 1 || data.timeSpeed === 2 || data.timeSpeed === 5) this.timeSpeed = data.timeSpeed;
      if (typeof data.worldTension === 'number') this.diplomacy.worldTension = data.worldTension;
      if (data.paused) this.pushPauseReason('manual');
      else this.popPauseReason('manual');
      if (Array.isArray(data.activeWars)) {
        this.diplomacy.activeWars.clear();
        for (const w of data.activeWars) this.diplomacy.activeWars.add(w);
      }
      if (Array.isArray(data.naps)) {
        this.diplomacy.nonAggressionPacts.clear();
        for (const n of data.naps) this.diplomacy.nonAggressionPacts.add(n);
      }
      if (Array.isArray(data.guarantees)) {
        this.diplomacy.guarantees.clear();
        for (const g of data.guarantees) this.diplomacy.guarantees.add(g);
      }
      if (Array.isArray(data.embargoes)) {
        this.diplomacy.embargoes.clear();
        for (const e of data.embargoes) this.diplomacy.embargoes.add(e);
      }
      if (Array.isArray(data.puppets)) {
        this.diplomacy.puppets.clear();
        for (const [p, m] of data.puppets) {
          this.diplomacy.puppets.set(p, m);
          const rec = this.grid.getCountry(p);
          if (rec) rec.puppetMasterId = m;
        }
      }
      if (Array.isArray(data.influence)) {
        this.diplomacy.influence.clear();
        for (const [k, v] of data.influence) this.diplomacy.influence.set(k, v);
      }
      if (Array.isArray(data.troops)) {
        const prevSelected = new Set(this.getSelectedTroops().map((u) => u.id));
        this.troops = data.troops.map((t) => ({
          ...t,
          isSelected: t.ownerCountryId === this.playerCountryId && prevSelected.has(t.id),
        }));
      }
      if (Array.isArray(data.buildings)) this.buildings = data.buildings;
      if (Array.isArray(data.armyGroups)) this.armyGroups = data.armyGroups;
      if (Array.isArray(data.treasuries)) {
        for (const [cid, tr] of data.treasuries) {
          const rec = this.grid.getCountry(cid);
          if (rec) rec.treasury = tr;
        }
      }
      this.updateFogOfWarVisibility();
    } catch {
      // Ignore malformed snapshots
    }
  }
}
