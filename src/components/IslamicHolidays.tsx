import { useEffect, useState } from "react";
import {
  BIK_TIMEZONE,
  bikDateTimeToDate,
  getBikCalendar,
  getBikDateKey,
  useBikSnapshot,
  type BikCalendarDay,
} from "@/lib/bik-api";

function holidayName(holiday: BikCalendarDay) {
  return holiday.festat ?? holiday.shenime ?? "Shënim i Takvimit";
}

function holidayEmoji(name: string) {
  const value = name.toLocaleLowerCase("sq");
  if (value.includes("ramazan") || value.includes("kadr")) return "🌙";
  if (value.includes("bajram")) return "🎉";
  if (value.includes("miraxh") || value.includes("berat") || value.includes("regaib")) return "✨";
  if (value.includes("mevlud")) return "🕌";
  return "📿";
}

function holidayDate(holiday: BikCalendarDay) {
  return bikDateTimeToDate(holiday.date, "12:00");
}

function formatHolidayDate(holiday: BikCalendarDay) {
  return new Intl.DateTimeFormat("sq-AL", {
    timeZone: BIK_TIMEZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(holidayDate(holiday));
}

function daysLeft(holiday: BikCalendarDay, now: Date) {
  const today = getBikDateKey(now);
  return Math.round(
    (Date.parse(`${holiday.date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000,
  );
}

export function HolidayCountdownBadges() {
  const snapshot = useBikSnapshot();
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  if (!now) return null;
  const today = getBikDateKey(now);
  const calendar = getBikCalendar(snapshot);
  const futureHolidays = calendar.holidays.filter((holiday) => holiday.date >= today);
  const upcoming = (calendar.upcoming.length ? calendar.upcoming : futureHolidays)
    .filter((holiday) => holiday.date >= today)
    .slice(0, 3);
  if (!upcoming.length) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {upcoming.map((holiday) => (
        <div
          key={`${holiday.date}-${holidayName(holiday)}`}
          className="flex items-center gap-2 rounded-full border border-[#00D9A3]/20 bg-[#18282E] px-3.5 py-2 shadow-[0_0_20px_rgba(0,217,165,0.2)]"
        >
          <span className="text-base leading-none">{holidayEmoji(holidayName(holiday))}</span>
          <span className="text-xs font-semibold text-white">{holidayName(holiday)}</span>
          <span className="rounded-full bg-[#00D9A3]/15 px-2 py-0.5 text-[10px] font-bold tabular-nums text-[#00D9A3]">
            {daysLeft(holiday, now)} ditë
          </span>
        </div>
      ))}
    </div>
  );
}

export default function IslamicHolidays() {
  const snapshot = useBikSnapshot();
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  const calendar = getBikCalendar(snapshot);
  const year = calendar.year;

  return (
    <div className="space-y-3 p-5 sm:p-7">
      <p className="text-sm text-[#9CA3AF]">
        Datat dhe emërtimet zyrtare nga Takvimi i Bashkësisë Islame të Kosovës (BIK)
        {year ? ` · ${year}` : ""}.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {calendar.holidays.map((holiday) => {
          const left = now ? daysLeft(holiday, now) : null;
          const passed = left !== null && left < 0;
          const name = holidayName(holiday);
          return (
            <div
              key={`${holiday.date}-${name}`}
              className={[
                "rounded-2xl border bg-[#18282E] p-4 transition",
                passed
                  ? "border-[#00D9A3]/10 opacity-60"
                  : "border-[#00D9A3]/20 shadow-[0_0_20px_rgba(0,217,165,0.2)]",
              ].join(" ")}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <span>{holidayEmoji(name)}</span> {name}
                  </div>
                  <div className="mt-1 text-xs capitalize text-[#9CA3AF]">
                    {formatHolidayDate(holiday)}
                  </div>
                  {holiday.shenime && (
                    <div className="mt-0.5 text-[11px] text-[#9CA3AF]/80">{holiday.shenime}</div>
                  )}
                </div>
                {left !== null && !passed && (
                  <span className="shrink-0 rounded-full border border-[#00D9A3]/40 bg-[#00D9A3]/10 px-2.5 py-1 text-[10px] font-bold tabular-nums text-[#00D9A3]">
                    {left} ditë
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
