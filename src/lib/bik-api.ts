import { useSyncExternalStore } from "react";
import { z } from "zod";
import seed from "./bik-official-seed.json";

/** The only source used for Kosovo prayer times and Takvimi annotations. */
export const BIK_API_BASE = "https://takvimibik.com/api/v1";
export const BIK_TIMEZONE = "Europe/Tirane";
export const BIK_SYNC_INTERVAL_MS = 6 * 60 * 60 * 1000;

const STORAGE_KEY = "vaktiaks-bik-official-v1";
const SYNC_EVENT = "vaktia:bik-official-sync";
const timeSchema = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const recurringDaySchema = z.object({
  month: z.number().int().min(1).max(12),
  day: z.number().int().min(1).max(31),
  imsaku: timeSchema,
  sabahu: timeSchema,
  lindja: timeSchema,
  dreka: timeSchema,
  ikindia: timeSchema,
  akshami: timeSchema,
  jacia: timeSchema,
  annotations_available: z.boolean(),
  festat: z.string().nullable(),
  shenime: z.string().nullable(),
});

const calendarDaySchema = recurringDaySchema.extend({
  date: dateSchema,
  year: z.number().int().min(1900).max(2100),
});

const metaSchema = z.object({
  source: z.string(),
  timetable_type: z.string(),
  year_independent: z.boolean(),
  last_updated: z.string(),
  data_version: z.string(),
});

const versionSchema = z.object({
  version: z.string(),
  total_records: z.number().int(),
  last_updated: z.string(),
});

const nextPrayerSchema = z.object({
  prayer: z.string(),
  date: dateSchema,
  time: timeSchema,
  starts_at: z.string(),
});

export type BikRecurringDay = z.infer<typeof recurringDaySchema>;
export type BikCalendarDay = z.infer<typeof calendarDaySchema>;
export type BikMeta = z.infer<typeof metaSchema>;
export type BikVersion = z.infer<typeof versionSchema>;
export type BikNextPrayer = z.infer<typeof nextPrayerSchema>;

const snapshotSchema = z.object({
  annual: z.array(recurringDaySchema),
  holidays: z.array(calendarDaySchema),
  upcoming: z.array(calendarDaySchema),
  notes: z.array(calendarDaySchema),
  meta: metaSchema,
  version: versionSchema,
  syncedAt: z.string().nullable(),
  checkedAt: z.string().nullable(),
  upcomingDate: z.string().nullable(),
  next: nextPrayerSchema.nullable(),
  nextFetchedAt: z.string().nullable(),
});

export type BikSnapshot = z.infer<typeof snapshotSchema>;

const seedSchema = z.object({
  annual: z.array(recurringDaySchema),
  holidays: z.array(calendarDaySchema),
  upcoming: z.array(calendarDaySchema),
  notes: z.array(calendarDaySchema),
  meta: metaSchema,
  version: versionSchema,
});
const seedData = seedSchema.parse(seed);

const seedSnapshot: BikSnapshot = {
  annual: seedData.annual,
  holidays: seedData.holidays,
  upcoming: seedData.upcoming,
  notes: seedData.notes,
  meta: seedData.meta,
  version: seedData.version,
  syncedAt: null,
  checkedAt: null,
  upcomingDate: null,
  next: null,
  nextFetchedAt: null,
};

let memorySnapshot: BikSnapshot | null = null;
let syncInFlight: Promise<BikSnapshot> | null = null;

export function validateBikAnnual(days: BikRecurringDay[]): BikRecurringDay[] {
  if (days.length !== 366) throw new Error("Takvimi i BIK-ut duhet të ketë 366 ditë.");
  const expected = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const seen = new Set<string>();
  for (const day of days) {
    const key = `${day.month}-${day.day}`;
    if (seen.has(key)) throw new Error(`Dita e dyfishtë në Takvim: ${key}`);
    seen.add(key);
    const max = expected[day.month - 1];
    if (max === undefined || day.day > max) throw new Error(`Datë e pavlefshme në Takvim: ${key}`);
  }
  for (let month = 1; month <= 12; month += 1) {
    const max = expected[month - 1] ?? 0;
    for (let day = 1; day <= max; day += 1) {
      if (!seen.has(`${month}-${day}`)) throw new Error(`Mungon dita ${month}-${day} në Takvim.`);
    }
  }
  return days;
}

function validateCalendarDays(days: BikCalendarDay[]): BikCalendarDay[] {
  for (const day of days) {
    const expected = `${day.year}-${String(day.month).padStart(2, "0")}-${String(day.day).padStart(2, "0")}`;
    if (day.date !== expected) throw new Error(`Data e festës/shënimit nuk përputhet: ${day.date}`);
  }
  return days;
}

validateBikAnnual(seedData.annual);
validateCalendarDays(seedData.holidays);
validateCalendarDays(seedData.notes);

function readStoredSnapshot(): BikSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = snapshotSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return null;
    validateBikAnnual(parsed.data.annual);
    validateCalendarDays(parsed.data.holidays);
    validateCalendarDays(parsed.data.notes);
    return parsed.data;
  } catch {
    return null;
  }
}

