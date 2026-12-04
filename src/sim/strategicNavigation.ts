// ============================================================================
// strategicNavigation.ts — 1:1 Mirror of StrategicNavigation.cs & LandPath
// Provides:
//   - Country adjacency graph derived from WorldMapGrid borders
//   - Land A* over country centroids (never crosses neutral third nations)
//   - Water A* over ocean navgrid (with coastal buffer cost) for amphibious paths
//   - Contiguous land-route checks & coastal port / landing waypoint lookup
// ============================================================================

import { WORLD_HEIGHT, WORLD_WIDTH } from './countryGeoData';
import type { Vec3 } from './types';
import { WorldMapGrid } from './worldMapGrid';

export class StrategicNavigation {
  public readonly adjacency = new Map<number, Set<number>>();
  private readonly seaW = 160;
  private readonly seaH = 60;
  private readonly seaWalkable: Uint8Array;
  private readonly seaCost: Float32Array;
  private cachedOwnershipVersion = -1;

  // Preallocated scratch buffers for zero-GC land A*
  private readonly navW: number;
  private readonly navH: number;
  private readonly landWalkable: Uint8Array;
  private readonly landG: Float32Array;
  private readonly landF: Float32Array;
  private readonly landCame: Int32Array;
  private readonly landClosed: Uint8Array;
  private readonly landHeap: Int32Array;
  private readonly traverseCache = new Int8Array(4096);

  // Preallocated scratch buffers for zero-GC sea A*
  private readonly seaG: Float32Array;
  private readonly seaF: Float32Array;
  private readonly seaCame: Int32Array;
  private readonly seaClosed: Uint8Array;
  private readonly seaHeap: Int32Array;

  constructor(private readonly grid: WorldMapGrid) {
    this.seaWalkable = new Uint8Array(this.seaW * this.seaH);
    this.seaCost = new Float32Array(this.seaW * this.seaH);
    this.navW = Math.min(320, this.grid.gridW);
    this.navH = Math.min(120, this.grid.gridH);
    const navTotal = this.navW * this.navH;
    this.landWalkable = new Uint8Array(navTotal);
    this.landG = new Float32Array(navTotal);
    this.landF = new Float32Array(navTotal);
    this.landCame = new Int32Array(navTotal);
    this.landClosed = new Uint8Array(navTotal);
    this.landHeap = new Int32Array(navTotal * 2);

    const seaTotal = this.seaW * this.seaH;
    this.seaG = new Float32Array(seaTotal);
    this.seaF = new Float32Array(seaTotal);
    this.seaCame = new Int32Array(seaTotal);
    this.seaClosed = new Uint8Array(seaTotal);
    this.seaHeap = new Int32Array(seaTotal * 2);

    this.buildStaticSeaGrid();
    this.refreshGraph();
  }

  public ensureFresh(): void {
    if (this.cachedOwnershipVersion !== this.grid.structuralVersion) {
      this.refreshGraph();
    }
  }

