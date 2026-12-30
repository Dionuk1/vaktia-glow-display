import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarDays, Clock, Moon, Sunrise } from "lucide-react";
import type { ReactNode } from "react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import FeaturesDrawer from "@/components/FeaturesDrawer";
import { RamadanCountdownCard, RAMADAN_LABEL } from "@/components/RamadanCountdown";
import {
  BIK_TIMEZONE,
  bikDateTimeToDate,
  getBikCalendar,
  getBikDateKey,
  getBikRamadanCalendar,
  useBikSnapshot,
} from "@/lib/bik-api";

const URL = "https://vaktia-ks.lovable.app/kalendari-ramazanit";
const TITLE = "Kalendari i Ramazanit — Syfyri dhe Iftari | VaktiaKS";
const DESC =
  "Kalendari i Ramazanit për Kosovë me syfyrin (imsakun), iftarin (akshamin), festat dhe shënimet zyrtare nga Takvimi i BIK-ut.";

export const Route = createFileRoute("/kalendari-ramazanit")({
  component: RamadanPage,
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "article" },
      { property: "og:url", content: URL },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: TITLE },
      { name: "twitter:description", content: DESC },
    ],
    links: [{ rel: "canonical", href: URL }],
  }),
});

function InfoCard({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof Moon;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-3xl border border-primary/20 bg-surface/60 p-5 backdrop-blur card-glow sm:p-6">
      <h3 className="flex items-center gap-2 text-base font-bold text-foreground">
        <Icon className="size-4 text-primary" /> {title}
      </h3>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{children}</p>
    </div>
  );
}

function formatRamadanDate(date: string) {
  return new Intl.DateTimeFormat("sq-AL", {
    timeZone: BIK_TIMEZONE,
    weekday: "short",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(bikDateTimeToDate(date, "12:00"));
}

function RamadanPage() {
  const snapshot = useBikSnapshot();
  const ramadan = getBikRamadanCalendar(snapshot);
  const year = ramadan[0]?.date.slice(0, 4) ?? getBikCalendar(snapshot).year?.toString() ?? "BIK";
  const today = getBikDateKey(new Date());

  return (
    <div className="min-h-screen w-full bg-background">
      <SiteHeader menu={<FeaturesDrawer />} />

      <main className="mx-auto w-full max-w-[1100px] px-4 py-10 sm:px-[3vw] sm:py-14">
        <div className="inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary">
          <CalendarDays className="size-4" /> {RAMADAN_LABEL}
        </div>

        <h1 className="mt-4 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Kalendari i Ramazanit {year} për Kosovë
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
          Ditët, festat dhe shënimet më poshtë vijnë nga Takvimi zyrtar i Bashkësisë Islame të
          Kosovës. Syfyri përfundon në imsak dhe iftari bëhet në aksham; minutat nuk ndryshohen.
        </p>

        <section className="mt-8">
          <h2 className="mb-3 text-xs uppercase tracking-[0.3em] text-muted-foreground">
            Ramazani dhe festat
          </h2>
          <RamadanCountdownCard />
        </section>

        <section className="mt-10">
          <h2 className="mb-3 text-xs uppercase tracking-[0.3em] text-muted-foreground">
            Syfyri dhe Iftari
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <InfoCard icon={Sunrise} title="Syfyri · Imsaku">
              Imsaku është përfundimi i kohës së syfyrit. Vlera shfaqet saktësisht siç e kthen
              API-ja zyrtare e BIK-ut.
            </InfoCard>
            <InfoCard icon={Moon} title="Iftari · Akshami">
              Iftari është koha e akshamit. Numërimi mbrapsht dhe orari i çdo dite përdorin
              vlerat zyrtare të Takvimit.
            </InfoCard>
          </div>
        </section>

        <section className="mt-10" aria-labelledby="ramadan-calendar-title">
          <h2 id="ramadan-calendar-title" className="mb-3 text-xs uppercase tracking-[0.3em] text-muted-foreground">
            Kalendari i plotë i Ramazanit
          </h2>
          <div className="overflow-hidden rounded-3xl border border-primary/20 bg-surface/60 backdrop-blur card-glow">
            {ramadan.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-sm">
                  <thead className="bg-surface/40 text-xs uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3 text-left font-medium">Dita</th>
                      <th className="px-4 py-3 text-left font-medium">Data</th>
                      <th className="px-4 py-3 text-center font-medium">Syfyri · Imsaku</th>
                      <th className="px-4 py-3 text-center font-medium">Iftari · Akshami</th>
                      <th className="px-4 py-3 text-left font-medium">Festa / Shënimi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ramadan.map((row) => (
                      <tr
                        key={row.date}
                        className={[
                          "border-t border-border/60",
                          row.date === today ? "bg-primary/10 font-semibold text-foreground" : "text-foreground/85",
                        ].join(" ")}
                      >
                        <td className="px-4 py-3 text-primary">{row.dayNumber}</td>
                        <td className="px-4 py-3 whitespace-nowrap capitalize">{formatRamadanDate(row.date)}</td>
                        <td className="px-4 py-3 text-center tabular-nums">{row.day.imsaku}</td>
                        <td className="px-4 py-3 text-center tabular-nums">{row.day.akshami}</td>
                        <td className="px-4 py-3 text-muted-foreground">{row.day.festat ?? row.day.shenime ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="p-6 text-sm text-muted-foreground">
                Intervali i Ramazanit nuk u identifikua nga festat e kthyera nga BIK-u.
              </p>
            )}
          </div>
        </section>

        <section className="mt-10">
          <div className="rounded-3xl border border-primary/20 bg-surface/60 p-5 backdrop-blur card-glow sm:p-7">
            <p className="text-sm leading-relaxed text-muted-foreground">
              Për orarin e sotëm dhe tabelën mujore, kthehu në faqen kryesore. Kosovë dhe
              Shqipëri mbajnë burime të ndara: BIK për Kosovën dhe KMSH për Shqipërinë.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link
                to="/"
                className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
              >
                <Clock className="size-4" /> Shiko orarin e ditës
              </Link>
              <Link
                to="/"
                hash="kalendari"
                className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-semibold text-foreground/85 transition hover:border-primary/40 hover:text-primary"
              >
                <CalendarDays className="size-4" /> Orari mujor
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