function syncableSnapshot(): BikSnapshot | null {
  const stored = readStoredSnapshot();
  if (stored?.syncedAt) return stored;
  return memorySnapshot?.syncedAt ? memorySnapshot : null;
}

function commitSnapshot(snapshot: BikSnapshot): BikSnapshot {
  memorySnapshot = snapshot;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // The in-memory copy still works when storage is unavailable or full.
    }
    window.dispatchEvent(new Event(SYNC_EVENT));
  }
  return snapshot;
}

export function getBikSnapshot(): BikSnapshot {
  if (!memorySnapshot) memorySnapshot = readStoredSnapshot();
  return memorySnapshot ?? seedSnapshot;
}

export function subscribeBikSnapshot(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(SYNC_EVENT, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(SYNC_EVENT, listener);
    window.removeEventListener("storage", listener);
  };
}

/** React subscription shared by every screen; updates arrive after every verified sync. */
export function useBikSnapshot(): BikSnapshot {
  return useSyncExternalStore(subscribeBikSnapshot, getBikSnapshot, getBikSnapshot);
}

async function fetchBik<T>(path: string, schema: z.ZodType<T>) {
  const response = await fetch(`${BIK_API_BASE}${path}`, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`BIK HTTP ${response.status}`);
  const body: unknown = await response.json();
  const parsed = z
    .object({
      success: z.literal(true),
      timezone: z.literal(BIK_TIMEZONE),
      data: schema,
      meta: metaSchema,
    })
    .safeParse(body);
  if (!parsed.success) throw new Error("Përgjigjja e BIK-ut nuk është e vlefshme.");
  return parsed.data;
}

async function syncNow(options: { force?: boolean }): Promise<BikSnapshot> {
  const cached = syncableSnapshot();
  const checkedAt = cached?.checkedAt ? Date.parse(cached.checkedAt) : 0;
  if (!options.force && cached && Date.now() - checkedAt < BIK_SYNC_INTERVAL_MS) return cached;

  const versionResponse = await fetchBik("/prayer-times/version", versionSchema);
  const today = getBikDateKey(new Date());
  const nowIso = new Date().toISOString();

  if (!options.force && cached && cached.meta.data_version === versionResponse.data.version) {
    let upcoming = cached.upcoming;
    let upcomingDate = cached.upcomingDate;
    if (upcomingDate !== today) {
      const upcomingResponse = await fetchBik("/holidays/upcoming", z.array(calendarDaySchema));
      upcoming = validateCalendarDays(upcomingResponse.data);
      upcomingDate = today;
    }
    return commitSnapshot({
      ...cached,
      checkedAt: nowIso,
      upcoming,
      upcomingDate,
      meta: versionResponse.meta,
      version: versionResponse.data,
    });
  }

  // A new snapshot is committed only after every response has passed validation.
  const [annualResponse, holidaysResponse, upcomingResponse, notesResponse] = await Promise.all([
    fetchBik("/prayer-times/annual", z.array(recurringDaySchema)),
    fetchBik("/holidays", z.array(calendarDaySchema)),
    fetchBik("/holidays/upcoming", z.array(calendarDaySchema)),
    fetchBik("/notes", z.array(calendarDaySchema)),
  ]);
  const annual = validateBikAnnual(annualResponse.data);
  const holidays = validateCalendarDays(holidaysResponse.data);
  const upcoming = validateCalendarDays(upcomingResponse.data);
  const notes = validateCalendarDays(notesResponse.data);
  const versions = new Set([
    annualResponse.meta.data_version,
    holidaysResponse.meta.data_version,
    upcomingResponse.meta.data_version,
    notesResponse.meta.data_version,
  ]);
  if (versions.size !== 1 || !versions.has(versionResponse.data.version)) {
    throw new Error("Versionet e të dhënave të BIK-ut nuk përputhen.");
  }
  const previous = getBikSnapshot();
  return commitSnapshot({
    annual,
    holidays,
    upcoming,
    notes,
    meta: annualResponse.meta,
    version: versionResponse.data,
    syncedAt: nowIso,
    checkedAt: nowIso,
    upcomingDate: today,
    next: previous.next,
    nextFetchedAt: previous.nextFetchedAt,
  });
}

/** Checks the version on open/6-hour interval; force downloads a fresh full snapshot. */
export function syncBikTakvimi(options: { force?: boolean } = {}): Promise<BikSnapshot> {
  if (syncInFlight) return syncInFlight;
  syncInFlight = syncNow(options).finally(() => {
    syncInFlight = null;
  });
  return syncInFlight;
}

export async function getBikNextPrayer(force = false): Promise<BikNextPrayer> {
  const current = getBikSnapshot();
  if (!force && current.next && Date.parse(current.next.starts_at) > Date.now() + 500) {
    return current.next;
  }
  const response = await fetchBik("/prayer-times/next", nextPrayerSchema);
  if (!Number.isFinite(Date.parse(response.data.starts_at))) {
    throw new Error("Ora e namazit të radhës nuk është e vlefshme.");
  }
  const next = response.data;
  commitSnapshot({ ...getBikSnapshot(), next, nextFetchedAt: new Date().toISOString() });
  return next;
}

