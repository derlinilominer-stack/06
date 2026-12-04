// ============================================================================
// diplomacyAndPolitics.ts — 1:1 Mirror of AllianceManager.cs,
// FactionDiplomacyManager.cs, PuppetRegistry.cs, PoliticalStabilityManager.cs,
// and ConferenceManager.cs
// ============================================================================

import { CabinetAdvisorDef, CountryRecord, CwIdeology, GlobalTensionEntry } from './types';

// ============================================================================
// AllianceManager (NATO & CSTO matching AllianceManager.cs)
// ============================================================================
const NATO_NAMES = new Set([
  'Albania', 'Belgium', 'Bulgaria', 'Canada', 'Croatia', 'Czechia', 'Denmark',
  'Estonia', 'Finland', 'France', 'Germany', 'Greece', 'Hungary', 'Iceland',
  'Italy', 'Latvia', 'Lithuania', 'Luxembourg', 'Montenegro', 'Netherlands',
  'Poland', 'Portugal', 'Romania', 'Slovakia', 'Slovenia', 'Spain', 'Sweden',
  'Turkey', 'England', 'United States',
]);

const CSTO_NAMES = new Set([
  'Russia', 'Belarus', 'Armenia', 'Kazakhstan', 'Kyrgyzstan', 'Tajikistan',
]);

export interface AllianceBlock {
  id: string;
  name: string;
  colorRgb: [number, number, number];
  memberIds: Set<number>;
}

export class AllianceManager {
  public readonly alliances = new Map<string, AllianceBlock>();
  public readonly countryAlliance = new Map<number, string>();
  public version = 1;

  public initFromCountries(countries: CountryRecord[]): void {
    this.alliances.clear();
    this.countryAlliance.clear();
    this.version++;
    const nato: AllianceBlock = { id: 'NATO', name: 'NATO', colorRgb: [56, 130, 246], memberIds: new Set() };
    const csto: AllianceBlock = { id: 'CSTO', name: 'CSTO', colorRgb: [220, 62, 62], memberIds: new Set() };
    this.alliances.set('NATO', nato);
    this.alliances.set('CSTO', csto);

    for (const c of countries) {
      if (c.pixelCount <= 0) continue;
      if (NATO_NAMES.has(c.name)) {
        nato.memberIds.add(c.id);
        this.countryAlliance.set(c.id, 'NATO');
      } else if (CSTO_NAMES.has(c.name)) {
        csto.memberIds.add(c.id);
        this.countryAlliance.set(c.id, 'CSTO');
      }
    }
  }

  public initFromScenario(
    defs: Array<{ id: string; name: string; colorRgb: [number, number, number]; memberIds: number[] }>,
    validCountryIds: Set<number>
  ): void {
    this.alliances.clear();
    this.countryAlliance.clear();
    this.version++;
    for (const d of defs) {
      const blk: AllianceBlock = {
        id: d.id,
        name: d.name,
        colorRgb: d.colorRgb,
        memberIds: new Set(),
      };
      for (const cid of d.memberIds) {
        if (validCountryIds.has(cid)) {
          blk.memberIds.add(cid);
          this.countryAlliance.set(cid, d.id);
        }
      }
      this.alliances.set(d.id, blk);
    }
  }

  public createCustomAlliance(name: string, founderId: number, colorRgb: [number, number, number] = [34, 211, 238]): AllianceBlock {
    const clean = name.trim().slice(0, 28) || 'Coalition';
    const id = `COAL_${founderId}_${this.alliances.size + 1}`;
    this.leaveAlliance(founderId);
    const blk: AllianceBlock = {
      id,
      name: clean,
      colorRgb,
      memberIds: new Set([founderId]),
    };
    this.alliances.set(id, blk);
    this.countryAlliance.set(founderId, id);
    this.version++;
    return blk;
  }

  public getAllianceOf(countryId: number): AllianceBlock | null {
    const id = this.countryAlliance.get(countryId);
    return id ? this.alliances.get(id) ?? null : null;
  }

  public areAllied(a: number, b: number): boolean {
    if (a === b) return true;
    const alA = this.countryAlliance.get(a);
    const alB = this.countryAlliance.get(b);
    return Boolean(alA && alB && alA === alB);
  }

