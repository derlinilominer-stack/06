// ============================================================================
// spaceProgram.ts — Aerospace, Launch Complexes, Satellites, ASAT & Lunar Race
// ============================================================================

import {
  CountryRecord,
  SpaceLaunchOrder,
  SpaceMissionKind,
  SpaceSatellite,
} from './types';

export interface SpaceMissionSpec {
  kind: SpaceMissionKind;
  name: string;
  costBillions: number;
  durationDays: number;
  requiresStation?: boolean;
  summary: string;
  effectShort: string;
}

export const SPACE_MISSIONS: Record<SpaceMissionKind, SpaceMissionSpec> = {
  recon_sat: {
    kind: 'recon_sat',
    name: 'Keyhole Recon Satellite',
    costBillions: 0.42,
    durationDays: 18,
    summary: 'Orbits Earth every 90 minutes, stripping Fog of War & helping detect surfaced/patrolling SSBNs.',
    effectShort: '+25% Global Intel Sweep & ASW Reveal',
  },
  gps_constellation: {
    kind: 'gps_constellation',
    name: 'PNT / GPS Navigation Network',
    costBillions: 0.65,
    durationDays: 24,
    summary: 'Precision orbital timing enhances artillery fire solutions, missile guidance, and troop coordination.',
    effectShort: '+14% Artillery/Missile DPS & +10% Speed',
  },
  asat_interceptor: {
    kind: 'asat_interceptor',
    name: 'ASAT Orbital Interceptor',
    costBillions: 0.55,
    durationDays: 12,
    summary: 'Direct-ascent anti-satellite weapon that destroys 1 rival reconnaissance or GPS satellite in orbit.',
    effectShort: 'Destroys 1 Enemy Satellite on Launch',
  },
  orbital_station: {
    kind: 'orbital_station',
    name: 'Modular Orbital Station',
    costBillions: 1.45,
    durationDays: 38,
    summary: 'Crewed microgravity laboratory accelerating defense R&D and projecting superpower prestige.',
    effectShort: '+0.45 PP/day & +14% Tech Speed',
  },
  lunar_program: {
    kind: 'lunar_program',
    name: 'Crewed Lunar Expedition',
    costBillions: 2.8,
    durationDays: 55,
    requiresStation: true,
    summary: 'Historic heavy-lift lunar landing mission establishing undisputed aerospace dominance.',
    effectShort: '+18% Stability, +15% War Support, +120 PP',
  },
  weather_balloon: {
    kind: 'weather_balloon',
    name: "Stratospheric 'Weather' Balloon",
    costBillions: 0.14,
    durationDays: 6,
    summary: 'Totally innocent meteorological balloon that drifts over rivals, stripping Fog of War until shot down.',
    effectShort: 'Global Drift Scout · +12% Intel & Diplomatic Scandal',
  },
  rods_from_god: {
    kind: 'rods_from_god',
    name: 'Project Thor: Rods from God',
    costBillions: 1.95,
    durationDays: 22,
    requiresStation: true,
    summary: 'Orbital tungsten kinetic penetrators delivering bunker-busting shockwaves with zero nuclear fallout.',
    effectShort: '+1 Kinetic Orbital Strike Charge (Zero Fallout)',
  },
  moon_base: {
    kind: 'moon_base',
    name: 'Moon Base Alpha',
    costBillions: 3.4,
    durationDays: 45,
    requiresStation: true,
    summary: 'Permanent lunar command bunker. Survive Earth annexation as a Lunar Government-in-Exile!',
    effectShort: 'Immunity to Total Annexation + +0.8 PP/day',
  },
};

export const SPACE_MISSION_LIST: SpaceMissionKind[] = [
  'weather_balloon',
  'recon_sat',
  'gps_constellation',
  'asat_interceptor',
  'orbital_station',
  'rods_from_god',
  'lunar_program',
  'moon_base',
];

export interface CountrySpaceState {
  countryId: number;
  spaceportsBuilt: number;
  orbitalResearchPct: number;
  reconSatCount: number;
  weatherBalloonCount: number;
  kineticRodsReady: number;
  gpsActive: boolean;
  stationCompleted: boolean;
  lunarCompleted: boolean;
  moonBaseCompleted: boolean;
  queue: SpaceLaunchOrder[];
}

export class SpaceProgramManager {
  public readonly states = new Map<number, CountrySpaceState>();
  public satellites: SpaceSatellite[] = [];
  private nextId = 1;

