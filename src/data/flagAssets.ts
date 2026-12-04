// Real-life national flag PNG assets uploaded in public/assets/aistudio/
// Automatically maps country names (and civil-war variants) to local PNG paths.

import { CwIdeology } from '../sim/types';

export const UN_FLAG_URL = '/assets/aistudio/t_l_chargement__3__579acb0d.png';
export const NATO_FLAG_URL = '/assets/aistudio/t_l_chargement__2__002a7747.png';
export const RUSSIA_PMC_FLAG_URL = '/assets/aistudio/images__8__d9c265f9.png';
export const USA_PMC_FLAG_URL = '/assets/aistudio/t_l_chargement__4__36249482.png';
export const GENERIC_MILITIA_FLAG_URL = '/assets/aistudio/images__9__0ae89a0d.png';
export const USSR_FLAG_URL = '/assets/aistudio/t_l_chargement__5__6d3944d8.png';
export const USSR_ANARCHO_FLAG_URL = '/assets/aistudio/images__10__0cc62b22.png';

export const IDEOLOGY_FLAG_URLS: Record<CwIdeology, string | null> = {
  [CwIdeology.Democratic]: '/assets/aistudio/images__7__a26ad5b6.png',
  [CwIdeology.Neutrality]: null,
  [CwIdeology.Communist]: '/assets/aistudio/t_l_chargement__1__99249b4a.png',
  [CwIdeology.Fascist]: '/assets/aistudio/images__6__9f98d389.png',
  [CwIdeology.Monarchist]: '/assets/aistudio/images__5__285f6a29.png',
};

export function getIdeologyFlagUrl(ideology: CwIdeology): string | null {
  return IDEOLOGY_FLAG_URLS[ideology] ?? null;
}

