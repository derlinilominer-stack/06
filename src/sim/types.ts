// ============================================================================
// types.ts — 1:1 Unity C# Domain Types & Enums Mirror + Scenarios / Frontlines
// ============================================================================

export type GameShellState = 'title' | 'playing' | 'paused' | 'gameover';

export type GameModeId = 'campaign' | 'sandbox' | 'territory';

export type DefconLevel = 5 | 4 | 3 | 2 | 1;

export type ScenarioId = '1890' | '1922' | '1940' | '1955' | '1980' | '2026';

export type DifficultyId = 'recruit' | 'commander' | 'marshal';

export type WorldViewMode = 'flat' | 'globe';

export type FrontlineStance = 'Hold' | 'Balanced' | 'Aggressive' | 'Blitz';

export type UiThemeId = 'hoi4' | 'tfr' | 'md' | 'tno';

export type FogIntensityMode = 'standard' | 'deep';

export type MapPresetId = 'earth' | 'leonida';

export type StoryThemeId =
  | 'seven_hour_war'
  | 'cod_mw'
  | 'tno'
  | 'tfr'
  | 'kaiserreich'
  | 'ussr_1995'
  | 'leonida';

export type PerfPresetId = 'potato' | 'super_fps' | 'balanced' | 'ultra' | 'super_max';
export type VramTier = 'minimal' | 'low' | 'standard' | 'high';
export type ShaderQuality = 'fast_lambert' | 'pbr';
export type RtsModelLod = 'ultra_low' | 'low' | 'standard';
export type SimScalingMode = 'auto' | 'turbo' | 'full';

export interface PerformanceSettings {
  preset: PerfPresetId;
  resolutionScale: number; // 0.5 .. 1.0
  unitLodHeight: number; // camHeight above which simplified 3D units / counters only
  showBorderGlow: boolean;
  showWaterGrid: boolean;
  showDayNight?: boolean;
  showClouds?: boolean;
  showMapFlags?: boolean;
  showCurvedLabels?: boolean;
  edgeScrollEnabled?: boolean;
  overlayThrottleMs: number;
  maxFps: 0 | 30 | 60;
  androidMode?: boolean;
  uiTheme?: UiThemeId;
  vramTier?: VramTier;
  shaderQuality?: ShaderQuality;
  rtsModelLod?: RtsModelLod;
  simScaling?: SimScalingMode;
  shadowsEnabled?: boolean;
  bloomEnabled?: boolean;
  instancingEnabled?: boolean;
}

export enum FactionType {
  None = 'None',
  Player = 'Player',
  AI_Enemy = 'AI_Enemy',
  USA = 'USA',
  Russia = 'Russia',
  China = 'China',
  France = 'France',
  UK = 'UK',
  India = 'India',
  Pakistan = 'Pakistan',
  Israel = 'Israel',
  North_Korea = 'North_Korea',
}

export enum DivisionType {
  Infantry = 'Infantry',
  Tank = 'Tank',
  Heli = 'Heli',
  Artillery = 'Artillery',
  Motorized = 'Motorized',
  Mechanized = 'Mechanized',
  HeavyTank = 'HeavyTank',
  RocketArtillery = 'RocketArtillery',
  Paratroopers = 'Paratroopers',
  SpecialForces = 'SpecialForces',
}

export type AirUnitClass = 'Fighter' | 'CAS' | 'Bomber' | 'ReconDrone';
export type AirMissionType = 'AirSuperiority' | 'GroundSupport' | 'StrategicStrike' | 'Recon';

export enum NuclearDoctrine {
  None = 'None',
  MinimalDeterrence = 'MinimalDeterrence',
  MAD = 'MAD',
  Aggressive = 'Aggressive',
}

export enum NuclearStage {
  AwaitingMaterial = 'AwaitingMaterial',
  Fabrication = 'Fabrication',
  Assembly = 'Assembly',
  Integration = 'Integration',
  AwaitingSilo = 'AwaitingSilo',
  Delivered = 'Delivered',
}

export enum TroopState {
  Idle = 'Idle',
  Moving = 'Moving',
  Combat = 'Combat',
  Garrison = 'Garrison',
}

export enum AutoInvasionType {
  None = 'None',
  Any = 'Any',
  LandOnly = 'LandOnly',
  NavalOnly = 'NavalOnly',
}

export enum GroupTask {
  None = 'None',
  Invade = 'Invade',
  NavalInvade = 'NavalInvade',
  LandInvade = 'LandInvade',
  BorderPatrol = 'BorderPatrol',
  Garrison = 'Garrison',
  FallbackLine = 'FallbackLine',
  Attack = 'Attack',
  OffensiveLine = 'OffensiveLine',
  ConcentratedLine = 'ConcentratedLine',
}

