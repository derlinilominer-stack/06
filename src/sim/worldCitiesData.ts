// ============================================================================
// worldCitiesData.ts — Authoritative Capitals (152 Nations), Major Cities,
// Strategic Ports, Victory Points, and Trunk Railway Networks
// ============================================================================

import { COUNTRY_GEO, EXTRA_GEO_FALLBACKS, latLonToWorldXZ } from './countryGeoData';
import { CityRecord, RailwayLink, Vec3 } from './types';
import { WorldMapGrid } from './worldMapGrid';

export const COUNTRY_CAPITALS: Record<number, string> = {
  0: 'Berlin', 1: 'Brussels', 2: 'Amsterdam', 3: 'Luxembourg', 4: 'Paris',
  5: 'London', 6: 'Dublin', 7: 'Warsaw', 8: 'Prague', 9: 'Vienna',
  10: 'Bratislava', 11: 'Rome', 12: 'Bern', 13: 'Madrid', 14: 'Bucharest',
  15: 'Sarajevo', 16: 'Budapest', 17: 'Lisbon', 18: 'Zagreb', 19: 'Belgrade',
  20: 'Tirana', 21: 'Podgorica', 22: 'Sofia', 23: 'Athens', 24: 'Ankara',
  25: 'Ljubljana', 26: 'Kyiv', 27: 'Chisinau', 28: 'Minsk', 29: 'Vilnius',
  30: 'Riga', 31: 'Tallinn', 32: 'Helsinki', 33: 'Stockholm', 34: 'Oslo',
  35: 'Moscow', 36: 'Astana', 37: 'Tashkent', 38: 'Ashgabat', 39: 'Baku',
  40: 'Tbilisi', 41: 'Tehran', 42: 'Yerevan', 43: 'Baghdad', 44: 'Damascus',
  45: 'Amman', 46: 'Jerusalem', 47: 'Riyadh', 48: 'Cairo', 49: 'Abu Dhabi',
  50: 'Kabul', 51: 'Islamabad', 52: 'New Delhi', 53: 'Bishkek', 54: 'Dushanbe',
  56: 'Sanaa', 57: 'Ulaanbaatar', 58: 'Beijing', 59: 'Pyongyang', 60: 'Seoul',
  61: 'Tokyo', 62: 'Vientiane', 63: 'Hanoi', 64: 'Taipei', 65: 'Manila',
  66: 'Jakarta', 67: 'Wellington', 68: 'Port Moresby', 69: 'Canberra',
  70: 'Kuala Lumpur', 71: 'Bangkok', 72: 'Phnom Penh', 73: 'Naypyidaw',
  74: 'Dhaka', 75: 'Kathmandu', 76: 'Thimphu', 77: 'Washington, D.C.',
  78: 'Ottawa', 79: 'Mexico City', 80: 'Guatemala City', 81: 'Tegucigalpa',
  82: 'Belmopan', 83: 'San Salvador', 84: 'Managua', 85: 'San Jose',
  86: 'Panama City', 87: 'Bogota', 88: 'Caracas', 89: 'Brasilia',
  90: 'Paramaribo', 91: 'Georgetown', 92: 'Cayenne', 93: 'Lima',
  94: 'Quito', 95: 'La Paz', 96: 'Buenos Aires', 97: 'Santiago',
  98: 'Asuncion', 99: 'Montevideo', 100: 'Pretoria', 101: 'Windhoek',
  102: 'Gaborone', 103: 'Mbabane', 104: 'Lilongwe', 105: 'Harare',
  106: 'Kinshasa', 107: 'Luanda', 108: 'Lusaka', 109: 'Dodoma',
  110: 'Kigali', 111: 'Gitega', 112: 'Maputo', 113: 'Kampala',
  114: 'Tunis', 115: 'Rabat', 117: 'Nouakchott', 119: 'Algiers',
  120: 'Tripoli', 121: 'Niamey', 122: 'N\'Djamena', 123: 'Khartoum',
  124: 'Juba', 125: 'Addis Ababa', 126: 'Asmara', 127: 'Mogadishu',
  128: 'Djibouti', 129: 'Nairobi', 130: 'Bangui', 131: 'Libreville',
  132: 'Brazzaville', 133: 'Yaounde', 134: 'Muscat', 135: 'Abuja',
  136: 'Lome', 137: 'Porto-Novo', 138: 'Conakry', 139: 'Dakar',
  140: 'El Aaiun', 141: 'Freetown', 142: 'Yamoussoukro', 143: 'Ouagadougou',
  144: 'Accra', 145: 'Bamako', 146: 'Antananarivo', 147: 'Copenhagen',
  149: 'Reykjavik', 150: 'Nuuk', 151: 'Havana', 152: 'Santo Domingo',
  153: 'Port-au-Prince', 154: 'Kingston', 155: 'San Juan',
};

