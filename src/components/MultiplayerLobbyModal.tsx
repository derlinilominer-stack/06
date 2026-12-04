import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Crown, Globe2, MessageSquare, Network, Play, RefreshCw, Send, Users, Wifi, X } from 'lucide-react';
import type { LanInfo, LanRoomSummary, MultiplayerClient } from '../net/multiplayerClient';
import type { PublicRoomSummary } from '../sim/multiplayerProtocol';
import { SCENARIO_LIST, SCENARIOS } from '../sim/scenarios';
import type {
  AiAggressionLevel,
  CustomModScenarioConfig,
  DifficultyId,
  GameModeId,
  RawCountryJsonEntry,
  ScenarioId,
} from '../sim/types';

interface MultiplayerLobbyModalProps {
  client: MultiplayerClient;
  rawCountries: RawCountryJsonEntry[];
  defaultScenario: ScenarioId;
  defaultDifficulty: DifficultyId;
  defaultGameMode?: GameModeId;
  defaultAiAggression?: AiAggressionLevel;
  defaultFogOfWar: boolean;
  defaultHistoricalWars: boolean;
  defaultCustomModConfig?: CustomModScenarioConfig | null;
  initialJoinCode?: string;
  onClose: () => void;
}

export const MultiplayerLobbyModal: React.FC<MultiplayerLobbyModalProps> = ({
  client,
  rawCountries,
  defaultScenario,
  defaultDifficulty,
  defaultGameMode = 'campaign',
  defaultAiAggression = 'balanced',
  defaultFogOfWar,
  defaultHistoricalWars,
  defaultCustomModConfig = null,
  initialJoinCode,
  onClose,
}) => {
  const [lobbyTab, setLobbyTab] = useState<'world' | 'lan'>('world');
  const [playerName, setPlayerName] = useState('Commander');
  const [serverUrl, setServerUrl] = useState(client.getServerUrl());
  const [joinCode, setJoinCode] = useState(initialJoinCode ?? '');
  const [createScenario, setCreateScenario] = useState<ScenarioId>(defaultScenario);
  const [createDiff, setCreateDiff] = useState<DifficultyId>(defaultDifficulty);
  const [createGameMode, setCreateGameMode] = useState<GameModeId>(defaultGameMode);
  const [createAiAggression, setCreateAiAggression] = useState<AiAggressionLevel>(defaultAiAggression);
  const [createPublic, setCreatePublic] = useState(true);
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [lanRooms, setLanRooms] = useState<LanRoomSummary[]>([]);
  const [lanInfo, setLanInfo] = useState<LanInfo | null>(null);
  const [copiedLanLink, setCopiedLanLink] = useState(false);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [chatDraft, setChatDraft] = useState('');
  const [countryQuery, setCountryQuery] = useState('');
  const [statusError, setStatusError] = useState<string | null>(client.lastError);
  const [, setLocalRev] = useState(0);

  const room = client.room;
  const selfPlayer = room?.players.find((p) => p.clientId === client.clientId) ?? null;

  useEffect(() => {
    const prevErr = client.onStatusChange;
    const prevRoom = client.onRoomState;
    client.onStatusChange = (_s, err) => {
      setStatusError(err ?? null);
      setLocalRev((r) => r + 1);
    };
    client.onRoomState = () => {
      setStatusError(null);
      setLocalRev((r) => r + 1);
    };
    return () => {
      client.onStatusChange = prevErr;
      client.onRoomState = prevRoom;
    };
  }, [client]);

  const refreshPublicRooms = async () => {
    setLoadingRooms(true);
    setStatusError(null);
    try {
      client.setServerUrl(serverUrl);
      const [pubList, lanList, info] = await Promise.all([
        client.fetchPublicRooms(),
        client.fetchLanRooms().catch(() => [] as LanRoomSummary[]),
        client.fetchLanInfo(),
      ]);
      setPublicRooms(pubList);
      setLanRooms(lanList);
      setLanInfo(info);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Unable to reach room server');
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    if (!room && typeof window !== 'undefined' && window.location.protocol !== 'file:') {
      void refreshPublicRooms();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const copyLanInvite = (code?: string) => {
    const baseUrl =
      lanInfo?.urls[0] ??
      (typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:3000');
    const url = code ? `${baseUrl}/?join=${code}` : baseUrl;
    void navigator.clipboard?.writeText(url).then(() => {
      setCopiedLanLink(true);
      setTimeout(() => setCopiedLanLink(false), 1800);
    });
  };

  const handleHostRoom = async () => {
    setStatusError(null);
    try {
      client.setServerUrl(serverUrl);
      await client.connect();
      client.createRoom({
        playerName: playerName || 'Commander',
        scenarioId: createScenario,
        difficulty: createDiff,
        gameMode: createGameMode,
        aiAggression: createAiAggression,
        fogOfWarEnabled: createGameMode === 'sandbox' ? false : defaultFogOfWar,
        historicalWarsEnabled: defaultHistoricalWars,
        isPublic: lobbyTab === 'lan' ? false : createPublic,
        customModConfig: defaultCustomModConfig,
      });
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Connection failed');
    }
  };

  const handleJoinRoom = async (codeToJoin: string) => {
    const code = codeToJoin.trim().toUpperCase();
    if (!code) {
      setStatusError('Enter a 6-character room code first.');
      return;
    }
    setStatusError(null);
    try {
      client.setServerUrl(serverUrl);
      await client.connect();
      client.joinRoom(code, playerName || 'Commander');
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Connection failed');
    }
  };

  // Compute valid nations for the active room's scenario (excluding merged minor tags)
  const availableCountries = useMemo(() => {
    const activeScen = SCENARIOS[room?.scenarioId ?? createScenario];
    const mergedAway = new Set<number>();
    for (const merger of activeScen.territoryMergers) {
      if (merger.sourceId !== merger.targetId) mergedAway.add(merger.sourceId);
    }
    const q = countryQuery.trim().toLowerCase();
    return rawCountries
      .filter((c) => !mergedAway.has(c.id))
      .map((c) => ({
        id: c.id,
        name: activeScen.countryNames[c.id] ?? c.name,
        featured: activeScen.featuredCountryIds.includes(c.id),
      }))
      .filter((c) => !q || c.name.toLowerCase().includes(q))
      .sort((a, b) => Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name));
  }, [rawCountries, room?.scenarioId, createScenario, countryQuery]);

  const getNationLabel = (cid: number | null) => {
    if (cid === null) return 'Undecided';
    const activeScen = SCENARIOS[room?.scenarioId ?? createScenario];
    return activeScen.countryNames[cid] ?? rawCountries.find((r) => r.id === cid)?.name ?? `Nation #${cid}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-1.5 sm:p-4 bg-black/70">
      <div className="w-full max-w-4xl max-h-[94dvh] sm:max-h-[88vh] bg-[#0b121c] border border-slate-600/90 rounded-sm shadow-2xl flex flex-col overflow-hidden">
        <div className="px-3 sm:px-4 py-2.5 sm:py-3 bg-[#101a28] border-b border-slate-700 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Users className="w-5 h-5 text-sky-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-xl font-bold uppercase tracking-wider text-slate-100 truncate">
                Multiplayer Theater Command
              </h2>
              <div className="text-[10px] sm:text-[11px] text-slate-400 truncate">
                Real-time WebSocket campaign synchronization across up to 12 commanders
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (room) client.leaveRoom();
              onClose();
            }}
            className="p-1 text-slate-400 hover:text-white cursor-pointer shrink-0"
            aria-label="Close Multiplayer Lobby"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 space-y-3 sm:space-y-4 text-xs">
          {statusError && (
            <div className="px-3 py-2 bg-rose-950/80 border border-rose-500/80 rounded-sm text-rose-200 font-medium">
              {statusError}
            </div>
          )}

          {!room ? (
            <div className="space-y-3">
              {/* World Multiplayer vs LAN Multiplayer Mode Tabs */}
              <div className="grid grid-cols-2 bg-[#070b12] border border-slate-800 rounded-sm overflow-hidden">
                <button
                  type="button"
                  data-testid="mp-tab-world"
                  onClick={() => {
                    setLobbyTab('world');
                    setCreatePublic(true);
                  }}
                  className={`py-2 px-3 flex items-center justify-center gap-2 font-display text-sm font-bold uppercase tracking-wider cursor-pointer border-b-2 ${
                    lobbyTab === 'world'
                      ? 'bg-[#111c2d] border-sky-400 text-sky-200'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Globe2 className="w-4 h-4 text-sky-400" /> World Multiplayer (Global Rooms)
                </button>
                <button
                  type="button"
                  data-testid="mp-tab-lan"
                  onClick={() => {
                    setLobbyTab('lan');
                    setCreatePublic(false);
                  }}
                  className={`py-2 px-3 flex items-center justify-center gap-2 font-display text-sm font-bold uppercase tracking-wider cursor-pointer border-b-2 ${
                    lobbyTab === 'lan'
                      ? 'bg-[#0e1f26] border-cyan-400 text-cyan-200'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Network className="w-4 h-4 text-cyan-400" /> LAN Multiplayer (Same Wi-Fi / Subnet)
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Left: Host or Join */}
                <div className="space-y-3 bg-[#0d1521] border border-slate-800 p-3.5 rounded-sm">
                  <div className="font-display text-sm font-bold uppercase tracking-wider text-amber-300">
                    Commander Identity &amp; WS Endpoint
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-[10px] uppercase text-slate-400">Callsign</span>
                      <input
                        type="text"
                        maxLength={24}
                        value={playerName}
                        onChange={(e) => setPlayerName(e.target.value)}
                        className="mt-1 w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-sm text-slate-100"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10px] uppercase text-slate-400">WebSocket Server</span>
                      <input
                        type="text"
                        value={serverUrl}
                        onChange={(e) => setServerUrl(e.target.value)}
                        className="mt-1 w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-sm font-mono-num text-[11px] text-sky-300"
                      />
                    </label>
                  </div>

                  {/* 1-Click LAN WS Endpoint Selector */}
                  {lanInfo && lanInfo.urls.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] uppercase text-slate-400">Quick Endpoint:</span>
                      {lanInfo.urls.map((httpUrl) => {
                        const wsUrl = `${httpUrl.replace(/^http/, 'ws')}/ws`;
                        return (
                          <button
                            key={wsUrl}
                            type="button"
                            onClick={() => setServerUrl(wsUrl)}
                            className={`px-1.5 py-0.5 rounded-sm border font-mono-num text-[10px] cursor-pointer ${
                              serverUrl === wsUrl
                                ? 'bg-cyan-600/30 border-cyan-400 text-cyan-100'
                                : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-cyan-500/60'
                            }`}
                          >
                            {wsUrl}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="pt-2 border-t border-slate-800 space-y-2">
                    <div className="font-display text-sm font-bold uppercase tracking-wider text-emerald-300">
                      {lobbyTab === 'lan' ? 'Host LAN Theater Room' : 'Host World War Room'}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block">
                        <span className="text-[10px] uppercase text-slate-400">Scenario</span>
                        <select
                          value={createScenario}
                          onChange={(e) => setCreateScenario(e.target.value as ScenarioId)}
                          className="mt-1 w-full px-2 py-1.5 bg-slate-950 border border-slate-700 rounded-sm text-slate-100"
                        >
                          {SCENARIO_LIST.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.year} — {s.title}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block">
                        <span className="text-[10px] uppercase text-slate-400">Game Mode</span>
                        <select
                          value={createGameMode}
                          onChange={(e) => setCreateGameMode(e.target.value as GameModeId)}
                          className="mt-1 w-full px-2 py-1.5 bg-slate-950 border border-slate-700 rounded-sm text-slate-100"
                        >
                          <option value="campaign">Grand Campaign</option>
                          <option value="territory">Blank World (Territory.io)</option>
                          <option value="sandbox">Sandbox Theater</option>
                        </select>
                      </label>
                      <label className="block">
                        <span className="text-[10px] uppercase text-slate-400">Difficulty</span>
                        <select
                          value={createDiff}
                          onChange={(e) => setCreateDiff(e.target.value as DifficultyId)}
                          className="mt-1 w-full px-2 py-1.5 bg-slate-950 border border-slate-700 rounded-sm text-slate-100"
                        >
                          <option value="recruit">Recruit</option>
                          <option value="commander">Commander</option>
                          <option value="marshal">Field Marshal</option>
                        </select>
                      </label>
                      <label className="block">
                        <span className="text-[10px] uppercase text-slate-400">AI Aggression</span>
                        <select
                          value={createAiAggression}
                          onChange={(e) => setCreateAiAggression(e.target.value as AiAggressionLevel)}
                          className="mt-1 w-full px-2 py-1.5 bg-slate-950 border border-slate-700 rounded-sm text-slate-100"
                        >
                          <option value="passive">Passive AI</option>
                          <option value="balanced">Balanced AI</option>
                          <option value="aggressive">Aggressive AI</option>
                          <option value="chaotic">Total War AI</option>
                        </select>
                      </label>
                    </div>
                    {lobbyTab === 'world' && (
                      <label className="flex items-center gap-2 text-slate-300 cursor-pointer pt-1">
                        <input
                          type="checkbox"
                          checked={createPublic}
                          onChange={(e) => setCreatePublic(e.target.checked)}
                          className="accent-amber-400"
                        />
                        List room in public World Multiplayer browser
                      </label>
                    )}
                    <button
                      type="button"
                      onClick={handleHostRoom}
                      className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-sm font-bold uppercase tracking-wider rounded-sm cursor-pointer"
                    >
                      {lobbyTab === 'lan' ? 'Create LAN Room' : 'Create & Host World Room'}
                    </button>
                  </div>

                  <div className="pt-2 border-t border-slate-800 space-y-2">
                    <div className="font-display text-sm font-bold uppercase tracking-wider text-sky-300">
                      Join by Room Code
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={8}
                        value={joinCode}
                        onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                        placeholder="ROOM CODE"
                        className="flex-1 px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-sm font-mono-num uppercase text-slate-100"
                      />
                      <button
                        type="button"
                        onClick={() => void handleJoinRoom(joinCode)}
                        className="px-4 py-1.5 bg-sky-600 hover:bg-sky-500 text-white font-display font-bold uppercase rounded-sm cursor-pointer"
                      >
                        Join
                      </button>
                    </div>
                  </div>
                </div>

                {/* Right: World / LAN Room Browser */}
                <div className="bg-[#0d1521] border border-slate-800 p-3.5 rounded-sm flex flex-col gap-3">
                  {/* LAN Discovery Banner */}
                  <div className="p-2.5 bg-[#0a1320] border border-cyan-500/40 rounded-sm space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-display text-xs font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                        <Network className="w-3.5 h-3.5" /> Local Area Network (LAN) Peer URLs
                      </div>
                      <button
                        type="button"
                        onClick={() => copyLanInvite()}
                        className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-sm text-[10px] font-semibold text-cyan-200 flex items-center gap-1 cursor-pointer"
                      >
                        {copiedLanLink ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        {copiedLanLink ? 'Copied' : 'Copy LAN URL'}
                      </button>
                    </div>
                    <div className="font-mono-num text-[11px] text-slate-300 flex flex-wrap gap-1.5">
                      {lanInfo && lanInfo.urls.length > 0 ? (
                        lanInfo.urls.map((u) => (
                          <span
                            key={u}
                            className="px-1.5 py-0.5 bg-slate-950 border border-slate-700/80 rounded-sm text-cyan-200 whitespace-nowrap"
                          >
                            {u}
                          </span>
                        ))
                      ) : (
                        <span>Localhost / Same-WiFi peers can connect directly via your LAN IP:3000</span>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="font-display text-sm font-bold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
                        <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                        {lobbyTab === 'lan' ? 'Active LAN Subnet Rooms' : 'World Public War Rooms'}
                      </div>
                      <button
                        type="button"
                        onClick={() => void refreshPublicRooms()}
                        className="px-2 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-sm text-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className={`w-3 h-3 ${loadingRooms ? 'animate-spin' : ''}`} /> Refresh
                      </button>
                    </div>

                    {(() => {
                      const shownList: LanRoomSummary[] =
                        lobbyTab === 'lan'
                          ? lanRooms
                          : publicRooms.map((r) => ({ ...r, isPublic: true }));
                      return (
                        <div className="min-h-[190px] max-h-[260px] overflow-y-auto divide-y divide-slate-800 border border-slate-800 bg-slate-950/60 rounded-sm">
                          {shownList.length === 0 ? (
                            <div className="p-6 text-center text-slate-500">
                              {lobbyTab === 'lan'
                                ? 'No LAN rooms detected on your subnet yet. Host a LAN room on the left.'
                                : 'No public World rooms active yet. Host a World room or enter a room code.'}
                            </div>
                          ) : (
                            shownList.map((r) => (
                              <div key={r.code} className="p-2.5 flex items-center justify-between gap-2">
                                <div>
                                  <div className="font-display text-sm font-bold text-slate-100 flex items-center gap-1.5 flex-wrap">
                                    <span>{r.hostName}&apos;s Theater</span>
                                    <span className="font-mono-num text-amber-300">[{r.code}]</span>
                                    <span className="px-1 py-[0.5px] bg-cyan-950 border border-cyan-500/50 rounded-sm text-[9px] font-mono-num text-cyan-300 uppercase">
                                      {r.isPublic ? 'WORLD' : 'LAN'}
                                    </span>
                                    {r.gameMode && (
                                      <span className="px-1 py-[0.5px] bg-slate-900 border border-slate-700 rounded-sm text-[9px] font-mono-num text-emerald-300 uppercase">
                                        {r.gameMode}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-slate-400">
                                    {SCENARIOS[r.scenarioId].year} {SCENARIOS[r.scenarioId].title} &bull; {r.playerCount} Commander(s) &bull;{' '}
                                    <span className={r.status === 'playing' ? 'text-amber-400' : 'text-emerald-400'}>
                                      {r.status.toUpperCase()}
                                    </span>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void handleJoinRoom(r.code)}
                                  className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white font-display font-bold uppercase rounded-sm cursor-pointer"
                                >
                                  Join
                                </button>
                              </div>
                            ))
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Column 1: Room Roster & Host Controls */}
              <div className="space-y-3 bg-[#0d1521] border border-slate-800 p-3 rounded-sm">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <div>
                    <div className="text-[10px] uppercase text-slate-400">Room Code</div>
                    <div className="flex items-center gap-2">
                      <div className="font-mono-num text-xl font-bold text-amber-300 tracking-widest">
                        {room.code}
                      </div>
                      <button
                        type="button"
                        onClick={() => copyLanInvite(room.code)}
                        title="Copy direct ?join= invite URL"
                        className="px-1.5 py-0.5 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-sm text-[10px] text-cyan-300 flex items-center gap-1 cursor-pointer"
                      >
                        {copiedLanLink ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        Invite
                      </button>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] uppercase text-slate-400">Scenario</div>
                    <div className="font-display text-sm font-bold text-sky-300">
                      {SCENARIOS[room.scenarioId].year} &bull; {SCENARIOS[room.scenarioId].title}
                    </div>
                  </div>
                </div>

                {selfPlayer?.isHost && (
                  <div className="space-y-2 border-b border-slate-800 pb-2.5">
                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        value={room.scenarioId}
                        onChange={(e) =>
                          client.updateRoomSettings({ scenarioId: e.target.value as ScenarioId })
                        }
                        className="px-2 py-1 bg-slate-950 border border-slate-700 rounded-sm text-slate-100"
                      >
                        {SCENARIO_LIST.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.year} {s.title}
                          </option>
                        ))}
                      </select>
                      <select
                        value={room.gameMode ?? 'campaign'}
                        onChange={(e) =>
                          client.updateRoomSettings({ gameMode: e.target.value as GameModeId })
                        }
                        className="px-2 py-1 bg-slate-950 border border-slate-700 rounded-sm text-slate-100"
                      >
                        <option value="campaign">Campaign</option>
                        <option value="territory">Blank World</option>
                        <option value="sandbox">Sandbox</option>
                      </select>
                      <select
                        value={room.difficulty}
                        onChange={(e) =>
                          client.updateRoomSettings({ difficulty: e.target.value as DifficultyId })
                        }
                        className="px-2 py-1 bg-slate-950 border border-slate-700 rounded-sm text-slate-100"
                      >
                        <option value="recruit">Recruit</option>
                        <option value="commander">Commander</option>
                        <option value="marshal">Marshal</option>
                      </select>
                      <select
                        value={room.aiAggression ?? 'balanced'}
                        onChange={(e) =>
                          client.updateRoomSettings({ aiAggression: e.target.value as AiAggressionLevel })
                        }
                        className="px-2 py-1 bg-slate-950 border border-slate-700 rounded-sm text-slate-100"
                      >
                        <option value="passive">AI: Passive</option>
                        <option value="balanced">AI: Balanced</option>
                        <option value="aggressive">AI: Aggressive</option>
                        <option value="chaotic">AI: Total War</option>
                      </select>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-slate-300">
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={room.fogOfWarEnabled}
                          onChange={(e) =>
                            client.updateRoomSettings({ fogOfWarEnabled: e.target.checked })
                          }
                          className="accent-sky-400"
                        />
                        Fog of War
                      </label>
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={room.historicalWarsEnabled}
                          onChange={(e) =>
                            client.updateRoomSettings({ historicalWarsEnabled: e.target.checked })
                          }
                          className="accent-rose-400"
                        />
                        Historical Wars
                      </label>
                    </div>
                    {room.customModConfig && (
                      <div className="px-2 py-1 bg-amber-950/60 border border-amber-500/60 rounded-sm flex items-center justify-between text-[11px] text-amber-200">
                        <span className="truncate">Custom Mod: {room.customModConfig.name}</span>
                        <button
                          type="button"
                          onClick={() => client.updateRoomSettings({ customModConfig: null })}
                          className="text-[10px] underline ml-2 cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="text-[10px] uppercase font-semibold text-slate-400">
                    Commanders ({room.players.length})
                  </div>
                  {room.players.map((p) => (
                    <div
                      key={p.clientId}
                      className="px-2.5 py-1.5 bg-slate-900 border border-slate-800 rounded-sm flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-100 flex items-center gap-1 truncate">
                          {p.isHost && <Crown className="w-3 h-3 text-amber-400 shrink-0" />}
                          {p.name}
                          {!p.connected && <span className="text-rose-400 text-[10px]">(Offline)</span>}
                        </div>
                        <div className="text-[10px] text-sky-300 truncate">{getNationLabel(p.countryId)}</div>
                      </div>
                      <span
                        className={`text-[10px] font-mono-num font-bold px-1.5 py-0.5 rounded-sm ${
                          p.ready ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {p.ready ? 'READY' : 'WAIT'}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => client.setReady(!(selfPlayer?.ready ?? false))}
                    className={`flex-1 py-2 rounded-sm font-display font-bold uppercase cursor-pointer flex items-center justify-center gap-1 ${
                      selfPlayer?.ready
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" /> {selfPlayer?.ready ? 'Ready' : 'Mark Ready'}
                  </button>
                  {selfPlayer?.isHost && (
                    <button
                      type="button"
                      onClick={() => client.startMatch()}
                      className="flex-1 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold uppercase rounded-sm cursor-pointer flex items-center justify-center gap-1"
                    >
                      <Play className="w-3.5 h-3.5" /> Launch Match
                    </button>
                  )}
                </div>
              </div>

              {/* Column 2: Nation Claim Selector */}
              <div className="bg-[#0d1521] border border-slate-800 p-3 rounded-sm flex flex-col">
                <div className="flex items-center justify-between mb-2">
                  <div className="font-display text-sm font-bold uppercase tracking-wider text-slate-100 flex items-center gap-1.5">
                    <Globe2 className="w-4 h-4 text-sky-400" /> Claim Sovereign Nation
                  </div>
                </div>
                <input
                  type="text"
                  value={countryQuery}
                  onChange={(e) => setCountryQuery(e.target.value)}
                  placeholder="Filter nations..."
                  className="mb-2 px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-sm text-slate-100"
                />
                <div className="flex-1 max-h-64 overflow-y-auto divide-y divide-slate-800/70 border border-slate-800 bg-slate-950/70 rounded-sm">
                  {availableCountries.map((c) => {
                    const claimedBy = room.players.find((p) => p.countryId === c.id);
                    const isMine = claimedBy?.clientId === client.clientId;
                    const isTaken = Boolean(claimedBy && !isMine);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        disabled={isTaken}
                        onClick={() => client.pickCountry(c.id)}
                        className={`w-full px-2.5 py-1.5 flex items-center justify-between text-left transition-colors ${
                          isMine
                            ? 'bg-emerald-500/20 text-emerald-200 cursor-pointer'
                            : isTaken
                              ? 'opacity-45 text-slate-500 cursor-not-allowed'
                              : 'hover:bg-slate-800 text-slate-200 cursor-pointer'
                        }`}
                      >
                        <span className="truncate font-medium">
                          {c.featured ? '★ ' : ''}
                          {c.name}
                        </span>
                        {claimedBy && (
                          <span className="text-[10px] font-mono-num text-amber-300 shrink-0 ml-2">
                            {claimedBy.name}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Column 3: Room Comms Chat */}
              <div className="bg-[#0d1521] border border-slate-800 p-3 rounded-sm flex flex-col">
                <div className="font-display text-sm font-bold uppercase tracking-wider text-slate-100 flex items-center gap-1.5 mb-2">
                  <MessageSquare className="w-4 h-4 text-emerald-400" /> Theater Comms
                </div>
                <div className="flex-1 max-h-64 overflow-y-auto space-y-1.5 p-2 bg-slate-950/70 border border-slate-800 rounded-sm mb-2">
                  {room.chat.length === 0 ? (
                    <div className="text-slate-500 text-center py-6">Channel open. Coordinate strategy here.</div>
                  ) : (
                    room.chat.map((m) => (
                      <div key={m.id} className="leading-snug">
                        <span className="font-semibold text-amber-300">{m.senderName}: </span>
                        <span className="text-slate-200">{m.text}</span>
                      </div>
                    ))
                  )}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!chatDraft.trim()) return;
                    client.sendChat(chatDraft);
                    setChatDraft('');
                  }}
                  className="flex gap-1.5"
                >
                  <input
                    type="text"
                    maxLength={240}
                    value={chatDraft}
                    onChange={(e) => setChatDraft(e.target.value)}
                    placeholder="Send message..."
                    className="flex-1 px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-sm text-slate-100"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-sm cursor-pointer"
                    aria-label="Send chat"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