export enum DoctrineType {
  MobileWarfare = 'MobileWarfare',
  Blitzkrieg = 'Blitzkrieg',
  GrandBattlePlan = 'GrandBattlePlan',
  SuperiorFirepower = 'SuperiorFirepower',
  MassAssault = 'MassAssault',
}

export enum TechBranch {
  Infantry = 'Infantry',
  Armor = 'Armor',
  Motorized = 'Motorized',
  Air = 'Air',
  Artillery = 'Artillery',
  Industry = 'Industry',
}

export enum IntelOpType {
  Network = 'Network',
  Satellite = 'Satellite',
  Signals = 'Signals',
  Agents = 'Agents',
  SabotageSilo = 'SabotageSilo',
  SabotageAirbase = 'SabotageAirbase',
  SabotageBank = 'SabotageBank',
  CounterIntel = 'CounterIntel',
  Destabilize = 'Destabilize',
  SponsorCoup = 'SponsorCoup',
  IncitCivilWar = 'IncitCivilWar',
  RaidMilitaryHQ = 'RaidMilitaryHQ',
  NeutralizeGeneral = 'NeutralizeGeneral',
  SponsorPmcMutiny = 'SponsorPmcMutiny',
  GpsSpoofing = 'GpsSpoofing',
  LeakDossier = 'LeakDossier',
  FakeNukeAlert = 'FakeNukeAlert',
}

export enum CwIdeology {
  Democratic = 0,
  Neutrality = 1,
  Communist = 2,
  Fascist = 3,
  Monarchist = 4,
}

export enum BuildKind {
  None = 'None',
  ADF = 'ADF',
  Silo = 'Silo',
  Bank = 'Bank',
  Airbase = 'Airbase',
  ResearchLab = 'ResearchLab',
  ResearchFacility = 'ResearchFacility',
  CivFactory = 'CivFactory',
  MilFactory = 'MilFactory',
  Dockyard = 'Dockyard',
  Infrastructure = 'Infrastructure',
  Bunker = 'Bunker',
  SyntheticRefinery = 'SyntheticRefinery',
  Railway = 'Railway',
  Spaceport = 'Spaceport',
  Turret = 'Turret',
  Radar = 'Radar',
}

export type ResourceType = 'steel' | 'oil' | 'tungsten' | 'aluminum' | 'rubber';

export type ConscriptionLawId =
  | 'volunteer_only'
  | 'limited_conscription'
  | 'extensive_conscription'
  | 'service_by_requirement'
  | 'scraping_the_barrel';

export type EconomyLawId =
  | 'civilian_economy'
  | 'early_mobilization'
  | 'partial_mobilization'
  | 'war_economy'
  | 'total_mobilization';

export type TradeLawId =
  | 'free_trade'
  | 'export_focus'
  | 'limited_exports'
  | 'closed_economy';

export type SupportCompanyType = 'recon' | 'engineer' | 'logistics' | 'hospital' | 'antitank';

export interface ResourceBundle {
  steel: number;
  oil: number;
  tungsten: number;
  aluminum: number;
  rubber: number;
}

export interface ConstructionQueueItem {
  id: string;
  countryId: number;
  kind: Exclude<BuildKind, BuildKind.None>;
  label: string;
  position: Vec3;
  progress: number; // 0..1
  totalCost: number; // Civ factory-days needed
  treasuryCost: number;
}

export interface TradeDeal {
  id: string;
  importerId: number;
  exporterId: number;
  resource: ResourceType;
  civFactories: number;
  amount: number;
}

export interface NationalLawsState {
  conscription: ConscriptionLawId;
  economy: EconomyLawId;
  trade: TradeLawId;
}

