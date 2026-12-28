import { useEffect, useMemo, useState } from "react";
import { Settings, MapPin, RefreshCw, Check, AlertCircle, ChevronDown, Compass, Hand, Sunrise, Sunset, Sun, SunMedium, SunDim, Moon, MoonStar, X, Sparkles } from "lucide-react";
import TasbihCounter from "./TasbihCounter";
import VoluntaryDhikr from "./VoluntaryDhikr";
import QiblaCompass from "./QiblaCompass";
import QiblaModal from "./QiblaModal";
import IslamicHolidays, { HolidayCountdownBadges } from "./IslamicHolidays";
import FeaturesDrawer, { FeatureShowcaseGrid, FeatureModalHost, GlobalModuleHost } from "./FeaturesDrawer";
import SiteHeader from "./SiteHeader";
import SiteFooter from "./SiteFooter";
import { RamadanCountdownCard } from "./RamadanCountdown";
import ScrollToTop from "./ScrollToTop";
import { setNextPrayer } from "@/lib/next-prayer";
import CookieConsent from "./CookieConsent";
import { onOpenModule } from "@/lib/modules";
import { SyncOraretButton, LocationQuickSwitch } from "./LocationSync";
import InstallAppPrompt from "./InstallAppPrompt";
import {
  getMonthTimesForLocation,
  getTimesForLocation,
  CARD_KEYS,
  CARD_LABELS,
  CITY_LABELS,
  ALBANIA_CITIES,
  ALBANIA_CITY_LABELS,
  getCityLabel,
  getCouncilLabel,
  getCouncilGenitive,
  getRegionLabel,
  resolveLocationFromCoords,
  KOSOVO_FRIDAY,
  type CityKey,
  type AlbaniaCityKey,
  type AnyCityKey,
  type RegionKey,
  type DayTimes,
} from "@/lib/prayer-data";
import {
  BIK_SYNC_INTERVAL_MS,
  BIK_TIMEZONE,
  bikDateTimeToDate,
  getBikDateKey,
  getBikDateParts,
  getBikDayForDate,
  getBikSnapshot,
  getBikNextPrayer,
  syncBikTakvimi,
  useBikSnapshot,
  type BikNextPrayer,
  type BikSnapshot,
} from "@/lib/bik-api";

const PRAYER_ICONS: Record<keyof DayTimes, typeof Sun> = {
  imsaku: Moon,
  sabahu: Sunrise,
  lindja: Sun,
  dreka: SunMedium,
  ikindia: SunDim,
  akshami: Sunset,
  jacia: MoonStar,
};


const REGION_KEY = "vaktiaks_selected_region";
const LEGACY_REGION_KEY = "vaktia-region-v1";
const ACTIVE_LOCATION_KEY = "vaktiaks_active_location";

export const QIBLA_BY_REGION: Record<RegionKey, number> = { Kosove: 138, Shqiperi: 136 };
const CITY_KEY = "vaktia-city-v1";
const AL_CITY_KEY = "vaktia-al-city-v1";

type ActiveLocation = {
  region: RegionKey;
  city: CityKey;
  alCity: AlbaniaCityKey;
};

function loadActiveLocation(): Partial<ActiveLocation> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(ACTIVE_LOCATION_KEY);
    return raw ? (JSON.parse(raw) as Partial<ActiveLocation>) : null;
  } catch {
    return null;
  }
}

function saveActiveLocation(loc: ActiveLocation) {
  try {
    localStorage.setItem(ACTIVE_LOCATION_KEY, JSON.stringify(loc));
    localStorage.setItem(REGION_KEY, loc.region);
    localStorage.setItem(CITY_KEY, loc.city);
    localStorage.setItem(AL_CITY_KEY, loc.alCity);
  } catch {}
}

