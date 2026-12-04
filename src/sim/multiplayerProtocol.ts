// ============================================================================
// multiplayerProtocol.ts — Shared Multiplayer Room & Command Types
// Used by both Express/WebSocket server (`server.ts`) and browser/Electron client.
// ============================================================================

import type {
  AiAggressionLevel,
  AirMissionType,
  AirUnitClass,
  BuildKind,
  ConscriptionLawId,
  CustomModScenarioConfig,
  DefconLevel,
  DifficultyId,
  EconomyLawId,
  FrontlineStance,
  GameModeId,
  GroupTask,
  IntelOpType,
  NavalMissionType,
  NuclearPlatformType,
  ResourceType,
  SandboxActionPayload,
  ScenarioId,
  ShipClassType,
  SpaceMissionKind,
  SupportCompanyType,
  TradeLawId,
  Vec3,
} from './types';

export interface MultiplayerPlayerInfo {
  clientId: string;
  name: string;
  countryId: number | null;
  ready: boolean;
  isHost: boolean;
  connected: boolean;
}

export interface MultiplayerRoomChatMessage {
  id: string;
  senderName: string;
  countryId: number | null;
  text: string;
  timestamp: number;
}

export interface MultiplayerRoomState {
  code: string;
  hostClientId: string;
  gameMode: GameModeId;
  scenarioId: ScenarioId;
  difficulty: DifficultyId;
  aiAggression?: AiAggressionLevel;
  fogOfWarEnabled: boolean;
  historicalWarsEnabled: boolean;
  status: 'lobby' | 'playing';
  isPublic: boolean;
  speed: 1 | 2 | 5;
  paused: boolean;
  actionSeq: number;
  players: MultiplayerPlayerInfo[];
  chat: MultiplayerRoomChatMessage[];
  customModConfig?: CustomModScenarioConfig | null;
}

export interface PublicRoomSummary {
  code: string;
  hostName: string;
  gameMode: GameModeId;
  scenarioId: ScenarioId;
  playerCount: number;
  status: 'lobby' | 'playing';
}

