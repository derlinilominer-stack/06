import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import { validateCustomModConfig } from './src/sim/eventsAndSandbox';
import type {
  ClientWsMessage,
  GameCommandPayload,
  MultiplayerPlayerInfo,
  MultiplayerRoomChatMessage,
  MultiplayerRoomState,
  PublicRoomSummary,
  ServerWsMessage,
} from './src/sim/multiplayerProtocol';
import {
  AiAggressionLevel,
  BuildKind,
  ConscriptionLawId,
  CwIdeology,
  DefconLevel,
  DifficultyId,
  DivisionType,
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
} from './src/sim/types';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const VALID_SCENARIOS = new Set<ScenarioId>(['1890', '1922', '1940', '1955', '1980', '2026']);
const VALID_GAME_MODES = new Set<GameModeId>(['campaign', 'sandbox', 'territory']);
const VALID_AI_AGGRESSION = new Set<AiAggressionLevel>(['passive', 'balanced', 'aggressive', 'chaotic']);
const VALID_DIFFICULTIES = new Set<DifficultyId>(['recruit', 'commander', 'marshal']);
const VALID_STANCES = new Set<FrontlineStance>(['Hold', 'Balanced', 'Aggressive', 'Blitz']);
const VALID_TASKS = new Set<GroupTask>(Object.values(GroupTask));
const VALID_INTEL_OPS = new Set<IntelOpType>(Object.values(IntelOpType));
const VALID_RESOURCES = new Set<ResourceType>(['steel', 'oil', 'tungsten', 'aluminum', 'rubber']);
const VALID_CONSCRIPTION = new Set<ConscriptionLawId>([
  'volunteer_only',
  'limited_conscription',
  'extensive_conscription',
  'service_by_requirement',
  'scraping_the_barrel',
]);
const VALID_ECONOMY = new Set<EconomyLawId>([
  'civilian_economy',
  'early_mobilization',
  'partial_mobilization',
  'war_economy',
  'total_mobilization',
]);
const VALID_TRADE = new Set<TradeLawId>(['free_trade', 'export_focus', 'limited_exports', 'closed_economy']);
const VALID_SUPPORT = new Set<SupportCompanyType>(['recon', 'engineer', 'logistics', 'hospital', 'antitank']);
const VALID_DIV_TYPES = new Set<DivisionType>(Object.values(DivisionType));
const VALID_NUCLEAR_PLATFORMS = new Set<NuclearPlatformType>(['Silo', 'SSBN', 'Bomber', 'Orbital']);
const VALID_SPACE_MISSIONS = new Set<SpaceMissionKind>([
  'recon_sat',
  'gps_constellation',
  'asat_interceptor',
  'orbital_station',
  'weather_balloon',
  'lunar_program',
  'moon_base',
  'rods_from_god',
]);
const VALID_SHIP_CLASSES = new Set<ShipClassType>(['Frigate', 'Destroyer', 'Cruiser', 'Carrier', 'AttackSub']);
const VALID_NAVAL_MISSIONS = new Set<NavalMissionType>([
  'Patrol',
  'ASWHunt',
  'ConvoyRaid',
  'ShoreBombardment',
]);
const VALID_BUILD_KINDS = new Set<BuildKind>(
  Object.values(BuildKind).filter((k) => k !== BuildKind.None)
);

interface ServerRoom {
  state: MultiplayerRoomState;
  sockets: Map<string, WebSocket>;
  createdAt: number;
}

interface ClientSession {
  clientId: string;
  roomCode: string | null;
  msgWindowStart: number;
  msgCount: number;
  alive: boolean;
}

const rooms = new Map<string, ServerRoom>();
const sessions = new WeakMap<WebSocket, ClientSession>();

function sanitizeText(raw: unknown, maxLen: number, fallback = ''): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLen);
}

function generateRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 16; attempt++) {
    let code = '';
    const bytes = crypto.randomBytes(6);
    for (let i = 0; i < 6; i++) {
      code += alphabet[bytes[i] % alphabet.length];
    }
    if (!rooms.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function sendWs(ws: WebSocket, msg: ServerWsMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastRoom(room: ServerRoom, msg: ServerWsMessage, excludeClientId?: string): void {
  const payload = JSON.stringify(msg);
  for (const [cid, sock] of room.sockets.entries()) {
    if (excludeClientId && cid === excludeClientId) continue;
    if (sock.readyState === WebSocket.OPEN) {
      sock.send(payload);
    }
  }
}

function isFiniteVec3(v: unknown): v is { x: number; y: number; z: number } {
  if (!v || typeof v !== 'object') return false;
  const r = v as Record<string, unknown>;
  return (
    typeof r.x === 'number' &&
    Number.isFinite(r.x) &&
    Math.abs(r.x) <= 130 &&
    typeof r.z === 'number' &&
    Number.isFinite(r.z) &&
    Math.abs(r.z) <= 55
  );
}

function sanitizeGameCommand(raw: unknown): GameCommandPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Record<string, unknown>;
  switch (c.type) {
    case 'declareWar':
    case 'offerPeace':
    case 'signNap':
    case 'inviteAlliance':
    case 'improveRelations':
    case 'toggleGuarantee':
    case 'toggleEmbargo':
    case 'sendLendLease':
    case 'demandSubjugation':
      if (typeof c.targetCountryId !== 'number' || !Number.isInteger(c.targetCountryId) || c.targetCountryId < 0) return null;
      return { type: c.type, targetCountryId: c.targetCountryId };
    case 'leaveAlliance':
    case 'spawnFleet':
      return { type: c.type };
    case 'createAlliance':
      return { type: 'createAlliance', name: sanitizeText(c.name, 28, 'Strategic Pact') };
    case 'moveTroops':
      if (!Array.isArray(c.troopIds) || c.troopIds.length === 0 || c.troopIds.length > 250 || !isFiniteVec3(c.target)) {
        return null;
      }
      return {
        type: 'moveTroops',
        troopIds: c.troopIds.filter((id): id is string => typeof id === 'string').slice(0, 250),
        target: { x: c.target.x, y: 0, z: c.target.z },
      };
    case 'sendToBorder':
      if (
        !Array.isArray(c.troopIds) ||
        c.troopIds.length === 0 ||
        c.troopIds.length > 250 ||
        typeof c.targetCountryId !== 'number' ||
        !Number.isInteger(c.targetCountryId)
      ) {
        return null;
      }
      return {
        type: 'sendToBorder',
        troopIds: c.troopIds.filter((id): id is string => typeof id === 'string').slice(0, 250),
        targetCountryId: c.targetCountryId,
      };
    case 'haltTroops':
      if (!Array.isArray(c.troopIds) || c.troopIds.length === 0 || c.troopIds.length > 250) return null;
      return {
        type: 'haltTroops',
        troopIds: c.troopIds.filter((id): id is string => typeof id === 'string').slice(0, 250),
      };
    case 'createArmyGroup':
      if (!Array.isArray(c.troopIds) || c.troopIds.length === 0 || c.troopIds.length > 250) return null;
      return {
        type: 'createArmyGroup',
        troopIds: c.troopIds.filter((id): id is string => typeof id === 'string').slice(0, 250),
        name: typeof c.name === 'string' ? sanitizeText(c.name, 28) : undefined,
      };
    case 'disbandArmyGroup':
    case 'executeFrontlinePush':
      if (typeof c.groupId !== 'number' || !Number.isInteger(c.groupId) || c.groupId < 1) return null;
      return { type: c.type, groupId: c.groupId };
    case 'setGroupTask':
      if (
        typeof c.groupId !== 'number' ||
        !Number.isInteger(c.groupId) ||
        !VALID_TASKS.has(c.task as GroupTask) ||
        typeof c.targetCountryId !== 'number' ||
        !Number.isInteger(c.targetCountryId)
      ) {
        return null;
      }
      return {
        type: 'setGroupTask',
        groupId: c.groupId,
        task: c.task as GroupTask,
        targetCountryId: c.targetCountryId,
      };
    case 'setGroupStance':
      if (
        typeof c.groupId !== 'number' ||
        !Number.isInteger(c.groupId) ||
        !VALID_STANCES.has(c.stance as FrontlineStance)
      ) {
        return null;
      }
      return {
        type: 'setGroupStance',
        groupId: c.groupId,
        stance: c.stance as FrontlineStance,
      };
    case 'setFallbackLine':
      if (
        typeof c.groupId !== 'number' ||
        !Number.isInteger(c.groupId) ||
        !isFiniteVec3(c.center) ||
        !Array.isArray(c.troopIds)
      ) {
        return null;
      }
      return {
        type: 'setFallbackLine',
        groupId: c.groupId,
        center: { x: c.center.x, y: 0, z: c.center.z },
        troopIds: c.troopIds.filter((id): id is string => typeof id === 'string').slice(0, 250),
      };
    case 'setOffensiveLine':
      if (
        typeof c.groupId !== 'number' ||
        !Number.isInteger(c.groupId) ||
        !isFiniteVec3(c.target) ||
        !Array.isArray(c.troopIds)
      ) {
        return null;
      }
      return {
        type: 'setOffensiveLine',
        groupId: c.groupId,
        target: { x: c.target.x, y: 0, z: c.target.z },
        troopIds: c.troopIds.filter((id): id is string => typeof id === 'string').slice(0, 250),
      };
    case 'activateForceAttack':
    case 'activateLastStand':
      if (typeof c.groupId !== 'number' || !Number.isInteger(c.groupId) || !Array.isArray(c.troopIds)) {
        return null;
      }
      return {
        type: c.type,
        groupId: c.groupId,
        troopIds: c.troopIds.filter((id): id is string => typeof id === 'string').slice(0, 250),
      };
    case 'placeBuilding':
      if (!VALID_BUILD_KINDS.has(c.kind as BuildKind) || !isFiniteVec3(c.pos)) return null;
      return {
        type: 'placeBuilding',
        kind: c.kind as Exclude<BuildKind, BuildKind.None>,
        pos: { x: c.pos.x, y: 0, z: c.pos.z },
      };
    case 'launchAirStrike':
      if (!isFiniteVec3(c.target)) return null;
      return {
        type: 'launchAirStrike',
        target: { x: c.target.x, y: 0, z: c.target.z },
      };
    case 'launchNuclear':
      if (!isFiniteVec3(c.target)) return null;
      return {
        type: 'launchNuclear',
        target: { x: c.target.x, y: 0, z: c.target.z },
        platform: VALID_NUCLEAR_PLATFORMS.has(c.platform as NuclearPlatformType)
          ? (c.platform as NuclearPlatformType)
          : undefined,
      };
    case 'launchSubSLBM':
      if (typeof c.subId !== 'string' || !isFiniteVec3(c.target)) return null;
      return {
        type: 'launchSubSLBM',
        subId: sanitizeText(c.subId, 48),
        target: { x: c.target.x, y: 0, z: c.target.z },
      };
    case 'moveNuclearSub':
      if (typeof c.subId !== 'string' || !isFiniteVec3(c.target)) return null;
      return {
        type: 'moveNuclearSub',
        subId: sanitizeText(c.subId, 48),
        target: { x: c.target.x, y: 0, z: c.target.z },
      };
    case 'launchBomberNuke':
      if (typeof c.wingId !== 'string' || !isFiniteVec3(c.target)) return null;
      return {
        type: 'launchBomberNuke',
        wingId: sanitizeText(c.wingId, 48),
        target: { x: c.target.x, y: 0, z: c.target.z },
      };
    case 'commissionNuclearSub':
    case 'expandTerritory':
    case 'activateCyberTechnocracy':
      return { type: c.type };
    case 'setDefcon':
      if (typeof c.level !== 'number' || !Number.isInteger(c.level) || c.level < 1 || c.level > 5) return null;
      return { type: 'setDefcon', level: c.level as DefconLevel };
    case 'buildRailway':
      if (typeof c.cityAId !== 'string' || typeof c.cityBId !== 'string') return null;
      return {
        type: 'buildRailway',
        cityAId: sanitizeText(c.cityAId, 48),
        cityBId: sanitizeText(c.cityBId, 48),
      };
    case 'launchSpaceMission':
      if (!VALID_SPACE_MISSIONS.has(c.mission as SpaceMissionKind)) return null;
      return { type: 'launchSpaceMission', mission: c.mission as SpaceMissionKind };
    case 'queueNavalShip':
      if (!VALID_SHIP_CLASSES.has(c.shipClass as ShipClassType)) return null;
      return {
        type: 'queueNavalShip',
        shipClass: c.shipClass as ShipClassType,
        targetFleetId: typeof c.targetFleetId === 'string' ? sanitizeText(c.targetFleetId, 48) : null,
      };
    case 'cancelNavalOrder':
      return { type: 'cancelNavalOrder', orderId: sanitizeText(c.orderId, 48) };
    case 'setFleetMission':
      if (typeof c.fleetId !== 'string' || !VALID_NAVAL_MISSIONS.has(c.mission as NavalMissionType)) return null;
      return {
        type: 'setFleetMission',
        fleetId: sanitizeText(c.fleetId, 48),
        mission: c.mission as NavalMissionType,
      };
    case 'moveFleet':
      if (typeof c.fleetId !== 'string' || !isFiniteVec3(c.target)) return null;
      return {
        type: 'moveFleet',
        fleetId: sanitizeText(c.fleetId, 48),
        target: { x: c.target.x, y: 0, z: c.target.z },
      };
    case 'dropKineticRod':
      if (!isFiniteVec3(c.target)) return null;
      return { type: 'dropKineticRod', target: { x: c.target.x, y: 0, z: c.target.z } };
    case 'launchMoonLiberation':
      return {
        type: 'launchMoonLiberation',
        target: isFiniteVec3(c.target) ? { x: c.target.x, y: 0, z: c.target.z } : undefined,
      };
    case 'proposeTerritoryPurchase':
      if (typeof c.targetCountryId !== 'number' || !Number.isInteger(c.targetCountryId) || c.targetCountryId < 0) return null;
      return { type: 'proposeTerritoryPurchase', targetCountryId: c.targetCountryId };
    case 'claimBlankSpot': {
      if (!isFiniteVec3(c.pos)) return null;
      let cleanColor: [number, number, number] | undefined;
      if (
        Array.isArray(c.customColor) &&
        c.customColor.length === 3 &&
        c.customColor.every((n) => typeof n === 'number' && Number.isFinite(n))
      ) {
        cleanColor = [
          Math.max(0, Math.min(255, Math.round(c.customColor[0]))),
          Math.max(0, Math.min(255, Math.round(c.customColor[1]))),
          Math.max(0, Math.min(255, Math.round(c.customColor[2]))),
        ];
      }
      return {
        type: 'claimBlankSpot',
        pos: { x: c.pos.x, y: 0, z: c.pos.z },
        customName: typeof c.customName === 'string' ? sanitizeText(c.customName, 32) : undefined,
        customColor: cleanColor,
      };
    }
    case 'recruitDivision':
      return { type: 'recruitDivision', templateId: sanitizeText(c.templateId, 48) };
    case 'deployTrainingEarly':
      return { type: 'deployTrainingEarly', itemId: sanitizeText(c.itemId, 48) };
    case 'runIntelOp':
      if (
        typeof c.targetCountryId !== 'number' ||
        !Number.isInteger(c.targetCountryId) ||
        !VALID_INTEL_OPS.has(c.opType as IntelOpType)
      ) {
        return null;
      }
      return { type: 'runIntelOp', targetCountryId: c.targetCountryId, opType: c.opType as IntelOpType };
    case 'enactDecision':
      return { type: 'enactDecision', decisionId: sanitizeText(c.decisionId, 48) };
    case 'setSpeed':
      if (c.speed !== 1 && c.speed !== 2 && c.speed !== 5) return null;
      return { type: 'setSpeed', speed: c.speed };
    case 'togglePause':
      return { type: 'togglePause', paused: typeof c.paused === 'boolean' ? c.paused : undefined };
    case 'cancelConstruction':
    case 'prioritizeConstruction':
      return { type: c.type, itemId: sanitizeText(c.itemId, 48) };
    case 'setTradeDeal':
      if (
        typeof c.exporterId !== 'number' ||
        !Number.isInteger(c.exporterId) ||
        !VALID_RESOURCES.has(c.resource as ResourceType) ||
        typeof c.civFactories !== 'number'
      ) {
        return null;
      }
      return {
        type: 'setTradeDeal',
        exporterId: c.exporterId,
        resource: c.resource as ResourceType,
        civFactories: Math.max(0, Math.min(8, Math.round(c.civFactories))),
      };
    case 'setConscriptionLaw':
      if (!VALID_CONSCRIPTION.has(c.lawId as ConscriptionLawId)) return null;
      return { type: 'setConscriptionLaw', lawId: c.lawId as ConscriptionLawId };
    case 'setEconomyLaw':
      if (!VALID_ECONOMY.has(c.lawId as EconomyLawId)) return null;
      return { type: 'setEconomyLaw', lawId: c.lawId as EconomyLawId };
    case 'setTradeLaw':
      if (!VALID_TRADE.has(c.lawId as TradeLawId)) return null;
      return { type: 'setTradeLaw', lawId: c.lawId as TradeLawId };
    case 'hireAdvisor':
    case 'fireAdvisor':
      return { type: c.type, advisorId: sanitizeText(c.advisorId, 48) };
    case 'toggleSupportCompany':
      if (!VALID_SUPPORT.has(c.support as SupportCompanyType)) return null;
      return { type: 'toggleSupportCompany', templateId: sanitizeText(c.templateId, 48), support: c.support as SupportCompanyType };
    case 'resolveCrisisEvent':
      return { type: 'resolveCrisisEvent', choiceId: sanitizeText(c.choiceId, 48) };
    case 'sandboxAction': {
      const p = c.payload as Record<string, unknown> | undefined;
      if (!p || typeof p !== 'object' || typeof p.kind !== 'string') return null;
      let cleanPayload: SandboxActionPayload | null = null;
      if ((p.kind === 'grantFunds' || p.kind === 'grantPp') && typeof p.amount === 'number' && Number.isFinite(p.amount)) {
        cleanPayload = { kind: p.kind, amount: p.amount };
      } else if (p.kind === 'refillAllSupplies') {
        cleanPayload = { kind: 'refillAllSupplies' };
      } else if ((p.kind === 'toggleInstantBuild' || p.kind === 'toggleInstantResearch') && typeof p.enabled === 'boolean') {
        cleanPayload = { kind: p.kind, enabled: p.enabled };
      } else if (p.kind === 'setWorldTension' && typeof p.value === 'number' && Number.isFinite(p.value)) {
        cleanPayload = { kind: 'setWorldTension', value: Math.max(0, Math.min(100, p.value)) };
      } else if ((p.kind === 'forceWar' || p.kind === 'forcePeace') && Number.isInteger(p.countryA) && Number.isInteger(p.countryB)) {
        cleanPayload = { kind: p.kind, countryA: p.countryA as number, countryB: p.countryB as number };
      } else if (p.kind === 'forcePuppet' && Number.isInteger(p.puppetId) && Number.isInteger(p.masterId)) {
        cleanPayload = { kind: 'forcePuppet', puppetId: p.puppetId as number, masterId: p.masterId as number };
      } else if (p.kind === 'spawnDivision' && Number.isInteger(p.countryId) && VALID_DIV_TYPES.has(p.divisionType as DivisionType)) {
        cleanPayload = { kind: 'spawnDivision', countryId: p.countryId as number, divisionType: p.divisionType as DivisionType };
      } else if (p.kind === 'annexCountry' && Number.isInteger(p.victorId) && Number.isInteger(p.targetId)) {
        cleanPayload = { kind: 'annexCountry', victorId: p.victorId as number, targetId: p.targetId as number };
      } else if (p.kind === 'paintTerritoryPixel' && Number.isInteger(p.countryId) && isFiniteVec3(p.pos) && typeof p.radius === 'number') {
        cleanPayload = { kind: 'paintTerritoryPixel', countryId: p.countryId as number, pos: { x: p.pos.x, y: 0, z: p.pos.z }, radius: Math.max(1, Math.min(6, Math.round(p.radius))) };
      } else if (p.kind === 'setCountryIdeology' && Number.isInteger(p.countryId) && typeof p.ideology === 'number') {
        cleanPayload = { kind: 'setCountryIdeology', countryId: p.countryId as number, ideology: Math.max(0, Math.min(4, p.ideology)) as CwIdeology };
      }
      if (!cleanPayload) return null;
      return { type: 'sandboxAction', payload: cleanPayload };
    }
    default:
      return null;
  }
}

function detachPlayerFromRoom(ws: WebSocket, session: ClientSession, removeEntirely: boolean): void {
  if (!session.roomCode) return;
  const room = rooms.get(session.roomCode);
  session.roomCode = null;
  if (!room) return;

  room.sockets.delete(session.clientId);
  const player = room.state.players.find((p) => p.clientId === session.clientId);
  if (player) {
    if (removeEntirely || room.state.status === 'lobby') {
      room.state.players = room.state.players.filter((p) => p.clientId !== session.clientId);
    } else {
      player.connected = false;
    }
  }

  // Promote new host if needed
  const connectedPlayers = room.state.players.filter((p) => p.connected);
  if (connectedPlayers.length === 0) {
    rooms.delete(room.state.code);
    return;
  }

  if (room.state.hostClientId === session.clientId) {
    const nextHost = connectedPlayers[0];
    room.state.hostClientId = nextHost.clientId;
    for (const p of room.state.players) {
      p.isHost = p.clientId === nextHost.clientId;
    }
  }
  broadcastRoom(room, { type: 'room_state', room: room.state });
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    let totalPlayers = 0;
    for (const r of rooms.values()) {
      totalPlayers += r.sockets.size;
    }
    res.json({ ok: true, rooms: rooms.size, players: totalPlayers });
  });

  const leaderPortraitCache = new Map<string, { thumbnailUrl: string | null; extract: string | null; cachedAt: number }>();

  app.get('/api/rooms', (_req, res) => {
    const list: PublicRoomSummary[] = [];
    for (const room of rooms.values()) {
      if (!room.state.isPublic) continue;
      const host = room.state.players.find((p) => p.clientId === room.state.hostClientId);
      list.push({
        code: room.state.code,
        hostName: host?.name ?? 'Commander',
        gameMode: room.state.gameMode,
        scenarioId: room.state.scenarioId,
        playerCount: room.state.players.filter((p) => p.connected).length,
        status: room.state.status,
      });
    }
    res.json({ rooms: list });
  });

  app.get('/api/lan-rooms', (_req, res) => {
    const list: Array<PublicRoomSummary & { isPublic: boolean }> = [];
    for (const room of rooms.values()) {
      const host = room.state.players.find((p) => p.clientId === room.state.hostClientId);
      list.push({
        code: room.state.code,
        hostName: host?.name ?? 'Commander',
        gameMode: room.state.gameMode,
        scenarioId: room.state.scenarioId,
        playerCount: room.state.players.filter((p) => p.connected).length,
        status: room.state.status,
        isPublic: room.state.isPublic,
      });
    }
    res.json({ rooms: list });
  });

  app.get('/api/lan-info', (req, res) => {
    const ips: string[] = [];
    const ifaces = os.networkInterfaces();
    for (const entries of Object.values(ifaces)) {
      if (!entries) continue;
      for (const entry of entries) {
        if (entry.family === 'IPv4' && !entry.internal) {
          ips.push(entry.address);
        }
      }
    }
    const hostHeader = typeof req.headers.host === 'string' ? req.headers.host : `127.0.0.1:${PORT}`;
    const urls = ips.length > 0 ? ips.map((ip) => `http://${ip}:${PORT}`) : [`http://${hostHeader}`];
    const wsUrls = ips.length > 0 ? ips.map((ip) => `ws://${ip}:${PORT}/ws`) : [`ws://${hostHeader}/ws`];
    res.json({
      port: PORT,
      ips,
      urls,
      wsUrls,
      hostname: os.hostname(),
    });
  });

  app.get('/api/leader-portrait', async (req, res) => {
    const rawSlug = typeof req.query.slug === 'string' ? req.query.slug.trim() : '';
    if (!rawSlug || rawSlug.length > 120 || /[^A-Za-z0-9_.,()%'-]/.test(rawSlug)) {
      res.json({ ok: true, thumbnailUrl: null, extract: null });
      return;
    }

    const cached = leaderPortraitCache.get(rawSlug);
    if (cached && Date.now() - cached.cachedAt < 1000 * 60 * 60 * 6) {
      res.json({ ok: true, thumbnailUrl: cached.thumbnailUrl, extract: cached.extract });
      return;
    }

    try {
      const targetUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${rawSlug}`;
      const resp = await fetch(targetUrl, {
        headers: {
          'User-Agent': 'IronHorizonGrandStrategy/1.0',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(2600),
      });
      if (!resp.ok) {
        leaderPortraitCache.set(rawSlug, { thumbnailUrl: null, extract: null, cachedAt: Date.now() });
        res.json({ ok: true, thumbnailUrl: null, extract: null });
        return;
      }
      const data = (await resp.json()) as {
        thumbnail?: { source?: string };
        extract?: string;
      };
      const thumbnailUrl = typeof data.thumbnail?.source === 'string' ? data.thumbnail.source : null;
      const extract = typeof data.extract === 'string' ? data.extract.slice(0, 180) : null;
      leaderPortraitCache.set(rawSlug, { thumbnailUrl, extract, cachedAt: Date.now() });
      res.json({ ok: true, thumbnailUrl, extract });
    } catch {
      leaderPortraitCache.set(rawSlug, { thumbnailUrl: null, extract: null, cachedAt: Date.now() });
      res.json({ ok: true, thumbnailUrl: null, extract: null });
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 2 * 1024 * 1024 });

  server.on('upgrade', (req, socket, head) => {
    try {
      const parsedUrl = new URL(req.url || '/', 'http://localhost');
      if (parsedUrl.pathname !== '/ws') return;
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    const clientId = crypto.randomUUID();
    const session: ClientSession = {
      clientId,
      roomCode: null,
      msgWindowStart: Date.now(),
      msgCount: 0,
      alive: true,
    };
    sessions.set(ws, session);
    sendWs(ws, { type: 'welcome', clientId });

    ws.on('pong', () => {
      session.alive = true;
    });

    ws.on('message', (rawBuf) => {
      const now = Date.now();
      if (now - session.msgWindowStart > 2000) {
        session.msgWindowStart = now;
        session.msgCount = 0;
      }
      session.msgCount++;
      if (session.msgCount > 80) {
        sendWs(ws, { type: 'error', message: 'Rate limit exceeded. Slow down commands.' });
        return;
      }

      let msg: ClientWsMessage;
      try {
        msg = JSON.parse(rawBuf.toString('utf-8')) as ClientWsMessage;
      } catch {
        sendWs(ws, { type: 'error', message: 'Malformed JSON payload.' });
        return;
      }

      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

      if (msg.type === 'create_room') {
        detachPlayerFromRoom(ws, session, true);
        const code = generateRoomCode();
        const gameMode: GameModeId = msg.gameMode && VALID_GAME_MODES.has(msg.gameMode) ? msg.gameMode : 'campaign';
        const scenarioId: ScenarioId = VALID_SCENARIOS.has(msg.scenarioId) ? msg.scenarioId : '2026';
        const difficulty: DifficultyId = VALID_DIFFICULTIES.has(msg.difficulty) ? msg.difficulty : 'commander';
        const aiAggression: AiAggressionLevel =
          msg.aiAggression && VALID_AI_AGGRESSION.has(msg.aiAggression) ? msg.aiAggression : 'balanced';
        const playerName = sanitizeText(msg.playerName, 24, 'Commander');

        const hostPlayer: MultiplayerPlayerInfo = {
          clientId: session.clientId,
          name: playerName,
          countryId: null,
          ready: true,
          isHost: true,
          connected: true,
        };
        const roomState: MultiplayerRoomState = {
          code,
          hostClientId: session.clientId,
          gameMode,
          scenarioId,
          difficulty,
          aiAggression,
          fogOfWarEnabled: Boolean(msg.fogOfWarEnabled),
          historicalWarsEnabled: Boolean(msg.historicalWarsEnabled),
          status: 'lobby',
          isPublic: Boolean(msg.isPublic),
          speed: 1,
          paused: false,
          actionSeq: 0,
          players: [hostPlayer],
          chat: [],
          customModConfig: msg.customModConfig ? validateCustomModConfig(msg.customModConfig) : null,
        };
        const room: ServerRoom = {
          state: roomState,
          sockets: new Map([[session.clientId, ws]]),
          createdAt: now,
        };
        rooms.set(code, room);
        session.roomCode = code;
        sendWs(ws, { type: 'room_state', room: room.state });
        return;
      }

      if (msg.type === 'join_room') {
        const code = sanitizeText(msg.code, 10).toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          sendWs(ws, { type: 'error', message: `Room "${code}" not found.` });
          return;
        }
        if (room.state.players.length >= 12) {
          sendWs(ws, { type: 'error', message: 'Room capacity reached (12 commanders).' });
          return;
        }

        detachPlayerFromRoom(ws, session, true);
        const playerName = sanitizeText(msg.playerName, 24, 'Commander');

        // Reconnect support if matching previous clientId was disconnected
        const prior =
          typeof msg.clientId === 'string'
            ? room.state.players.find((p) => p.clientId === msg.clientId && !p.connected)
            : undefined;
        if (prior) {
          session.clientId = prior.clientId;
          prior.connected = true;
          prior.name = playerName;
        } else {
          room.state.players.push({
            clientId: session.clientId,
            name: playerName,
            countryId: null,
            ready: false,
            isHost: false,
            connected: true,
          });
        }

        room.sockets.set(session.clientId, ws);
        session.roomCode = code;
        broadcastRoom(room, { type: 'room_state', room: room.state });

        // If match is already underway, ask host to send authoritative snapshot
        if (room.state.status === 'playing') {
          const hostWs = room.sockets.get(room.state.hostClientId);
          if (hostWs) {
            sendWs(hostWs, { type: 'request_snapshot', targetClientId: session.clientId });
          }
        }
        return;
      }

      if (!session.roomCode) {
        sendWs(ws, { type: 'error', message: 'Not inside an active multiplayer room.' });
        return;
      }
      const room = rooms.get(session.roomCode);
      if (!room) {
        session.roomCode = null;
        return;
      }
      const player = room.state.players.find((p) => p.clientId === session.clientId);
      if (!player) return;

      if (msg.type === 'leave_room') {
        detachPlayerFromRoom(ws, session, true);
        return;
      }

      if (msg.type === 'pick_country') {
        const cid = msg.countryId;
        if (cid !== null && (typeof cid !== 'number' || !Number.isInteger(cid) || cid < 0 || cid > 999)) {
          sendWs(ws, { type: 'error', message: 'Invalid nation identifier.' });
          return;
        }
        if (cid !== null) {
          const takenBy = room.state.players.find((p) => p.clientId !== session.clientId && p.countryId === cid);
          if (takenBy) {
            sendWs(ws, { type: 'error', message: `${takenBy.name} has already claimed that nation.` });
            return;
          }
        }
        player.countryId = cid;
        broadcastRoom(room, { type: 'room_state', room: room.state });
        return;
      }

      if (msg.type === 'set_ready') {
        player.ready = Boolean(msg.ready);
        broadcastRoom(room, { type: 'room_state', room: room.state });
        return;
      }

      if (msg.type === 'update_room_settings') {
        if (!player.isHost) {
          sendWs(ws, { type: 'error', message: 'Only the room host can update campaign settings.' });
          return;
        }
        if (msg.gameMode && VALID_GAME_MODES.has(msg.gameMode)) {
          room.state.gameMode = msg.gameMode;
        }
        if (msg.scenarioId && VALID_SCENARIOS.has(msg.scenarioId)) {
          room.state.scenarioId = msg.scenarioId;
        }
        if (msg.difficulty && VALID_DIFFICULTIES.has(msg.difficulty)) {
          room.state.difficulty = msg.difficulty;
        }
        if (msg.aiAggression && VALID_AI_AGGRESSION.has(msg.aiAggression)) {
          room.state.aiAggression = msg.aiAggression;
        }
        if (typeof msg.fogOfWarEnabled === 'boolean') {
          room.state.fogOfWarEnabled = msg.fogOfWarEnabled;
        }
        if (typeof msg.historicalWarsEnabled === 'boolean') {
          room.state.historicalWarsEnabled = msg.historicalWarsEnabled;
        }
        if (msg.customModConfig !== undefined) {
          room.state.customModConfig = msg.customModConfig ? validateCustomModConfig(msg.customModConfig) : null;
        }
        broadcastRoom(room, { type: 'room_state', room: room.state });
        return;
      }

      if (msg.type === 'start_match') {
        if (!player.isHost) {
          sendWs(ws, { type: 'error', message: 'Only the room host can launch the campaign.' });
          return;
        }
        if (player.countryId === null) {
          sendWs(ws, { type: 'error', message: 'Host must select a sovereign nation before launching.' });
          return;
        }
        room.state.status = 'playing';
        broadcastRoom(room, { type: 'match_started', room: room.state });
        return;
      }

      if (msg.type === 'chat') {
        const text = sanitizeText(msg.text, 240);
        if (!text) return;
        const chatMsg: MultiplayerRoomChatMessage = {
          id: crypto.randomUUID(),
          senderName: player.name,
          countryId: player.countryId,
          text,
          timestamp: now,
        };
        room.state.chat.push(chatMsg);
        if (room.state.chat.length > 60) room.state.chat.shift();
        broadcastRoom(room, { type: 'chat_message', message: chatMsg });
        return;
      }

      if (msg.type === 'game_command') {
        if (room.state.status !== 'playing' || player.countryId === null) {
          sendWs(ws, { type: 'error', message: 'Cannot issue command without an active nation in match.' });
          return;
        }
        const safeCmd = sanitizeGameCommand(msg.command);
        if (!safeCmd) {
          sendWs(ws, { type: 'error', message: 'Rejected invalid command payload.' });
          return;
        }
        if (safeCmd.type === 'setSpeed') room.state.speed = safeCmd.speed;
        if (safeCmd.type === 'togglePause' && typeof safeCmd.paused === 'boolean') {
          room.state.paused = safeCmd.paused;
        }

        const seq = ++room.state.actionSeq;
        broadcastRoom(
          room,
          {
            type: 'game_command',
            event: {
              seq,
              actorCountryId: player.countryId,
              senderClientId: session.clientId,
              command: safeCmd,
            },
          },
          session.clientId
        );
        return;
      }

      if (msg.type === 'sync_snapshot') {
        if (!player.isHost || typeof msg.snapshotJson !== 'string' || msg.snapshotJson.length > 1_800_000) {
          return;
        }
        if (msg.targetClientId) {
          const targetSock = room.sockets.get(msg.targetClientId);
          if (targetSock) {
            sendWs(targetSock, {
              type: 'sync_snapshot',
              snapshotJson: msg.snapshotJson,
              fromSeq: room.state.actionSeq,
            });
          }
        } else {
          broadcastRoom(
            room,
            {
              type: 'sync_snapshot',
              snapshotJson: msg.snapshotJson,
              fromSeq: room.state.actionSeq,
            },
            session.clientId
          );
        }
      }
    });

    ws.on('close', () => {
      detachPlayerFromRoom(ws, session, false);
    });
  });

  // WebSocket heartbeat cleanup
  const heartbeat = setInterval(() => {
    for (const sock of wss.clients) {
      const s = sessions.get(sock);
      if (!s) continue;
      if (!s.alive) {
        sock.terminate();
        continue;
      }
      s.alive = false;
      sock.ping();
    }
  }, 25000);
  wss.on('close', () => clearInterval(heartbeat));

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server, path: '/vite-hmr' },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Iron Horizon server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