  public joinAlliance(countryId: number, allianceId: string): void {
    this.leaveAlliance(countryId);
    const blk = this.alliances.get(allianceId);
    if (!blk) return;
    blk.memberIds.add(countryId);
    this.countryAlliance.set(countryId, allianceId);
    this.version++;
  }

  public leaveAlliance(countryId: number): void {
    const cur = this.countryAlliance.get(countryId);
    if (!cur) return;
    this.alliances.get(cur)?.memberIds.delete(countryId);
    this.countryAlliance.delete(countryId);
    this.version++;
  }
}

// ============================================================================
// DiplomacyManager & PuppetRegistry
// ============================================================================
function pairKey(a: number, b: number): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

export class DiplomacyManager {
  public readonly activeWars = new Set<string>();
  public readonly nonAggressionPacts = new Set<string>();
  public readonly puppets = new Map<number, number>(); // puppetId -> masterId
  public readonly guarantees = new Set<string>(); // `${guarantorId}:${targetId}`
  public readonly embargoes = new Set<string>(); // `${embargoerId}:${targetId}`
  public readonly militaryAccess = new Set<string>(); // `${hostId}:${guestId}`
  public readonly relations = new Map<string, number>(); // pairKey -> -100..+100
  public readonly influence = new Map<string, number>(); // `${actorId}:${targetId}` -> 0..240
  public worldTension = 18; // 0..100
  public readonly tensionLog: GlobalTensionEntry[] = [];
  private nextTensionSeq = 1;
  public version = 1;

  public getInfluence(actorId: number, targetId: number): number {
    if (actorId === targetId) return 0;
    return Math.max(0, this.influence.get(`${actorId}:${targetId}`) ?? 0);
  }

  public addInfluence(actorId: number, targetId: number, delta: number): number {
    if (actorId === targetId) return 0;
    const key = `${actorId}:${targetId}`;
    const next = Math.max(0, Math.min(240, (this.influence.get(key) ?? 0) + delta));
    if (next <= 0) this.influence.delete(key);
    else this.influence.set(key, Number(next.toFixed(1)));
    this.version++;
    return next;
  }

  public getForeignInfluencers(
    targetId: number
  ): Array<{ actorId: number; amount: number; sharePct: number }> {
    const entries: Array<{ actorId: number; amount: number }> = [];
    let foreignTotal = 0;
    const suffix = `:${targetId}`;
    for (const [key, val] of this.influence.entries()) {
      if (!key.endsWith(suffix) || val <= 0) continue;
      const actorId = Number(key.slice(0, key.length - suffix.length));
      if (!Number.isFinite(actorId) || actorId === targetId) continue;
      entries.push({ actorId, amount: val });
      foreignTotal += val;
    }
    const domesticBase = 65;
    const denom = domesticBase + foreignTotal;
    return entries
      .sort((a, b) => b.amount - a.amount)
      .map((e) => ({
        actorId: e.actorId,
        amount: e.amount,
        sharePct: denom > 0 ? Math.round((e.amount / denom) * 100) : 0,
      }));
  }

  public getDomesticInfluencePct(targetId: number): number {
    const inf = this.getForeignInfluencers(targetId);
    const sumForeign = inf.reduce((s, e) => s + e.sharePct, 0);
    return Math.max(0, 100 - sumForeign);
  }

  public getGuaranteedTargets(guarantorId: number): number[] {
    const out: number[] = [];
    const prefix = `${guarantorId}:`;
    for (const key of this.guarantees) {
      if (key.startsWith(prefix)) {
        out.push(Number(key.slice(prefix.length)));
      }
    }
    return out;
  }

  public getGuarantorsOf(targetId: number): number[] {
    const out: number[] = [];
    const suffix = `:${targetId}`;
    for (const key of this.guarantees) {
      if (key.endsWith(suffix)) {
        out.push(Number(key.slice(0, key.length - suffix.length)));
      }
    }
    return out;
  }

  public getEmbargoedTargets(actorId: number): number[] {
    const out: number[] = [];
    const prefix = `${actorId}:`;
    for (const key of this.embargoes) {
      if (key.startsWith(prefix)) {
        out.push(Number(key.slice(prefix.length)));
      }
    }
    return out;
  }