export type GameCommandPayload =
  | { type: 'declareWar'; targetCountryId: number }
  | { type: 'offerPeace'; targetCountryId: number }
  | { type: 'signNap'; targetCountryId: number }
  | { type: 'createAlliance'; name: string }
  | { type: 'inviteAlliance'; targetCountryId: number }
  | { type: 'leaveAlliance' }
  | { type: 'improveRelations'; targetCountryId: number }
  | { type: 'toggleGuarantee'; targetCountryId: number }
  | { type: 'toggleEmbargo'; targetCountryId: number }
  | { type: 'sendLendLease'; targetCountryId: number }
  | { type: 'demandSubjugation'; targetCountryId: number }
  | { type: 'spreadInfluence'; targetCountryId: number }
  | { type: 'investEconomicAid'; targetCountryId: number }
  | {
      type: 'giveArmsAid';
      targetCountryId: number;
      equipmentKind: 'manpower' | 'tanks' | 'artillery' | 'motorized' | 'helis';
    }
  | { type: 'boostIdeologyInfluence'; targetCountryId: number }
  | { type: 'puppetViaInfluence'; targetCountryId: number }
  | { type: 'moveTroops'; troopIds: string[]; target: Vec3 }
  | { type: 'sendToBorder'; troopIds: string[]; targetCountryId: number }
  | { type: 'haltTroops'; troopIds: string[] }
  | { type: 'createArmyGroup'; troopIds: string[]; name?: string }
  | { type: 'disbandArmyGroup'; groupId: number }
  | { type: 'setGroupTask'; groupId: number; task: GroupTask; targetCountryId: number }
  | { type: 'setGroupStance'; groupId: number; stance: FrontlineStance }
  | { type: 'executeFrontlinePush'; groupId: number }
  | { type: 'setFallbackLine'; groupId: number; center: Vec3; troopIds: string[] }
  | { type: 'setOffensiveLine'; groupId: number; target: Vec3; troopIds: string[] }
  | { type: 'activateForceAttack'; groupId: number; troopIds: string[] }
  | { type: 'activateLastStand'; groupId: number; troopIds: string[] }
  | { type: 'placeBuilding'; kind: Exclude<BuildKind, BuildKind.None>; pos: Vec3 }
  | { type: 'cancelConstruction'; itemId: string }
  | { type: 'prioritizeConstruction'; itemId: string }
  | { type: 'setTradeDeal'; exporterId: number; resource: ResourceType; civFactories: number }
  | { type: 'setConscriptionLaw'; lawId: ConscriptionLawId }
  | { type: 'setEconomyLaw'; lawId: EconomyLawId }
  | { type: 'setTradeLaw'; lawId: TradeLawId }
  | { type: 'hireAdvisor'; advisorId: string }
  | { type: 'fireAdvisor'; advisorId: string }
  | { type: 'toggleSupportCompany'; templateId: string; support: SupportCompanyType }
  | { type: 'resolveCrisisEvent'; choiceId: string }
  | { type: 'sandboxAction'; payload: SandboxActionPayload }
  | { type: 'launchAirStrike'; target: Vec3; airUnitClass?: AirUnitClass; airMission?: AirMissionType }
  | { type: 'launchNuclear'; target: Vec3; platform?: NuclearPlatformType }
  | { type: 'launchSubSLBM'; subId: string; target: Vec3 }
  | { type: 'moveNuclearSub'; subId: string; target: Vec3 }
  | { type: 'launchBomberNuke'; wingId: string; target: Vec3 }
  | { type: 'commissionNuclearSub' }
  | { type: 'setDefcon'; level: DefconLevel }
  | { type: 'buildRailway'; cityAId: string; cityBId: string }
  | { type: 'launchSpaceMission'; mission: SpaceMissionKind }
  | { type: 'recruitDivision'; templateId: string }
  | { type: 'deployTrainingEarly'; itemId: string }
  | { type: 'runIntelOp'; targetCountryId: number; opType: IntelOpType }
  | { type: 'enactDecision'; decisionId: string }
  | { type: 'spawnFleet' }
  | { type: 'queueNavalShip'; shipClass: ShipClassType; targetFleetId?: string | null }
  | { type: 'cancelNavalOrder'; orderId: string }
  | { type: 'setFleetMission'; fleetId: string; mission: NavalMissionType }
  | { type: 'moveFleet'; fleetId: string; target: Vec3 }
  | { type: 'expandTerritory' }
  | { type: 'dropKineticRod'; target: Vec3 }
  | { type: 'launchMoonLiberation'; target?: Vec3 }
  | { type: 'proposeTerritoryPurchase'; targetCountryId: number }
  | { type: 'activateCyberTechnocracy' }
  | { type: 'claimBlankSpot'; pos: Vec3; customName?: string; customColor?: [number, number, number] }
  | { type: 'setSpeed'; speed: 1 | 2 | 5 }
  | { type: 'togglePause'; paused?: boolean };

export type { GameModeId };

export interface SequencedGameCommand {
  seq: number;
  actorCountryId: number;
  senderClientId: string;
  command: GameCommandPayload;
}

export type ClientWsMessage =
  | {
      type: 'create_room';
      playerName: string;
      gameMode?: GameModeId;
      scenarioId: ScenarioId;
      difficulty: DifficultyId;
      aiAggression?: AiAggressionLevel;
      fogOfWarEnabled: boolean;
      historicalWarsEnabled: boolean;
      isPublic: boolean;
      customModConfig?: CustomModScenarioConfig | null;
    }
  | {
      type: 'join_room';
      code: string;
      playerName: string;
      clientId?: string;
    }
  | { type: 'pick_country'; countryId: number | null }
  | { type: 'set_ready'; ready: boolean }
  | {
      type: 'update_room_settings';
      gameMode?: GameModeId;
      scenarioId?: ScenarioId;
      difficulty?: DifficultyId;
      aiAggression?: AiAggressionLevel;
      fogOfWarEnabled?: boolean;
      historicalWarsEnabled?: boolean;
      customModConfig?: CustomModScenarioConfig | null;
    }
  | { type: 'start_match' }
  | { type: 'game_command'; command: GameCommandPayload }
  | { type: 'sync_snapshot'; targetClientId?: string; snapshotJson: string }
  | { type: 'chat'; text: string }
  | { type: 'leave_room' };

export type ServerWsMessage =
  | { type: 'welcome'; clientId: string }
  | { type: 'room_state'; room: MultiplayerRoomState }
  | { type: 'match_started'; room: MultiplayerRoomState }
  | { type: 'game_command'; event: SequencedGameCommand }
  | { type: 'sync_snapshot'; snapshotJson: string; fromSeq: number }
  | { type: 'request_snapshot'; targetClientId: string }
  | { type: 'chat_message'; message: MultiplayerRoomChatMessage }
  | { type: 'error'; message: string };