  private buildStaticSeaGrid(): void {
    const w = this.grid.gridW;
    const h = this.grid.gridH;
    const scaleX = w / this.seaW;
    const scaleY = h / this.seaH;
    for (let sy = 0; sy < this.seaH; sy++) {
      const gy0 = Math.floor(sy * scaleY);
      const gy1 = Math.min(h - 1, Math.floor((sy + 1) * scaleY));
      for (let sx = 0; sx < this.seaW; sx++) {
        const gx0 = Math.floor(sx * scaleX);
        const gx1 = Math.min(w - 1, Math.floor((sx + 1) * scaleX));
        let oceanCount = 0;
        let total = 0;
        for (let gy = gy0; gy <= gy1; gy++) {
          const row = gy * w;
          for (let gx = gx0; gx <= gx1; gx++) {
            total++;
            if (this.grid.landMask[row + gx] === 0) oceanCount++;
          }
        }
        const sIdx = sy * this.seaW + sx;
        this.seaWalkable[sIdx] = oceanCount >= Math.max(1, Math.floor(total * 0.4)) ? 1 : 0;
      }
    }

    // Coastal proximity penalty so ships hug realistic shipping lanes without clipping tips
    this.seaCost.fill(1.0);
    for (let sy = 0; sy < this.seaH; sy++) {
      for (let sx = 0; sx < this.seaW; sx++) {
        const sIdx = sy * this.seaW + sx;
        if (this.seaWalkable[sIdx] === 0) {
          this.seaCost[sIdx] = 999;
          continue;
        }
        let nearLand = false;
        for (let dy = -1; dy <= 1 && !nearLand; dy++) {
          const ny = sy + dy;
          if (ny < 0 || ny >= this.seaH) continue;
          const nRow = ny * this.seaW;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = (sx + dx + this.seaW) % this.seaW;
            if (this.seaWalkable[nRow + nx] === 0) {
              nearLand = true;
              break;
            }
          }
        }
        this.seaCost[sIdx] = nearLand ? 1.35 : 1.0;
      }
    }
  }

  public refreshGraph(): void {
    this.adjacency.clear();
    const gridNbrs = this.grid.getNeighborsMap();
    for (const [cid, set] of gridNbrs.entries()) {
      this.adjacency.set(cid, new Set(set));
    }
    for (const c of this.grid.getAllCountries()) {
      if (c.pixelCount > 0 && !this.adjacency.has(c.id)) {
        this.adjacency.set(c.id, new Set());
      }
    }
    this.cachedOwnershipVersion = this.grid.structuralVersion;
  }

  private link(a: number, b: number): void {
    let sa = this.adjacency.get(a);
    if (!sa) {
      sa = new Set();
      this.adjacency.set(a, sa);
    }
    sa.add(b);
    let sb = this.adjacency.get(b);
    if (!sb) {
      sb = new Set();
      this.adjacency.set(b, sb);
    }
    sb.add(a);
  }

  public getNeighbors(countryId: number): number[] {
    this.ensureFresh();
    return Array.from(this.adjacency.get(countryId) ?? []);
  }

  public areAdjacent(a: number, b: number): boolean {
    this.ensureFresh();
    return this.adjacency.get(a)?.has(b) ?? false;
  }

  // Country-level A* checking if a land route exists through allowed countries
  public findLandCountryChain(
    fromCountryId: number,
    toCountryId: number,
    canTraverse: (countryId: number) => boolean
  ): number[] | null {
    this.ensureFresh();
    if (fromCountryId < 0 || toCountryId < 0) return null;
    if (fromCountryId === toCountryId) return [fromCountryId];
    if (!canTraverse(fromCountryId) || !canTraverse(toCountryId)) return null;

    const open: number[] = [fromCountryId];
    const cameFrom = new Map<number, number>();
    const gScore = new Map<number, number>([[fromCountryId, 0]]);
    const fScore = new Map<number, number>();

    const targetCap = this.grid.getCountry(toCountryId)?.capitalWorld ?? { x: 0, y: 0, z: 0 };
    const heuristic = (cid: number): number => {
      const c = this.grid.getCountry(cid)?.capitalWorld;
      if (!c) return 0;
      return Math.hypot(c.x - targetCap.x, c.z - targetCap.z);
    };
    fScore.set(fromCountryId, heuristic(fromCountryId));
    const closed = new Set<number>();

    while (open.length > 0) {
      let bestIdx = 0;
      let bestF = fScore.get(open[0]) ?? Infinity;
      for (let i = 1; i < open.length; i++) {
        const f = fScore.get(open[i]) ?? Infinity;
        if (f < bestF) {
          bestF = f;
          bestIdx = i;
        }
      }
      const current = open.splice(bestIdx, 1)[0];
      if (current === toCountryId) {
        const chain: number[] = [current];
        let cur = current;
        while (cameFrom.has(cur)) {
          cur = cameFrom.get(cur)!;
          chain.unshift(cur);
        }
        return chain;
      }
      closed.add(current);

      const curPos = this.grid.getCountry(current)?.capitalWorld ?? { x: 0, y: 0, z: 0 };
      const nbrs = this.adjacency.get(current);
      if (!nbrs) continue;
      for (const next of nbrs) {
        if (closed.has(next) || !canTraverse(next)) continue;
        const nextPos = this.grid.getCountry(next)?.capitalWorld ?? { x: 0, y: 0, z: 0 };
        const tentativeG = (gScore.get(current) ?? Infinity) + Math.hypot(nextPos.x - curPos.x, nextPos.z - curPos.z);
        if (tentativeG < (gScore.get(next) ?? Infinity)) {
          cameFrom.set(next, current);
          gScore.set(next, tentativeG);
          fScore.set(next, tentativeG + heuristic(next));
          if (!open.includes(next)) open.push(next);
        }
      }
    }
    return null;
  }

  public hasContiguousLandRoute(
    fromPos: Vec3,
    toPos: Vec3,
    canTraverse: (countryId: number) => boolean
  ): boolean {
    const startCountry = this.grid.getCountryIdAtWorldPoint(fromPos);
    const endCountry = this.grid.getCountryIdAtWorldPoint(toPos);
    if (startCountry < 0 || endCountry < 0) return false;
    return this.findLandCountryChain(startCountry, endCountry, canTraverse) !== null;
  }

  // Verifies that every sampled pixel on the straight segment between a and b is traversable land
  public hasClearLandLine(
    a: Vec3,
    b: Vec3,
    canTraverse: (countryId: number) => boolean
  ): boolean {
    const pA = this.grid.worldToPixel(a);
    const pB = this.grid.worldToPixel(b);
    const distPx = Math.hypot(pB.px - pA.px, pB.py - pA.py);
    const steps = Math.max(4, Math.ceil(distPx * 1.25));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const wx = a.x + (b.x - a.x) * t;
      const wz = a.z + (b.z - a.z) * t;
      const pt = { x: wx, y: 0, z: wz };
      const owner = this.grid.getCountryIdAtWorldPoint(pt);
      if (owner < 0) {
        if (!(this.grid.blankWorld && this.grid.isLandAtWorldPoint(pt) && canTraverse(-1))) {
          return false;
        }
      } else if (!canTraverse(owner)) {
        return false;
      }
    }
    return true;
  }

  // Pixel-grid constrained A* so ground divisions NEVER cut through neutral countries or oceans
  public findLandPath(
    fromPos: Vec3,
    toPos: Vec3,
    canTraverse: (countryId: number) => boolean
  ): Vec3[] {
    const startCountry = this.grid.getCountryIdAtWorldPoint(fromPos);
    const endCountry = this.grid.getCountryIdAtWorldPoint(toPos);
    const startUnclaimed = startCountry < 0 && this.grid.blankWorld && this.grid.isLandAtWorldPoint(fromPos);
    const endUnclaimed = endCountry < 0 && this.grid.blankWorld && this.grid.isLandAtWorldPoint(toPos);
    if (startCountry < 0 && !startUnclaimed) return [];
    if (endCountry < 0 && !endUnclaimed) return [];

    // Memoize canTraverse per country ID for this query (eliminates hundreds of thousands of alliance checks)
    this.traverseCache.fill(0);
    let overflowCache: Map<number, boolean> | null = null;
    const allow = (cid: number): boolean => {
      if (cid < 0) return this.grid.blankWorld && canTraverse(-1);
      if (cid < 4096) {
        const cached = this.traverseCache[cid];
        if (cached !== 0) return cached === 2;
        const ok = canTraverse(cid);
        this.traverseCache[cid] = ok ? 2 : 1;
        return ok;
      }
      if (!overflowCache) overflowCache = new Map();
      let ok = overflowCache.get(cid);
      if (ok === undefined) {
        ok = canTraverse(cid);
        overflowCache.set(cid, ok);
      }
      return ok;
    };

    if (!allow(startCountry) || !allow(endCountry)) return [];

    // Fast path: direct line-of-sight over exclusively traversable sovereign/allied/hostile pixels
    if (this.hasClearLandLine(fromPos, toPos, allow)) {
      return [toPos];
    }

    let chain: number[] = [];
    if (!startUnclaimed && !endUnclaimed) {
      const foundChain = this.findLandCountryChain(startCountry, endCountry, allow);
      if (!foundChain) return [];
      chain = foundChain;
    }

    const navW = this.navW;
    const navH = this.navH;
    const gw = this.grid.gridW;
    const gh = this.grid.gridH;
    const scaleX = gw / navW;
    const scaleY = gh / navH;

    const toNav = (pos: Vec3) => {
      const { px, py } = this.grid.worldToPixel(pos);
      return {
        nx: Math.max(0, Math.min(navW - 1, Math.floor(px / scaleX))),
        ny: Math.max(0, Math.min(navH - 1, Math.floor(py / scaleY))),
      };
    };

    const startCell = toNav(fromPos);
    const goalCell = toNav(toPos);
    const startIdx = startCell.ny * navW + startCell.nx;
    const goalIdx = goalCell.ny * navW + goalCell.nx;
    if (startIdx === goalIdx) return [toPos];

    const walkable = this.landWalkable;
    const owners = this.grid.owners;
    const landMask = this.grid.landMask;
    const stepX = Math.max(1, Math.floor(scaleX * 0.5));
    const stepY = Math.max(1, Math.floor(scaleY * 0.5));
    walkable.fill(0); // 0 = unknown, 1 = blocked, 2 = walkable
    walkable[startIdx] = 2;
    walkable[goalIdx] = 2;

    const isCellWalkable = (nx: number, ny: number): boolean => {
      const idx = ny * navW + nx;
      const state = walkable[idx];
      if (state !== 0) return state === 2;
      const gy0 = Math.floor(ny * scaleY);
      const gy1 = Math.min(gh - 1, Math.floor((ny + 1) * scaleY) - 1);
      const gx0 = Math.floor(nx * scaleX);
      const gx1 = Math.min(gw - 1, Math.floor((nx + 1) * scaleX) - 1);
      let hasValid = false;
      let hasBlockedLand = false;
      for (let gy = gy0; gy <= gy1; gy += stepY) {
        const rowIn = gy * gw;
        for (let gx = gx0; gx <= gx1; gx += stepX) {
          const pxIdx = rowIn + gx;
          const owner = owners[pxIdx];
          if (owner >= 0) {
            if (allow(owner)) hasValid = true;
            else {
              hasBlockedLand = true;
              break;
            }
          } else if (this.grid.blankWorld && landMask[pxIdx] === 1) {
            if (allow(-1)) hasValid = true;
            else {
              hasBlockedLand = true;
              break;
            }
          }
        }
        if (hasBlockedLand) break;
      }
      const ok = hasValid && !hasBlockedLand;
      walkable[idx] = ok ? 2 : 1;
      return ok;
    };

    // Zero-GC binary min-heap A*
    const gScore = this.landG;
    const fScore = this.landF;
    const cameFrom = this.landCame;
    const closed = this.landClosed;
    const heap = this.landHeap;
    gScore.fill(Infinity);
    fScore.fill(Infinity);
    cameFrom.fill(-1);
    closed.fill(0);

    let heapLen = 1;
    heap[0] = startIdx;

    const gxGoal = goalCell.nx;
    const gyGoal = goalCell.ny;
    gScore[startIdx] = 0;
    fScore[startIdx] = Math.hypot(startCell.nx - gxGoal, startCell.ny - gyGoal);

    const dirDx = [-1, 1, 0, 0, -1, 1, -1, 1];
    const dirDy = [0, 0, -1, 1, -1, -1, 1, 1];
    const dirCost = [1, 1, 1, 1, 1.414, 1.414, 1.414, 1.414];

    let iterations = 0;
    const maxIter = 14000;
    let found = false;
    while (heapLen > 0 && iterations++ < maxIter) {
      const cur = heap[0];
      heapLen--;
      if (heapLen > 0) {
        heap[0] = heap[heapLen];
        let idx = 0;
        while (true) {
          const left = idx * 2 + 1;
          const right = left + 1;
          let smallest = idx;
          if (left < heapLen && fScore[heap[left]] < fScore[heap[smallest]]) smallest = left;
          if (right < heapLen && fScore[heap[right]] < fScore[heap[smallest]]) smallest = right;
          if (smallest === idx) break;
          const tmp = heap[idx];
          heap[idx] = heap[smallest];
          heap[smallest] = tmp;
          idx = smallest;
        }
      }

      if (cur === goalIdx) {
        found = true;
        break;
      }
      if (closed[cur]) continue;
      closed[cur] = 1;

      const cx = cur % navW;
      const cy = (cur - cx) / navW;
      for (let d = 0; d < 8; d++) {
        const ddx = dirDx[d];
        const ddy = dirDy[d];
        const nx = cx + ddx;
        const ny = cy + ddy;
        if (nx < 0 || nx >= navW || ny < 0 || ny >= navH) continue;
        const nIdx = ny * navW + nx;
        if (closed[nIdx] || !isCellWalkable(nx, ny)) continue;

        if (ddx !== 0 && ddy !== 0) {
          if (!isCellWalkable(nx, cy) || !isCellWalkable(cx, ny)) continue;
        }

        const tentG = gScore[cur] + dirCost[d];
        if (tentG < gScore[nIdx]) {
          cameFrom[nIdx] = cur;
          gScore[nIdx] = tentG;
          fScore[nIdx] = tentG + Math.hypot(nx - gxGoal, ny - gyGoal);
          if (heapLen < heap.length) {
            let hIdx = heapLen++;
            heap[hIdx] = nIdx;
            while (hIdx > 0) {
              const parent = (hIdx - 1) >> 1;
              if (fScore[heap[parent]] <= fScore[heap[hIdx]]) break;
              const tmp = heap[parent];
              heap[parent] = heap[hIdx];
              heap[hIdx] = tmp;
              hIdx = parent;
            }
          }
        }
      }
    }

    if (found) {
      const rawWorld: Vec3[] = [];
      let p = goalIdx;
      while (p !== -1 && p !== startIdx) {
        const nx = p % navW;
        const ny = (p - nx) / navW;
        const gx = Math.min(gw - 1, Math.floor((nx + 0.5) * scaleX));
        const gy = Math.min(gh - 1, Math.floor((ny + 0.5) * scaleY));
        rawWorld.push(this.grid.pixelToWorld(gx, gy));
        p = cameFrom[p];
      }
      rawWorld.reverse();
      if (rawWorld.length > 0) rawWorld[rawWorld.length - 1] = toPos;

      const smoothed: Vec3[] = [];
      let anchor = fromPos;
      let i = 0;
      while (i < rawWorld.length) {
        let furthest = i;
        const limit = Math.min(rawWorld.length - 1, i + 18);
        for (let j = limit; j > i; j--) {
          if (this.hasClearLandLine(anchor, rawWorld[j], allow)) {
            furthest = j;
            break;
          }
        }
        smoothed.push(rawWorld[furthest]);
        anchor = rawWorld[furthest];
        i = furthest + 1;
      }
      return smoothed;
    }

    // Strict fallback: border-point routing
    const waypoints: Vec3[] = [];
    for (let i = 0; i < chain.length - 1; i++) {
      const borderPts = this.grid.getBorderPointsBetween(chain[i], chain[i + 1], 10);
      if (borderPts.length > 0) {
        const ref = waypoints.length > 0 ? waypoints[waypoints.length - 1] : fromPos;
        let best = borderPts[0];
        let bestD = Infinity;
        for (const pt of borderPts) {
          const d = Math.hypot(pt.x - ref.x, pt.z - ref.z);
          if (d < bestD) {
            bestD = d;
            best = pt;
          }
        }
        waypoints.push(best);
      }
    }
    waypoints.push(toPos);
    return waypoints;
  }

  // Nearest ocean cell to a given world position (used for embark/disembark ports)
  public getCoastalPortPoint(worldPos: Vec3): Vec3 | null {
    const start = this.worldToSeaCell(worldPos);
    const maxR = 14;
    let bestSx = -1;
    let bestSy = -1;
    let bestDist = Infinity;
    for (let r = 0; r <= maxR; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
          const sx = (start.sx + dx + this.seaW) % this.seaW;
          const sy = start.sy + dy;
          if (sy < 0 || sy >= this.seaH) continue;
          if (this.seaWalkable[sy * this.seaW + sx] === 1) {
            const d = dx * dx + dy * dy;
            if (d < bestDist) {
              bestDist = d;
              bestSx = sx;
              bestSy = sy;
            }
          }
        }
      }
      if (bestSx >= 0) break;
    }
    return bestSx >= 0 ? this.seaCellToWorld(bestSx, bestSy) : null;
  }

  // Water A* across ocean grid (wraps east-west at dateline!) using binary min-heap
  public findSeaPath(fromPos: Vec3, toPos: Vec3): Vec3[] {
    const portA = this.getCoastalPortPoint(fromPos);
    const portB = this.getCoastalPortPoint(toPos);
    if (!portA || !portB) return [];

    const start = this.worldToSeaCell(portA);
    const goal = this.worldToSeaCell(portB);
    const startIdx = start.sy * this.seaW + start.sx;
    const goalIdx = goal.sy * this.seaW + goal.sx;
    if (startIdx === goalIdx) return [portA, toPos];

    const gScore = this.seaG;
    const fScore = this.seaF;
    const cameFrom = this.seaCame;
    const closed = this.seaClosed;
    const heap = this.seaHeap;

    gScore.fill(Infinity);
    fScore.fill(Infinity);
    cameFrom.fill(-1);
    closed.fill(0);

    const halfSeaW = this.seaW * 0.5;
    const gxGoal = goal.sx;
    const gyGoal = goal.sy;
    const heur = (sx: number, sy: number): number => {
      let dx = Math.abs(sx - gxGoal);
      if (dx > halfSeaW) dx = this.seaW - dx;
      const dy = sy - gyGoal;
      return Math.hypot(dx, dy);
    };

    gScore[startIdx] = 0;
    fScore[startIdx] = heur(start.sx, start.sy);
    let heapLen = 1;
    heap[0] = startIdx;

    const dirDx = [-1, 1, 0, 0, -1, 1, -1, 1];
    const dirDy = [0, 0, -1, 1, -1, -1, 1, 1];
    const dirCost = [1, 1, 1, 1, 1.414, 1.414, 1.414, 1.414];

    let iterations = 0;
    const maxIter = 5000;
    while (heapLen > 0 && iterations++ < maxIter) {
      const cur = heap[0];
      heapLen--;
      if (heapLen > 0) {
        heap[0] = heap[heapLen];
        let idx = 0;
        while (true) {
          const left = idx * 2 + 1;
          const right = left + 1;
          let smallest = idx;
          if (left < heapLen && fScore[heap[left]] < fScore[heap[smallest]]) smallest = left;
          if (right < heapLen && fScore[heap[right]] < fScore[heap[smallest]]) smallest = right;
          if (smallest === idx) break;
          const tmp = heap[idx];
          heap[idx] = heap[smallest];
          heap[smallest] = tmp;
          idx = smallest;
        }
      }

      if (cur === goalIdx) {
        const raw: Vec3[] = [];
        let p = cur;
        while (p !== -1) {
          const sx = p % this.seaW;
          const sy = (p - sx) / this.seaW;
          raw.push(this.seaCellToWorld(sx, sy));
          p = cameFrom[p];
        }
        raw.reverse();
        const smoothed: Vec3[] = [portA];
        for (let i = 2; i < raw.length - 1; i += 3) {
          smoothed.push(raw[i]);
        }
        smoothed.push(portB, toPos);
        return smoothed;
      }
      if (closed[cur]) continue;
      closed[cur] = 1;

      const cx = cur % this.seaW;
      const cy = (cur - cx) / this.seaW;
      for (let d = 0; d < 8; d++) {
        const nx = (cx + dirDx[d] + this.seaW) % this.seaW;
        const ny = cy + dirDy[d];
        if (ny < 0 || ny >= this.seaH) continue;
        const nIdx = ny * this.seaW + nx;
        if (closed[nIdx] || this.seaWalkable[nIdx] === 0) continue;

        const tentG = gScore[cur] + dirCost[d] * this.seaCost[nIdx];
        if (tentG < gScore[nIdx]) {
          cameFrom[nIdx] = cur;
          gScore[nIdx] = tentG;
          fScore[nIdx] = tentG + heur(nx, ny);
          if (heapLen < heap.length) {
            let hIdx = heapLen++;
            heap[hIdx] = nIdx;
            while (hIdx > 0) {
              const parent = (hIdx - 1) >> 1;
              if (fScore[heap[parent]] <= fScore[heap[hIdx]]) break;
              const tmp = heap[parent];
              heap[parent] = heap[hIdx];
              heap[hIdx] = tmp;
              hIdx = parent;
            }
          }
        }
      }
    }

    return [portA, portB, toPos];
  }

  public tryGetInvasionWaypoint(
    fromPos: Vec3,
    targetPos: Vec3,
    canTraverse: (countryId: number) => boolean
  ): { waypoints: Vec3[]; isNaval: boolean } {
    const landWaypoints = this.findLandPath(fromPos, targetPos, canTraverse);
    if (landWaypoints.length > 0) {
      return { waypoints: landWaypoints, isNaval: false };
    }
    const seaWaypoints = this.findSeaPath(fromPos, targetPos);
    return { waypoints: seaWaypoints, isNaval: seaWaypoints.length > 0 };
  }

  public isWaterWorldPoint(pos: Vec3): boolean {
    const { px, py } = this.grid.worldToPixel(pos);
    return this.grid.landMask[py * this.grid.gridW + px] === 0;
  }

  private worldToSeaCell(pos: Vec3): { sx: number; sy: number } {
    const u = Math.max(0, Math.min(0.9999, pos.x / WORLD_WIDTH + 0.5));
    const v = Math.max(0, Math.min(0.9999, pos.z / WORLD_HEIGHT + 0.5));
    return {
      sx: Math.floor(u * this.seaW),
      sy: Math.floor(v * this.seaH),
    };
  }

  private seaCellToWorld(sx: number, sy: number): Vec3 {
    const u = (sx + 0.5) / this.seaW;
    const v = (sy + 0.5) / this.seaH;
    return {
      x: (u - 0.5) * WORLD_WIDTH,
      y: 0,
      z: (v - 0.5) * WORLD_HEIGHT,
    };
  }
}