const NORMALIZED_FLAG_FILES: Record<string, string> = {
  albania: '/assets/aistudio/Albania_b05d983a.png',
  algeria: '/assets/aistudio/Algeria_bb712bea.png',
  angola: '/assets/aistudio/Angola_6dba4775.png',
  argentina: '/assets/aistudio/Argentina_87eacda2.png',
  armenia: '/assets/aistudio/Armenia_fae27a83.png',
  australia: '/assets/aistudio/Australia_1fc19c0e.png',
  austria: '/assets/aistudio/Austria_857597f4.png',
  azerbaijan: '/assets/aistudio/Azerbaijan_60f67759.png',
  bangladesh: '/assets/aistudio/Bangladesh_3a432a8b.png',
  belarus: '/assets/aistudio/Belarus_8c3a9c08.png',
  belgium: '/assets/aistudio/Belgium_08f0b3d8.png',
  belize: '/assets/aistudio/Belize_8c256036.png',
  benin: '/assets/aistudio/Benin_f0e14d86.png',
  bhutan: '/assets/aistudio/Bhutan_3621170e.png',
  bolivia: '/assets/aistudio/Bolivia_672eeaee.png',
  botswana: '/assets/aistudio/Botswana_76237084.png',
  brazil: '/assets/aistudio/Brazil_76f921bc.png',
  bulgaria: '/assets/aistudio/Bulgaria_ed339369.png',
  burundi: '/assets/aistudio/Burundi_929148d2.png',
  cambodia: '/assets/aistudio/Cambodia_3eb3d658.png',
  cameroon: '/assets/aistudio/Cameroon_4f7d72fa.png',
  canada: '/assets/aistudio/Canada_85490776.png',
  centralafricanrepublic: '/assets/aistudio/Central_African_Republic_38f49b8c.png',
  chad: '/assets/aistudio/Chad_f8ff7f15.png',
  chile: '/assets/aistudio/Chile_7a53172c.png',
  china: '/assets/aistudio/China_19d4b908.png',
  colombia: '/assets/aistudio/Colombia_40753493.png',
  costarica: '/assets/aistudio/Costa_Rica_36ae69f4.png',
  croatia: '/assets/aistudio/Croatia_7cf079b3.png',
  cuba: '/assets/aistudio/Cuba_8fe09641.png',
  democraticrepublicofthecongo: '/assets/aistudio/democratic_republic_of_the_congo_01f9bb03.png',
  denmark: '/assets/aistudio/Denmark_c2d1f782.png',
  djibouti: '/assets/aistudio/Djibouti_0e8c7ec7.png',
  dominica: '/assets/aistudio/Dominica_ff9e738a.png',
  ecuador: '/assets/aistudio/Ecuador_743dae5e.png',
  egypt: '/assets/aistudio/Egypt_f722de4a.png',
  elsalvador: '/assets/aistudio/El_Salvador_495be4c3.png',
  england: '/assets/aistudio/United_Kingdom_04cfcfb1.png',
  eritrea: '/assets/aistudio/Eritrea_893ee3f9.png',
  estonia: '/assets/aistudio/Estonia_2253b34c.png',
  ethiopia: '/assets/aistudio/Ethiopia_e8528fff.png',
  finland: '/assets/aistudio/Finland_e109f87f.png',
  france: '/assets/aistudio/France_d1bdc5f0.png',
  frenchguiana: '/assets/aistudio/French_Guiana_7864f63d.png',
  gabon: '/assets/aistudio/Gabon_643f05c0.png',
  georgia: '/assets/aistudio/Georgia_338c009d.png',
  germany: '/assets/aistudio/Germany_7fc1961f.png',
  ghana: '/assets/aistudio/Ghana_3c2bcb23.png',
  greece: '/assets/aistudio/Greece_76e34805.png',
  greenland: '/assets/aistudio/Greenland_983c6a1c.png',
  guatemala: '/assets/aistudio/Guatemala_382d230b.png',
  guinea: '/assets/aistudio/Guinea_485efa8d.png',
  guyana: '/assets/aistudio/Guyana_de9f4889.png',
  haiti: '/assets/aistudio/Haiti_f3d54109.png',
  honduras: '/assets/aistudio/Honduras_55bbaeaa.png',
  iceland: '/assets/aistudio/Iceland_49e20da9.png',
  india: '/assets/aistudio/India_29c5bdfc.png',
  indonesia: '/assets/aistudio/Indonesia_d2ac1a39.png',
  iran: '/assets/aistudio/Iran_eb4dbedf.png',
  iraq: '/assets/aistudio/Iraq_52970d9a.png',
  ireland: '/assets/aistudio/Ireland_55b2d7ca.png',
  israel: '/assets/aistudio/Israel_7eceedb3.png',
  italy: '/assets/aistudio/Italy_d50c6434.png',
  ivorycoast: '/assets/aistudio/Ivory_Coast_146c21d7.png',
  jamaica: '/assets/aistudio/Jamaica_e0eec472.png',
  japan: '/assets/aistudio/Japan_d70de87c.png',
  jordan: '/assets/aistudio/Jordan_dbe362d3.png',
  kazakhstan: '/assets/aistudio/Kazakhstan_954b6e51.png',
  kenya: '/assets/aistudio/Kenya_613b6c13.png',
  kyrgyzstan: '/assets/aistudio/Kyrgyzstan_fbab65c5.png',
  latvia: '/assets/aistudio/Latvia_0cc124f4.png',
  libya: '/assets/aistudio/Libya_577b5112.png',
  lithuania: '/assets/aistudio/Lithuania_1146487a.png',
  luxembourg: '/assets/aistudio/Luxembourg_03725d27.png',
  madagascar: '/assets/aistudio/Madagascar_b4d42e0b.png',
  malawi: '/assets/aistudio/Malawi_dec186a9.png',
  malaysia: '/assets/aistudio/Malaysia_42fb1c83.png',
  mali: '/assets/aistudio/Mali_228ce5b2.png',
  mauritania: '/assets/aistudio/Mauritania_140c78fe.png',
  mexico: '/assets/aistudio/Mexico_7861fd85.png',
  moldova: '/assets/aistudio/Moldova_56fa6191.png',
  mongolia: '/assets/aistudio/Mongolia_cb20e58f.png',
  montenegro: '/assets/aistudio/Montenegro_00e0b38b.png',
  morocco: '/assets/aistudio/Morocco_0a1f00f3.png',
  myanmar: '/assets/aistudio/Myanmar_dd488c56.png',
  namibia: '/assets/aistudio/Namibia_8cc79b7f.png',
  nato: NATO_FLAG_URL,
  natooccupationzone: NATO_FLAG_URL,
  netherlands: '/assets/aistudio/Netherlands_e55319d1.png',
  nicaragua: '/assets/aistudio/Nicaragua_d7cfe40c.png',
  niger: '/assets/aistudio/Niger_57dd0bd7.png',
  nigeria: '/assets/aistudio/Nigeria_1a2bb3e3.png',
  northkorea: '/assets/aistudio/North_Korea_249734f8.png',
  norway: '/assets/aistudio/Norway_22a09e44.png',
  pakistan: '/assets/aistudio/Pakistan_cd047675.png',
  panama: '/assets/aistudio/Panama_a0f3bb1e.png',
  papuanewguinea: '/assets/aistudio/Papua_New_Guinea_f000db3b.png',
  paraguay: '/assets/aistudio/Paraguay_82da6faf.png',
  peru: '/assets/aistudio/Peru_be8e0220.png',
  philippines: '/assets/aistudio/Philippines_67c121dc.png',
  poland: '/assets/aistudio/Poland_c5703c9d.png',
  portugal: '/assets/aistudio/Portugal_4793b497.png',
  puertorico: '/assets/aistudio/Puerto_Rico_318d6700.png',
  russia: '/assets/aistudio/Russia_9b62fec0.png',
  russianfederation: '/assets/aistudio/Russia_9b62fec0.png',
  russianempire: '/assets/aistudio/Russia_9b62fec0.png',
  sovietunion: USSR_FLAG_URL,
  ussr: USSR_FLAG_URL,
  unionofsovietsocialistrepublics: USSR_FLAG_URL,
  sovietrussia: USSR_FLAG_URL,
  westrussianrevolutionaryfront: USSR_ANARCHO_FLAG_URL,
  russiananarchistcommune: USSR_ANARCHO_FLAG_URL,
  russianpeopleunion: USSR_ANARCHO_FLAG_URL,
  vichyfrance: '/assets/aistudio/France_d1bdc5f0.png',
  freefrance: '/assets/aistudio/France_d1bdc5f0.png',
  frenchstate: '/assets/aistudio/France_d1bdc5f0.png',
  rwanda: '/assets/aistudio/Rwanda_19b87d7d.png',
  saudiarabia: '/assets/aistudio/Saudi_Arabia_471e93e6.png',
  senegal: '/assets/aistudio/Senegal_19e19258.png',
  serbia: '/assets/aistudio/Serbia_ea302324.png',
  slovenia: '/assets/aistudio/Slovenia_860baae0.png',
  somalia: '/assets/aistudio/Somalia_08866846.png',
  southafrica: '/assets/aistudio/South_Africa_8b58481c.png',
  southsudan: '/assets/aistudio/South_Sudan_8955d0ce.png',
  spain: '/assets/aistudio/Spain_e0433d50.png',
  sudan: '/assets/aistudio/Sudan_d96eab0f.png',
  suriname: '/assets/aistudio/Suriname_63f3c50a.png',
  sweden: '/assets/aistudio/Sweden_475c1e62.png',
  switzerland: '/assets/aistudio/Switzerland_5af6c932.png',
  syria: '/assets/aistudio/Syria_1c80b649.png',
  taiwan: '/assets/aistudio/Taiwan_b2cd1d83.png',
  tajikistan: '/assets/aistudio/Tajikistan_e456408a.png',
  tanzania: '/assets/aistudio/Tanzania_5f1ba542.png',
  thailand: '/assets/aistudio/Thailand_3f8d89e4.png',
  togo: '/assets/aistudio/Togo_060e0996.png',
  tunisia: '/assets/aistudio/Tunisia_f3c57d87.png',
  turkey: '/assets/aistudio/Turkey_e50ad4fe.png',
  turkmenistan: '/assets/aistudio/Turkmenistan_a08891d2.png',
  uganda: '/assets/aistudio/Uganda_3b477fd8.png',
  ukraine: '/assets/aistudio/Ukraine_b7f4d286.png',
  un: UN_FLAG_URL,
  unbufferzone: UN_FLAG_URL,
  unitednations: UN_FLAG_URL,
  unmandate: UN_FLAG_URL,
  unpeacekeepers: UN_FLAG_URL,
  unitedarabemirates: '/assets/aistudio/United_Arab_Emirates_e994b473.png',
  unitedkingdom: '/assets/aistudio/United_Kingdom_04cfcfb1.png',
  unitedstate: '/assets/aistudio/United_States_dcd9384f.png',
  unitedstates: '/assets/aistudio/United_States_dcd9384f.png',
  uruguay: '/assets/aistudio/Uruguay_8426ee6e.png',
  usa: '/assets/aistudio/USA_dcd9384f.png',
  uzbekistan: '/assets/aistudio/Uzbekistan_74a9b211.png',
  venezuela: '/assets/aistudio/Venezuela_35b149ba.png',
  vietnam: '/assets/aistudio/Vietnam_6fce5aa6.png',
  zambia: '/assets/aistudio/Zambia_c4f0f5d7.png',
  zimbabwe: '/assets/aistudio/Zimbabwe_d0e113e1.png',
};

