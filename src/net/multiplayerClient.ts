// ============================================================================
// multiplayerClient.ts — Browser & Electron Desktop WebSocket Client
// ============================================================================

import type {
  ClientWsMessage,
  GameCommandPayload,
  MultiplayerRoomChatMessage,
  MultiplayerRoomState,
  PublicRoomSummary,
  SequencedGameCommand,
  ServerWsMessage,
} from '../sim/multiplayerProtocol';
import type {
  AiAggressionLevel,
  CustomModScenarioConfig,
  DifficultyId,
  GameModeId,
  ScenarioId,
} from '../sim/types';

export type MpConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface LanInfo {
  port: number;
  ips: string[];
  urls: string[];
  wsUrls: string[];
  hostname: string;
}

export interface LanRoomSummary extends PublicRoomSummary {
  isPublic: boolean;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private serverUrl: string;
  public clientId: string | null = null;
  public status: MpConnectionStatus = 'disconnected';
  public room: MultiplayerRoomState | null = null;
  public lastError: string | null = null;

  public onRoomState: ((room: MultiplayerRoomState | null) => void) | null = null;
  public onMatchStarted: ((room: MultiplayerRoomState) => void) | null = null;
  public onRemoteCommand: ((event: SequencedGameCommand) => void) | null = null;
  public onSnapshotReceived: ((snapshotJson: string, fromSeq: number) => void) | null = null;
  public onSnapshotRequested: ((targetClientId: string) => void) | null = null;
  public onChatMessage: ((msg: MultiplayerRoomChatMessage) => void) | null = null;
  public onStatusChange: ((status: MpConnectionStatus, err?: string | null) => void) | null = null;

  constructor(customUrl?: string) {
    this.serverUrl = customUrl ?? MultiplayerClient.getDefaultWsUrl();
  }

