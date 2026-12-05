export type Faction = 'NATO' | 'PACT';

export type UnitCategory = 'LOG' | 'INF' | 'REC' | 'TNK' | 'IFV' | 'ART' | 'HEL';

export type OrderType =
  | 'IDLE'
  | 'MOVE'
  | 'FAST_MOVE'
  | 'ATTACK_MOVE'
  | 'REVERSE'
  | 'ATTACK_TARGET'
  | 'FIRE_POS';

export type CohesionState = 'STEADY' | 'SHAKEN' | 'PINNED' | 'ROUTED';

export type TerrainSurface = 'ROAD' | 'URBAN' | 'FOREST' | 'WATER' | 'BRIDGE' | 'AIRFIELD' | 'FIELD';

export type TacticalBiomeKind = 'forest' | 'plains' | 'desert' | 'tundra' | 'mountain';

export interface TacticalLandmarkFlags {
  hasAirport: boolean;
  hasNuclearSite: boolean;
  hasCity: boolean;
  hasVillage: boolean;
  hasDockyard: boolean;
  hasCoastline: boolean;
  hasBorderLine: boolean;
  hasTroops: boolean;
  hasRepairCrew: boolean;
  hasPatrolPlanes: boolean;
  hasUsaBase: boolean;
}

export interface LinkedTroopSpawn {
  gsTroopId: string;
  specId: string;
  side: 'PLAYER' | 'ENEMY' | 'NEUTRAL';
  countryId: number;
  countryName?: string;
  countryShortCode: string;
  colorRgb: [number, number, number];
  gsDivisionLabel?: string;
  rtsX: number;
  rtsZ: number;
  yaw: number;
  hpRatio: number;
  orgRatio: number;
}

export interface LinkedLandmarkSite {
  id: string;
  kind: 'CITY' | 'VILLAGE' | 'AIRPORT' | 'NUCLEAR' | 'DOCKYARD' | 'BASE';
  name: string;
  rtsX: number;
  rtsZ: number;
  radius: number;
  ownerCountryId: number;
  ownerShortCode: string;
  faction: Faction | 'NEUTRAL';
  colorRgb: [number, number, number];
  isCapital?: boolean;
  buildingLevel?: number;
  isUsaInstallation?: boolean;
  cityId?: string;
}

export interface LinkedNavyUnit {
  id: string;
  name: string;
  flagshipClass: 'Frigate' | 'Destroyer' | 'Cruiser' | 'Carrier' | 'AttackSub' | 'SSBN';
  shipCount: number;
  side: 'PLAYER' | 'ENEMY' | 'NEUTRAL';
  countryId: number;
  rtsX: number;
  rtsZ: number;
  yaw: number;
  hpRatio: number;
  isSubmarine: boolean;
}

export interface WeaponSpec {
  name: string;
  range: number;
  damage: number;
  ap: number;
  suppression: number;
  reloadTime: number;
  projectileSpeed: number;
  splashRadius: number;
  isGuided?: boolean;
  isIndirect?: boolean;
  canTargetHeli?: boolean;
  canTargetGround?: boolean;
  salvoCount?: number;
  ammoCost?: number;
}

export interface UnitSpec {
  id: string;
  faction: Faction;
  nationCode: 'US' | 'FRG' | 'USSR';
  category: UnitCategory;
  name: string;
  shortName: string;
  roleDesc: string;
  cost: number;
  maxAvailability: number;
  speed: number;
  roadMult: number;
  optics: number;
  stealth: number;
  armorFront: number;
  armorSide: number;
  armorRear: number;
  maxHp: number;
  maxAmmo: number;
  isHelicopter?: boolean;
  isCommand?: boolean;
  isSupply?: boolean;
  isArtillery?: boolean;
  isInfantry?: boolean;
  hasSmoke?: boolean;
  primaryWeapon?: WeaponSpec;
  secondaryWeapon?: WeaponSpec;
}