export function normalizeCountryFlagKey(name: string): string {
  // Strip civil war suffixes like "Germany (Communist)"
  const baseName = name.replace(/\s*\([^)]*\)\s*$/, '');
  return baseName.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function getPmcFlagUrl(countryNameOrHostId: string | number, hostCountryId?: number): string | null {
  const resolvedHostId = typeof countryNameOrHostId === 'number' ? countryNameOrHostId : hostCountryId;
  const countryName = typeof countryNameOrHostId === 'string' ? countryNameOrHostId : '';
  if (resolvedHostId === 35 || /wagner|chvk|russia(?:n)?\s*(?:pmc|militia)/i.test(countryName)) {
    return RUSSIA_PMC_FLAG_URL;
  }
  if (resolvedHostId === 77 || /blackpaw|shadow\s*pmc|(?:usa|united\s*states|american)\s*(?:pmc|militia)/i.test(countryName)) {
    return USA_PMC_FLAG_URL;
  }
  if (/\bmilitia\b|\bpmc\b/i.test(countryName) || resolvedHostId !== undefined) {
    return GENERIC_MILITIA_FLAG_URL;
  }
  return null;
}

export function getRealFlagUrl(
  countryName: string,
  opts?: { isRoguePmc?: boolean; pmcHostCountryId?: number }
): string | null {
  if (opts?.isRoguePmc || /\b(?:wagner|blackpaw|militia|pmc)\b/i.test(countryName)) {
    const pmcFlag = getPmcFlagUrl(countryName, opts?.pmcHostCountryId);
    if (pmcFlag) return pmcFlag;
  }
  if (/^\s*NATO(?:[\s-]|$)/i.test(countryName)) {
    return NATO_FLAG_URL;
  }
  if (/^\s*(?:UN\b|United Nations)/i.test(countryName)) {
    return UN_FLAG_URL;
  }
  const key = normalizeCountryFlagKey(countryName);
  return NORMALIZED_FLAG_FILES[key] ?? null;
}
