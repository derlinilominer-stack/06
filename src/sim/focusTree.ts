// ============================================================================
// focusTree.ts — 1:1 Mirror of HOI4FocusDatabase.cs
// Generates 5-branch National Focus Trees (Industrial, Domestic, Military,
// Air/Naval, + Country Historical Special Branch) and National Decisions.
// ============================================================================

export interface NationalFocus {
  id: string;
  title: string;
  description: string;
  prerequisiteId: string | null;
  gridColumn: number;
  gridRow: number;
  durationDays: number;
  currentProgressDays: number;
  isCompleted: boolean;
  bonusCivFactories: number;
  bonusMilFactories: number;
  stabilityBonus: number;
  warSupportBonus: number;
  politicalPowerBonus: number;
  manpowerBonus: number;
  triggersCivilWar?: boolean;
}

export interface NationalDecision {
  id: string;
  title: string;
  description: string;
  category: 'DomesticPolitics' | 'MilitaryEmergency' | 'TerritorialExpansion';
  politicalPowerCost: number;
  stabilityChange: number;
  warSupportChange: number;
  treasuryBonus?: number;
  manpowerBonus?: number;
  milFactoryBonus?: number;
  isOneTime: boolean;
  completed?: boolean;
}

function getCountryTag(countryId: number, countryName: string): string {
  switch (countryId) {
    case 0: return 'ger';
    case 5: return 'eng';
    case 4: return 'fra';
    case 11: return 'ita';
    case 35: return 'sov';
    case 61: return 'jap';
    case 77: return 'usa';
    default:
      return countryName && countryName.length >= 3
        ? countryName.slice(0, 3).toLowerCase().replace(/[^a-z]/g, 'x')
        : `nat_${countryId}`;
  }
}

