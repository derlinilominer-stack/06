import React, { useEffect, useRef } from 'react';
import {
  BRIDGE_ZS,
  getActiveAirfieldZones,
  getActiveBuildingFootprints,
  getActiveForestZones,
  getActiveRoadSegments,
  getActiveUrbanZones,
  hasActiveRiver,
  MAP_HALF_H,
  MAP_HALF_W,
  riverCenterX,
  roadZAtX,
} from '../game/terrain';
import { Faction, MinimapBlip, SectorState, StrategicBattleContext } from '../game/types';

interface TacticalMinimapProps {
  territoryGrid: Int8Array;
  fogGrid?: Uint8Array;
  gridCols: number;
  gridRows: number;
  sectors: SectorState[];
  blips: MinimapBlip[];
  cameraRect: { x: number; z: number; w: number; h: number };
  strategicContext?: StrategicBattleContext | null;
  playerFaction?: Faction;
  onJumpCamera: (x: number, z: number) => void;
}

function liftRgb(rgb: [number, number, number]): [number, number, number] {
  const maxC = Math.max(rgb[0], rgb[1], rgb[2], 1);
  const boost = maxC < 155 ? 155 / maxC : 1.0;
  return [
    Math.min(255, Math.round(rgb[0] * boost)),
    Math.min(255, Math.round(rgb[1] * boost)),
    Math.min(255, Math.round(rgb[2] * boost)),
  ];
}

