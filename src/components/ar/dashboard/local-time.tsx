"use client";

import { useSyncExternalStore } from "react";
import { AR_LOCALE, formatDate } from "@/lib/ar/format";

const timeFormat = new Intl.DateTimeFormat(AR_LOCALE, {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const subscribe = () => () => {};

function useIsInBrowser(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}

/** A time in the time zone of the user. The server does not know the zone, so
 * it leaves the place empty. */
export function LocalTime({ value }: { value: string }) {
  const isInBrowser = useIsInBrowser();
  return <time dateTime={value}>{isInBrowser && timeFormat.format(new Date(value))}</time>;
}

/** A date in the time zone of the user. The server gives the UTC date, which is
 * the same for most of the day. */
export function LocalDate({ value }: { value: string }) {
  const timeZone = useIsInBrowser() ? undefined : "UTC";
  return <time dateTime={value}>{formatDate(new Date(value), timeZone)}</time>;
}