export function generateFocusTreeForCountry(countryId: number, countryName: string): NationalFocus[] {
  const tag = getCountryTag(countryId, countryName);
  const cName = countryName || 'National';
  const list: NationalFocus[] = [];

  const push = (partial: Partial<NationalFocus> & { id: string; title: string; gridColumn: number; gridRow: number }) => {
    list.push({
      prerequisiteId: null,
      description: '',
      durationDays: 14,
      currentProgressDays: 0,
      isCompleted: false,
      bonusCivFactories: 0,
      bonusMilFactories: 0,
      stabilityBonus: 0,
      warSupportBonus: 0,
      politicalPowerBonus: 0,
      manpowerBonus: 0,
      ...partial,
    });
  };

  // Root
  push({ id: `${tag}_root`, title: `${cName} Sovereignty`, gridColumn: 2, gridRow: 0, durationDays: 10, politicalPowerBonus: 50, description: 'Establish unified national command.' });

  // Industrial Engine (Cols 0-1)
  push({ id: `${tag}_ind_1`, title: 'Civilian Mobilization', prerequisiteId: `${tag}_root`, gridColumn: 0, gridRow: 1, durationDays: 12, bonusCivFactories: 1 });
  push({ id: `${tag}_ind_2`, title: 'Infrastructure Expansion', prerequisiteId: `${tag}_ind_1`, gridColumn: 0, gridRow: 2, durationDays: 14, bonusCivFactories: 1 });
  push({ id: `${tag}_ind_3`, title: 'Heavy Resource Extraction', prerequisiteId: `${tag}_ind_2`, gridColumn: 0, gridRow: 3, durationDays: 14, bonusCivFactories: 2 });
  push({ id: `${tag}_ind_4`, title: 'Armament Redirection', prerequisiteId: `${tag}_ind_3`, gridColumn: 0, gridRow: 4, durationDays: 14, bonusMilFactories: 2 });
  push({ id: `${tag}_ind_5`, title: 'Synthetic Refineries', prerequisiteId: `${tag}_ind_1`, gridColumn: 1, gridRow: 2, durationDays: 15, bonusCivFactories: 1 });
  push({ id: `${tag}_ind_6`, title: 'Military Logistics Hubs', prerequisiteId: `${tag}_ind_5`, gridColumn: 1, gridRow: 3, durationDays: 15, bonusMilFactories: 1 });
  push({ id: `${tag}_ind_7`, title: 'State Steel Foundries', prerequisiteId: `${tag}_ind_6`, gridColumn: 1, gridRow: 4, durationDays: 15, bonusCivFactories: 2 });
  push({ id: `${tag}_ind_8`, title: 'Total War Economy', prerequisiteId: `${tag}_ind_7`, gridColumn: 1, gridRow: 5, durationDays: 24, bonusMilFactories: 3 });

  // Domestic Reforms (Col 2)
  push({ id: `${tag}_pol_1`, title: 'Political Reform', prerequisiteId: `${tag}_root`, gridColumn: 2, gridRow: 1, durationDays: 10, politicalPowerBonus: 50 });
  push({ id: `${tag}_pol_2`, title: 'Bureaucratic Efficiency', prerequisiteId: `${tag}_pol_1`, gridColumn: 2, gridRow: 2, durationDays: 12, politicalPowerBonus: 75 });
  push({ id: `${tag}_pol_3`, title: 'State Security Act', prerequisiteId: `${tag}_pol_2`, gridColumn: 2, gridRow: 3, durationDays: 14, stabilityBonus: 5 });
  push({ id: `${tag}_pol_4`, title: 'National Propaganda', prerequisiteId: `${tag}_pol_3`, gridColumn: 2, gridRow: 4, durationDays: 14, warSupportBonus: 5 });
  push({ id: `${tag}_pol_5`, title: 'Judicial Consolidation', prerequisiteId: `${tag}_pol_4`, gridColumn: 2, gridRow: 5, durationDays: 15, stabilityBonus: 5 });
  push({ id: `${tag}_pol_6`, title: 'Emergency Measures', prerequisiteId: `${tag}_pol_5`, gridColumn: 2, gridRow: 6, durationDays: 15, politicalPowerBonus: 100 });
  push({ id: `${tag}_pol_7`, title: 'Ideological Unity', prerequisiteId: `${tag}_pol_6`, gridColumn: 2, gridRow: 7, durationDays: 20, stabilityBonus: 10 });

  // Military Land Doctrine (Cols 3-4)
  push({ id: `${tag}_mil_1`, title: 'Army Modernization', prerequisiteId: `${tag}_root`, gridColumn: 3, gridRow: 1, durationDays: 12, warSupportBonus: 5 });
  push({ id: `${tag}_mil_2`, title: 'Infantry Equipment Std', prerequisiteId: `${tag}_mil_1`, gridColumn: 3, gridRow: 2, durationDays: 14, bonusMilFactories: 1 });
  push({ id: `${tag}_mil_3`, title: 'Motorization Program', prerequisiteId: `${tag}_mil_2`, gridColumn: 3, gridRow: 3, durationDays: 15, bonusMilFactories: 1 });
  push({ id: `${tag}_mil_4`, title: 'Armored Doctrine', prerequisiteId: `${tag}_mil_3`, gridColumn: 3, gridRow: 4, durationDays: 18, bonusMilFactories: 2 });
  push({ id: `${tag}_mil_5`, title: 'Artillery Concentration', prerequisiteId: `${tag}_mil_1`, gridColumn: 4, gridRow: 2, durationDays: 14, bonusMilFactories: 1 });
  push({ id: `${tag}_mil_6`, title: 'Fortified Line Initiative', prerequisiteId: `${tag}_mil_5`, gridColumn: 4, gridRow: 3, durationDays: 15, stabilityBonus: 5 });
  push({ id: `${tag}_mil_7`, title: 'Conscription Expansion', prerequisiteId: `${tag}_mil_6`, gridColumn: 4, gridRow: 4, durationDays: 15, manpowerBonus: 150000 });
  push({ id: `${tag}_mil_8`, title: 'General Staff Command', prerequisiteId: `${tag}_mil_7`, gridColumn: 4, gridRow: 5, durationDays: 22, warSupportBonus: 15 });

  // Air & Naval Supremacy (Col 5)
  push({ id: `${tag}_air_1`, title: 'Aviation Expansion', prerequisiteId: `${tag}_root`, gridColumn: 5, gridRow: 1, durationDays: 12, bonusMilFactories: 1 });
  push({ id: `${tag}_air_2`, title: 'Fighter Design Bureau', prerequisiteId: `${tag}_air_1`, gridColumn: 5, gridRow: 2, durationDays: 14, bonusMilFactories: 1 });
  push({ id: `${tag}_air_3`, title: 'Strategic Bomber Fleet', prerequisiteId: `${tag}_air_2`, gridColumn: 5, gridRow: 3, durationDays: 15, bonusCivFactories: 1 });
  push({ id: `${tag}_air_4`, title: 'Radar Station Network', prerequisiteId: `${tag}_air_3`, gridColumn: 5, gridRow: 4, durationDays: 15, stabilityBonus: 5 });
  push({ id: `${tag}_air_5`, title: 'Naval Dockyards', prerequisiteId: `${tag}_air_4`, gridColumn: 5, gridRow: 5, durationDays: 15, bonusCivFactories: 1 });
  push({ id: `${tag}_air_6`, title: 'Global Air Supremacy', prerequisiteId: `${tag}_air_5`, gridColumn: 5, gridRow: 6, durationDays: 22, warSupportBonus: 15 });

  // Nation-Specific Special Branch (Col 6)
  const spParent = `${tag}_pol_2`;
  if (countryId === 77) {
    push({ id: `${tag}_sp_1`, title: 'Defense Realignment Act', prerequisiteId: spParent, gridColumn: 6, gridRow: 1, durationDays: 14, stabilityBonus: 8 });
    push({ id: `${tag}_sp_2`, title: 'Industrial Revival Grid', prerequisiteId: `${tag}_sp_1`, gridColumn: 6, gridRow: 2, durationDays: 15, bonusCivFactories: 3 });
    push({ id: `${tag}_sp_3`, title: 'Arsenal of Democracy', prerequisiteId: `${tag}_sp_2`, gridColumn: 6, gridRow: 3, durationDays: 18, bonusMilFactories: 4 });
    push({ id: `${tag}_sp_4`, title: 'Strategic Deterrence', prerequisiteId: `${tag}_sp_3`, gridColumn: 6, gridRow: 4, durationDays: 22, politicalPowerBonus: 200 });
    push({ id: `${tag}_sp_5`, title: 'Two-Ocean Fleet Act', prerequisiteId: `${tag}_sp_4`, gridColumn: 6, gridRow: 5, durationDays: 18, bonusMilFactories: 3 });
    push({ id: `${tag}_sp_6`, title: 'Pax Americana Directive', prerequisiteId: `${tag}_sp_5`, gridColumn: 6, gridRow: 6, durationDays: 24, warSupportBonus: 20 });
  } else if (countryId === 0) {
    push({ id: `${tag}_sp_1`, title: 'Zeitenwende Rearmament', prerequisiteId: spParent, gridColumn: 6, gridRow: 1, durationDays: 10, politicalPowerBonus: 75 });
    push({ id: `${tag}_sp_2`, title: 'Rhine Industrial Belt', prerequisiteId: `${tag}_sp_1`, gridColumn: 6, gridRow: 2, durationDays: 14, bonusCivFactories: 2 });
    push({ id: `${tag}_sp_3`, title: 'Central European Shield', prerequisiteId: `${tag}_sp_2`, gridColumn: 6, gridRow: 3, durationDays: 15, bonusMilFactories: 2 });
    push({ id: `${tag}_sp_4`, title: 'Panzer Force Expansion', prerequisiteId: `${tag}_sp_3`, gridColumn: 6, gridRow: 4, durationDays: 18, bonusMilFactories: 3 });
    push({ id: `${tag}_sp_5`, title: 'Continental Hegemony', prerequisiteId: `${tag}_sp_4`, gridColumn: 6, gridRow: 5, durationDays: 24, warSupportBonus: 20 });
  } else if (countryId === 35) {
    push({ id: `${tag}_sp_1`, title: 'Ural Heavy Complexes', prerequisiteId: spParent, gridColumn: 6, gridRow: 1, durationDays: 15, bonusCivFactories: 3 });
    push({ id: `${tag}_sp_2`, title: 'Reorganize Ground Forces', prerequisiteId: `${tag}_sp_1`, gridColumn: 6, gridRow: 2, durationDays: 14, bonusMilFactories: 2 });
    push({ id: `${tag}_sp_3`, title: 'Tankograd Foundries', prerequisiteId: `${tag}_sp_2`, gridColumn: 6, gridRow: 3, durationDays: 15, bonusMilFactories: 3 });
    push({ id: `${tag}_sp_4`, title: 'Reserve Mobilization', prerequisiteId: `${tag}_sp_3`, gridColumn: 6, gridRow: 4, durationDays: 15, manpowerBonus: 300000 });
    push({ id: `${tag}_sp_5`, title: 'Eurasian Strategic Bastion', prerequisiteId: `${tag}_sp_4`, gridColumn: 6, gridRow: 5, durationDays: 22, politicalPowerBonus: 180 });
  } else {
    for (let i = 1; i <= 5; i++) {
      const prev = i === 1 ? spParent : `${tag}_sp_${i - 1}`;
      push({
        id: `${tag}_sp_${i}`,
        title: `${cName} Strategic Priority ${i}`,
        prerequisiteId: prev,
        gridColumn: 6,
        gridRow: i,
        durationDays: 15,
        bonusMilFactories: i % 2 === 0 ? 2 : 1,
        bonusCivFactories: i % 2 !== 0 ? 2 : 1,
      });
    }
  }

  return list;
}