export interface MajorCityDef {
  countryId: number;
  name: string;
  lat: number;
  lon: number;
  popM: number;
  isPort?: boolean;
}

export const MAJOR_WORLD_CITIES: MajorCityDef[] = [
  // United States (77)
  { countryId: 77, name: 'New York', lat: 40.71, lon: -74.01, popM: 19.6, isPort: true },
  { countryId: 77, name: 'Los Angeles', lat: 34.05, lon: -118.24, popM: 12.8, isPort: true },
  { countryId: 77, name: 'Chicago', lat: 41.88, lon: -87.63, popM: 9.4 },
  { countryId: 77, name: 'Houston', lat: 29.76, lon: -95.37, popM: 7.3, isPort: true },
  { countryId: 77, name: 'San Francisco', lat: 37.77, lon: -122.42, popM: 4.6, isPort: true },
  { countryId: 77, name: 'Seattle', lat: 47.61, lon: -122.33, popM: 4.0, isPort: true },
  { countryId: 77, name: 'Miami', lat: 25.76, lon: -80.19, popM: 6.1, isPort: true },
  { countryId: 77, name: 'Denver', lat: 39.74, lon: -104.99, popM: 2.9 },
  { countryId: 77, name: 'Anchorage', lat: 61.22, lon: -149.90, popM: 0.4, isPort: true },

  // Canada (78)
  { countryId: 78, name: 'Toronto', lat: 43.65, lon: -79.38, popM: 6.4 },
  { countryId: 78, name: 'Montreal', lat: 45.50, lon: -73.57, popM: 4.3, isPort: true },
  { countryId: 78, name: 'Vancouver', lat: 49.28, lon: -123.12, popM: 2.6, isPort: true },
  { countryId: 78, name: 'Calgary', lat: 51.04, lon: -114.07, popM: 1.6 },
  { countryId: 78, name: 'Halifax', lat: 44.65, lon: -63.57, popM: 0.5, isPort: true },

  // Mexico (79)
  { countryId: 79, name: 'Guadalajara', lat: 20.66, lon: -103.35, popM: 5.3 },
  { countryId: 79, name: 'Monterrey', lat: 25.69, lon: -100.32, popM: 5.1 },
  { countryId: 79, name: 'Tijuana', lat: 32.51, lon: -117.04, popM: 2.2, isPort: true },

  // South America
  { countryId: 89, name: 'Sao Paulo', lat: -23.55, lon: -46.63, popM: 22.6 },
  { countryId: 89, name: 'Rio de Janeiro', lat: -22.91, lon: -43.17, popM: 13.7, isPort: true },
  { countryId: 89, name: 'Salvador', lat: -12.97, lon: -38.50, popM: 3.9, isPort: true },
  { countryId: 89, name: 'Manaus', lat: -3.12, lon: -60.02, popM: 2.3 },
  { countryId: 96, name: 'Cordoba', lat: -31.42, lon: -64.18, popM: 1.6 },
  { countryId: 96, name: 'Rosario', lat: -32.95, lon: -60.65, popM: 1.4 },
  { countryId: 87, name: 'Medellin', lat: 6.24, lon: -75.58, popM: 4.1 },
  { countryId: 87, name: 'Barranquilla', lat: 10.96, lon: -74.80, popM: 2.3, isPort: true },
  { countryId: 93, name: 'Arequipa', lat: -16.41, lon: -71.54, popM: 1.1 },
  { countryId: 97, name: 'Valparaiso', lat: -33.05, lon: -71.61, popM: 1.0, isPort: true },
  { countryId: 88, name: 'Maracaibo', lat: 10.65, lon: -71.63, popM: 2.3, isPort: true },

  // United Kingdom & Western Europe
  { countryId: 5, name: 'Manchester', lat: 53.48, lon: -2.24, popM: 2.8 },
  { countryId: 5, name: 'Edinburgh', lat: 55.95, lon: -3.19, popM: 0.9, isPort: true },
  { countryId: 5, name: 'Plymouth', lat: 50.37, lon: -4.14, popM: 0.3, isPort: true },
  { countryId: 4, name: 'Marseille', lat: 43.30, lon: 5.37, popM: 1.8, isPort: true },
  { countryId: 4, name: 'Lyon', lat: 45.76, lon: 4.84, popM: 1.7 },
  { countryId: 4, name: 'Brest', lat: 48.39, lon: -4.49, popM: 0.3, isPort: true },
  { countryId: 0, name: 'Munich', lat: 48.14, lon: 11.58, popM: 2.6 },
  { countryId: 0, name: 'Hamburg', lat: 53.55, lon: 9.99, popM: 2.5, isPort: true },
  { countryId: 0, name: 'Frankfurt', lat: 50.11, lon: 8.68, popM: 2.3 },
  { countryId: 11, name: 'Milan', lat: 45.46, lon: 9.19, popM: 3.2 },
  { countryId: 11, name: 'Naples', lat: 40.85, lon: 14.27, popM: 2.2, isPort: true },
  { countryId: 13, name: 'Barcelona', lat: 41.39, lon: 2.17, popM: 5.6, isPort: true },
  { countryId: 13, name: 'Seville', lat: 37.39, lon: -5.98, popM: 1.5 },
  { countryId: 17, name: 'Porto', lat: 41.15, lon: -8.61, popM: 1.4, isPort: true },
  { countryId: 2, name: 'Rotterdam', lat: 51.92, lon: 4.48, popM: 1.2, isPort: true },
  { countryId: 1, name: 'Antwerp', lat: 51.22, lon: 4.40, popM: 1.1, isPort: true },
  { countryId: 12, name: 'Zurich', lat: 47.37, lon: 8.54, popM: 1.4 },
  { countryId: 33, name: 'Gothenburg', lat: 57.71, lon: 11.97, popM: 1.0, isPort: true },
  { countryId: 34, name: 'Bergen', lat: 60.39, lon: 5.32, popM: 0.4, isPort: true },

  // Central & Eastern Europe
  { countryId: 7, name: 'Krakow', lat: 50.06, lon: 19.94, popM: 1.1 },
  { countryId: 7, name: 'Gdansk', lat: 54.35, lon: 18.65, popM: 0.9, isPort: true },
  { countryId: 26, name: 'Kharkiv', lat: 49.99, lon: 36.23, popM: 1.4 },
  { countryId: 26, name: 'Odesa', lat: 46.48, lon: 30.72, popM: 1.0, isPort: true },
  { countryId: 26, name: 'Lviv', lat: 49.84, lon: 24.03, popM: 0.8 },
  { countryId: 14, name: 'Constanta', lat: 44.17, lon: 28.63, popM: 0.4, isPort: true },
  { countryId: 23, name: 'Thessaloniki', lat: 40.64, lon: 22.94, popM: 1.0, isPort: true },

  // Russia (35) — European Russia, Arctic Bases, Urals, Siberia, Far East
  { countryId: 35, name: 'Saint Petersburg', lat: 59.93, lon: 30.34, popM: 5.6, isPort: true },
  { countryId: 35, name: 'Murmansk', lat: 68.97, lon: 33.08, popM: 0.3, isPort: true },
  { countryId: 35, name: 'Kaliningrad', lat: 54.71, lon: 20.51, popM: 0.5, isPort: true },
  { countryId: 35, name: 'Volgograd', lat: 48.70, lon: 44.51, popM: 1.0 },
  { countryId: 35, name: 'Yekaterinburg', lat: 56.84, lon: 60.61, popM: 1.5 },
  { countryId: 35, name: 'Novosibirsk', lat: 55.01, lon: 82.93, popM: 1.6 },
  { countryId: 35, name: 'Irkutsk', lat: 52.29, lon: 104.30, popM: 0.6 },
  { countryId: 35, name: 'Vladivostok', lat: 43.12, lon: 131.89, popM: 0.6, isPort: true },
  { countryId: 35, name: 'Petropavlovsk', lat: 53.02, lon: 158.65, popM: 0.2, isPort: true },

  // Middle East & North Africa
  { countryId: 24, name: 'Istanbul', lat: 41.01, lon: 28.98, popM: 15.8, isPort: true },
  { countryId: 24, name: 'Izmir', lat: 38.42, lon: 27.14, popM: 4.4, isPort: true },
  { countryId: 48, name: 'Alexandria', lat: 31.20, lon: 29.92, popM: 5.5, isPort: true },
  { countryId: 47, name: 'Jeddah', lat: 21.49, lon: 39.19, popM: 4.8, isPort: true },
  { countryId: 47, name: 'Dammam', lat: 26.42, lon: 50.10, popM: 1.6, isPort: true },
  { countryId: 41, name: 'Isfahan', lat: 32.65, lon: 51.67, popM: 2.2 },
  { countryId: 41, name: 'Mashhad', lat: 36.26, lon: 59.62, popM: 3.3 },
  { countryId: 41, name: 'Bandar Abbas', lat: 27.19, lon: 56.28, popM: 0.7, isPort: true },
  { countryId: 43, name: 'Basra', lat: 30.51, lon: 47.78, popM: 2.2, isPort: true },
  { countryId: 44, name: 'Aleppo', lat: 36.20, lon: 37.13, popM: 2.1 },
  { countryId: 46, name: 'Tel Aviv', lat: 32.09, lon: 34.78, popM: 4.3, isPort: true },
  { countryId: 49, name: 'Dubai', lat: 25.20, lon: 55.27, popM: 3.6, isPort: true },
  { countryId: 115, name: 'Casablanca', lat: 33.57, lon: -7.59, popM: 3.8, isPort: true },
  { countryId: 119, name: 'Oran', lat: 35.70, lon: -0.63, popM: 1.5, isPort: true },
  { countryId: 120, name: 'Benghazi', lat: 32.12, lon: 20.09, popM: 0.8, isPort: true },

  // Sub-Saharan Africa
  { countryId: 135, name: 'Lagos', lat: 6.52, lon: 3.38, popM: 15.9, isPort: true },
  { countryId: 135, name: 'Kano', lat: 12.00, lon: 8.59, popM: 4.3 },
  { countryId: 100, name: 'Johannesburg', lat: -26.20, lon: 28.05, popM: 6.2 },
  { countryId: 100, name: 'Cape Town', lat: -33.92, lon: 18.42, popM: 4.9, isPort: true },
  { countryId: 100, name: 'Durban', lat: -29.86, lon: 31.02, popM: 3.2, isPort: true },
  { countryId: 129, name: 'Mombasa', lat: -4.04, lon: 39.67, popM: 1.4, isPort: true },
  { countryId: 109, name: 'Dar es Salaam', lat: -6.79, lon: 39.21, popM: 7.4, isPort: true },
  { countryId: 106, name: 'Lubumbashi', lat: -11.66, lon: 27.48, popM: 2.8 },
  { countryId: 123, name: 'Port Sudan', lat: 19.62, lon: 37.22, popM: 0.6, isPort: true },

  // South & Central Asia
  { countryId: 52, name: 'Mumbai', lat: 19.08, lon: 72.88, popM: 21.3, isPort: true },
  { countryId: 52, name: 'Bengaluru', lat: 12.97, lon: 77.59, popM: 13.6 },
  { countryId: 52, name: 'Kolkata', lat: 22.57, lon: 88.36, popM: 15.3, isPort: true },
  { countryId: 52, name: 'Chennai', lat: 13.08, lon: 80.27, popM: 11.7, isPort: true },
  { countryId: 52, name: 'Hyderabad', lat: 17.39, lon: 78.49, popM: 10.8 },
  { countryId: 51, name: 'Karachi', lat: 24.86, lon: 67.00, popM: 17.2, isPort: true },
  { countryId: 51, name: 'Lahore', lat: 31.52, lon: 74.36, popM: 13.9 },
  { countryId: 74, name: 'Chittagong', lat: 22.36, lon: 91.78, popM: 5.3, isPort: true },
  { countryId: 36, name: 'Almaty', lat: 43.22, lon: 76.85, popM: 2.2 },

  // East & Southeast Asia + Oceania
  { countryId: 58, name: 'Shanghai', lat: 31.23, lon: 121.47, popM: 29.2, isPort: true },
  { countryId: 58, name: 'Guangzhou', lat: 23.13, lon: 113.26, popM: 14.3, isPort: true },
  { countryId: 58, name: 'Shenzhen', lat: 22.54, lon: 114.06, popM: 13.1, isPort: true },
  { countryId: 58, name: 'Chongqing', lat: 29.56, lon: 106.55, popM: 17.3 },
  { countryId: 58, name: 'Chengdu', lat: 30.57, lon: 104.07, popM: 9.6 },
  { countryId: 58, name: 'Wuhan', lat: 30.59, lon: 114.31, popM: 8.9 },
  { countryId: 58, name: 'Harbin', lat: 45.80, lon: 126.53, popM: 6.7 },
  { countryId: 58, name: 'Urumqi', lat: 43.83, lon: 87.62, popM: 4.1 },
  { countryId: 58, name: 'Qingdao', lat: 36.07, lon: 120.38, popM: 5.9, isPort: true },
  { countryId: 61, name: 'Osaka', lat: 34.69, lon: 135.50, popM: 19.0, isPort: true },
  { countryId: 61, name: 'Nagoya', lat: 35.18, lon: 136.91, popM: 9.6, isPort: true },
  { countryId: 61, name: 'Sapporo', lat: 43.06, lon: 141.35, popM: 2.7 },
  { countryId: 61, name: 'Fukuoka', lat: 33.59, lon: 130.40, popM: 5.5, isPort: true },
  { countryId: 60, name: 'Busan', lat: 35.18, lon: 129.08, popM: 3.4, isPort: true },
  { countryId: 63, name: 'Ho Chi Minh City', lat: 10.82, lon: 106.63, popM: 9.3, isPort: true },
  { countryId: 71, name: 'Chiang Mai', lat: 18.79, lon: 98.98, popM: 1.2 },
  { countryId: 66, name: 'Surabaya', lat: -7.25, lon: 112.75, popM: 5.9, isPort: true },
  { countryId: 66, name: 'Medan', lat: 3.59, lon: 98.67, popM: 2.5, isPort: true },
  { countryId: 65, name: 'Cebu', lat: 10.32, lon: 123.89, popM: 2.9, isPort: true },
  { countryId: 69, name: 'Sydney', lat: -33.87, lon: 151.21, popM: 5.3, isPort: true },
  { countryId: 69, name: 'Melbourne', lat: -37.81, lon: 144.96, popM: 5.2, isPort: true },
  { countryId: 69, name: 'Perth', lat: -31.95, lon: 115.86, popM: 2.2, isPort: true },
  { countryId: 69, name: 'Brisbane', lat: -27.47, lon: 153.03, popM: 2.5, isPort: true },
  { countryId: 67, name: 'Auckland', lat: -36.85, lon: 174.76, popM: 1.7, isPort: true },

  // Expanded Eastern Europe & Russo-Ukrainian Front Cities
  { countryId: 26, name: 'Dnipro', lat: 48.46, lon: 35.05, popM: 1.0 },
  { countryId: 26, name: 'Zaporizhzhia', lat: 47.84, lon: 35.14, popM: 0.7 },
  { countryId: 26, name: 'Kryvyi Rih', lat: 47.91, lon: 33.39, popM: 0.6 },
  { countryId: 26, name: 'Mykolaiv', lat: 46.97, lon: 31.99, popM: 0.5, isPort: true },
  { countryId: 35, name: 'Rostov-on-Don', lat: 47.24, lon: 39.70, popM: 1.1, isPort: true },
  { countryId: 35, name: 'Voronezh', lat: 51.66, lon: 39.20, popM: 1.1 },
  { countryId: 35, name: 'Volgograd', lat: 48.71, lon: 44.51, popM: 1.0 },
  { countryId: 35, name: 'Samara', lat: 53.20, lon: 50.15, popM: 1.2 },
  { countryId: 35, name: 'Krasnodar', lat: 45.04, lon: 38.98, popM: 1.1 },
  { countryId: 35, name: 'Nizhny Novgorod', lat: 56.33, lon: 44.00, popM: 1.2 },
  { countryId: 7, name: 'Krakow', lat: 50.06, lon: 19.94, popM: 0.8 },
  { countryId: 7, name: 'Gdansk', lat: 54.35, lon: 18.65, popM: 0.5, isPort: true },
  { countryId: 17, name: 'Cluj-Napoca', lat: 46.77, lon: 23.62, popM: 0.4 },
  { countryId: 17, name: 'Constanta', lat: 44.16, lon: 28.63, popM: 0.3, isPort: true },
  { countryId: 19, name: 'Thessaloniki', lat: 40.64, lon: 22.94, popM: 1.0, isPort: true },

  // Myanmar (Birmanie) & Mainland SE Asia
  { countryId: 73, name: 'Yangon', lat: 16.84, lon: 96.17, popM: 5.6, isPort: true },
  { countryId: 73, name: 'Mandalay', lat: 21.96, lon: 96.09, popM: 1.5 },
  { countryId: 73, name: 'Myitkyina', lat: 25.38, lon: 97.40, popM: 0.3 },
  { countryId: 63, name: 'Da Nang', lat: 16.05, lon: 108.20, popM: 1.2, isPort: true },
  { countryId: 71, name: 'Phuket', lat: 7.88, lon: 98.39, popM: 0.4, isPort: true },

  // Sudan & Horn of Africa
  { countryId: 123, name: 'Omdurman', lat: 15.65, lon: 32.48, popM: 2.8 },
  { countryId: 123, name: 'Port Sudan', lat: 19.62, lon: 37.22, popM: 0.6, isPort: true },
  { countryId: 123, name: 'Nyala', lat: 12.05, lon: 24.88, popM: 0.6 },
  { countryId: 123, name: 'El Fasher', lat: 13.63, lon: 25.35, popM: 0.5 },
  { countryId: 125, name: 'Dire Dawa', lat: 9.60, lon: 41.86, popM: 0.5 },
  { countryId: 112, name: 'Mombasa', lat: -4.04, lon: 39.67, popM: 1.4, isPort: true },

  // West/North Africa & Middle East
  { countryId: 119, name: 'Oran', lat: 35.69, lon: -0.63, popM: 1.5, isPort: true },
  { countryId: 118, name: 'Tangier', lat: 35.76, lon: -5.83, popM: 1.3, isPort: true },
  { countryId: 135, name: 'Kano', lat: 12.00, lon: 8.59, popM: 4.3 },
  { countryId: 135, name: 'Port Harcourt', lat: 4.82, lon: 7.05, popM: 3.4, isPort: true },
  { countryId: 47, name: 'Jeddah', lat: 21.49, lon: 39.19, popM: 4.8, isPort: true },
  { countryId: 47, name: 'Dammam', lat: 26.42, lon: 50.09, popM: 1.5, isPort: true },
  { countryId: 43, name: 'Basra', lat: 30.51, lon: 47.78, popM: 2.1, isPort: true },
  { countryId: 43, name: 'Mosul', lat: 36.34, lon: 43.13, popM: 1.8 },
  { countryId: 41, name: 'Isfahan', lat: 32.65, lon: 51.67, popM: 2.2 },
  { countryId: 41, name: 'Bandar Abbas', lat: 27.18, lon: 56.28, popM: 0.7, isPort: true },
  { countryId: 46, name: 'Haifa', lat: 32.79, lon: 34.99, popM: 0.6, isPort: true },

  // Americas & East Asia Extra Hubs
  { countryId: 77, name: 'Dallas', lat: 32.78, lon: -96.80, popM: 7.6 },
  { countryId: 77, name: 'Denver', lat: 39.74, lon: -104.99, popM: 3.0 },
  { countryId: 77, name: 'Norfolk', lat: 36.85, lon: -76.29, popM: 1.8, isPort: true },
  { countryId: 78, name: 'Halifax', lat: 44.65, lon: -63.57, popM: 0.5, isPort: true },
  { countryId: 79, name: 'Tijuana', lat: 32.51, lon: -117.04, popM: 2.2 },
  { countryId: 89, name: 'Manaus', lat: -3.12, lon: -60.02, popM: 2.3 },
  { countryId: 89, name: 'Recife', lat: -8.05, lon: -34.88, popM: 4.1, isPort: true },
  { countryId: 93, name: 'Cordoba', lat: -31.42, lon: -64.18, popM: 1.6 },
  { countryId: 58, name: 'Xian', lat: 34.34, lon: 108.94, popM: 8.8 },
  { countryId: 58, name: 'Dalian', lat: 38.91, lon: 121.61, popM: 6.1, isPort: true },
  { countryId: 52, name: 'Hyderabad', lat: 17.39, lon: 78.49, popM: 10.8 },
  { countryId: 52, name: 'Ahmedabad', lat: 23.02, lon: 72.57, popM: 8.6 },
];

