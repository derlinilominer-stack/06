// ============================================================================
// nuclearAndIntel.ts — 1:1 Mirror of NuclearData.cs, NuclearProgramManager.cs,
// IntelData.cs, and IntelligenceManager.cs
// ============================================================================

import {
  CountryRecord,
  IntelOpType,
  NuclearDoctrine,
  NuclearStage,
} from './types';

// ============================================================================
// NuclearRegistry & NuclearProgramManager
// ============================================================================
export const NUCLEAR_POWERS = new Set<number>([
  77, // United States
  35, // Russia
  58, // China
  4,  // France
  5,  // England / UK
  52, // India
  51, // Pakistan
  46, // Israel
  59, // North Korea
]);

export interface NuclearTriadSpec {
  siloSystem: string;
  siloYieldMt: number;
  subClass: string;
  subNames: string[];
  subPatrolCoords: Array<{ lat: number; lon: number }>;
  bomberModel: string;
  bomberWingName: string;
  startingSiloCount: number;
  startingSubCount: number;
  startingBomberWings: number;
}

export const REAL_NUCLEAR_TRIAD_SPECS: Record<number, NuclearTriadSpec> = {
  35: { // Russia
    siloSystem: 'RS-28 Sarmat / Topol-M',
    siloYieldMt: 10,
    subClass: 'Borei-A Class SSBN',
    subNames: ['K-549 Knyaz Vladimir', 'K-535 Yuri Dolgoruky', 'K-552 Knyaz Oleg'],
    subPatrolCoords: [
      { lat: 71.5, lon: 36.0 },   // Barents Sea Bastion
      { lat: 52.0, lon: 162.5 },  // Kamchatka / NW Pacific
    ],
    bomberModel: 'Tu-160M Blackjack',
    bomberWingName: '121st Guards Heavy Bomber Wing',
    startingSiloCount: 3,
    startingSubCount: 2,
    startingBomberWings: 2,
  },
  77: { // United States
    siloSystem: 'LGM-30G Minuteman III',
    siloYieldMt: 8,
    subClass: 'Ohio-Class SSBN',
    subNames: ['USS Pennsylvania (SSBN-735)', 'USS Louisiana (SSBN-743)', 'USS Maine (SSBN-741)'],
    subPatrolCoords: [
      { lat: 34.5, lon: -66.0 },  // Western Atlantic
      { lat: 38.0, lon: -135.0 }, // Eastern Pacific
    ],
    bomberModel: 'B-2A Spirit',
    bomberWingName: '509th Bomb Wing',
    startingSiloCount: 3,
    startingSubCount: 2,
    startingBomberWings: 2,
  },
  58: { // China
    siloSystem: 'DF-41 ICBM',
    siloYieldMt: 6,
    subClass: 'Type 094 Jin-Class SSBN',
    subNames: ['Changzheng-10', 'Changzheng-11'],
    subPatrolCoords: [{ lat: 16.5, lon: 115.5 }], // South China Sea
    bomberModel: 'H-6N Strategic',
    bomberWingName: '36th Bomber Division',
    startingSiloCount: 2,
    startingSubCount: 1,
    startingBomberWings: 1,
  },
  5: { // United Kingdom (Continuous At-Sea Deterrent)
    siloSystem: 'Trident II D5',
    siloYieldMt: 4,
    subClass: 'Vanguard-Class SSBN',
    subNames: ['HMS Vanguard', 'HMS Victorious'],
    subPatrolCoords: [{ lat: 58.2, lon: -12.5 }], // North Atlantic / Hebrides
    bomberModel: 'F-35A Dual-Capable',
    bomberWingName: '617 Squadron',
    startingSiloCount: 0,
    startingSubCount: 2,
    startingBomberWings: 0,
  },
  4: { // France
    siloSystem: 'M51 SLBM / ASMP-A',
    siloYieldMt: 4,
    subClass: 'Triomphant-Class SSBN',
    subNames: ['Le Triomphant', 'Le Vigilant'],
    subPatrolCoords: [{ lat: 46.8, lon: -8.5 }], // Bay of Biscay / Atlantic
    bomberModel: 'Rafale B ASMP-A',
    bomberWingName: 'Forces Aeriennes Strategiques',
    startingSiloCount: 1,
    startingSubCount: 1,
    startingBomberWings: 1,
  },
  52: { // India
    siloSystem: 'Agni-V ICBM',
    siloYieldMt: 3,
    subClass: 'Arihant-Class SSBN',
    subNames: ['INS Arihant', 'INS Arighaat'],
    subPatrolCoords: [{ lat: 13.5, lon: 84.5 }], // Bay of Bengal
    bomberModel: 'Su-30MKI Nuclear',
    bomberWingName: 'Strategic Forces Air Command',
    startingSiloCount: 1,
    startingSubCount: 1,
    startingBomberWings: 1,
  },
  51: { // Pakistan
    siloSystem: 'Shaheen-III MRBM',
    siloYieldMt: 2,
    subClass: 'Agosta Naval Deterrent',
    subNames: ['PNS Khalid Deterrent'],
    subPatrolCoords: [{ lat: 22.8, lon: 64.5 }],
    bomberModel: 'JF-17 / Mirage V',
    bomberWingName: '32 Tactical Wing',
    startingSiloCount: 1,
    startingSubCount: 0,
    startingBomberWings: 1,
  },
  46: { // Israel
    siloSystem: 'Jericho III IRBM',
    siloYieldMt: 3,
    subClass: 'Dolphin-II SSK Nuclear',
    subNames: ['INS Tanin', 'INS Rahav'],
    subPatrolCoords: [{ lat: 33.4, lon: 31.8 }], // Eastern Med
    bomberModel: 'F-15I Ra\'am',
    bomberWingName: '69 Hammers Squadron',
    startingSiloCount: 1,
    startingSubCount: 1,
    startingBomberWings: 1,
  },
  59: { // North Korea
    siloSystem: 'Hwasong-18 Solid ICBM',
    siloYieldMt: 2,
    subClass: 'Sinpo-C Hero Kim Kun Ok',
    subNames: ['Hero Kim Kun Ok'],
    subPatrolCoords: [{ lat: 39.2, lon: 130.0 }], // East Sea
    bomberModel: 'Il-28 Tactical Bomber',
    bomberWingName: 'KPAF Deterrent Wing',
    startingSiloCount: 1,
    startingSubCount: 1,
    startingBomberWings: 0,
  },
};