export class FocusTreeManager {
  public readonly treesByCountry = new Map<number, NationalFocus[]>();
  public readonly activeFocusId = new Map<number, string | null>();
  public readonly politicalPower = new Map<number, number>();
  public readonly decisionsByCountry = new Map<number, NationalDecision[]>();

  public initCountry(countryId: number, countryName: string): void {
    if (!this.treesByCountry.has(countryId)) {
      this.treesByCountry.set(countryId, generateFocusTreeForCountry(countryId, countryName));
      this.activeFocusId.set(countryId, null);
      this.politicalPower.set(countryId, 120);
      this.decisionsByCountry.set(countryId, [
        {
          id: 'dec_bonds',
          title: 'Issue War Bonds',
          description: 'Raise public capital to fund government and military expenditures (+$350M).',
          category: 'DomesticPolitics',
          politicalPowerCost: 50,
          stabilityChange: -4,
          warSupportChange: 0,
          treasuryBonus: 350_000_000,
          isOneTime: false,
        },
        {
          id: 'dec_conscription',
          title: 'Emergency Conscription',
          description: 'Draft an additional 250,000 manpower into active reserves.',
          category: 'MilitaryEmergency',
          politicalPowerCost: 75,
          stabilityChange: -2,
          warSupportChange: 5,
          manpowerBonus: 250000,
          isOneTime: false,
        },
        {
          id: 'dec_industry',
          title: 'Accelerate War Production',
          description: 'Convert civilian capacity into 2 immediate military factories.',
          category: 'MilitaryEmergency',
          politicalPowerCost: 100,
          stabilityChange: 0,
          warSupportChange: 3,
          milFactoryBonus: 2,
          isOneTime: false,
        },
        {
          id: 'dec_proclaim_empire',
          title: 'Proclaim National Unity Pact',
          description: 'Maximize state unity and mobilization readiness.',
          category: 'TerritorialExpansion',
          politicalPowerCost: 180,
          stabilityChange: 20,
          warSupportChange: 15,
          isOneTime: true,
        },
      ]);
    }
  }