  public initCountry(countryId: number, year: number): CountrySpaceState {
    let st = this.states.get(countryId);
    if (st) return st;

    const isMajorSpacePower2026 = year >= 1980 && [77, 35, 58, 4, 52, 61].includes(countryId);
    const isColdWarSpacePioneer = year >= 1965 && year < 1980 && [77, 35].includes(countryId);
    const activeStart = isMajorSpacePower2026 || isColdWarSpacePioneer;

    st = {
      countryId,
      spaceportsBuilt: activeStart ? 1 : 0,
      orbitalResearchPct: activeStart ? 100 : 0,
      reconSatCount: activeStart ? (countryId === 77 || countryId === 35 ? 2 : 1) : 0,
      weatherBalloonCount: 0,
      kineticRodsReady: 0,
      gpsActive: year >= 1995 && [77, 35, 58, 4].includes(countryId),
      stationCompleted: year >= 2000 && [77, 35, 58].includes(countryId),
      lunarCompleted: year >= 1970 && countryId === 77,
      moonBaseCompleted: false,
      queue: [],
    };
    this.states.set(countryId, st);

    if (st.reconSatCount > 0) {
      for (let i = 0; i < st.reconSatCount; i++) {
        this.satellites.push({
          id: `sat_${this.nextId++}`,
          ownerCountryId: countryId,
          kind: 'recon_sat',
          name: `Recon-${i + 1}`,
          orbitInclination: 0.45 + i * 0.35,
          orbitPhase: (countryId * 0.7 + i * 2.1) % (Math.PI * 2),
          health: 100,
        });
      }
    }
    if (st.gpsActive) {
      this.satellites.push({
        id: `sat_${this.nextId++}`,
        ownerCountryId: countryId,
        kind: 'gps_constellation',
        name: 'PNT Constellation',
        orbitInclination: 0.95,
        orbitPhase: (countryId * 1.3) % (Math.PI * 2),
        health: 100,
      });
    }
    if (st.stationCompleted) {
      this.satellites.push({
        id: `sat_${this.nextId++}`,
        ownerCountryId: countryId,
        kind: 'orbital_station',
        name: 'Orbital Lab',
        orbitInclination: 0.35,
        orbitPhase: (countryId * 0.5) % (Math.PI * 2),
        health: 100,
      });
    }
    return st;
  }

  public getState(countryId: number, year = 2026): CountrySpaceState {
    return this.initCountry(countryId, year);
  }

  public queueMission(
    country: CountryRecord,
    kind: SpaceMissionKind,
    hasSpaceport: boolean,
    instant = false
  ): { ok: boolean; reason?: string } {
    const st = this.getState(country.id);
    if (!hasSpaceport && st.spaceportsBuilt <= 0) {
      return { ok: false, reason: 'Construct a Space Launch Complex first.' };
    }
    const spec = SPACE_MISSIONS[kind];
    if (spec.requiresStation && !st.stationCompleted) {
      return { ok: false, reason: 'Requires Modular Orbital Station before Lunar launch.' };
    }
    if (kind === 'orbital_station' && st.stationCompleted) {
      return { ok: false, reason: 'Orbital Station already operational.' };
    }
    if (kind === 'lunar_program' && st.lunarCompleted) {
      return { ok: false, reason: 'Lunar expedition already completed.' };
    }
    if (kind === 'moon_base' && st.moonBaseCompleted) {
      return { ok: false, reason: 'Moon Base Alpha already established.' };
    }
    if (st.queue.length >= 3) {
      return { ok: false, reason: 'Launch manifest queue is full (max 3).' };
    }

    const cost = spec.costBillions * 1_000_000_000;
    if (!instant && country.treasury < cost) {
      return { ok: false, reason: `Requires $${Math.round(cost / 1e6)}M launch funding.` };
    }
    if (!instant) country.treasury -= cost;

    st.queue.push({
      id: `spc_${this.nextId++}`,
      kind,
      label: spec.name,
      progressDays: instant ? spec.durationDays : 0,
      totalDays: spec.durationDays,
    });
    return { ok: true };
  }