function toMin(t: string) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}
function formatClock(d: Date) {
  return new Intl.DateTimeFormat("sq-AL", {
    timeZone: BIK_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(d);
}

function formatGregorian(d: Date) {
  return d.toLocaleDateString("sq-AL", {
    timeZone: BIK_TIMEZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatHijri(d: Date): string {
  try {
    return new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura", {
      timeZone: BIK_TIMEZONE,
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(d);
  } catch {
    return "";
  }
}

function bikPrayerKey(prayer: string): keyof DayTimes | null {
  const value = prayer.toLocaleLowerCase("sq").trim();
  const aliases: Record<string, keyof DayTimes> = {
    imsaku: "imsaku",
    sabahu: "sabahu",
    lindja: "lindja",
    "lindja e diellit": "lindja",
    dreka: "dreka",
    ikindia: "ikindia",
    akshami: "akshami",
    jacia: "jacia",
  };
  return aliases[value] ?? null;
}

function formatCountdown(secs: number): string {
  const s = Math.max(0, Math.floor(secs));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

export default function PrayerDashboard() {
  const snapshot = useBikSnapshot();
  const [mounted, setMounted] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [region, setRegion] = useState<RegionKey>("Kosove");
  const [city, setCity] = useState<CityKey>("Prishtina");
  const [alCity, setAlCity] = useState<AlbaniaCityKey>("Shkoder");
  const [showSettings, setShowSettings] = useState(false);
  const [bikNext, setBikNext] = useState<BikNextPrayer | null>(null);
  const [detecting, setDetecting] = useState(false);

  const activeCity: AnyCityKey = region === "Shqiperi" ? alCity : city;
  const bikDateKey = getBikDateKey(now);
  const bikParts = getBikDateParts(now);
  const nowMin = bikParts.hour * 60 + bikParts.minute + bikParts.second / 60;

  useEffect(() => {
    setMounted(true);
    try {
      const saved = loadActiveLocation();
      const r = (saved?.region ??
        localStorage.getItem(REGION_KEY) ??
        localStorage.getItem(LEGACY_REGION_KEY)) as RegionKey | null;
      if (r === "Kosove" || r === "Shqiperi") setRegion(r);
      const c = (saved?.city ?? localStorage.getItem(CITY_KEY)) as CityKey | null;
      if (c && c in CITY_LABELS) setCity(c);
      const ac = (saved?.alCity ?? localStorage.getItem(AL_CITY_KEY)) as AlbaniaCityKey | null;
      if (ac && (ALBANIA_CITIES as readonly string[]).includes(ac)) setAlCity(ac);
    } catch {}
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  // The first successful sync downloads and validates the complete official snapshot.
  // Later checks are cheap version requests; failed refreshes leave the cache untouched.
  useEffect(() => {
    let active = true;
    const sync = () => {
      syncBikTakvimi().catch(() => {
        // The UI continues to use the bundled/last verified snapshot.
      });
    };
    sync();
    const id = setInterval(sync, BIK_SYNC_INTERVAL_MS);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);

  // Kosovo's next prayer comes from BIK, not from locally calculated times.
  useEffect(() => {
    if (region !== "Kosove") {
      setBikNext(null);
      return;
    }
    let cancelled = false;
    const load = async (force: boolean) => {
      try {
        const value = await getBikNextPrayer(force);
        if (!cancelled) setBikNext(value);
      } catch {
        const cached = getBikSnapshot().next;
        if (!cancelled) {
          setBikNext(cached && Date.parse(cached.starts_at) > Date.now() ? cached : null);
        }
      }
    };
    void load(true);
    const id = setInterval(() => {
      const cached = getBikSnapshot().next;
      if (!cached || Date.parse(cached.starts_at) <= Date.now()) void load(true);
    }, 30_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [region, snapshot.meta.data_version]);

  const times = useMemo(
    () => getTimesForLocation(now, region, activeCity),
    [bikDateKey, region, activeCity, snapshot],
  );

  const activePrayer = useMemo(() => {
    let active: { key: (typeof CARD_KEYS)[number]; startedMin: number } | null = null;
    for (const k of CARD_KEYS) {
      const t = toMin(times[k]);
      if (nowMin >= t && nowMin - t <= 20) active = { key: k, startedMin: t };
    }
    return active;
  }, [times, nowMin]);

  const next = useMemo(() => {
    if (region === "Kosove") {
      if (!bikNext) return null;
      const key = bikPrayerKey(bikNext.prayer);
      if (!key) return null;
      const parsed = Date.parse(bikNext.starts_at);
      const at = Number.isFinite(parsed)
        ? new Date(parsed)
        : bikDateTimeToDate(bikNext.date, bikNext.time);
      return { key, time: bikNext.time, at };
    }

    for (const key of CARD_KEYS) {
      const at = bikDateTimeToDate(bikDateKey, times[key]);
      if (at > now) return { key, time: times[key], at };
    }
    const tomorrow = new Date(now.getTime() + 86_400_000);
    const tomorrowKey = getBikDateKey(tomorrow);
    const tomorrowTimes = getTimesForLocation(tomorrow, region, activeCity);
    const key = CARD_KEYS[0];
    return {
      key,
      time: tomorrowTimes[key],
      at: bikDateTimeToDate(tomorrowKey, tomorrowTimes[key]),
    };
  }, [region, bikNext, times, bikDateKey, now, activeCity]);

  const remainingSecs = next ? (next.at.getTime() - now.getTime()) / 1000 : 0;
  const isFriday = bikParts.weekday === "Fri";
  const nearingAdhan = next !== null && remainingSecs > 0 && remainingSecs <= 240 && !activePrayer;

  const [alertDismissedFor, setAlertDismissedFor] = useState<string | null>(null);
  useEffect(() => setAlertDismissedFor(null), [next?.key]);
  const showAlertPopup = next !== null && nearingAdhan && alertDismissedFor !== next.key;

  useEffect(() => {
    if (!next) return;
    setNextPrayer({
      name: CARD_LABELS[next.key],
      time: next.time,
      minsLeft: Math.max(0, Math.ceil(remainingSecs / 60)),
    });
  }, [next?.key, next?.time, remainingSecs]);

  const persist = (patch: Partial<ActiveLocation>) => {
    saveActiveLocation({ region, city, alCity, ...patch });
  };
  const changeRegion = (value: RegionKey) => {
    setRegion(value);
    persist({ region: value });
  };
  const changeCity = (value: CityKey) => {
    setCity(value);
    persist({ city: value });
  };
  const changeAlCity = (value: AlbaniaCityKey) => {
    setAlCity(value);
    persist({ alCity: value });
  };

  const syncNow = async () => {
    if (region === "Kosove") {
      await syncBikTakvimi({ force: true });
      try {
        const value = await getBikNextPrayer(true);
        setBikNext(value);
      } catch {
        // A valid annual snapshot remains useful even if /next is temporarily unavailable.
      }
    }
    setNow(new Date());
  };

  const autoDetect = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    setDetecting(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const resolved = resolveLocationFromCoords(pos.coords.latitude, pos.coords.longitude);
        setRegion(resolved.region);
        if (resolved.region === "Shqiperi") {
          setAlCity(resolved.city as AlbaniaCityKey);
          saveActiveLocation({ region: resolved.region, city, alCity: resolved.city as AlbaniaCityKey });
        } else {
          setCity(resolved.city as CityKey);
          saveActiveLocation({ region: resolved.region, city: resolved.city as CityKey, alCity });
        }
        setDetecting(false);
      },
      () => setDetecting(false),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const daylightMins = Math.max(0, toMin(times.akshami) - toMin(times.lindja));
  const prevPrayerMin = useMemo(() => {
    let previous: number | null = null;
    for (const k of CARD_KEYS) {
      const t = toMin(times[k]);
      if (t <= nowMin) previous = t;
    }
    return previous ?? toMin(times.jacia) - 24 * 60;
  }, [times, nowMin]);
  const nextMinutes = next ? nowMin + remainingSecs / 60 : nowMin;
  const progressPct = Math.min(
    100,
    Math.max(0, ((nowMin - prevPrayerMin) / Math.max(1, nextMinutes - prevPrayerMin)) * 100),
  );
  const todayBikDay = region === "Kosove" ? getBikDayForDate(now) : null;

  if (!mounted) return <div className="h-screen w-screen bg-background" />;

  return (
    <div className="relative w-full min-h-screen bg-background bg-radial-glow text-foreground">
      {next && showAlertPopup && (
        <ProximityAlertPopup
          prayerLabel={CARD_LABELS[next.key]}
          entryTime={next.time}
          remainingSecs={remainingSecs}
          onDismiss={() => setAlertDismissedFor(next.key)}
        />
      )}
      <SiteHeader
        menu={
          <div className="flex items-center gap-2">
            <SyncOraretButton compact region={region} city={activeCity} onSync={syncNow} />
            <FeaturesDrawer />
          </div>
        }
      />
      <div id="kreu" className="relative min-h-screen w-full pb-20">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage: "radial-gradient(circle at 1px 1px, white 1px, transparent 0)",
            backgroundSize: "32px 32px",
          }}
        />
        <div className="relative flex h-full w-full flex-col gap-3 p-3 sm:gap-[2vh] sm:p-[2vh]">
          <h1 className="sr-only">VaktiaKS — Kohët e namazit dhe faljes për Kosovë dhe Shqipëri</h1>
          <header className="flex flex-col gap-3 rounded-3xl bg-surface/60 backdrop-blur card-glow p-4 sm:flex-row sm:items-center sm:justify-between sm:px-[3vw] sm:py-[2vh]">
            <div className="order-1 flex flex-col items-center sm:order-2">
              <div className="font-bold tabular-nums leading-none text-foreground text-[14vw] sm:text-[14vh] tracking-tight">
                {formatClock(now)}
              </div>
            </div>
            <div className="order-2 flex flex-col items-center gap-1.5 text-center sm:order-1 sm:items-start sm:text-left">
              <button
                onClick={() => setShowSettings(true)}
                className="flex items-center gap-1.5 rounded-full border border-border bg-surface/60 px-3 py-1.5 text-[11px] sm:text-[1.5vh] uppercase tracking-[0.25em] text-foreground/90 hover:border-primary/40 hover:text-primary transition"
                aria-label="Ndrysho vendndodhjen"
              >
                <MapPin className="size-3 sm:size-[1.6vh]" />
                <span>{getCityLabel(region, activeCity)}, {region === "Shqiperi" ? "Shqipëri 🇦🇱" : "Kosovë 🇽🇰"}</span>
              </button>
              <LocationQuickSwitch
                region={region}
                city={city}
                alCity={alCity}
                onRegionChange={changeRegion}
                onCityChange={changeCity}
                onAlCityChange={changeAlCity}
                onAutoDetect={autoDetect}
                detecting={detecting}
              />
              <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                <span className="rounded-full border border-[#B6FF2E]/25 bg-[#B6FF2E]/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#B6FF2E]">
                  {region === "Shqiperi" ? `Këshilli i ${getCouncilGenitive(region, activeCity)}` : `Takvimi · ${getCouncilLabel(region, activeCity)}`}
                </span>
                <SyncOraretButton compact region={region} city={activeCity} onSync={syncNow} />
              </div>
              <div className="text-sm sm:text-[2.4vh] font-medium text-foreground/90 capitalize">{formatGregorian(now)}</div>
              <div className="text-xs sm:text-[1.8vh] text-muted-foreground" dir="rtl">{formatHijri(now)}</div>
            </div>
            <div className="order-3 flex flex-col items-center gap-1 sm:items-end">
              {activePrayer ? (
                <>
                  <div className="text-[11px] sm:text-[1.5vh] uppercase tracking-[0.3em] text-primary/80">{CARD_LABELS[activePrayer.key]}</div>
                  <div className="rounded-2xl px-4 py-2 sm:px-5 sm:py-3 bg-primary/15 ring-1 ring-primary/40 animate-pulse-glow">
                    <div className="text-base sm:text-[2.6vh] font-bold text-primary leading-tight text-center sm:text-right">Tani është koha e namazit!</div>
                    <div className="text-xs sm:text-[1.6vh] text-primary/80 text-center sm:text-right">Faluni 🤲</div>
                  </div>
                </>
              ) : next ? (
                <>
                  <div className="text-[11px] sm:text-[1.5vh] uppercase tracking-[0.3em] text-muted-foreground">Koha e mbetur</div>
                  <div className="text-sm sm:text-[2.2vh] text-foreground/80">{CARD_LABELS[next.key]} pas</div>
                  <div className={["text-3xl sm:text-[5vh] font-bold tabular-nums leading-none", nearingAdhan ? "animate-amber-pulse" : "text-primary"].join(" ")}>{formatCountdown(remainingSecs)}</div>
                </>
              ) : (
                <div className="max-w-[220px] text-center text-xs text-muted-foreground sm:text-right">
                  Namazi i radhës nuk u sinkronizua. Oraret e ditës mbeten nga kopja e fundit e BIK-ut.
                </div>
              )}
            </div>
          </header>

          {isFriday && (
            <div className="flex items-center justify-center gap-2 rounded-2xl bg-primary/10 ring-1 ring-primary/30 px-4 py-2 text-center text-xs sm:text-sm text-primary/90 backdrop-blur">
              <span className="size-2 rounded-full bg-primary animate-pulse" />
              <span className="font-medium">Sot e Xhuma: Ligjërata (Hytbeja) në {region === "Kosove" ? KOSOVO_FRIDAY.khutbah : "12:45"} · Namazi në {region === "Kosove" ? KOSOVO_FRIDAY.prayer : "13:00"}</span>
            </div>
          )}
          {todayBikDay && (todayBikDay.festat || todayBikDay.shenime) && (
            <div className="rounded-2xl border border-[#B6FF2E]/20 bg-[#B6FF2E]/5 px-4 py-2 text-center text-xs text-[#B6FF2E]">
              {todayBikDay.festat && <strong className="mr-2">{todayBikDay.festat}</strong>}
              {todayBikDay.shenime && <span>{todayBikDay.shenime}</span>}
            </div>
          )}

          <main id="namazet" className="grid flex-1 min-h-0 grid-cols-2 grid-rows-4 gap-3 sm:flex-none sm:h-[46vh] sm:my-auto sm:grid-cols-7 sm:grid-rows-1 sm:gap-[1.5vh]">
            {CARD_KEYS.map((k, i) => {
              const isActive = k === next?.key;
              const isLast = i === CARD_KEYS.length - 1;
              const Icon = PRAYER_ICONS[k];
              return (
                <div key={k} className={["relative flex flex-col items-center justify-center gap-2 rounded-3xl p-3 sm:p-[1.5vh] transition-all duration-500", isLast ? "col-span-2 sm:col-span-1" : "", isActive ? "bg-gradient-to-br from-primary/20 via-surface-elevated to-surface card-active" : "bg-surface/70 card-glow"].join(" ")}>
                  {isActive && (
                    <div className="flex items-center gap-1.5 rounded-full bg-primary/20 px-2.5 py-0.5 text-[8px] sm:text-[1vh] font-semibold uppercase tracking-[0.15em] text-primary whitespace-nowrap">
                      <span className="size-1.5 animate-pulse rounded-full bg-primary" /> Namazi i Ardhshëm
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <Icon className={["size-6 sm:size-[3.4vh]", isActive ? "text-primary" : "text-muted-foreground/70"].join(" ")} strokeWidth={1.5} />
                    <div className={["text-[10px] sm:text-[1.8vh] font-medium uppercase tracking-[0.18em] whitespace-nowrap", isActive ? "text-primary" : "text-muted-foreground"].join(" ")}>{CARD_LABELS[k]}</div>
                  </div>
                  <div className={["font-bold tabular-nums leading-none text-[8vw] sm:text-[6.5vh]", isActive ? "text-foreground" : "text-foreground/85"].join(" ")}>{times[k]}</div>
                </div>
              );
            })}
          </main>

          <div className="grid gap-3 rounded-3xl border border-[#00D9A3]/20 bg-[#18282E] p-4 shadow-[0_0_20px_rgba(0,217,165,0.2)] sm:grid-cols-2 sm:items-center sm:p-5">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#9CA3AF]">Gjatësia e Ditës</div>
              <div className="mt-1 text-base font-semibold text-white sm:text-lg">☀️ Gjatësia e ditës sot: {Math.floor(daylightMins / 60)} orë e {daylightMins % 60} min</div>
              <div className="mt-1 text-xs text-[#9CA3AF]">Lindja {times.lindja} → Akshami {times.akshami}</div>
            </div>
            <div>
              <div className="flex items-center justify-between text-xs text-[#9CA3AF]">
                <span>Deri në {next ? CARD_LABELS[next.key] : "namazin e radhës"}</span>
                <span className="font-bold tabular-nums text-[#00D9A3]">{Math.round(progressPct)}%</span>
              </div>
              <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#0B1E24]">
                <div className="h-full rounded-full bg-gradient-to-r from-[#00D9A3] to-[#B6FF2E] transition-[width] duration-1000" style={{ width: `${progressPct}%` }} />
              </div>
            </div>
          </div>
        </div>
        <a href="#more" className="absolute bottom-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 text-[10px] sm:text-xs uppercase tracking-[0.3em] text-muted-foreground/70 hover:text-foreground transition">Më shumë<ChevronDown className="size-4 animate-bounce" /></a>
        <button onClick={() => setShowSettings(true)} aria-label="Cilësimet" className="absolute bottom-3 right-3 rounded-full p-2 text-muted-foreground/60 hover:text-foreground hover:bg-surface transition"><Settings className="size-5" /></button>
      </div>

      <ExtraSection now={now} region={region} city={activeCity} />
      {showSettings && (
        <SettingsModal
          snapshot={snapshot}
          region={region}
          city={city}
          alCity={alCity}
          onClose={() => setShowSettings(false)}
          onRegionChange={changeRegion}
          onCityChange={changeCity}
          onAlCityChange={changeAlCity}
          onSync={syncNow}
        />
      )}
      <SiteFooter />
      <CookieConsent />
      <InstallAppPrompt />
      <ScrollToTop />
      <GlobalModuleHost />
    </div>
  );
}

const DAILY_HADITHS = [
  { ar: "إِنَّمَا الْأَعْمَالُ بِالنِّيَّاتِ", sq: "Veprat vlerësohen sipas qëllimeve.", src: "Buhariu & Muslimi" },
  { ar: "مَنْ لَا يَرْحَمُ لَا يُرْحَمُ", sq: "Kush nuk mëshiron, nuk mëshirohet.", src: "Buhariu" },
  { ar: "الْمُسْلِمُ مَنْ سَلِمَ الْمُسْلِمُونَ مِنْ لِسَانِهِ وَيَدِهِ", sq: "Musliman është ai prej gjuhës e dorës së të cilit janë të sigurt muslimanët.", src: "Buhariu" },
  { ar: "الدِّينُ النَّصِيحَةُ", sq: "Feja është këshillë e sinqertë.", src: "Muslimi" },
  { ar: "خَيْرُكُمْ خَيْرُكُمْ لِأَهْلِهِ", sq: "Më i miri prej jush është ai që sillet më mirë me familjen e tij.", src: "Tirmidhiu" },
  { ar: "الطُّهُورُ شَطْرُ الْإِيمَانِ", sq: "Pastërtia është gjysma e besimit.", src: "Muslimi" },
  { ar: "لَا يُؤْمِنُ أَحَدُكُمْ حَتَّى يُحِبَّ لِأَخِيهِ مَا يُحِبُّ لِنَفْسِهِ", sq: "Askush prej jush nuk beson plotësisht derisa të dojë për vëllanë e tij atë që do për veten.", src: "Buhariu" },
];

const MONTH_NAMES_SQ = [
  "Janar","Shkurt","Mars","Prill","Maj","Qershor",
  "Korrik","Gusht","Shtator","Tetor","Nëntor","Dhjetor",
];

function ExtraSection({
  now, region, city, dataVersion, offsets, globalOffset, onGlobalOffsetChange,
}: { now: Date; region: RegionKey; city: AnyCityKey; dataVersion: number; offsets: Offsets; globalOffset: number; onGlobalOffsetChange: (n: number) => void }) {
  const month = now.getMonth();
  const year = now.getFullYear();
  const today = now.getDate();
  const isAlbania = region === "Shqiperi";
  const [featureModal, setFeatureModal] = useState<Parameters<typeof FeatureModalHost>[0]["open"]>(null);
  const [qiblaOpen, setQiblaOpen] = useState(false);
  const [calTab, setCalTab] = useState<"orari" | "festat">("orari");
  const qibla = QIBLA_BY_REGION[region];

  useEffect(() => onOpenModule((id) => id === "qibla" && setQiblaOpen(true)), []);

  const rows = useMemo(
    () => getMonthTimesForLocation(year, month, region, city).map((r) => ({
      date: r.date,
      times: isAlbania ? r.times : applyOffsets(r.times, offsets),
    })),
    [year, month, region, city, dataVersion, offsets, isAlbania]
  );

  return (
    <section id="more" className="relative w-full px-3 py-8 sm:px-[3vw] sm:py-12 space-y-6 sm:space-y-10">
      {/* Ramazan countdown + holiday badges */}
      <RamadanCountdownCard />
      <HolidayCountdownBadges />

      {/* Theme preview */}
      

      {/* Busulla-Kibla card */}
      <div id="kibla" className="rounded-3xl bg-surface/60 backdrop-blur card-glow p-5 sm:p-7">
        <div className="flex items-center justify-between mb-5">
          <h2 className="flex items-center gap-2 text-xs uppercase tracking-[0.3em] text-muted-foreground">
            <Compass className="size-4" /> Busulla-Kibla
          </h2>
          <button
            onClick={() => setQiblaOpen(true)}
            className="rounded-full border border-[#00D9A3]/40 bg-[#00D9A3]/10 px-3 py-1.5 text-xs font-semibold text-[#00D9A3] transition hover:bg-[#00D9A3]/20"
          >
            Aktivizo Kiblën 🧭
          </button>
        </div>
        <QiblaCompass qibla={qibla} cityLabel={getCityLabel(region, city)} />
      </div>
      {qiblaOpen && (
        <QiblaModal
          cityLabel={getCityLabel(region, city)}
          qibla={qibla}
          onClose={() => setQiblaOpen(false)}
        />
      )}

      {/* Dhikr / Tasbih counter */}
      <div id="dhikr">
        <h2 className="flex items-center gap-2 text-xs uppercase tracking-[0.3em] text-muted-foreground mb-3 px-1">
          <Hand className="size-4" /> Tesbihu pas namazit
        </h2>
        <TasbihCounter />
      </div>

      {/* Voluntary dhikr */}
      <div>
        <VoluntaryDhikr />
      </div>
      {/* Features showcase */}
      <div id="features">
        <h2 className="flex items-center gap-2 text-xs uppercase tracking-[0.3em] text-muted-foreground mb-3 px-1">
          <Sparkles className="size-4" /> Veçoritë e VaktiaKS
        </h2>
        <FeatureShowcaseGrid onOpen={setFeatureModal} />
      </div>
      <FeatureModalHost open={featureModal} onClose={() => setFeatureModal(null)} />


      {/* Monthly table */}
      <div id="kalendari" className="rounded-3xl bg-surface/60 backdrop-blur card-glow overflow-hidden">
        <div className="flex items-center justify-between px-5 sm:px-7 py-4 border-b border-border">
          <div>
            <h2 className="text-xs uppercase tracking-[0.3em] text-muted-foreground">
              Orari mujor
            </h2>
            <div className="text-lg sm:text-xl font-semibold mt-1">
              {calTab === "orari"
                ? `${MONTH_NAMES_SQ[month]} ${year} · ${getCityLabel(region, city)}`
                : "Festat Islame 2027"}
            </div>
          </div>
          <div className="inline-flex shrink-0 rounded-full border border-[#00D9A3]/20 bg-[#0B1E24] p-1">
            {([
              ["orari", "Orari mujor"],
              ["festat", "Festat Islame 2027"],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setCalTab(id)}
                className={[
                  "rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] transition",
                  calTab === id
                    ? "bg-[#00D9A3]/15 text-[#00D9A3]"
                    : "text-[#9CA3AF] hover:text-white",
                ].join(" ")}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {calTab === "festat" ? <IslamicHolidays /> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm sm:text-base">
            <thead className="text-xs uppercase tracking-wider text-muted-foreground bg-surface/40">
              <tr>
                <th className="px-3 py-3 text-left font-medium">Data</th>
                {CARD_KEYS.map((k) => (
                  <th key={k} className="px-3 py-3 text-center font-medium">
                    {CARD_LABELS[k]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const isToday = r.date.getDate() === today;
                return (
                  <tr
                    key={r.date.toISOString()}
                    className={[
                      "border-t border-border/60 transition",
                      isToday ? "bg-primary/10 text-foreground font-semibold" : "text-foreground/85 hover:bg-surface/40",
                    ].join(" ")}
                  >
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {String(r.date.getDate()).padStart(2, "0")}.{String(month + 1).padStart(2, "0")}
                      <span className="ml-2 text-xs text-muted-foreground capitalize">
                        {r.date.toLocaleDateString("sq-AL", { weekday: "short" })}
                      </span>
                    </td>
                    {CARD_KEYS.map((k) => (
                      <td key={k} className="px-3 py-2.5 text-center tabular-nums">
                        {r.times[k]}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        )}
      </div>

      {/* Global offset widget — Kosovë only (Shqipëri ka tabela të plota për qytet) */}
      {!isAlbania && (
        <div className="flex flex-col items-center gap-2 pt-2">
          <div className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground/70">
            Ndryshimi i takvimit
          </div>
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {[-2, -1, 0, 1, 2, 3].map((n) => {
              const active = globalOffset === n;
              const label = n === 0 ? "Prishtinë (0)" : `${n > 0 ? "+" : ""}${n} min`;
              return (
                <button
                  key={n}
                  onClick={() => onGlobalOffsetChange(n)}
                  className={[
                    "rounded-full px-3 py-1 text-xs font-medium transition border",
                    active
                      ? "bg-primary/20 text-primary border-primary/40"
                      : "bg-surface/40 text-muted-foreground border-border hover:text-foreground hover:bg-surface",
                  ].join(" ")}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <p className="text-center text-xs text-muted-foreground pb-2">
        {isAlbania
          ? "Të dhënat zyrtare nga Komuniteti Mysliman i Shqipërisë (KMSH)."
          : "Të dhënat zyrtare nga Bashkësia Islame e Kosovës (BIK)."}
      </p>


    </section>
  );
}

function SettingsModal({
  offsets,
  region,
  city,
  alCity,
  remoteMeta,
  onClose,
  onChange,
  onRegionChange,
  onCityChange,
  onAlCityChange,
  onUpdated,
}: {
  offsets: Offsets;
  region: RegionKey;
  city: CityKey;
  alCity: AlbaniaCityKey;
  remoteMeta: RemoteMeta | null;
  onClose: () => void;
  onChange: (o: Offsets) => void;
  onRegionChange: (r: RegionKey) => void;
  onCityChange: (c: CityKey) => void;
  onAlCityChange: (c: AlbaniaCityKey) => void;
  onUpdated: (meta: RemoteMeta) => void;
}) {
  const [status, setStatus] = useState<"idle" | "loading" | "ok" | "err">("idle");
  const [errMsg, setErrMsg] = useState<string>("");

  const adjust = (k: keyof Offsets, delta: number) => {
    const next = { ...offsets, [k]: Math.max(-30, Math.min(30, offsets[k] + delta)) };
    onChange(next);
  };

  const handleUpdate = async () => {
    setStatus("loading");
    setErrMsg("");
    try {
      const meta = await fetchLatestFromBIK();
      onUpdated(meta);
      setStatus("ok");
      setTimeout(() => setStatus("idle"), 2500);
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : "Gabim i panjohur");
      setStatus("err");
    }
  };

  const lastUpdated = remoteMeta
    ? new Date(remoteMeta.updatedAt).toLocaleString("sq-AL", {
        day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
      })
    : null;

  const regionOptions: { key: RegionKey; label: string }[] = [
    { key: "Kosove", label: "Kosovë 🇽🇰" },
    { key: "Shqiperi", label: "Shqipëri 🇦🇱" },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-3xl bg-surface-elevated p-6 card-glow max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold">Rregullimi i kohëve</h2>
          <button
            onClick={onClose}
            className="text-sm font-semibold text-primary hover:opacity-80 rounded-full px-3 py-1.5 border border-primary/40 bg-primary/10"
          >
            Mbyll
          </button>
        </div>

        {region === "Kosove" && (
          <div className="mb-5 rounded-2xl bg-surface p-4 border border-border">
            <div className="flex items-center justify-between gap-3 mb-2">
              <div>
                <div className="text-xs uppercase tracking-widest text-muted-foreground">
                  Të dhënat BIK
                </div>
                <div className="text-sm font-medium mt-1">
                  {lastUpdated
                    ? `Përditësuar: ${lastUpdated}${remoteMeta?.year ? ` (Takvimi ${remoteMeta.year})` : ""}`
                    : "Po përdoren të dhënat e ndërtuara në app"}
                </div>
              </div>
              <button
                onClick={handleUpdate}
                disabled={status === "loading"}
                className="shrink-0 inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-60"
              >
                <RefreshCw className={`size-4 ${status === "loading" ? "animate-spin" : ""}`} />
                Përditëso
              </button>
            </div>
            {status === "ok" && (
              <div className="flex items-center gap-2 text-xs text-primary mt-2">
                <Check className="size-3.5" /> Të dhënat u përditësuan me sukses.
              </div>
            )}
            {status === "err" && (
              <div className="flex items-center gap-2 text-xs text-destructive mt-2">
                <AlertCircle className="size-3.5" /> Dështoi përditësimi: {errMsg}
              </div>
            )}
          </div>
        )}

        {/* Region toggle */}
        <div className="mb-4">
          <div className="text-xs uppercase tracking-widest text-muted-foreground mb-2">
            Shteti
          </div>
          <div className="grid grid-cols-2 gap-2">
            {regionOptions.map((r) => {
              const active = region === r.key;
              return (
                <button
                  key={r.key}
                  onClick={() => onRegionChange(r.key)}
                  className={[
                    "rounded-xl px-4 py-3 text-sm font-semibold transition border",
                    active
                      ? "bg-primary/15 text-primary border-primary shadow-[0_0_20px_-4px_hsl(var(--primary)/0.6)]"
                      : "bg-surface text-foreground/80 border-border hover:text-foreground hover:border-primary/40",
                  ].join(" ")}
                >
                  {r.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Dynamic city dropdown */}
        <div className="mb-5">
          <label htmlFor="city-select" className="block text-xs uppercase tracking-widest text-muted-foreground mb-2">
            Qyteti
          </label>
          {region === "Kosove" ? (
            <select
              id="city-select"
              value={city}
              onChange={(e) => onCityChange(e.target.value as CityKey)}
              className="w-full rounded-xl bg-surface px-4 py-3 font-medium border border-border focus:outline-none focus:ring-2 focus:ring-primary"
            >
              {(Object.keys(CITY_LABELS) as CityKey[]).map((c) => (
                <option key={c} value={c}>{CITY_LABELS[c]}</option>
              ))}
            </select>
          ) : (
            <select
              id="city-select"
              value={alCity}
              onChange={(e) => onAlCityChange(e.target.value as AlbaniaCityKey)}
              className="w-full rounded-xl bg-surface px-4 py-3 font-medium border border-border focus:outline-none focus:ring-2 focus:ring-primary"
            >
              {(ALBANIA_CITIES as readonly AlbaniaCityKey[]).map((c) => (
                <option key={c} value={c}>{ALBANIA_CITY_LABELS[c]}</option>
              ))}
            </select>
          )}
          <p className="text-xs text-muted-foreground mt-2">
            {region === "Kosove"
              ? "Të dhënat zyrtare nga BIK, me korrigjim minutash sipas qytetit."
              : "Të dhënat zyrtare nga KMSH për qytetin e zgjedhur."}
          </p>
        </div>


        <p className="text-sm text-muted-foreground mb-3">
          Rregullimi manual i kohëve (±30 min):
        </p>
        <div className="space-y-2">
          {CARD_KEYS.map((k) => (
            <div
              key={k}
              className="flex items-center justify-between rounded-xl bg-surface px-4 py-3"
            >
              <span className="font-medium">{CARD_LABELS[k]}</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => adjust(k, -1)}
                  className="size-9 rounded-lg bg-background hover:bg-muted text-lg font-bold"
                >
                  −
                </button>
                <span className="w-16 text-center tabular-nums font-semibold">
                  {offsets[k] > 0 ? `+${offsets[k]}` : offsets[k]} min
                </span>
                <button
                  onClick={() => adjust(k, +1)}
                  className="size-9 rounded-lg bg-background hover:bg-muted text-lg font-bold"
                >
                  +
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ProximityAlertPopup({
  prayerLabel,
  entryTime,
  remainingSecs,
  onDismiss,
}: {
  prayerLabel: string;
  entryTime: string;
  remainingSecs: number;
  onDismiss: () => void;
}) {
  const flooredSecs = Math.max(0, Math.floor(remainingSecs));
  const mm = Math.floor(flooredSecs / 60);
  const ss = flooredSecs % 60;

  useEffect(() => {
    if (flooredSecs <= 0) {
      onDismiss();
    }
  }, [flooredSecs, onDismiss]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-background/70 backdrop-blur-md p-4 animate-in fade-in duration-300"
      onClick={onDismiss}
    >
      <div
        className="relative w-full max-w-md rounded-3xl border border-primary/40 bg-gradient-to-br from-surface-elevated via-surface to-background p-8 text-center card-active"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onDismiss}
          className="absolute top-3 right-3 rounded-full p-1.5 text-muted-foreground hover:bg-surface hover:text-foreground transition"
          aria-label="Mbyll"
        >
          <X className="size-4" />
        </button>
        <div className="text-[10px] uppercase tracking-[0.4em] text-primary/80 mb-2">
          • Namazi i Ardhshëm
        </div>
        <div className="text-2xl sm:text-3xl font-bold text-foreground mb-6">
          {prayerLabel}
        </div>
        <div className="px-2">
          <div className="text-6xl sm:text-7xl font-black tabular-nums leading-none text-foreground animate-gentle-pulse">
            {String(mm).padStart(2, "0")}:{String(ss).padStart(2, "0")}
          </div>
        </div>
        <div className="mt-6 text-sm uppercase tracking-[0.3em] text-muted-foreground">
          Në orën
        </div>
        <div className="text-3xl font-bold tabular-nums text-primary mt-1">
          {entryTime}
        </div>
      </div>
    </div>
  );
}