  public getTree(countryId: number): NationalFocus[] {
    return this.treesByCountry.get(countryId) ?? [];
  }

  public getActiveFocus(countryId: number): NationalFocus | null {
    const id = this.activeFocusId.get(countryId);
    if (!id) return null;
    return this.getTree(countryId).find((f) => f.id === id) ?? null;
  }

  public canStartFocus(countryId: number, focusId: string): boolean {
    const tree = this.getTree(countryId);
    const f = tree.find((x) => x.id === focusId);
    if (!f || f.isCompleted) return false;
    if (f.prerequisiteId) {
      const pre = tree.find((x) => x.id === f.prerequisiteId);
      if (pre && !pre.isCompleted) return false;
    }
    return true;
  }

  public startFocus(countryId: number, focusId: string): boolean {
    if (!this.canStartFocus(countryId, focusId)) return false;
    this.activeFocusId.set(countryId, focusId);
    return true;
  }

  public tickDay(countryId: number, daysDelta: number): NationalFocus | null {
    this.politicalPower.set(countryId, Math.min(2000, (this.politicalPower.get(countryId) ?? 0) + 1.8 * daysDelta));
    const active = this.getActiveFocus(countryId);
    if (!active || active.isCompleted) return null;
    active.currentProgressDays += daysDelta;
    if (active.currentProgressDays >= active.durationDays) {
      active.currentProgressDays = active.durationDays;
      active.isCompleted = true;
      this.activeFocusId.set(countryId, null);
      return active;
    }
    return null;
  }
}