  public getEmbargoedBy(targetId: number): number[] {
    const out: number[] = [];
    const suffix = `:${targetId}`;
    for (const key of this.embargoes) {
      if (key.endsWith(suffix)) {
        out.push(Number(key.slice(0, key.length - suffix.length)));
      }
    }
    return out;
  }

  public getNapPartners(countryId: number): number[] {
    const out: number[] = [];
    for (const k of this.nonAggressionPacts) {
      const [sa, sb] = k.split(':').map(Number);
      if (sa === countryId) out.push(sb);
      else if (sb === countryId) out.push(sa);
    }
    return out;
  }

  public addWorldTension(actorName: string, reason: string, delta: number, day = 0): void {
    this.worldTension = Math.max(0, Math.min(100, Number((this.worldTension + delta).toFixed(1))));
    if (Math.abs(delta) >= 0.5) {
      this.tensionLog.unshift({
        id: `wt_${this.nextTensionSeq++}`,
        day,
        actorName,
        reason,
        delta: Number(delta.toFixed(1)),
      });
      if (this.tensionLog.length > 30) this.tensionLog.pop();
    }
  }

  public getRelation(a: number, b: number): number {
    if (a === b) return 100;
    const base = this.relations.get(pairKey(a, b)) ?? 0;
    return Math.max(-100, Math.min(100, Math.round(base)));
  }

  public adjustRelation(a: number, b: number, delta: number): number {
    if (a === b) return 100;
    const k = pairKey(a, b);
    const next = Math.max(-100, Math.min(100, (this.relations.get(k) ?? 0) + delta));
    this.relations.set(k, next);
    return Math.round(next);
  }

  public isGuaranteeing(guarantorId: number, targetId: number): boolean {
    return this.guarantees.has(`${guarantorId}:${targetId}`);
  }

  public toggleGuarantee(guarantorId: number, targetId: number): boolean {
    if (guarantorId === targetId || this.isAtWar(guarantorId, targetId)) return false;
    const key = `${guarantorId}:${targetId}`;
    if (this.guarantees.has(key)) {
      this.guarantees.delete(key);
      this.adjustRelation(guarantorId, targetId, -10);
      return false;
    }
    this.guarantees.add(key);
    this.adjustRelation(guarantorId, targetId, 20);
    return true;
  }

  public isEmbargoed(a: number, b: number): boolean {
    return this.embargoes.has(`${a}:${b}`) || this.embargoes.has(`${b}:${a}`);
  }

  public toggleEmbargo(actorId: number, targetId: number): boolean {
    if (actorId === targetId) return false;
    const key = `${actorId}:${targetId}`;
    if (this.embargoes.has(key)) {
      this.embargoes.delete(key);
      this.adjustRelation(actorId, targetId, 15);
      return false;
    }
    this.embargoes.add(key);
    this.guarantees.delete(`${actorId}:${targetId}`);
    this.adjustRelation(actorId, targetId, -35);
    return true;
  }

  public hasMilitaryAccess(hostId: number, guestId: number): boolean {
    return this.militaryAccess.has(`${hostId}:${guestId}`);
  }

  public grantMilitaryAccess(hostId: number, guestId: number): boolean {
    if (hostId === guestId || this.isAtWar(hostId, guestId)) return false;
    const key = `${hostId}:${guestId}`;
    if (this.militaryAccess.has(key)) return false;
    this.militaryAccess.add(key);
    this.adjustRelation(hostId, guestId, 10);
    this.version++;
    return true;
  }

  public isAtWar(a: number, b: number): boolean {
    if (a < 0 || b < 0 || a === b) return false;
    return this.activeWars.has(pairKey(a, b));
  }

  public hasNap(a: number, b: number): boolean {
    return this.nonAggressionPacts.has(pairKey(a, b));
  }