export const NUCLEAR_CONSTANTS = {
  FissilePerMissile: 10,
  CostPerMissileBillions: 0.12,
  FabricationDays: 20,
  AssemblyDays: 15,
  IntegrationDays: 10,
  BatchTimePenalty: 0.30,
  MaxQueue: 6,
  MaxLines: 4,
  MaxEnrichLevel: 4,
  MaxCentrifugeLevel: 4,
};

export interface NuclearProductionOrder {
  id: string;
  batchSize: number;
  stage: NuclearStage;
  stageProgressDays: number;
  stageTotalDays: number;
  warheadsDelivered: number;
}

export interface CountryNuclearState {
  countryId: number;
  unlocked: boolean;
  doctrine: NuclearDoctrine;
  fissileStockpile: number;
  enrichmentLevel: number; // 1..4
  centrifugeLevel: number; // 1..4
  warheadsReady: number;
  deadHandArmed: boolean;
  deadHandFired: boolean;
  queue: NuclearProductionOrder[];
}

export class NuclearProgramManager {
  public readonly states = new Map<number, CountryNuclearState>();
  private nextOrderId = 1;

  public initCountry(countryId: number, scenarioNuclearPowers?: Set<number>): CountryNuclearState {
    let st = this.states.get(countryId);
    if (st) return st;

    const powerSet = scenarioNuclearPowers ?? NUCLEAR_POWERS;
    const isPower = powerSet.has(countryId);
    let startWarheads = 0;
    let doctrine = NuclearDoctrine.None;
    if (isPower) {
      if (countryId === 77 || countryId === 35) {
        startWarheads = 12;
        doctrine = NuclearDoctrine.MAD;
      } else if (countryId === 58) {
        startWarheads = 8;
        doctrine = NuclearDoctrine.MAD;
      } else {
        startWarheads = 4;
        doctrine = countryId === 59 ? NuclearDoctrine.Aggressive : NuclearDoctrine.MinimalDeterrence;
      }
    }

    st = {
      countryId,
      unlocked: isPower,
      doctrine,
      fissileStockpile: isPower ? 45 : 0,
      enrichmentLevel: isPower ? 2 : 1,
      centrifugeLevel: isPower ? 2 : 1,
      warheadsReady: startWarheads,
      deadHandArmed: isPower && countryId === 35,
      deadHandFired: false,
      queue: [],
    };
    this.states.set(countryId, st);
    return st;
  }

