import type { ReactNode } from "react";
import { LocalTime } from "@/components/ar/dashboard/local-time";
import { formatNumber, getCountryName, getDeviceName } from "@/lib/ar/format";

const UNKNOWN = "غير معروف";
const cardClass = "rounded-2xl border border-gray-800 bg-gray-900 p-5 sm:p-6";

interface ScanReportProps {
  total: number;
  countries: { country: string | null; _count: { _all: number } }[];
  devices: { device: string | null; _count: { _all: number } }[];
  browsers: { browser: string | null; _count: { _all: number } }[];
  recent: {
    id: string;
    city: string | null;
    country: string | null;
    device: string | null;
    os: string | null;
    browser: string | null;
    scannedAt: Date;
  }[];
}

export function ScanReport({ total, countries, devices, browsers, recent }: ScanReportProps) {
  return (
    <>
      <div className="mt-6 grid gap-6 md:grid-cols-3">
        <Counts
          title="الدول"
          total={total}
          rows={countries.map((row) => ({
            name: getCountryName(row.country) ?? UNKNOWN,
            count: row._count._all,
          }))}
        />
        <Counts
          title="الأجهزة"
          total={total}
          rows={devices.map((row) => ({
            name: getDeviceName(row.device) ?? UNKNOWN,
            count: row._count._all,
          }))}
        />
        <Counts
          title="المتصفحات"
          total={total}
          rows={browsers.map((row) => ({
            name: row.browser ?? UNKNOWN,
            count: row._count._all,
          }))}
        />
      </div>

      <section aria-labelledby="recent-heading" className={`mt-6 ${cardClass}`}>
        <h2 id="recent-heading" className="text-base font-semibold text-white">
          {total > recent.length ? `آخر ${formatNumber(recent.length)} مسحة` : "كل المسحات"}
        </h2>
        <ul className="mt-3 divide-y divide-gray-800">
          {recent.map((scan) => (
            <li
              key={scan.id}
              className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3 text-sm"
            >
              <span className="font-medium text-white">
                <Place city={scan.city} country={getCountryName(scan.country)} />
              </span>
              <span className="text-gray-300 sm:ms-auto">
                {getDeviceName(scan.device) ?? UNKNOWN}
                {scan.browser && (
                  <>
                    {" · "}
                    <bdi>{[scan.browser, scan.os].filter(Boolean).join(" / ")}</bdi>
                  </>
                )}
              </span>
              <span className="text-gray-400 max-sm:w-full sm:min-w-52 sm:text-end">
                <LocalTime value={scan.scannedAt.toISOString()} />
              </span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function Place({ city, country }: { city: string | null; country: string | null }): ReactNode {
  if (!city) return country ?? UNKNOWN;
  // The city comes in Latin letters.
  return (
    <>
      {country && `${country}، `}
      <bdi>{city}</bdi>
    </>
  );
}

interface CountsProps {
  title: string;
  total: number;
  rows: { name: string; count: number }[];
}

function Counts({ title, total, rows }: CountsProps) {
  return (
    <section className={cardClass}>
      <h2 className="text-base font-semibold text-white">{title}</h2>
      <ul className="mt-4 space-y-3">
        {rows.map(({ name, count }) => (
          <li key={name}>
            <p className="flex items-center justify-between gap-3 text-sm">
              <bdi className="text-gray-300">{name}</bdi>
              <span className="font-medium text-white">{formatNumber(count)}</span>
            </p>
            <div aria-hidden="true" className="mt-1 h-1.5 rounded-full bg-gray-800">
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${Math.round((count / total) * 100)}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