  public declareWar(attackerId: number, defenderId: number, alliances?: AllianceManager): boolean {
    if (attackerId < 0 || defenderId < 0 || attackerId === defenderId) return false;
    const k = pairKey(attackerId, defenderId);
    if (this.activeWars.has(k)) return false;
    this.nonAggressionPacts.delete(k);
    this.guarantees.delete(`${attackerId}:${defenderId}`);
    this.militaryAccess.delete(`${attackerId}:${defenderId}`);
    this.militaryAccess.delete(`${defenderId}:${attackerId}`);
    this.activeWars.add(k);
    this.adjustRelation(attackerId, defenderId, -80);

    // Defensive pact cascade (if NATO/CSTO)
    if (alliances) {
      const defAlliance = alliances.getAllianceOf(defenderId);
      if (defAlliance && !defAlliance.memberIds.has(attackerId)) {
        for (const allyId of defAlliance.memberIds) {
          if (allyId !== attackerId) {
            this.activeWars.add(pairKey(attackerId, allyId));
          }
        }
      }
    }

    // Guarantee of Independence cascade
    for (const gKey of Array.from(this.guarantees)) {
      const [gStr, tStr] = gKey.split(':');
      const guarantorId = Number(gStr);
      const targetId = Number(tStr);
      if (targetId === defenderId && guarantorId !== attackerId) {
        this.activeWars.add(pairKey(attackerId, guarantorId));
        this.adjustRelation(attackerId, guarantorId, -45);
      }
    }

    this.version++;
    return true;
  }

  public signNonAggressionPact(a: number, b: number): boolean {
    if (this.isAtWar(a, b) || a === b) return false;
    this.nonAggressionPacts.add(pairKey(a, b));
    this.adjustRelation(a, b, 18);
    return true;
  }

  public makeLastingPeace(a: number, b: number): void {
    this.activeWars.delete(pairKey(a, b));
    this.adjustRelation(a, b, 15);
    this.version++;
  }

  public clearAllWarsFor(countryId: number): void {
    let changed = false;
    for (const k of Array.from(this.activeWars)) {
      const [sa, sb] = k.split(':').map(Number);
      if (sa === countryId || sb === countryId) {
        this.activeWars.delete(k);
        changed = true;
      }
    }
    if (changed) this.version++;
  }

  public getWarEnemies(countryId: number): number[] {
    const out: number[] = [];
    for (const k of this.activeWars) {
      const [sa, sb] = k.split(':').map(Number);
      if (sa === countryId) out.push(sb);
      else if (sb === countryId) out.push(sa);
    }
    return out;
  }

  public registerPuppet(puppetId: number, masterId: number): void {
    this.puppets.set(puppetId, masterId);
    this.adjustRelation(puppetId, masterId, 25);
    this.version++;
  }

  public getMaster(countryId: number): number | null {
    return this.puppets.get(countryId) ?? null;
  }

  public getPuppetsOf(masterId: number): number[] {
    const out: number[] = [];
    for (const [p, m] of this.puppets.entries()) {
      if (m === masterId) out.push(p);
    }
    return out;
  }

  public areEffectivelyAtWar(a: number, b: number, alliances: AllianceManager): boolean {
    if (this.isAtWar(a, b)) return true;
    const mA = this.getMaster(a);
    const mB = this.getMaster(b);
    if (mA !== null && this.isAtWar(mA, b)) return true;
    if (mB !== null && this.isAtWar(a, mB)) return true;
    if (alliances.areAllied(a, b)) return false;
    return false;
  }

  // Capitulates once >= 80% of initial territory is lost (ProvinceSelector / FactionDiplomacyManager parity)
  public isCapitulated(country: CountryRecord): boolean {
    if (country.initialPixelCount <= 0) return false;
    return country.pixelCount <= Math.floor(country.initialPixelCount * 0.2);
  }
}

