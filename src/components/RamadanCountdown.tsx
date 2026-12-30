import { useEffect, useState } from "react";
import { CalendarDays, Moon } from "lucide-react";
import {
  BIK_TIMEZONE,
  bikDateTimeToDate,
  getBikCalendar,
  getBikDateKey,
  getBikRamadanCalendar,
  useBikSnapshot,
  type BikCalendarDay,
} from "@/lib/bik-api";
import { Modal } from "./FeatureModals";

export const RAMADAN_LABEL = "Kalendari zyrtar i Ramazanit · BIK";

function holidayName(holiday: BikCalendarDay) {
  return holiday.festat ?? holiday.shenime ?? "Shënim i Takvimit";
}

function holidayDate(holiday: BikCalendarDay) {
  return bikDateTimeToDate(holiday.date, "00:00");
}

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("sq-AL", {
    timeZone: BIK_TIMEZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

function useNow() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

function countdownParts(target: Date, now: Date | null) {
  if (!now) return null;
  const total = Math.max(0, Math.floor((target.getTime() - now.getTime()) / 1000));
  return {
    d: Math.floor(total / 86400),
    h: Math.floor((total % 86400) / 3600),
    m: Math.floor((total % 3600) / 60),
    s: total % 60,
  };
}

function shortCountdown(target: Date, now: Date | null) {
  const parts = countdownParts(target, now);
  if (!parts) return "--:--:--";
  const total = parts.d * 86400 + parts.h * 3600 + parts.m * 60 + parts.s;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function Unit({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-2xl border border-[#00D9A3]/25 bg-[#18282E] px-3 py-3 text-center shadow-[0_0_20px_rgba(0,217,165,0.2)]">
      <div className="text-2xl font-bold tabular-nums text-white sm:text-3xl">
        {String(value).padStart(2, "0")}
      </div>
      <div className="mt-1 text-[9px] uppercase tracking-[0.2em] text-[#9CA3AF]">{label}</div>
    </div>
  );
}

export function RamadanCountdownCard() {
  const snapshot = useBikSnapshot();
  const now = useNow();
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const today = now ? getBikDateKey(now) : "";
  const holidays = getBikCalendar(snapshot).holidays;
  const upcoming = holidays.filter((holiday) => holiday.date >= today);
  const ramadan = getBikRamadanCalendar(snapshot);
  const ramadanStart = ramadan[0];
  const selected =
    holidays.find((holiday) => holiday.date === selectedDate) ??
    upcoming[0] ??
    holidays.find((holiday) => holiday.date === ramadanStart?.date) ??
    holidays[0];

  if (!selected) {
    return (
      <div id="ramazani" className="rounded-3xl border border-[#00D9A3]/20 bg-[#18282E] p-5 text-sm text-[#9CA3AF]">
        Festat e BIK-ut nuk janë të disponueshme ende.
      </div>
    );
  }

  const target = holidayDate(selected);
  const left = countdownParts(target, now);
  const isPast = now !== null && target.getTime() < now.getTime();
  const activeRamadan = ramadan.find((day) => day.date === today);
  const syfyrTarget = activeRamadan
    ? bikDateTimeToDate(activeRamadan.date, activeRamadan.day.imsaku)
    : null;
  const iftarTarget = activeRamadan
    ? bikDateTimeToDate(activeRamadan.date, activeRamadan.day.akshami)
    : null;

  return (
    <div
      id="ramazani"
      className="rounded-3xl border border-[#00D9A3]/20 bg-[#18282E] p-5 shadow-[0_0_20px_rgba(0,217,165,0.2)] sm:p-7"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs uppercase tracking-[0.3em] text-[#9CA3AF]">
          <Moon className="size-4 text-[#00D9A3]" /> Ramazani &amp; Festat · BIK
        </div>
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        {holidays.map((holiday) => (
          <button
            key={`${holiday.date}-${holidayName(holiday)}`}
            onClick={() => setSelectedDate(holiday.date)}
            className={[
              "rounded-full border px-3 py-1.5 text-xs font-semibold transition",
              holiday.date === selected.date
                ? "border-[#00D9A3] bg-[#00D9A3] text-[#0B1E24]"
                : "border-[#00D9A3]/25 text-white hover:border-[#00D9A3]/60",
            ].join(" ")}
          >
            {holidayName(holiday)}
          </button>
        ))}
      </div>
      <h3 className="text-lg font-bold text-white sm:text-xl">
        {isPast ? "Data e Takvimit" : "Edhe sa kohë ka mbetur deri"}: {holidayName(selected)}
      </h3>
      <p className="mt-1 text-sm capitalize text-[#9CA3AF]">{formatDate(holidayDate(selected))}</p>
      <div className="mt-4 grid grid-cols-4 gap-2 sm:gap-3">
        <Unit value={left?.d ?? 0} label="Ditë" />
        <Unit value={left?.h ?? 0} label="Orë" />
        <Unit value={left?.m ?? 0} label="Min" />
        <Unit value={left?.s ?? 0} label="Sek" />
      </div>

      {activeRamadan && syfyrTarget && iftarTarget ? (
        <div className="mt-5 rounded-2xl border border-[#00D9A3]/25 bg-[#0B1E24]/60 p-4">
          <div className="text-sm font-bold text-[#00D9A3]">Dita {activeRamadan.dayNumber} e Ramazanit</div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <div className="text-xs uppercase tracking-widest text-[#9CA3AF]">Syfyri · Imsaku {activeRamadan.day.imsaku}</div>
              <div className="mt-1 text-xl font-bold tabular-nums text-white">{shortCountdown(syfyrTarget, now)}</div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-widest text-[#9CA3AF]">Iftari · Akshami {activeRamadan.day.akshami}</div>
              <div className="mt-1 text-xl font-bold tabular-nums text-[#B6FF2E]">{shortCountdown(iftarTarget, now)}</div>
            </div>
          </div>
        </div>
      ) : ramadanStart ? (
        <p className="mt-5 rounded-2xl border border-[#B6FF2E]/20 bg-[#B6FF2E]/5 p-4 text-sm leading-relaxed text-white">
          Takvimi zyrtar përmban {ramadan.length} ditë Ramazani, nga {ramadanStart.date} deri më {ramadan[ramadan.length - 1]?.date}. Syfyri dhe iftari për çdo ditë janë në kalendarin e Ramazanit.
        </p>
      ) : (
        <p className="mt-5 text-sm text-[#9CA3AF]">Intervali i Ramazanit nuk u identifikua nga të dhënat e BIK-ut.</p>
      )}
    </div>
  );
}

export function RamadanModal({ onClose }: { onClose: () => void }) {
  const snapshot = useBikSnapshot();
  const now = useNow();
  const ramadan = getBikRamadanCalendar(snapshot);
  const start = ramadan[0];
  const target = start ? bikDateTimeToDate(start.date, "00:00") : null;
  const left = target ? countdownParts(target, now) : null;

  return (
    <Modal title="Ramazani & Festat · BIK" onClose={onClose}>
      <div className="space-y-4">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#00D9A3]/40 bg-[#00D9A3]/10 px-3 py-1.5 text-xs font-semibold text-[#00D9A3]">
          <CalendarDays className="size-4" /> {RAMADAN_LABEL}
        </div>
        {start && target ? (
          <>
            <p className="text-sm capitalize text-[#9CA3AF]">Fillimi i Ramazanit: {formatDate(target)}</p>
            <div className="grid grid-cols-4 gap-2">
              <Unit value={left?.d ?? 0} label="Ditë" />
              <Unit value={left?.h ?? 0} label="Orë" />
              <Unit value={left?.m ?? 0} label="Min" />
              <Unit value={left?.s ?? 0} label="Sek" />
            </div>
          </>
        ) : (
          <p className="text-sm text-[#9CA3AF]">Ramazani nuk u identifikua nga të dhënat aktuale të BIK-ut.</p>
        )}
        <p className="text-sm leading-relaxed text-[#9CA3AF]">
          Imsaku dhe akshami merren pa ndryshime nga Takvimi zyrtar i BIK-ut. Kalendarin e plotë e gjeni në faqen e Ramazanit.
        </p>
      </div>
    </Modal>
  );
}
