// Kosovo prayer times come only from the official BIK Takvimi API snapshot.
// Albania keeps its separate KMSH calculation engine and is never presented as BIK data.

import {
  getBikDateParts,
  getBikDayByMonthDay,
  type BikRecurringDay,
} from "./bik-api";
/** Fixed Friday times for every Kosovo city. */
export const KOSOVO_FRIDAY = { khutbah: "11:40", prayer: "12:00" } as const;

export type DayTimes = {
  imsaku: string;
  sabahu: string;
  lindja: string;
  dreka: string;
  ikindia: string;
  akshami: string;
  jacia: string;
};

export const CITY_LABELS = {
  Decan: "Deçan",
  Gjakova: "Gjakovë",
  Peja: "Pejë",
  Prizreni: "Prizren",
  Mitrovica: "Mitrovicë",
  Sharri: "Sharr",
  Ferizaj: "Ferizaj",
  Gjilan: "Gjilan",
  Prishtina: "Prishtinë",
  FusheKosova: "Fushë Kosovë",
  Podujeva: "Podujevë",
  Vushtrri: "Vushtrri",
  Presheva: "Preshevë",
} as const;

export type CityKey = keyof typeof CITY_LABELS;

function dayToTimes(day: BikRecurringDay): DayTimes {
  return {
    imsaku: day.imsaku,
    sabahu: day.sabahu,
    lindja: day.lindja,
    dreka: day.dreka,
    ikindia: day.ikindia,
    akshami: day.akshami,
    jacia: day.jacia,
  };
}

/** Returns the official BIK row for the date in Europe/Tirane, without adjustments. */
export function getTimesForDate(date: Date, _city: CityKey = "Prishtina"): DayTimes {
  const parts = getBikDateParts(date);
  const day = getBikDayByMonthDay(parts.month, parts.day);
  if (!day) throw new Error(`Mungon dita ${parts.month}-${parts.day} në Takvimin e BIK-ut.`);
  return dayToTimes(day);
}

export function getMonthTimes(year: number, month: number, _city: CityKey = "Prishtina") {
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const out: { date: Date; times: DayTimes }[] = [];
  for (let day = 1; day <= days; day += 1) {
    const official = getBikDayByMonthDay(month + 1, day);
    if (!official) continue;
    out.push({
      // Noon UTC keeps the calendar date stable when rendered in Europe/Tirane.
      date: new Date(Date.UTC(year, month, day, 12)),
      times: dayToTimes(official),
    });
  }
  return out;
}

export const PRAYER_LABELS: Record<keyof DayTimes, string> = {
  imsaku: "Imsaku",
  sabahu: "Sabahu",
  lindja: "Lindja e Diellit",
  dreka: "Dreka",
  ikindia: "Ikindia",
  akshami: "Akshami",
  jacia: "Jacia",
};

export const CARD_KEYS: (keyof DayTimes)[] = [
  "imsaku",
  "sabahu",
  "lindja",
  "dreka",
  "ikindia",
  "akshami",
  "jacia",
];
export const CARD_LABELS: Record<string, string> = { ...PRAYER_LABELS };

// ---------- Region dispatcher (Kosovë + Shqipëri pushime) ----------

import {
  ALBANIA_CITIES,
  ALBANIA_CITY_LABELS,
  ALBANIA_COUNCILS,
  ALBANIA_COUNCIL_LABELS,
  getAlbanianTimesForDate,
  getAlbanianMonthTimes,
  getCouncilForCity,
  getCouncilLabelForCity,
  getCouncilGenitiveForCity,
  nearestAlbanianCity,
  isInsideAlbania,
  type AlbaniaCityKey,
  type AlbaniaCouncilKey,
} from "./albania-times";

export type RegionKey = "Kosove" | "Shqiperi";

export const REGION_LABELS: Record<RegionKey, string> = {
  Kosove: "Kosovë",
  Shqiperi: "Shqipëri — Pushime",
};

export const REGION_CITIES: Record<RegionKey, readonly string[]> = {
  Kosove: Object.keys(CITY_LABELS),
  Shqiperi: ALBANIA_CITIES,
};