// ============================================================================
// Cabinet Advisors & PoliticalStabilityManager
// ============================================================================
export const CABINET_ADVISORS: CabinetAdvisorDef[] = [
  {
    id: 'adv_workhorse',
    name: 'Arthur Vance',
    role: 'Silent Workhorse',
    ppCost: 60,
    summary: '+0.85 Daily Political Power gain',
    ppDailyBonus: 0.85,
  },
  {
    id: 'adv_industry',
    name: 'Elena Rostova',
    role: 'Captain of Industry',
    ppCost: 75,
    summary: '+15% Civilian Construction Speed',
    civSpeedBonus: 0.15,
  },
  {
    id: 'adv_armaments',
    name: 'Gen. Viktor Brandt',
    role: 'Armaments Organizer',
    ppCost: 80,
    summary: '+16% Military Factory Output',
    milOutputBonus: 0.16,
  },
  {
    id: 'adv_diplomat',
    name: 'Claire Beaumont',
    role: 'Foreign Envoy',
    ppCost: 65,
    summary: '+0.20 Daily Stability & +15 Relations Boost',
    stabilityDailyBonus: 0.20,
    diplomacyRelationsBonus: 15,
  },
  {
    id: 'adv_fuel',
    name: 'Tariq Al-Mansoor',
    role: 'Petrochemical Magnate',
    ppCost: 70,
    summary: '+25% Fuel Refining & +8% Mil Output',
    fuelGainBonus: 0.25,
    milOutputBonus: 0.08,
  },
  {
    id: 'adv_science',
    name: 'Dr. Kenji Takahashi',
    role: 'Chief Science Minister',
    ppCost: 85,
    summary: '+15% Research Speed across all labs',
    researchSpeedBonus: 0.15,
  },
  {
    id: 'adv_crusader',
    name: 'Marshal Marek Kowalski',
    role: 'National Mobilizer',
    ppCost: 70,
    summary: '+12% War Support & +0.15 Stability/day',
    warSupportBonus: 12,
    stabilityDailyBonus: 0.15,
  },
];

// ============================================================================
// PoliticalStabilityManager (PoliticalData.cs + PoliticalStabilityManager.cs)
// ============================================================================
export const IDEOLOGY_NAMES: Record<CwIdeology, string> = {
  [CwIdeology.Democratic]: 'Democratic',
  [CwIdeology.Neutrality]: 'Non-Aligned',
  [CwIdeology.Communist]: 'Communist',
  [CwIdeology.Fascist]: 'Nationalist',
  [CwIdeology.Monarchist]: 'Monarchist',
};

export interface CountryPoliticsState {
  countryId: number;
  rulingIdeology: CwIdeology;
  stability: number;   // 0..100
  warSupport: number;  // 0..100
  support: [number, number, number, number, number]; // Dem, Neu, Com, Fas, Mon summing to 100
  martialLawActive: boolean;
  propagandaActive: boolean;
  unrestWarningShown: boolean;
  inCivilWar: boolean;
  civilWarRebelIds: number[];
}

export class PoliticalStabilityManager {
  public readonly states = new Map<number, CountryPoliticsState>();

  public initCountry(countryId: number, overrideIdeology?: CwIdeology): CountryPoliticsState {
    let st = this.states.get(countryId);
    if (st) return st;

    // Assign plausible starting ruling ideologies or scenario historical override
    let ruling = overrideIdeology ?? CwIdeology.Democratic;
    if (overrideIdeology === undefined) {
      if (countryId === 58 || countryId === 59 || countryId === 63 || countryId === 62) {
        ruling = CwIdeology.Communist;
      } else if (countryId === 35 || countryId === 41 || countryId === 28) {
        ruling = CwIdeology.Neutrality;
      } else if (countryId === 47) {
        ruling = CwIdeology.Monarchist;
      }
    }

    const sup: [number, number, number, number, number] = [12, 18, 10, 8, 7];
    sup[ruling] = 55;
    // Normalize exact 100
    const sum = sup.reduce((a, b) => a + b, 0);
    sup[ruling] += 100 - sum;

    st = {
      countryId,
      rulingIdeology: ruling,
      stability: 74,
      warSupport: 52,
      support: sup,
      martialLawActive: false,
      propagandaActive: false,
      unrestWarningShown: false,
      inCivilWar: false,
      civilWarRebelIds: [],
    };
    this.states.set(countryId, st);
    return st;
  }

  public getState(countryId: number): CountryPoliticsState {
    return this.initCountry(countryId);
  }

  public addIdeologySupport(countryId: number, ideology: CwIdeology, delta: number): void {
    const st = this.getState(countryId);
    const prev = st.support[ideology];
    const next = Math.max(0, Math.min(100, prev + delta));
    const diff = next - prev;
    if (Math.abs(diff) < 0.001) return;

    st.support[ideology] = next;
    // Redistribute -diff across the remaining 4 ideologies proportionally
    const otherSum = st.support.reduce((acc, v, idx) => (idx === ideology ? acc : acc + v), 0);
    if (otherSum > 0.001) {
      for (let i = 0; i < 5; i++) {
        if (i !== ideology) {
          st.support[i] = Math.max(0, st.support[i] - diff * (st.support[i] / otherSum));
        }
      }
    }
    this.normalizeSupport(st);
  }

