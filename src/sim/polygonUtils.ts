// ============================================================================
// polygonUtils.ts — 2D Polygon Clipping Utilities for Historical Scenarios
// Used to draw accurate mid-country occupation lines (e.g. 1940 France Armistice
// Demarcation Line splitting Occupied Northern/Atlantic France vs Vichy Zone Libre).
// ============================================================================

export type Ring2D = number[][];
export type Poly2D = Ring2D[];
export type MultiPoly2D = Poly2D[];

function signedArea(ring: Ring2D): number {
  let area = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    area += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  }
  return area * 0.5;
}

/**
 * Sutherland-Hodgman clip of a closed [lon, lat] ring against half-plane fn(lon, lat) >= 0.
 * Returns normalized closed ring(s) or empty array if completely clipped away.
 */
export function clipRingHalfPlane(
  ring: Ring2D,
  fn: (lon: number, lat: number) => number
): Ring2D {
  if (ring.length < 3) return [];
  // Drop duplicate closing point if present before clipping
  const pts: number[][] =
    ring.length > 3 &&
    ring[0][0] === ring[ring.length - 1][0] &&
    ring[0][1] === ring[ring.length - 1][1]
      ? ring.slice(0, ring.length - 1)
      : ring.slice();

  const out: number[][] = [];
  for (let i = 0; i < pts.length; i++) {
    const cur = pts[i];
    const prev = pts[(i + pts.length - 1) % pts.length];
    const dCur = fn(cur[0], cur[1]);
    const dPrev = fn(prev[0], prev[1]);
    const inCur = dCur >= 0;
    const inPrev = dPrev >= 0;

    if (inCur !== inPrev) {
      const denom = dPrev - dCur;
      const t = Math.abs(denom) < 1e-12 ? 0.5 : dPrev / denom;
      out.push([
        prev[0] + t * (cur[0] - prev[0]),
        prev[1] + t * (cur[1] - prev[1]),
      ]);
    }
    if (inCur) {
      out.push([cur[0], cur[1]]);
    }
  }

  if (out.length < 3) return [];
  // Filter near-duplicate consecutive vertices
  const dedup: number[][] = [];
  for (const p of out) {
    const last = dedup[dedup.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 1e-6) {
      dedup.push(p);
    }
  }
  if (dedup.length < 3) return [];
  dedup.push([dedup[0][0], dedup[0][1]]);
  if (Math.abs(signedArea(dedup)) < 1e-5) return [];
  return dedup;
}

export function clipMultiPolyHalfPlane(
  polys: MultiPoly2D,
  fn: (lon: number, lat: number) => number
): MultiPoly2D {
  const result: MultiPoly2D = [];
  for (const poly of polys) {
    if (poly.length === 0) continue;
    const outer = clipRingHalfPlane(poly[0], fn);
    if (outer.length < 3) continue;
    const nextPoly: Poly2D = [outer];
    for (let h = 1; h < poly.length; h++) {
      const hole = clipRingHalfPlane(poly[h], fn);
      if (hole.length >= 3) nextPoly.push(hole);
    }
    result.push(nextPoly);
  }
  return result;
}

function getPolyCentroidLonLat(poly: Poly2D): [number, number] {
  const ring = poly[0];
  if (!ring || ring.length === 0) return [0, 0];
  let sx = 0;
  let sy = 0;
  for (const p of ring) {
    sx += p[0];
    sy += p[1];
  }
  return [sx / ring.length, sy / ring.length];
}

/**
 * Splits France (id=4) polygons into 1940 Armistice historical zones:
 * - occupiedPolys -> German Reich (0): North of Demarcation Line + Atlantic coastal strip
 * - vichyPolys -> Vichy France (156): Southern/Central Zone Libre + Corsica
 * - freePolys -> Free France (4): Overseas Southern/Tropical departments (Réunion, Mayotte)
 */
export function splitFranceFor1940Armistice(francePolys: MultiPoly2D): {
  occupiedPolys: MultiPoly2D;
  vichyPolys: MultiPoly2D;
  freePolys: MultiPoly2D;
} {
  const occupiedPolys: MultiPoly2D = [];
  const vichyPolys: MultiPoly2D = [];
  const freePolys: MultiPoly2D = [];

  // Historical Armistice Demarcation Line (June 22, 1940):
  // Runs from Spanish border east of Hendaye northwards past Bordeaux/Tours (-0.85 lon),
  // then turns eastward along Bourges -> Dole -> Geneva: lat ≈ 46.5 + 0.16 * (lon + 1.0)
  const northLineFn = (lon: number, lat: number) => lat - (46.5 + 0.16 * (lon + 1.0));
  const southLineFn = (lon: number, lat: number) => (46.5 + 0.16 * (lon + 1.0)) - lat;
  const westCoastFn = (lon: number, _lat: number) => -0.85 - lon;
  const eastInteriorFn = (lon: number, _lat: number) => lon - (-0.85);

  for (const poly of francePolys) {
    const [cx, cy] = getPolyCentroidLonLat(poly);

    // Overseas Southern Hemisphere islands (Réunion, Mayotte) remain with Free France
    if (cy < 20) {
      freePolys.push(poly);
      continue;
    }

    // Corsica (lon ~9, lat ~42) -> Vichy France
    if (cx > 8.2 && cy < 43.3) {
      vichyPolys.push(poly);
      continue;
    }

    // Small coastal Biscay islands (Île d'Oléron) -> German Occupied Zone
    if (cx < -0.85 && cy > 44.0) {
      occupiedPolys.push(poly);
      continue;
    }

    // Metropolitan France mainland polygon: partition into North + Atlantic Strip vs Zone Libre
    const northOccupied = clipMultiPolyHalfPlane([poly], northLineFn);
    occupiedPolys.push(...northOccupied);

    const southHalf = clipMultiPolyHalfPlane([poly], southLineFn);
    if (southHalf.length > 0) {
      const atlanticStrip = clipMultiPolyHalfPlane(southHalf, westCoastFn);
      occupiedPolys.push(...atlanticStrip);

      const zoneLibre = clipMultiPolyHalfPlane(southHalf, eastInteriorFn);
      vichyPolys.push(...zoneLibre);
    }
  }

  return { occupiedPolys, vichyPolys, freePolys };
}