export type BikDateParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: string;
};

export function getBikDateParts(date: Date): BikDateParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: BIK_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  }).formatToParts(date);
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? "0";
  return {
    year: Number(value("year")),
    month: Number(value("month")),
    day: Number(value("day")),
    hour: Number(value("hour")),
    minute: Number(value("minute")),
    second: Number(value("second")),
    weekday: value("weekday"),
  };
}

export function getBikDateKey(date: Date): string {
  const parts = getBikDateParts(date);
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

export function getBikDayByMonthDay(month: number, day: number): BikRecurringDay | null {
  return getBikSnapshot().annual.find((item) => item.month === month && item.day === day) ?? null;
}

export function getBikDayForDate(date: Date): BikRecurringDay | null {
  const parts = getBikDateParts(date);
  return getBikDayByMonthDay(parts.month, parts.day);
}

/** Converts an official BIK local date/time to an instant without changing its HH:mm value. */
export function bikDateTimeToDate(date: string, time: string): Date {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(time);
  if (!dateMatch || !timeMatch) throw new Error("Datë/orë e pavlefshme e BIK-ut.");
  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);
  const desired = Date.UTC(year, month - 1, day, hour, minute, 0);
  let guess = desired;
  for (let i = 0; i < 2; i += 1) {
    const parts = getBikDateParts(new Date(guess));
    const represented = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, 0);
    guess = desired - (represented - desired);
  }
  return new Date(guess);
}

export type BikRamadanDay = {
  date: string;
  dayNumber: number;
  day: BikRecurringDay;
};

function plainName(value: string | null | undefined): string {
  return (value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export type BikCalendar = {
  year: number | null;
  holidays: BikCalendarDay[];
  upcoming: BikCalendarDay[];
  notes: BikCalendarDay[];
};

const calendarCache = new WeakMap<BikSnapshot, BikCalendar>();

/**
 * BIK publishes one year-independent Takvim, and the year stamped on its holiday and note
 * rows can lag behind the timetable it belongs to. The Takvim's own "e Xhuma" notes name
 * the year: the one in which those days are Fridays. Month, day and names stay untouched.
 */
export function getBikCalendar(snapshot = getBikSnapshot()): BikCalendar {
  const cached = calendarCache.get(snapshot);
  if (cached) return cached;
  const labelled = snapshot.holidays[0]?.year ?? snapshot.notes[0]?.year ?? null;
  let year = labelled;
  if (labelled !== null) {
    const fridays = snapshot.annual.filter(
      (day) => plainName(day.shenime).includes("xhuma") && !(day.month === 2 && day.day === 29),
    );
    if (fridays.length >= 20) {
      const match = [labelled, labelled + 1, labelled - 1].find((candidate) =>
        fridays.every(
          (day) => new Date(Date.UTC(candidate, day.month - 1, day.day)).getUTCDay() === 5,
        ),
      );
      if (match !== undefined) year = match;
    }
  }
  const stamp = (days: BikCalendarDay[]): BikCalendarDay[] => {
    if (year === null || year === labelled) return days;
    const target = year;
    return days.flatMap((day) => {
      if (day.year !== labelled) return [day];
      const real = new Date(Date.UTC(target, day.month - 1, day.day));
      if (real.getUTCMonth() !== day.month - 1) return [];
      return [{ ...day, year: target, date: real.toISOString().slice(0, 10) }];
    });
  };
  const calendar: BikCalendar = {
    year,
    holidays: stamp(snapshot.holidays),
    upcoming: stamp(snapshot.upcoming),
    notes: stamp(snapshot.notes),
  };
  calendarCache.set(snapshot, calendar);
  return calendar;
}

/** Builds only the date range identified by BIK's own Ramazan and Fitër Bajrami entries. */
export function getBikRamadanCalendar(snapshot = getBikSnapshot()): BikRamadanDay[] {
  const holidays = getBikCalendar(snapshot).holidays;
  const start = holidays.find((item) => {
    const name = plainName(item.festat);
    return name.includes("ramazan") && !name.includes("nata") && !name.includes("bajram");
  });
  const end = holidays.find((item) => {
    const name = plainName(item.festat);
    return name.includes("fiter bajram") && !name.includes("nata");
  });
  if (!start || !end) return [];
  const startMs = Date.parse(`${start.date}T00:00:00Z`);
  const endMs = Date.parse(`${end.date}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return [];
  const result: BikRamadanDay[] = [];
  let dayNumber = 1;
  for (let time = startMs; time < endMs; time += 86_400_000) {
    const date = new Date(time).toISOString().slice(0, 10);
    const month = Number(date.slice(5, 7));
    const dayOfMonth = Number(date.slice(8, 10));
    const day = snapshot.annual.find((item) => item.month === month && item.day === dayOfMonth);
    if (day) result.push({ date, dayNumber, day });
    dayNumber += 1;
  }
  return result;
}