  public normalizeSupport(st: CountryPoliticsState): void {
    const sum = st.support.reduce((a, b) => a + b, 0);
    if (sum <= 0) {
      st.support = [100, 0, 0, 0, 0];
      return;
    }
    const factor = 100 / sum;
    for (let i = 0; i < 5; i++) st.support[i] = Math.max(0, st.support[i] * factor);
  }

  public adjustStability(countryId: number, delta: number): void {
    const st = this.getState(countryId);
    st.stability = Math.max(0, Math.min(100, st.stability + delta));
  }

  public adjustWarSupport(countryId: number, delta: number): void {
    const st = this.getState(countryId);
    st.warSupport = Math.max(0, Math.min(100, st.warSupport + delta));
  }

  public readonly hiredAdvisors = new Map<number, string[]>();

  public getHiredAdvisorIds(countryId: number): string[] {
    return this.hiredAdvisors.get(countryId) ?? [];
  }

  public getCabinetBonuses(countryId: number): {
    ppDaily: number;
    civSpeed: number;
    milOutput: number;
    stabilityDaily: number;
    researchSpeed: number;
    fuelGain: number;
  } {
    const ids = this.getHiredAdvisorIds(countryId);
    let ppDaily = 0;
    let civSpeed = 0;
    let milOutput = 0;
    let stabilityDaily = 0;
    let researchSpeed = 0;
    let fuelGain = 0;
    for (const id of ids) {
      const adv = CABINET_ADVISORS.find((a) => a.id === id);
      if (!adv) continue;
      ppDaily += adv.ppDailyBonus ?? 0;
      civSpeed += adv.civSpeedBonus ?? 0;
      milOutput += adv.milOutputBonus ?? 0;
      stabilityDaily += adv.stabilityDailyBonus ?? 0;
      researchSpeed += adv.researchSpeedBonus ?? 0;
      fuelGain += adv.fuelGainBonus ?? 0;
    }
    return { ppDaily, civSpeed, milOutput, stabilityDaily, researchSpeed, fuelGain };
  }

  public hireAdvisor(countryId: number, advisorId: string): boolean {
    const adv = CABINET_ADVISORS.find((a) => a.id === advisorId);
    if (!adv) return false;
    const list = this.hiredAdvisors.get(countryId) ?? [];
    if (list.includes(advisorId) || list.length >= 3) return false;
    list.push(advisorId);
    this.hiredAdvisors.set(countryId, list);
    if (adv.warSupportBonus) this.adjustWarSupport(countryId, adv.warSupportBonus);
    return true;
  }

  public fireAdvisor(countryId: number, advisorId: string): boolean {
    const list = this.hiredAdvisors.get(countryId);
    if (!list) return false;
    const idx = list.indexOf(advisorId);
    if (idx < 0) return false;
    list.splice(idx, 1);
    return true;
  }

  public tickDay(countryId: number, atWar: boolean): { triggerCivilWar: boolean } {
    const st = this.getState(countryId);
    const cab = this.getCabinetBonuses(countryId);
    let stabDelta = cab.stabilityDaily;
    if (st.martialLawActive) stabDelta += 0.28;
    if (st.propagandaActive) {
      this.addIdeologySupport(countryId, st.rulingIdeology, 0.35);
      stabDelta += 0.12;
    }
    if (atWar) stabDelta -= 0.09;
    else stabDelta += 0.05;
    this.adjustStability(countryId, stabDelta);

    // Check spontaneous civil war outbreak if stability collapses below 20% and ruling support < 35%
    const rulingSup = st.support[st.rulingIdeology];
    const triggerCivilWar = !st.inCivilWar && st.stability < 18 && rulingSup < 36;
    return { triggerCivilWar };
  }
}

// ============================================================================
// ConferenceManager State
// ============================================================================
export interface PeaceConferenceState {
  defeatedCountryId: number;
  defeatedCountryName: string;
  victorCountryId: number;
  mode: 'Menu' | 'DrawZone';
  selectedPixelIndices: number[];
}
