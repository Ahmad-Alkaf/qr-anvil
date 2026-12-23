"use client";

import { useSyncExternalStore } from "react";
import { AR_LOCALE } from "@/lib/ar/format";

const format = new Intl.DateTimeFormat(AR_LOCALE, {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const subscribe = () => () => {};

/** A time in the time zone of the user. The server does not know the zone, so
 * it leaves the place empty. */
export function LocalTime({ value }: { value: string }) {
  const isInBrowser = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  return <time dateTime={value}>{isInBrowser && format.format(new Date(value))}</time>;
}