  public getState(countryId: number): CountryNuclearState {
    return this.initCountry(countryId);
  }

  public isNuclearPower(countryId: number): boolean {
    return this.getState(countryId).unlocked;
  }

  public getFissilePerDay(st: CountryNuclearState): number {
    if (!st.unlocked) return 0;
    return 0.65 * st.enrichmentLevel * (1 + (st.centrifugeLevel - 1) * 0.35);
  }

  public unlockProgram(country: CountryRecord): { ok: boolean; reason?: string } {
    const st = this.getState(country.id);
    if (st.unlocked) return { ok: true };
    const cost = 2_500_000_000;
    if (country.treasury < cost) return { ok: false, reason: 'Requires $2.5B to initiate Manhattan-scale enrichment.' };
    country.treasury -= cost;
    st.unlocked = true;
    st.doctrine = NuclearDoctrine.MinimalDeterrence;
    st.fissileStockpile = 15;
    return { ok: true };
  }

  public upgradeEnrichment(country: CountryRecord): boolean {
    const st = this.getState(country.id);
    if (!st.unlocked || st.enrichmentLevel >= NUCLEAR_CONSTANTS.MaxEnrichLevel) return false;
    const cost = 750_000_000 * st.enrichmentLevel;
    if (country.treasury < cost) return false;
    country.treasury -= cost;
    st.enrichmentLevel++;
    return true;
  }

  public upgradeCentrifuge(country: CountryRecord): boolean {
    const st = this.getState(country.id);
    if (!st.unlocked || st.centrifugeLevel >= NUCLEAR_CONSTANTS.MaxCentrifugeLevel) return false;
    const cost = 650_000_000 * st.centrifugeLevel;
    if (country.treasury < cost) return false;
    country.treasury -= cost;
    st.centrifugeLevel++;
    return true;
  }

  public queueWarheadBatch(country: CountryRecord, batchSize: number): { ok: boolean; reason?: string } {
    const st = this.getState(country.id);
    if (!st.unlocked) return { ok: false, reason: 'Nuclear enrichment program not active.' };
    if (st.queue.length >= NUCLEAR_CONSTANTS.MaxQueue) return { ok: false, reason: 'Production queue is full.' };
    const count = Math.max(1, Math.min(4, batchSize));
    const fissileNeed = count * NUCLEAR_CONSTANTS.FissilePerMissile;
    const moneyNeed = count * NUCLEAR_CONSTANTS.CostPerMissileBillions * 1_000_000_000;
    if (st.fissileStockpile < fissileNeed) {
      return { ok: false, reason: `Needs ${fissileNeed}kg fissile material (have ${Math.floor(st.fissileStockpile)}kg).` };
    }
    if (country.treasury < moneyNeed) {
      return { ok: false, reason: `Needs $${Math.round(moneyNeed / 1e6)}M funds.` };
    }
    st.fissileStockpile -= fissileNeed;
    country.treasury -= moneyNeed;

    const timeMult = 1 + (count - 1) * NUCLEAR_CONSTANTS.BatchTimePenalty;
    st.queue.push({
      id: `nuc_${this.nextOrderId++}`,
      batchSize: count,
      stage: NuclearStage.Fabrication,
      stageProgressDays: 0,
      stageTotalDays: Math.round(NUCLEAR_CONSTANTS.FabricationDays * timeMult),
      warheadsDelivered: 0,
    });
    return { ok: true };
  }