export function buildCitiesAndRailwaysForWorld(
  grid: WorldMapGrid,
  year: number
): { cities: CityRecord[]; railways: RailwayLink[] } {
  const cities: CityRecord[] = [];
  const nextRailIdx = { v: 1 };

  const snapToCountryLand = (countryId: number, rawXZ: { x: number; z: number }): Vec3 => {
    const { px, py } = grid.worldToPixel({ x: rawXZ.x, y: 0, z: rawXZ.z });
    const owner = grid.getCountryIdAtPixel(px, py);
    if (owner === countryId) {
      return { x: rawXZ.x, y: 0, z: rawXZ.z };
    }
    // Find nearest pixel owned by countryId so city never drops into ocean/wrong state
    const owned = grid.getCountryPixels(countryId);
    if (owned.length === 0) return { x: rawXZ.x, y: 0, z: rawXZ.z };
    let bestD = Infinity;
    let bestIdx = owned[0];
    const step = owned.length > 240 ? Math.ceil(owned.length / 240) : 1;
    for (let i = 0; i < owned.length; i += step) {
      const idx = owned[i];
      const gx = idx % grid.gridW;
      const gy = Math.floor(idx / grid.gridW);
      const d = (gx - px) * (gx - px) + (gy - py) * (gy - py);
      if (d < bestD) {
        bestD = d;
        bestIdx = idx;
      }
    }
    return grid.pixelToWorld(bestIdx % grid.gridW, Math.floor(bestIdx / grid.gridW));
  };

  // 1. Seed Capital City for every active country
  const activeCountries = grid.getAllCountries().filter((c) => c.pixelCount > 0);
  const capitalByCountry = new Map<number, CityRecord>();

  for (const c of activeCountries) {
    const geo = COUNTRY_GEO[c.id] ?? EXTRA_GEO_FALLBACKS[c.id]?.geo;
    const capName = COUNTRY_CAPITALS[c.id] ?? `${c.name} City`;
    const pos = geo
      ? snapToCountryLand(c.id, latLonToWorldXZ(geo.capital.lat, geo.capital.lon))
      : { ...c.capitalWorld };
    const popM = Math.max(0.2, Math.min(28, Number(((c.population / 1e6) * 0.14).toFixed(1))));
    const cap: CityRecord = {
      id: `city_cap_${c.id}`,
      name: capName,
      countryId: c.id,
      originalCountryId: c.id,
      isCapital: true,
      isPort: c.isCoastal && popM > 1.5,
      populationM: popM,
      victoryPoints: Math.min(50, Math.max(8, Math.round(10 + c.gdpBillions / 180))),
      position: pos,
    };
    cities.push(cap);
    capitalByCountry.set(c.id, cap);
    // Sync country's authoritative capitalWorld to snapped land coordinate
    c.capitalWorld = { ...pos };
  }

  // 2. Seed Major World Cities (redirecting merged colonial/imperial territories cleanly!)
  let majorIdx = 1;
  for (const mc of MAJOR_WORLD_CITIES) {
    let ownerId = mc.countryId;
    const rawXZ = latLonToWorldXZ(mc.lat, mc.lon);
    const ownerAtSpot = grid.getCountryIdAtWorldPoint({ x: rawXZ.x, y: 0, z: rawXZ.z });
    if (ownerAtSpot >= 0) {
      ownerId = ownerAtSpot;
    } else {
      const rec = grid.getCountry(ownerId);
      if (!rec || rec.pixelCount <= 0) continue;
    }
    const pos = snapToCountryLand(ownerId, rawXZ);
    // Avoid overlapping too close to capital
    const cap = capitalByCountry.get(ownerId);
    if (cap && Math.hypot(cap.position.x - pos.x, cap.position.z - pos.z) < 0.75) {
      continue;
    }
    cities.push({
      id: `city_maj_${majorIdx++}`,
      name: mc.name,
      countryId: ownerId,
      originalCountryId: ownerId,
      isCapital: false,
      isPort: Boolean(mc.isPort),
      populationM: mc.popM,
      victoryPoints: Math.min(35, Math.max(3, Math.round(3 + mc.popM * 1.1))),
      position: pos,
    });
  }

  // 3. Seed National Trunk Railways connecting each nation's cities via minimum spanning chain
  const railways: RailwayLink[] = [];
  const eraLevel = year >= 1980 ? 2 : 1;
  const byOwner = new Map<number, CityRecord[]>();
  for (const city of cities) {
    let arr = byOwner.get(city.countryId);
    if (!arr) {
      arr = [];
      byOwner.set(city.countryId, arr);
    }
    arr.push(city);
  }

  for (const [cid, list] of byOwner.entries()) {
    if (list.length < 2) continue;
    const connected = new Set<string>([list[0].id]);
    while (connected.size < list.length) {
      let bestPair: [CityRecord, CityRecord] | null = null;
      let bestDist = Infinity;
      for (const a of list) {
        if (!connected.has(a.id)) continue;
        for (const b of list) {
          if (connected.has(b.id)) continue;
          const d = Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z);
          if (d < bestDist) {
            bestDist = d;
            bestPair = [a, b];
          }
        }
      }
      if (!bestPair) break;
      connected.add(bestPair[1].id);
      // Only link cities within reasonable continental span (avoid trans-oceanic rails like mainland -> Hawaii/Alaska across Pacific)
      if (bestDist <= 42) {
        railways.push(createRailwayLink(`rail_${nextRailIdx.v++}`, bestPair[0], bestPair[1], cid, eraLevel));
      }
    }
  }

  return { cities, railways };
}

export function createRailwayLink(
  id: string,
  a: CityRecord,
  b: CityRecord,
  ownerCountryId: number,
  level = 1
): RailwayLink {
  const dx = b.position.x - a.position.x;
  const dz = b.position.z - a.position.z;
  const dist = Math.hypot(dx, dz);
  const segs = Math.max(4, Math.min(18, Math.ceil(dist * 1.4)));
  const points: Vec3[] = [];
  // Slight gentle curve so trunk rails look realistic rather than ruler lines
  const nx = dist > 0.01 ? -dz / dist : 0;
  const nz = dist > 0.01 ? dx / dist : 0;
  const arch = Math.min(1.1, dist * 0.045) * ((a.name.length % 2 === 0 ? 1 : -1));
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const offset = Math.sin(t * Math.PI) * arch;
    points.push({
      x: a.position.x + dx * t + nx * offset,
      y: 0.05,
      z: a.position.z + dz * t + nz * offset,
    });
  }
  return {
    id,
    cityAId: a.id,
    cityBId: b.id,
    ownerCountryId,
    level,
    points,
    trainPhase: (a.name.length * 0.17) % 1,
  };
}