export const TacticalMinimap: React.FC<TacticalMinimapProps> = ({
  territoryGrid,
  fogGrid,
  gridCols,
  gridRows,
  sectors,
  blips,
  cameraRect,
  strategicContext,
  playerFaction = 'NATO',
  onJumpCamera,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const w = 240;
  const h = 164;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const toMx = (wx: number) => ((wx + MAP_HALF_W) / (MAP_HALF_W * 2)) * w;
    const toMy = (wz: number) => ((wz + MAP_HALF_H) / (MAP_HALF_H * 2)) * h;
    const sx = w / (MAP_HALF_W * 2);
    const sy = h / (MAP_HALF_H * 2);

    const isCellScouted = (wx: number, wz: number): boolean => {
      if (!fogGrid || gridCols <= 0 || gridRows <= 0 || fogGrid.length !== gridCols * gridRows) {
        return true;
      }
      const c = Math.max(0, Math.min(gridCols - 1, Math.floor(((wx + MAP_HALF_W) / (MAP_HALF_W * 2)) * gridCols)));
      const r = Math.max(0, Math.min(gridRows - 1, Math.floor(((wz + MAP_HALF_H) / (MAP_HALF_H * 2)) * gridRows)));
      return fogGrid[r * gridCols + c] !== 0;
    };

    const pRgb = strategicContext ? liftRgb(strategicContext.playerColorRgb) : [56, 189, 248];
    const eRgb = strategicContext ? liftRgb(strategicContext.enemyColorRgb) : [239, 68, 68];
    const natoRgb = playerFaction === 'NATO' ? pRgb : eRgb;
    const pactRgb = playerFaction === 'PACT' ? pRgb : eRgb;
    const natoFill = `rgba(${natoRgb[0]}, ${natoRgb[1]}, ${natoRgb[2]}, 0.24)`;
    const pactFill = `rgba(${pactRgb[0]}, ${pactRgb[1]}, ${pactRgb[2]}, 0.24)`;
    const natoStroke = `rgba(${natoRgb[0]}, ${natoRgb[1]}, ${natoRgb[2]}, 0.78)`;
    const pactStroke = `rgba(${pactRgb[0]}, ${pactRgb[1]}, ${pactRgb[2]}, 0.78)`;

    // Base map tinted by dominant biome
    const biome = strategicContext?.dominantBiome ?? 'plains';
    ctx.fillStyle =
      biome === 'desert'
        ? '#302719'
        : biome === 'tundra'
          ? '#242c33'
          : biome === 'mountain'
            ? '#232629'
            : biome === 'forest'
              ? '#111b14'
              : '#162018';
    ctx.fillRect(0, 0, w, h);

    // Smooth bilinear coastlines + per-cell multi-biome tinting from GS world grid
    const waterGrid = strategicContext?.waterGrid;
    const biomeGrid = strategicContext?.biomeGrid;
    if (
      (waterGrid && gridCols > 0 && gridRows > 0 && waterGrid.length === gridCols * gridRows) ||
      (biomeGrid && gridCols > 0 && gridRows > 0 && biomeGrid.length === gridCols * gridRows)
    ) {
      const sampleSeaSmooth = (mx: number, my: number): number => {
        if (!waterGrid) return 0;
        const fx = (mx / w) * gridCols - 0.5;
        const fz = (my / h) * gridRows - 0.5;
        const c0 = Math.max(0, Math.min(gridCols - 1, Math.floor(fx)));
        const c1 = Math.max(0, Math.min(gridCols - 1, c0 + 1));
        const r0 = Math.max(0, Math.min(gridRows - 1, Math.floor(fz)));
        const r1 = Math.max(0, Math.min(gridRows - 1, r0 + 1));
        const tx = Math.max(0, Math.min(1, fx - c0));
        const tz = Math.max(0, Math.min(1, fz - r0));
        const v00 = waterGrid[r0 * gridCols + c0] ?? 0;
        const v10 = waterGrid[r0 * gridCols + c1] ?? 0;
        const v01 = waterGrid[r1 * gridCols + c0] ?? 0;
        const v11 = waterGrid[r1 * gridCols + c1] ?? 0;
        return (v00 * (1 - tx) + v10 * tx) * (1 - tz) + (v01 * (1 - tx) + v11 * tx) * tz;
      };

      const step = 2;
      for (let py = 0; py < h; py += step) {
        const br = Math.max(0, Math.min(gridRows - 1, Math.floor((py / h) * gridRows)));
        for (let px = 0; px < w; px += step) {
          const sea = sampleSeaSmooth(px + step * 0.5, py + step * 0.5);
          if (sea > 0.58) {
            ctx.fillStyle = '#153a54';
            ctx.fillRect(px, py, step, step);
          } else if (sea > 0.42) {
            ctx.fillStyle = '#20556e';
            ctx.fillRect(px, py, step, step);
          } else if (biomeGrid) {
            const bc = Math.max(0, Math.min(gridCols - 1, Math.floor((px / w) * gridCols)));
            const cellBiome = biomeGrid[br * gridCols + bc];
            if (cellBiome && cellBiome !== biome) {
              ctx.fillStyle =
                cellBiome === 'desert'
                  ? '#302719'
                  : cellBiome === 'tundra'
                    ? '#242c33'
                    : cellBiome === 'mountain'
                      ? '#282c30'
                      : cellBiome === 'forest'
                        ? '#111b14'
                        : '#162018';
              ctx.fillRect(px, py, step, step);
            }
          }
        }
      }
    }

    // Real-time territory grid ownership overlay
    if (gridCols > 0 && gridRows > 0 && territoryGrid.length === gridCols * gridRows) {
      const cw = w / gridCols;
      const ch = h / gridRows;
      for (let r = 0; r < gridRows; r++) {
        for (let c = 0; c < gridCols; c++) {
          const val = territoryGrid[r * gridCols + c];
          if (val === 1) {
            ctx.fillStyle = natoFill;
            ctx.fillRect(c * cw, r * ch, cw + 0.5, ch + 0.5);
          } else if (val === -1) {
            ctx.fillStyle = pactFill;
            ctx.fillRect(c * cw, r * ch, cw + 0.5, ch + 0.5);
          }
        }
      }

      // Real International Borders from GS Vector Polygons (with cell frontier fallback)
      const borders = strategicContext?.linkedBorders;
      if (borders && borders.length > 0) {
        ctx.save();
        ctx.lineWidth = 1;
        for (const seg of borders) {
          ctx.strokeStyle = seg.isHostile ? 'rgba(248, 113, 113, 0.85)' : 'rgba(226, 232, 240, 0.58)';
          ctx.beginPath();
          ctx.moveTo(toMx(seg.x1), toMy(seg.z1));
          ctx.lineTo(toMx(seg.x2), toMy(seg.z2));
          ctx.stroke();
        }
        ctx.restore();
      } else {
        ctx.lineWidth = 1;
        for (let r = 0; r < gridRows; r++) {
          for (let c = 0; c < gridCols; c++) {
            const val = territoryGrid[r * gridCols + c];
            if (val === 0) continue;
            ctx.strokeStyle = val === 1 ? natoStroke : pactStroke;
            const px = c * cw;
            const py = r * ch;
            if (c + 1 < gridCols && territoryGrid[r * gridCols + (c + 1)] !== val) {
              ctx.beginPath();
              ctx.moveTo(px + cw, py);
              ctx.lineTo(px + cw, py + ch);
              ctx.stroke();
            }
            if (r + 1 < gridRows && territoryGrid[(r + 1) * gridCols + c] !== val) {
              ctx.beginPath();
              ctx.moveTo(px, py + ch);
              ctx.lineTo(px + cw, py + ch);
              ctx.stroke();
            }
          }
        }
      }
    }

    // Active biome forest zones
    ctx.fillStyle = 'rgba(38, 66, 38, 0.78)';
    for (const fz of getActiveForestZones()) {
      ctx.beginPath();
      ctx.arc(toMx(fz.x), toMy(fz.z), fz.radius * sx, 0, Math.PI * 2);
      ctx.fill();
    }

    // Dynamic Urban Zones (Cities & Villages projected 1:1 from GS)
    const urbanZones = getActiveUrbanZones();
    ctx.fillStyle = 'rgba(72, 78, 84, 0.55)';
    for (const u of urbanZones) {
      ctx.fillRect(
        toMx(u.x - u.halfW),
        toMy(u.z - u.halfD),
        u.halfW * 2 * sx,
        u.halfD * 2 * sy,
      );
    }

    // Dynamic Airbase Aprons & Runways
    for (const af of getActiveAirfieldZones()) {
      ctx.fillStyle = '#383e44';
      ctx.fillRect(
        toMx(af.x - af.halfW),
        toMy(af.z - af.halfD),
        af.halfW * 2 * sx,
        af.halfD * 2 * sy,
      );
      ctx.fillStyle = '#1e2226';
      ctx.fillRect(
        toMx(af.x - af.halfW * 0.85),
        toMy(af.z - af.halfD * 0.25),
        af.halfW * 1.7 * sx,
        af.halfD * 0.5 * sy,
      );
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.55)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(toMx(af.x - af.halfW * 0.8), toMy(af.z));
      ctx.lineTo(toMx(af.x + af.halfW * 0.8), toMy(af.z));
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Linked Nuclear Complexes & Naval Dockyards
    if (strategicContext?.linkedLandmarks) {
      for (const lm of strategicContext.linkedLandmarks) {
        if (lm.kind === 'NUCLEAR') {
          ctx.fillStyle = 'rgba(245, 158, 11, 0.32)';
          ctx.fillRect(toMx(lm.rtsX - 42), toMy(lm.rtsZ - 32), 84 * sx, 64 * sy);
        } else if (lm.kind === 'DOCKYARD') {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.32)';
          ctx.fillRect(toMx(lm.rtsX - 42), toMy(lm.rtsZ - 26), 84 * sx, 52 * sy);
        }
      }
    } else if (!strategicContext || strategicContext.landmarks.hasNuclearSite) {
      ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
      ctx.fillRect(toMx(242), toMy(-324), 146 * sx, 106 * sy);
    }

    // River (when theater has an active river)
    const showRiver = hasActiveRiver();
    if (showRiver) {
      ctx.strokeStyle = '#255b7a';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      for (let wz = -MAP_HALF_H; wz <= MAP_HALF_H; wz += 14) {
        const rx = riverCenterX(wz);
        if (wz === -MAP_HALF_H) ctx.moveTo(toMx(rx), toMy(wz));
        else ctx.lineTo(toMx(rx), toMy(wz));
      }
      ctx.stroke();
    }

    // Road Network (dynamic theater roads or standalone highway network)
    const roadSegs = getActiveRoadSegments();
    if (roadSegs.length > 0) {
      ctx.strokeStyle = '#687078';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (const seg of roadSegs) {
        ctx.moveTo(toMx(seg.x1), toMy(seg.z1));
        ctx.lineTo(toMx(seg.x2), toMy(seg.z2));
      }
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#687078';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let wx = -MAP_HALF_W; wx <= MAP_HALF_W; wx += 24) {
        const rz = roadZAtX(wx);
        if (wx === -MAP_HALF_W) ctx.moveTo(toMx(wx), toMy(rz));
        else ctx.lineTo(toMx(wx), toMy(rz));
      }
      ctx.stroke();

      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(toMx(-480), toMy(-265));
      ctx.lineTo(toMx(530), toMy(-265));
      ctx.moveTo(toMx(-190), toMy(115));
      ctx.lineTo(toMx(210), toMy(115));
      ctx.moveTo(toMx(-510), toMy(250));
      ctx.lineTo(toMx(510), toMy(250));
      ctx.moveTo(toMx(-76), toMy(-272));
      ctx.lineTo(toMx(-76), toMy(258));
      ctx.moveTo(toMx(-436), toMy(-270));
      ctx.lineTo(toMx(-436), toMy(260));
      ctx.moveTo(toMx(430), toMy(-270));
      ctx.lineTo(toMx(430), toMy(260));
      ctx.stroke();
    }

    // River Bridges
    if (showRiver) {
      ctx.fillStyle = '#9aa3aa';
      for (const bz of BRIDGE_ZS) {
        const rx = riverCenterX(bz);
        ctx.fillRect(toMx(rx) - 3.5, toMy(bz) - 1.8, 7, 3.6);
      }
    }

    // Active Buildings
    ctx.fillStyle = '#94a3b8';
    for (const b of getActiveBuildingFootprints()) {
      ctx.fillRect(
        toMx(b.x - b.halfW),
        toMy(b.z - b.halfD),
        Math.max(1.5, b.halfW * 2 * sx),
        Math.max(1.5, b.halfD * 2 * sy),
      );
    }

    // Linked Naval Fleets (hidden below fog later if unscouted)
    if (strategicContext?.linkedNavies) {
      for (const nav of strategicContext.linkedNavies) {
        if (nav.side !== 'PLAYER' && !isCellScouted(nav.rtsX, nav.rtsZ)) continue;
        const nx = toMx(nav.rtsX);
        const ny = toMy(nav.rtsZ);
        ctx.fillStyle =
          nav.side === 'PLAYER'
            ? `rgb(${pRgb[0]}, ${pRgb[1]}, ${pRgb[2]})`
            : nav.side === 'ENEMY'
              ? `rgb(${eRgb[0]}, ${eRgb[1]}, ${eRgb[2]})`
              : '#cbd5e1';
        ctx.fillRect(nx - 2.4, ny - 1.4, 4.8, 2.8);
      }
    }

    // FULL RTS Fog of War Shroud over Unscouted Sectors (covers terrain, buildings & coastlines)
    if (fogGrid && gridCols > 0 && gridRows > 0 && fogGrid.length === gridCols * gridRows) {
      const cw = w / gridCols;
      const ch = h / gridRows;
      ctx.fillStyle = 'rgba(5, 8, 14, 0.96)';
      for (let r = 0; r < gridRows; r++) {
        for (let c = 0; c < gridCols; c++) {
          if (fogGrid[r * gridCols + c] === 0) {
            ctx.fillRect(c * cw, r * ch, cw + 0.6, ch + 0.6);
          }
        }
      }
    }

    // Strategic Sectors (hidden if inside unscouted foreign fog)
    for (const sec of sectors) {
      if (sec.owner !== playerFaction && !isCellScouted(sec.x, sec.z)) continue;
      const stroke =
        sec.owner === 'NATO'
          ? natoStroke
          : sec.owner === 'PACT'
            ? pactStroke
            : 'rgba(250, 204, 21, 0.72)';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(toMx(sec.x), toMy(sec.z), sec.radius * sx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = stroke;
      ctx.fillRect(toMx(sec.x) - 1.5, toMy(sec.z) - 1.5, 3, 3);
    }

    // Unit Blips (using exact owning country colorRgb when available)
    for (const b of blips) {
      const bx = toMx(b.x);
      const by = toMy(b.z);
      const cRgb = b.colorRgb ? liftRgb(b.colorRgb) : null;
      ctx.fillStyle = b.selected
        ? '#fde047'
        : cRgb
          ? `rgb(${cRgb[0]}, ${cRgb[1]}, ${cRgb[2]})`
          : b.faction === 'NEUTRAL'
            ? '#94a3b8'
            : b.faction === 'NATO'
              ? `rgb(${natoRgb[0]}, ${natoRgb[1]}, ${natoRgb[2]})`
              : `rgb(${pactRgb[0]}, ${pactRgb[1]}, ${pactRgb[2]})`;
      if (b.category === 'HEL') {
        ctx.beginPath();
        ctx.moveTo(bx, by - 2.4);
        ctx.lineTo(bx + 2.4, by + 2);
        ctx.lineTo(bx - 2.4, by + 2);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(bx - 1.7, by - 1.7, 3.4, 3.4);
      }
    }

    // Camera Viewport Reticle
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.85)';
    ctx.lineWidth = 1;
    const cw = cameraRect.w * sx;
    const ch = cameraRect.h * sy;
    ctx.strokeRect(toMx(cameraRect.x) - cw / 2, toMy(cameraRect.z) - ch / 2, cw, ch);
  }, [territoryGrid, fogGrid, gridCols, gridRows, sectors, blips, cameraRect, strategicContext, playerFaction]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const wx = nx * (MAP_HALF_W * 2) - MAP_HALF_W;
    const wz = ny * (MAP_HALF_H * 2) - MAP_HALF_H;
    onJumpCamera(wx, wz);
  };

  return (
    <div className="bg-[#0b1015]/95 border border-slate-400/20 rounded-sm p-1.5 shadow-xl pointer-events-auto">
      <div className="flex items-center justify-between px-1 pb-1 text-[10px] font-mono-tabular text-slate-400 tracking-wider uppercase">
        <span>Tactical Radar</span>
        <span>
          {strategicContext?.landmarks.hasCoastline ? 'COAST · ' : ''}
          {strategicContext?.dominantBiome?.toUpperCase() ?? 'THEATER'}
        </span>
      </div>
      <canvas
        ref={canvasRef}
        width={w}
        height={h}
        onClick={handleClick}
        className="block rounded-xs cursor-crosshair border border-white/10"
      />
    </div>
  );
};