  public tickDay(countryId: number, daysDelta: number): number {
    const st = this.getState(countryId);
    if (!st.unlocked) return 0;
    st.fissileStockpile = Math.min(250, st.fissileStockpile + this.getFissilePerDay(st) * daysDelta);

    let delivered = 0;
    const activeCount = Math.min(st.queue.length, NUCLEAR_CONSTANTS.MaxLines);
    for (let i = 0; i < activeCount; i++) {
      const ord = st.queue[i];
      ord.stageProgressDays += daysDelta * (1 + (st.centrifugeLevel - 1) * 0.15);
      if (ord.stageProgressDays >= ord.stageTotalDays) {
        const timeMult = 1 + (ord.batchSize - 1) * NUCLEAR_CONSTANTS.BatchTimePenalty;
        if (ord.stage === NuclearStage.Fabrication) {
          ord.stage = NuclearStage.Assembly;
          ord.stageProgressDays = 0;
          ord.stageTotalDays = Math.round(NUCLEAR_CONSTANTS.AssemblyDays * timeMult);
        } else if (ord.stage === NuclearStage.Assembly) {
          ord.stage = NuclearStage.Integration;
          ord.stageProgressDays = 0;
          ord.stageTotalDays = Math.round(NUCLEAR_CONSTANTS.IntegrationDays * timeMult);
        } else if (ord.stage === NuclearStage.Integration) {
          ord.stage = NuclearStage.Delivered;
          st.warheadsReady += ord.batchSize;
          delivered += ord.batchSize;
        }
      }
    }
    st.queue = st.queue.filter((o) => o.stage !== NuclearStage.Delivered);
    return delivered;
  }
}

// ============================================================================
// IntelRegistry & IntelligenceManager (28 Agencies + Espionage Ops)
// ============================================================================
export interface AgencyMeta {
  acronym: string;
  fullName: string;
}

const KNOWN_AGENCIES: Record<number, AgencyMeta> = {
  77: { acronym: 'CIA', fullName: 'Central Intelligence Agency' },
  35: { acronym: 'SVR / FSB', fullName: 'Foreign Intelligence Service' },
  58: { acronym: 'MSS', fullName: 'Ministry of State Security' },
  5:  { acronym: 'MI6', fullName: 'Secret Intelligence Service' },
  4:  { acronym: 'DGSE', fullName: 'Directorate-General for External Security' },
  0:  { acronym: 'BND', fullName: 'Federal Intelligence Service' },
  46: { acronym: 'Mossad', fullName: 'Institute for Intelligence & Special Ops' },
  52: { acronym: 'RAW', fullName: 'Research and Analysis Wing' },
  51: { acronym: 'ISI', fullName: 'Inter-Services Intelligence' },
  24: { acronym: 'MIT', fullName: 'National Intelligence Organization' },
  61: { acronym: 'PSIA', fullName: 'Public Security Intelligence Agency' },
  60: { acronym: 'NIS', fullName: 'National Intelligence Service' },
  59: { acronym: 'RGB', fullName: 'Reconnaissance General Bureau' },
  41: { acronym: 'MOIS', fullName: 'Ministry of Intelligence' },
  26: { acronym: 'HUR', fullName: 'Main Directorate of Intelligence' },
  78: { acronym: 'CSIS', fullName: 'Canadian Security Intelligence Service' },
  69: { acronym: 'ASIS', fullName: 'Australian Secret Intelligence Service' },
  11: { acronym: 'AISE', fullName: 'External Information & Security Agency' },
  13: { acronym: 'CNI', fullName: 'National Intelligence Centre' },
  7:  { acronym: 'AW', fullName: 'Foreign Intelligence Agency' },
  89: { acronym: 'ABIN', fullName: 'Brazilian Intelligence Agency' },
  48: { acronym: 'GIS', fullName: 'General Intelligence Service' },
  47: { acronym: 'GIP', fullName: 'General Intelligence Presidency' },
};

export interface TargetIntelEntry {
  targetCountryId: number;
  intelLevel: number; // 0..100
  networkActive: boolean;
  satelliteActive: boolean;
  signalsActive: boolean;
  agentsActive: boolean;
  revealedOnMap: boolean;
}

export interface IntelOpSpec {
  type: IntelOpType;
  label: string;
  cost: number;
  cooldownDays: number;
  intelGain: number;
  description: string;
}