export interface SectorState {
  id: string;
  name: string;
  subtitle: string;
  kind: 'CITY' | 'AIRPORT' | 'VILLAGE' | 'DEPOT' | 'BRIDGE' | 'NUCLEAR' | 'DOCKYARD' | 'BASE';
  x: number;
  z: number;
  radius: number;
  owner: Faction | 'NEUTRAL';
  contesting: Faction | 'CONTESTED' | 'NONE';
  captureProgress: number; // -100 (PACT) to +100 (NATO)
  incomeRate: number;
  vpValue: number;
  ownerCountryId?: number;
  ownerCountryName?: string;
  ownerShortCode?: string;
  colorRgb?: [number, number, number];
  cityId?: string;
}

export interface UnitHudSummary {
  uid: string;
  specId: string;
  name: string;
  shortName: string;
  category: UnitCategory;
  faction: Faction;
  hp: number;
  maxHp: number;
  morale: number;
  cohesion: CohesionState;
  ammo: number;
  maxAmmo: number;
  cover: TerrainSurface;
  order: OrderType;
  holdFire: boolean;
  smokeCooldown: number;
  hasSmoke: boolean;
  isArtillery: boolean;
  isCommand: boolean;
  isSupply: boolean;
  isHelicopter: boolean;
  supplyCut: boolean;
  kills: number;
  x: number;
  z: number;
  countryId?: number;
  countryName?: string;
  countryShortCode?: string;
  colorRgb?: [number, number, number];
  gsDivisionLabel?: string;
}

export interface MinimapBlip {
  x: number;
  z: number;
  faction: Faction | 'NEUTRAL';
  category: UnitCategory;
  selected: boolean;
  countryId?: number;
  colorRgb?: [number, number, number];
}

export interface WorldLabel {
  id: string;
  screenX: number;
  screenY: number;
  visible: boolean;
  kind: 'SECTOR' | 'UNIT' | 'NAVY';
  title: string;
  sub?: string;
  faction: Faction | 'NEUTRAL';
  hpRatio?: number;
  moraleRatio?: number;
  category?: UnitCategory;
  selected?: boolean;
  isCommand?: boolean;
  supplyCut?: boolean;
  countryId?: number;
  countryName?: string;
  countryShortCode?: string;
  colorRgb?: [number, number, number];
  gsDivisionLabel?: string;
  isNeutralForeign?: boolean;
  ownerCountryId?: number;
  ownerCountryName?: string;
  ownerShortCode?: string;
  inCombat?: boolean;
  isSubmarine?: boolean;
  shipCount?: number;
}

export interface FastLabelPosition {
  id: string;
  screenX: number;
  screenY: number;
  visible: boolean;
  kind: 'SECTOR' | 'UNIT' | 'NAVY';
}

export type GamePhase = 'TITLE' | 'PLAYING' | 'VICTORY' | 'DEFEAT';

export type ActiveCursorMode =
  | 'DEFAULT'
  | 'ATTACK_MOVE'
  | 'FAST_MOVE'
  | 'REVERSE'
  | 'FIRE_POS'
  | 'DEPLOY';

export type RtsTouchMode = 'select' | 'pan' | 'order' | 'attack_move';