  public tickDay(
    countryId: number,
    daysDelta: number,
    enemyIds: number[]
  ): Array<{ kind: SpaceMissionKind; label: string; destroyedSatCountryId?: number }> {
    const st = this.getState(countryId);
    const completed: Array<{ kind: SpaceMissionKind; label: string; destroyedSatCountryId?: number }> = [];

    if (st.queue.length > 0) {
      const active = st.queue[0];
      active.progressDays += daysDelta * (1 + Math.max(0, st.spaceportsBuilt - 1) * 0.25);
      if (active.progressDays >= active.totalDays) {
        st.queue.shift();
        let destroyedSatCountryId: number | undefined;
        if (active.kind === 'recon_sat') {
          st.reconSatCount++;
          this.satellites.push({
            id: `sat_${this.nextId++}`,
            ownerCountryId: countryId,
            kind: 'recon_sat',
            name: `Keyhole-${st.reconSatCount}`,
            orbitInclination: 0.4 + Math.random() * 0.6,
            orbitPhase: Math.random() * Math.PI * 2,
            health: 100,
          });
        } else if (active.kind === 'gps_constellation') {
          st.gpsActive = true;
          this.satellites.push({
            id: `sat_${this.nextId++}`,
            ownerCountryId: countryId,
            kind: 'gps_constellation',
            name: 'PNT Constellation',
            orbitInclination: 0.9,
            orbitPhase: Math.random() * Math.PI * 2,
            health: 100,
          });
        } else if (active.kind === 'orbital_station') {
          st.stationCompleted = true;
          this.satellites.push({
            id: `sat_${this.nextId++}`,
            ownerCountryId: countryId,
            kind: 'orbital_station',
            name: 'Orbital Station',
            orbitInclination: 0.35,
            orbitPhase: Math.random() * Math.PI * 2,
            health: 100,
          });
        } else if (active.kind === 'lunar_program') {
          st.lunarCompleted = true;
        } else if (active.kind === 'weather_balloon') {
          st.weatherBalloonCount++;
          this.satellites.push({
            id: `sat_${this.nextId++}`,
            ownerCountryId: countryId,
            kind: 'weather_balloon',
            name: `Balloon-${st.weatherBalloonCount}`,
            orbitInclination: 0.25 + Math.random() * 0.4,
            orbitPhase: Math.random() * Math.PI * 2,
            health: 100,
          });
        } else if (active.kind === 'rods_from_god') {
          st.kineticRodsReady++;
        } else if (active.kind === 'moon_base') {
          st.moonBaseCompleted = true;
        } else if (active.kind === 'asat_interceptor') {
          const targetIdx = this.satellites.findIndex((s) => enemyIds.includes(s.ownerCountryId));
          const fallbackIdx =
            targetIdx >= 0 ? targetIdx : this.satellites.findIndex((s) => s.ownerCountryId !== countryId);
          if (fallbackIdx >= 0) {
            const victim = this.satellites[fallbackIdx];
            destroyedSatCountryId = victim.ownerCountryId;
            this.satellites.splice(fallbackIdx, 1);
            const vst = this.states.get(victim.ownerCountryId);
            if (vst && victim.kind === 'recon_sat') {
              vst.reconSatCount = Math.max(0, vst.reconSatCount - 1);
            } else if (vst && victim.kind === 'weather_balloon') {
              vst.weatherBalloonCount = Math.max(0, vst.weatherBalloonCount - 1);
            } else if (vst && victim.kind === 'gps_constellation') {
              vst.gpsActive = this.satellites.some(
                (s) => s.ownerCountryId === victim.ownerCountryId && s.kind === 'gps_constellation'
              );
            }
          }
        }
        completed.push({ kind: active.kind, label: active.label, destroyedSatCountryId });
      }
    }

    // Advance orbital satellite phases gently
    for (const sat of this.satellites) {
      if (sat.ownerCountryId === countryId) {
        sat.orbitPhase = (sat.orbitPhase + daysDelta * 0.25) % (Math.PI * 2);
      }
    }

    return completed;
  }

  public getCountryBonuses(countryId: number): {
    intelRangeBonus: number;
    artilleryDpsMult: number;
    speedMult: number;
    techSpeedMult: number;
    ppDailyBonus: number;
  } {
    const st = this.states.get(countryId);
    if (!st) {
      return { intelRangeBonus: 0, artilleryDpsMult: 1, speedMult: 1, techSpeedMult: 1, ppDailyBonus: 0 };
    }
    return {
      intelRangeBonus: Math.min(50, st.reconSatCount * 14 + st.weatherBalloonCount * 8),
      artilleryDpsMult: st.gpsActive ? 1.14 : 1.0,
      speedMult: st.gpsActive ? 1.1 : 1.0,
      techSpeedMult: (st.stationCompleted ? 1.14 : 1.0) * (st.lunarCompleted ? 1.08 : 1.0) * (st.moonBaseCompleted ? 1.1 : 1.0),
      ppDailyBonus: (st.stationCompleted ? 0.45 : 0) + (st.lunarCompleted ? 0.35 : 0) + (st.moonBaseCompleted ? 0.8 : 0),
    };
  }
}