export const INTEL_OP_SPECS: IntelOpSpec[] = [
  { type: IntelOpType.Network, label: 'Establish Spy Network', cost: 140_000_000, cooldownDays: 8, intelGain: 28, description: 'Embed sleeper cells inside target territory (+28% Intel).' },
  { type: IntelOpType.Satellite, label: 'Orbital IMINT Sweep', cost: 180_000_000, cooldownDays: 6, intelGain: 32, description: 'Reveals enemy troop positions through Fog of War (+32% Intel).' },
  { type: IntelOpType.Signals, label: 'SIGINT Wiretap', cost: 160_000_000, cooldownDays: 7, intelGain: 25, description: 'Intercepts military & nuclear readiness telemetry (+25% Intel).' },
  { type: IntelOpType.RaidMilitaryHQ, label: 'Raid Military HQ', cost: 280_000_000, cooldownDays: 22, intelGain: 24, description: 'SOF command raid shocks enemy org (-22), exposes FOW, steals +15 Army XP.' },
  { type: IntelOpType.NeutralizeGeneral, label: 'Target Enemy General', cost: 420_000_000, cooldownDays: 35, intelGain: 16, description: 'Strikes opposing command staff: wounds active General (45d) & drops -8% War Support.' },
  { type: IntelOpType.SabotageSilo, label: 'Sabotage Nuclear Silo', cost: 320_000_000, cooldownDays: 18, intelGain: 10, description: 'Destroys 1 enemy warhead or disables a missile silo.' },
  { type: IntelOpType.SabotageBank, label: 'Cyber Bank Heist', cost: 220_000_000, cooldownDays: 14, intelGain: 8, description: 'Drains $250M from target treasury into yours.' },
  { type: IntelOpType.Destabilize, label: 'Destabilize Regime', cost: 260_000_000, cooldownDays: 14, intelGain: 12, description: 'Reduces target national stability by -16%.' },
  { type: IntelOpType.SponsorCoup, label: 'Sponsor Military Coup', cost: 480_000_000, cooldownDays: 28, intelGain: 15, description: 'Severe destabilization (-28% stability) risking immediate coup.' },
  { type: IntelOpType.SponsorPmcMutiny, label: 'Fund Rogue PMC / Militia', cost: 360_000_000, cooldownDays: 26, intelGain: 18, description: 'Incites a mercenary/militia mutiny inside rival territory marching on their capital.' },
  { type: IntelOpType.GpsSpoofing, label: 'GPS Spoofing & Comms Hack', cost: 190_000_000, cooldownDays: 14, intelGain: 14, description: 'Scrambles enemy division navigation for 12 days so troops wander off-course.' },
  { type: IntelOpType.LeakDossier, label: 'Leak Embarrassing Dossier', cost: 210_000_000, cooldownDays: 15, intelGain: 12, description: 'Broadcasts state secrets & memes, cutting -14% Stability and -15 Relations.' },
  { type: IntelOpType.FakeNukeAlert, label: 'Spoof Nuclear Launch Alert', cost: 260_000_000, cooldownDays: 20, intelGain: 14, description: 'Triggers false missile warning sirens, panicking enemy forces & dropping -12% War Support.' },
];

export class IntelligenceManager {
  public readonly entries = new Map<string, TargetIntelEntry>(); // `${observerId}:${targetId}`
  public readonly cooldowns = new Map<string, number>();

  public getAgencyMeta(country: CountryRecord): AgencyMeta {
    return (
      KNOWN_AGENCIES[country.id] ?? {
        acronym: `${country.name.slice(0, 3).toUpperCase()}D`,
        fullName: `${country.name} Directorate of Intelligence`,
      }
    );
  }

  public getEntry(observerId: number, targetId: number): TargetIntelEntry {
    const k = `${observerId}:${targetId}`;
    let e = this.entries.get(k);
    if (!e) {
      e = {
        targetCountryId: targetId,
        intelLevel: observerId === targetId ? 100 : 12,
        networkActive: false,
        satelliteActive: false,
        signalsActive: false,
        agentsActive: false,
        revealedOnMap: observerId === targetId,
      };
      this.entries.set(k, e);
    }
    return e;
  }

  public isCountryRevealedTo(observerId: number, targetId: number): boolean {
    if (observerId === targetId) return true;
    const e = this.getEntry(observerId, targetId);
    return e.revealedOnMap || e.intelLevel >= 65 || e.satelliteActive;
  }

  public getCooldown(observerId: number, targetId: number, op: IntelOpType): number {
    return this.cooldowns.get(`${observerId}:${targetId}:${op}`) ?? 0;
  }

  public tickDay(days: number): void {
    for (const [k, v] of Array.from(this.cooldowns.entries())) {
      const nv = v - days;
      if (nv <= 0) this.cooldowns.delete(k);
      else this.cooldowns.set(k, nv);
    }
  }
}