export interface StrategicBattleContext {
  sectorTitle: string;
  sectorSubtitle: string;
  worldPoint: { x: number; y: number; z: number };
  isAtWar: boolean;
  playerCountryId: number;
  playerCountryName: string;
  playerShortCode: string;
  playerColorRgb: [number, number, number];
  playerFlagUrl?: string | null;
  enemyCountryId: number | null;
  enemyCountryName: string;
  enemyShortCode: string;
  enemyColorRgb: [number, number, number];
  enemyFlagUrl?: string | null;
  playerFaction: Faction;
  playerCpBonus: number;
  enemyCpBonus: number;
  playerDivisionCount: number;
  enemyDivisionCount: number;
  playerHasPresence: boolean;
  usaHasPresence: boolean;
  localOwnerPresence: {
    countryId: number;
    shortCode: string;
    colorRgb: [number, number, number];
    faction: Faction;
    anchorX: number;
    anchorZ: number;
    yaw: number;
  } | null;
  isFullyUnscouted: boolean;
  sampledTerritoryGrid: number[];
  sampledCountryIdGrid?: number[];
  scoutedGrid: number[]; // 1 = scouted by player/recon/radar, 0 = unscouted Fog of War
  waterGrid: number[]; // 1 = ocean/sea water, 0 = land
  waterMaskCols?: number;
  waterMaskRows?: number;
  waterMask?: number[]; // High-res ocean/sea mask over WORLD_HALF_W/H
  biomeGrid?: TacticalBiomeKind[]; // 42x28 per-cell real GS biomes
  linkedBorders?: Array<{ x1: number; z1: number; x2: number; z2: number; isHostile: boolean }>;
  dominantBiome: TacticalBiomeKind;
  landmarks: TacticalLandmarkFlags;
  linkedTroops: LinkedTroopSpawn[];
  linkedLandmarks: LinkedLandmarkSite[];
  linkedNavies: LinkedNavyUnit[];
  sunPhase: number; // [0..1) local solar cycle phase
  dayNightEnabled: boolean;
  gsDateLabel?: string;
  gsTotalDays?: number;
  allowTacticalReinforce: boolean;
  playerSpawnAnchor: { x: number; z: number; yaw: number; edgeX: number; edgeZ: number };
  enemySpawnAnchor: { x: number; z: number; yaw: number; edgeX: number; edgeZ: number };
  localSectors: Omit<SectorState, 'contesting'>[];
  worldSpanX: number;
  worldSpanZ: number;
}

export interface TacticalBattleOutcome {
  ctx: StrategicBattleContext;
  playerFaction: Faction;
  playerLandPct: number;
  enemyLandPct: number;
  natoScore: number;
  pactScore: number;
  enemyDestroyed: number;
  unitsLost: number;
  sectorsOwnedByPlayer: number;
  sectorsOwnedByEnemy: number;
  phase: GamePhase;
  linkedUnitOutcomes?: Array<{
    gsTroopId: string;
    hpRatio: number;
    surviving: boolean;
    finalRtsX: number;
    finalRtsZ: number;
  }>;
}

export interface HudSnapshot {
  phase: GamePhase;
  paused: boolean;
  speed: 1 | 2;
  playerFaction: Faction;
  natoScore: number;
  pactScore: number;
  targetScore: number;
  natoLandPct: number;
  pactLandPct: number;
  territoryGrid: Int8Array; // 1 = NATO, -1 = PACT, 0 = NEUTRAL
  fogGrid: Uint8Array; // 1 = scouted, 0 = RTS fog of war
  gridCols: number;
  gridRows: number;
  matchTime: number;
  commandPoints: number;
  cpIncomePerMin: number;
  sectors: SectorState[];
  selectedUnits: UnitHudSummary[];
  unitCounts: Record<string, number>;
  activeDeploySpecId: string | null;
  cursorMode: ActiveCursorMode;
  losPreviewActive: boolean;
  muted: boolean;
  minimapBlips: MinimapBlip[];
  cameraRect: { x: number; z: number; w: number; h: number };
  worldLabels: WorldLabel[];
  stats: {
    unitsDeployed: number;
    enemyDestroyed: number;
    unitsLost: number;
  };
  battleAlert: string | null;
  strategicContext?: StrategicBattleContext | null;
  camDistance?: number;
  zoomOutEscapeProgress?: number;
  localSolarHour?: number;
  gsDateLabel?: string;
  biomeLabel?: string;
  fogCoveragePct?: number;
  touchMode?: RtsTouchMode;
  selectedNavySummary?: {
    id: string;
    name: string;
    flagshipClass: string;
    shipCount: number;
    hp: number;
    maxHp: number;
    side: 'PLAYER' | 'ENEMY' | 'NEUTRAL';
    inCombat: boolean;
    isSubmarine: boolean;
    x: number;
    z: number;
  } | null;
  thirdPerson?: {
    active: boolean;
    mode: 'VEHICLE' | 'HELICOPTER' | 'INFANTRY' | 'MARINE_DECK' | 'WARSHIP_HELM';
    entityId: string;
    entityName: string;
    hp: number;
    maxHp: number;
    ammo: number;
    maxAmmo: number;
    altitude?: number;
    speedKph: number;
    weaponCooldownRatio: number;
    canManDeckGun?: boolean;
    inCombat?: boolean;
  } | null;
}