export type AnyCityKey = CityKey | AlbaniaCityKey;

export function getCityLabel(region: RegionKey, city: AnyCityKey): string {
  if (region === "Shqiperi") return ALBANIA_CITY_LABELS[city as AlbaniaCityKey] ?? String(city);
  return CITY_LABELS[city as CityKey] ?? String(city);
}

export function getCouncilLabel(region: RegionKey, city: AnyCityKey): string {
  if (region === "Shqiperi") return getCouncilLabelForCity(city as AlbaniaCityKey);
  return CITY_LABELS[city as CityKey] ?? String(city);
}

export function getCouncilGenitive(region: RegionKey, city: AnyCityKey): string {
  if (region === "Shqiperi") return getCouncilGenitiveForCity(city as AlbaniaCityKey);
  return CITY_LABELS[city as CityKey] ?? String(city);
}

export function getRegionLabel(region: RegionKey): string {
  return region === "Kosove" ? "Kosovë · BIK" : "Shqipëri · KMSH";
}

export function getTimesForLocation(
  date: Date,
  region: RegionKey,
  city: AnyCityKey,
): DayTimes {
  if (region === "Shqiperi") return getAlbanianTimesForDate(date, city as AlbaniaCityKey);
  return getTimesForDate(date, city as CityKey);
}

export function getMonthTimesForLocation(
  year: number,
  month: number,
  region: RegionKey,
  city: AnyCityKey,
) {
  if (region === "Shqiperi") return getAlbanianMonthTimes(year, month, city as AlbaniaCityKey);
  return getMonthTimes(year, month, city as CityKey);
}

// ---------- Koordinatat e Kosovës + zbulim automatik i vendndodhjes ----------

export const KOSOVO_CITY_COORDS: Record<CityKey, { lat: number; lon: number }> = {
  Decan: { lat: 42.5406, lon: 20.2889 },
  Gjakova: { lat: 42.3803, lon: 20.4308 },
  Peja: { lat: 42.6593, lon: 20.2887 },
  Prizreni: { lat: 42.2139, lon: 20.7397 },
  Mitrovica: { lat: 42.8914, lon: 20.8660 },
  Sharri: { lat: 42.0692, lon: 20.7247 },
  Ferizaj: { lat: 42.3703, lon: 21.1553 },
  Gjilan: { lat: 42.4635, lon: 21.4694 },
  Prishtina: { lat: 42.6629, lon: 21.1655 },
  FusheKosova: { lat: 42.6370, lon: 21.0960 },
  Podujeva: { lat: 42.9106, lon: 21.1936 },
  Vushtrri: { lat: 42.8231, lon: 20.9675 },
  Presheva: { lat: 42.3089, lon: 21.6497 },
};

export function nearestKosovoCity(lat: number, lon: number): CityKey {
  let best: CityKey = "Prishtina";
  let bestD = Infinity;
  for (const c of Object.keys(KOSOVO_CITY_COORDS) as CityKey[]) {
    const { lat: a, lon: b } = KOSOVO_CITY_COORDS[c];
    const dx = (b - lon) * Math.cos(((a + lat) / 2) * (Math.PI / 180));
    const dy = a - lat;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return best;
}

export function resolveLocationFromCoords(
  lat: number,
  lon: number,
): { region: RegionKey; city: AnyCityKey } {
  if (isInsideAlbania(lat, lon)) {
    return { region: "Shqiperi", city: nearestAlbanianCity(lat, lon) };
  }
  return { region: "Kosove", city: nearestKosovoCity(lat, lon) };
}

export {
  ALBANIA_CITIES,
  ALBANIA_CITY_LABELS,
  ALBANIA_COUNCILS,
  ALBANIA_COUNCIL_LABELS,
  getCouncilForCity,
  getCouncilLabelForCity,
  getCouncilGenitiveForCity,
  nearestAlbanianCity,
  isInsideAlbania,
};
export type { AlbaniaCityKey, AlbaniaCouncilKey };