  public static getDefaultWsUrl(): string {
    if (typeof window === 'undefined') return 'ws://127.0.0.1:3000/ws';
    if (window.location.protocol === 'file:') return 'ws://127.0.0.1:3000/ws';
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  public static getHttpBaseFromWs(wsUrl: string): string {
    try {
      const u = new URL(wsUrl);
      u.protocol = u.protocol === 'wss:' ? 'https:' : 'http:';
      u.pathname = '';
      u.search = '';
      return u.toString().replace(/\/$/, '');
    } catch {
      return '';
    }
  }

  public getServerUrl(): string {
    return this.serverUrl;
  }

  public setServerUrl(url: string): void {
    const trimmed = url.trim();
    if (trimmed) this.serverUrl = trimmed;
  }

  public async fetchPublicRooms(): Promise<PublicRoomSummary[]> {
    const base = MultiplayerClient.getHttpBaseFromWs(this.serverUrl);
    const resp = await fetch(`${base}/api/rooms`);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = (await resp.json()) as { rooms?: PublicRoomSummary[] };
    return data.rooms ?? [];
  }

  public async fetchLanRooms(): Promise<LanRoomSummary[]> {
    const base = MultiplayerClient.getHttpBaseFromWs(this.serverUrl);
    const resp = await fetch(`${base}/api/lan-rooms`);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = (await resp.json()) as { rooms?: LanRoomSummary[] };
    return data.rooms ?? [];
  }

  public async fetchLanInfo(): Promise<LanInfo | null> {
    try {
      const base = MultiplayerClient.getHttpBaseFromWs(this.serverUrl);
      const resp = await fetch(`${base}/api/lan-info`);
      if (!resp.ok) return null;
      return (await resp.json()) as LanInfo;
    } catch {
      return null;
    }
  }

  public connect(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }
    this.disconnect(false);
    this.status = 'connecting';
    this.lastError = null;
    this.onStatusChange?.('connecting', null);

    return new Promise((resolve, reject) => {
      try {
        const sock = new WebSocket(this.serverUrl);
        this.ws = sock;
        let settled = false;

        sock.onopen = () => {
          this.status = 'connected';
          this.lastError = null;
          this.onStatusChange?.('connected', null);
          if (!settled) {
            settled = true;
            resolve();
          }
        };

        sock.onmessage = (ev) => {
          this.handleMessage(String(ev.data));
        };

        sock.onerror = () => {
          const errMsg = `Could not connect to multiplayer server at ${this.serverUrl}`;
          this.status = 'error';
          this.lastError = errMsg;
          this.onStatusChange?.('error', errMsg);
          if (!settled) {
            settled = true;
            reject(new Error(errMsg));
          }
        };

        sock.onclose = () => {
          if (this.ws === sock) {
            this.ws = null;
            this.status = 'disconnected';
            this.onStatusChange?.('disconnected', this.lastError);
          }
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to open WebSocket';
        this.status = 'error';
        this.lastError = msg;
        this.onStatusChange?.('error', msg);
        reject(new Error(msg));
      }
    });
  }

  public disconnect(clearRoom = true): void {
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore close errors
      }
      this.ws = null;
    }
    this.status = 'disconnected';
    if (clearRoom) {
      this.room = null;
      this.onRoomState?.(null);
    }
    this.onStatusChange?.('disconnected', null);
  }

  public send(msg: ClientWsMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  public createRoom(opts: {
    playerName: string;
    gameMode?: GameModeId;
    scenarioId: ScenarioId;
    difficulty: DifficultyId;
    aiAggression?: AiAggressionLevel;
    fogOfWarEnabled: boolean;
    historicalWarsEnabled: boolean;
    isPublic: boolean;
    customModConfig?: CustomModScenarioConfig | null;
  }): void {
    this.send({ type: 'create_room', ...opts });
  }

  public joinRoom(code: string, playerName: string): void {
    this.send({ type: 'join_room', code, playerName, clientId: this.clientId ?? undefined });
  }

  public pickCountry(countryId: number | null): void {
    this.send({ type: 'pick_country', countryId });
  }

  public setReady(ready: boolean): void {
    this.send({ type: 'set_ready', ready });
  }

  public updateRoomSettings(opts: {
    gameMode?: GameModeId;
    scenarioId?: ScenarioId;
    difficulty?: DifficultyId;
    aiAggression?: AiAggressionLevel;
    fogOfWarEnabled?: boolean;
    historicalWarsEnabled?: boolean;
    customModConfig?: CustomModScenarioConfig | null;
  }): void {
    this.send({ type: 'update_room_settings', ...opts });
  }

  public startMatch(): void {
    this.send({ type: 'start_match' });
  }

  public sendCommand(command: GameCommandPayload): void {
    this.send({ type: 'game_command', command });
  }

  public sendSnapshot(snapshotJson: string, targetClientId?: string): void {
    this.send({ type: 'sync_snapshot', snapshotJson, targetClientId });
  }

  public sendChat(text: string): void {
    this.send({ type: 'chat', text });
  }

  public leaveRoom(): void {
    this.send({ type: 'leave_room' });
    this.room = null;
    this.onRoomState?.(null);
  }

  private handleMessage(raw: string): void {
    let msg: ServerWsMessage;
    try {
      msg = JSON.parse(raw) as ServerWsMessage;
    } catch {
      return;
    }

    switch (msg.type) {
      case 'welcome':
        this.clientId = msg.clientId;
        break;
      case 'room_state':
        this.room = msg.room;
        this.onRoomState?.(msg.room);
        break;
      case 'match_started':
        this.room = msg.room;
        this.onRoomState?.(msg.room);
        this.onMatchStarted?.(msg.room);
        break;
      case 'game_command':
        this.onRemoteCommand?.(msg.event);
        break;
      case 'sync_snapshot':
        this.onSnapshotReceived?.(msg.snapshotJson, msg.fromSeq);
        break;
      case 'request_snapshot':
        this.onSnapshotRequested?.(msg.targetClientId);
        break;
      case 'chat_message':
        if (this.room) {
          this.room.chat = [...this.room.chat.slice(-59), msg.message];
          this.onRoomState?.({ ...this.room });
        }
        this.onChatMessage?.(msg.message);
        break;
      case 'error':
        this.lastError = msg.message;
        this.onStatusChange?.(this.status, msg.message);
        break;
    }
  }
}