export enum MapMode {
  Normal = 'Normal',
  Alliances = 'Alliances',
  Wars = 'Wars',
  Ideology = 'Ideology',
  Resources = 'Resources',
  Supply = 'Supply',
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface RawCountryJsonEntry {
  id: number;
  name: string;
  color: { x: number; y: number; z: number };
  provinces?: Array<{ x: number; y: number; z: number }>;
  developmentScore?: number;
  nextSiloTime?: number;
}

export interface CountryRecord {
  id: number;
  name: string;
  colorRgb: [number, number, number]; // 0..255
  provinceRgb?: [number, number, number]; // Unity ProvinceMap RGB key (0..255)
  capitalWorld: Vec3;
  pixelCount: number;
  initialPixelCount: number;
  isCoastal: boolean;
  population: number;
  gdpBillions: number;
  treasury: number;
  civilianFactories: number;
  developmentScore: number;
  isCivilWarFaction?: boolean;
  isOccupationZone?: boolean;
  occupationTargetId?: number;
  isNatoMandate?: boolean;
  isUnForce?: boolean;
  isRoguePmc?: boolean;
  pmcHostCountryId?: number;
  isCombineFaction?: boolean;
  isLambdaResistance?: boolean;
  parentCountryId?: number;
  puppetMasterId?: number | null;
}

export interface MilitaryProfile {
  displayName: string;
  combatRating: number;
  militaryFactories: number;
  hasStandingMilitary: boolean;
  maxDivisions: number;
  startInfantryDivisions: number;
  startTankDivisions: number;
  startHeliDivisions: number;
  startArtilleryDivisions: number;
  startMotorizedDivisions: number;
  reserveManpower: number;
  reserveTanks: number;
  reserveHelis: number;
  reserveArtillery: number;
  reserveMotorizedVehicles: number;
  nuclearCapable: boolean;
  nuclearDoctrine: NuclearDoctrine;
}

export interface EquipmentPool {
  countryId: number;
  manpower: number;
  tanks: number;
  helis: number;
  artillery: number;
  motorizedVehicles: number;
}

export interface DivisionTemplate {
  templateId: string;
  templateName: string;
  primaryType: DivisionType;
  infantryBattalions: number;
  tankBattalions: number;
  motorizedBattalions: number;
  artilleryBattalions: number;
  heliBattalions: number;
  supportCompanies?: SupportCompanyType[];
}

export interface GeneralProfile {
  id: string;
  countryId: number;
  name: string;
  skillLevel: number; // 1..5
  trait: string;
  accentHex: string;
  woundedUntilDay?: number;
}

export interface ScientistProfile {
  id: string;
  countryId: number;
  name: string;
  specialty: string;
  accentHex: string;
}

export interface LeaderProfile {
  countryId: number;
  name: string;
  title: string;
  eraLabel: string;
  wikiSlug: string | null;
  fallbackQuote?: string;
  traitName?: string;
  traitSummary?: string;
}

export interface TroopUnitState {
  id: string;
  ownerCountryId: number;
  divisionType: DivisionType;
  templateId: string;
  position: Vec3;
  rotationY: number;
  targetDestination: Vec3 | null;
  waypoints: Vec3[];
  waypointIndex: number;
  state: TroopState;
  isAtSea: boolean;
  health: number; // 0..100
  maxHealth: number;
  organization: number; // 0..maxOrg
  entrenchment: number; // 0..1
  frontlinePrep: number; // 0..0.30 battle plan bonus
  supplyStatus: number; // 0.4..1.0
  generalSkillBonus: number;
  currentEnemyTargetId: string | null;
  battleAdvantage: number; // 1..99 when in combat
  isAutoInvading: boolean;
  autoInvasionType: AutoInvasionType;
  invadeTargetCountryId: number;
  isGuardingBorder: boolean;
  borderTargetCountryId: number; // -2 = all borders, >=0 = specific neighbor
  aiRole: 'None' | 'Garrison' | 'Offensive';
  aiAssignedEnemyId: number;
  groupId: number | null;
  revealedToPlayer: boolean;
  detailedIntelToPlayer?: boolean;
  isSelected: boolean;
  paintTimer: number;
  combatCooldown: number;
  forceAttackDays?: number;
  lastStandDays?: number;
  experience?: number; // 0..100 division veterancy
  gpsSpoofedUntilDay?: number;
}

export interface ArmyGroupState {
  id: number;
  ownerCountryId: number;
  name: string;
  troopIds: string[];
  general: GeneralProfile | null;
  task: GroupTask;
  stance: FrontlineStance;
  targetCountryId: number; // -2 = threatened/all borders, >=0 = specific country
  targetName: string;
  planStatus: string;
  prepBonus: number; // 0..30%
  frontlinePoints: Vec3[];
  orderCenter?: Vec3 | null;
  forceAttackDays?: number;
  lastStandDays?: number;
}

export interface BorderFrontlineOverlay {
  id: string;
  kind: 'frontline' | 'defense' | 'offense';
  ownerCountryId: number;
  targetCountryId: number;
  stance: FrontlineStance;
  points: Vec3[];
  unitPositions: Vec3[];
  arrowTarget?: Vec3 | null;
  isAttacking: boolean;
}

export interface BuildingEntity {
  id: string;
  kind: BuildKind;
  ownerCountryId: number;
  position: Vec3;
  level: number;
  // Silo
  missileCount?: number;
  missileCapacity?: number;
  missileSystemName?: string;
  hardenedLevel?: number;
  // Airbase
  aircraftCount?: number;
  maxAircraft?: number;
  airStrikeCooldown?: number;
  airUnitClass?: AirUnitClass;
  airMission?: AirMissionType;
  aircraftCountsByClass?: Partial<Record<AirUnitClass, number>>;
  // ADF
  defenseRadius?: number;
  interceptCharges?: number;
  // Turret & Recon Radar
  turretCooldown?: number;
  radarRadius?: number;
  // Bank
  dailyIncomeBonus?: number;
}

export type NuclearPlatformType = 'Silo' | 'SSBN' | 'Bomber' | 'Orbital';

export interface MissileFlight {
  id: string;
  ownerCountryId: number;
  targetCountryId: number;
  origin: Vec3;
  target: Vec3;
  progress: number; // 0..1
  duration: number;
  isNuclear: boolean;
  intercepted: boolean;
  platform?: NuclearPlatformType;
  systemName?: string;
}

export interface NuclearSubmarineUnit {
  id: string;
  ownerCountryId: number;
  className: string;
  name: string;
  position: Vec3;
  target: Vec3 | null;
  missilesReady: number;
  maxMissiles: number;
  stealthSubmerged: boolean;
  detectedDays: number;
  patrolPhase: number;
}

export interface NuclearBomberWing {
  id: string;
  ownerCountryId: number;
  aircraftModel: string;
  name: string;
  homeAirbaseId: string;
  position: Vec3;
  target: Vec3 | null;
  pendingStrikeTarget: Vec3 | null;
  nuclearPayloads: number;
  maxPayloads: number;
  alertStatus: 'Standby' | 'AirbornePatrol' | 'Sortie';
  cooldownDays: number;
}

export interface RadiationZone {
  id: string;
  position: Vec3;
  radius: number;
  remainingDays: number;
}

export interface CityRecord {
  id: string;
  name: string;
  countryId: number;
  originalCountryId: number;
  isCapital: boolean;
  isPort: boolean;
  populationM: number;
  victoryPoints: number;
  position: Vec3;
}

export interface RailwayLink {
  id: string;
  cityAId: string;
  cityBId: string;
  ownerCountryId: number;
  level: number; // 1..3
  points: Vec3[];
  trainPhase: number;
}

export type SpaceMissionKind =
  | 'recon_sat'
  | 'gps_constellation'
  | 'asat_interceptor'
  | 'orbital_station'
  | 'lunar_program'
  | 'weather_balloon'
  | 'rods_from_god'
  | 'moon_base';

export interface SpaceSatellite {
  id: string;
  ownerCountryId: number;
  kind: SpaceMissionKind;
  name: string;
  orbitInclination: number;
  orbitPhase: number;
  health: number;
}

export interface SpaceLaunchOrder {
  id: string;
  kind: SpaceMissionKind;
  label: string;
  progressDays: number;
  totalDays: number;
}

export interface SpaceLaunchVisual {
  id: string;
  ownerCountryId: number;
  origin: Vec3;
  progress: number; // 0..1
  duration: number;
  label: string;
}

export interface AirStrikeFlight {
  id: string;
  ownerCountryId: number;
  origin: Vec3;
  target: Vec3;
  progress: number;
  duration: number;
  targetBuildingId?: string;
  airUnitClass?: AirUnitClass;
  airMission?: AirMissionType;
}

export type NaturalDisasterKind = 'Earthquake' | 'Volcano' | 'Hurricane' | 'Tsunami' | 'SolarFlare';

export interface NaturalDisasterFx {
  id: string;
  kind: NaturalDisasterKind;
  name: string;
  position: Vec3;
  radius: number;
  age: number;
  duration: number;
}

export interface MapExplosion {
  id: string;
  position: Vec3;
  age: number;
  duration: number;
  isNuclear: boolean;
}

export interface WorldEventBanner {
  id: string;
  title: string;
  subtitle: string;
  quote?: string;
  tone: 'war' | 'peace' | 'nuclear' | 'politics' | 'focus' | 'info';
  badgeType?: 'nato' | 'un' | 'pmc_ru' | 'pmc_us' | 'pmc_militia';
  timestamp: number;
}

export type ShipClassType = 'Frigate' | 'Destroyer' | 'Cruiser' | 'Carrier' | 'AttackSub';

export type NavalMissionType = 'Patrol' | 'ASWHunt' | 'ConvoyRaid' | 'ShoreBombardment';

export interface NavalProductionOrder {
  id: string;
  countryId: number;
  shipClass: ShipClassType;
  targetFleetId: string | null;
  progressDays: number;
  totalDays: number;
  treasuryCost: number;
}

export interface NavyFleetState {
  id: string;
  ownerCountryId: number;
  name: string;
  position: Vec3;
  target: Vec3 | null;
  ships: number;
  composition: Record<ShipClassType, number>;
  flagshipClass: ShipClassType;
  mission: NavalMissionType;
  hp: number;
  maxHp: number;
  status: 'Docked' | 'Patrolling' | 'Engaging' | 'Bombarding';
}

export interface CabinetAdvisorDef {
  id: string;
  name: string;
  role: string;
  ppCost: number;
  summary: string;
  ppDailyBonus?: number;
  civSpeedBonus?: number;
  milOutputBonus?: number;
  stabilityDailyBonus?: number;
  warSupportBonus?: number;
  researchSpeedBonus?: number;
  fuelGainBonus?: number;
  diplomacyRelationsBonus?: number;
}

export interface GlobalTensionEntry {
  id: string;
  day: number;
  actorName: string;
  reason: string;
  delta: number;
}

export interface CrisisChoice {
  id: string;
  label: string;
  summary: string;
  ppDelta?: number;
  treasuryDelta?: number;
  stabilityDelta?: number;
  warSupportDelta?: number;
  tensionDelta?: number;
  ideologyShift?: { ideology: CwIdeology; delta: number };
  targetRelationDelta?: number;
  triggerWarWithTarget?: boolean;
  vassalizeToCombine?: boolean;
  spawnLambdaCell?: boolean;
  unAction?: 'peacekeepers' | 'ceasefire' | 'defy' | 'letter' | 'sanctions' | 'veto';
  grantResources?: Partial<ResourceBundle>;
}

export interface CrisisEvent {
  id: string;
  title: string;
  category: 'diplomatic' | 'economic' | 'internal' | 'military';
  description: string;
  targetCountryId?: number;
  targetCountryName?: string;
  isUnResolution?: boolean;
  isVetoed?: boolean;
  unStage?: 'letter' | 'sanctions' | 'veto' | 'peacekeepers';
  isMinorDispatch?: boolean;
  choices: CrisisChoice[];
  issuedDay: number;
}

export type AiAggressionLevel = 'passive' | 'balanced' | 'aggressive' | 'chaotic';

export interface CustomCountryOverride {
  countryId: number;
  name?: string;
  colorRgb?: [number, number, number];
  ideology?: CwIdeology;
  gdpMult?: number;
  milMult?: number;
  stability?: number;
  warSupport?: number;
  nuclearWarheads?: number;
}

export interface CustomAllianceOverride {
  id: string;
  name: string;
  colorRgb: [number, number, number];
  memberIds: number[];
}

export interface CustomModScenarioConfig {
  id: string;
  name: string;
  author: string;
  baseScenarioId: ScenarioId;
  mapPreset?: MapPresetId;
  customYear: number;
  initialWorldTension: number;
  economyScaleMult: number;
  aiAggression: AiAggressionLevel;
  sandboxEnabled: boolean;
  instantBuild: boolean;
  instantResearch: boolean;
  countryOverrides: CustomCountryOverride[];
  startingWars: Array<[number, number]>;
  customAlliances: CustomAllianceOverride[];
  territoryMergers?: Array<{ sourceId: number; targetId: number }>;
  startingPuppets?: Array<{ puppetId: number; masterId: number }>;
  startingGuarantees?: Array<[number, number]>;
  startingEmbargoes?: Array<[number, number]>;
  storyTheme?: StoryThemeId;
  preferredUiTheme?: UiThemeId;
}

export type SandboxActionPayload =
  | { kind: 'grantFunds'; amount: number }
  | { kind: 'grantPp'; amount: number }
  | { kind: 'refillAllSupplies' }
  | { kind: 'toggleInstantBuild'; enabled: boolean }
  | { kind: 'toggleInstantResearch'; enabled: boolean }
  | { kind: 'togglePauseAi'; paused: boolean }
  | { kind: 'setWorldTension'; value: number }
  | { kind: 'forceWar'; countryA: number; countryB: number }
  | { kind: 'forcePeace'; countryA: number; countryB: number }
  | { kind: 'forcePuppet'; puppetId: number; masterId: number }
  | { kind: 'spawnDivision'; countryId: number; divisionType: DivisionType }
  | { kind: 'spawnShip'; countryId: number; shipClass: ShipClassType }
  | { kind: 'spawnNuclearSub'; countryId: number }
  | { kind: 'annexCountry'; victorId: number; targetId: number }
  | { kind: 'paintTerritoryPixel'; countryId: number; pos: Vec3; radius: number }
  | { kind: 'setCountryIdeology'; countryId: number; ideology: CwIdeology };

