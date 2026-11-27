// Times on a page, written in the reader's own time zone.
//
// The server does not know where the reader is, so a page is given the
// moment itself and the browser writes it out (LocalTime, in
// src/components/shared/local-time.tsx). Emails, signed PDFs, certificates
// and exports keep UTC: one copy of each is read by people in different
// places.

import { DEFAULT_LOCALE } from "./locale.ts";

export type LocalTimeFormat =
  /** "18 de dezembro de 2026" */
  | "date"
  /** Date, 24-hour time and UTC offset. */
  | "dateTime"
  /** Short calendar date. */
  | "shortDate"
  /** Short date, 24-hour time and UTC offset. */
  | "shortDateTime";

const FORMAT_OPTIONS: Record<LocalTimeFormat, Intl.DateTimeFormatOptions> = {
  date: { day: "numeric", month: "long", year: "numeric" },
  dateTime: {
    day: "numeric",
    hour: "2-digit",
    hourCycle: "h23",
    minute: "2-digit",
    month: "long",
    timeZoneName: "shortOffset",
    year: "numeric",
  },
  shortDate: { day: "numeric", month: "short", year: "numeric" },
  shortDateTime: {
    day: "numeric",
    hour: "2-digit",
    hourCycle: "h23",
    minute: "2-digit",
    month: "short",
    timeZoneName: "shortOffset",
  },
};

// One formatter for each format and zone in use: a page writes many times
// the same way, and making a formatter costs far more than using one.
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(
  format: LocalTimeFormat,
  timeZone: string,
): Intl.DateTimeFormat {
  const key = `${format} ${timeZone}`;
  let formatter = formatters.get(key);

  if (!formatter) {
    formatter = new Intl.DateTimeFormat(DEFAULT_LOCALE, {
      ...FORMAT_OPTIONS[format],
      timeZone,
    });
    formatters.set(key, formatter);
  }

  return formatter;
}

/**
 * A moment, in Unix seconds, written out in a time zone such as
 * "America/Detroit". A format with a time of day names the zone, so the same
 * moment read in two places is plainly the same moment.
 */
export function formatLocalTime(
  unixTimestamp: number,
  format: LocalTimeFormat,
  timeZone: string,
): string {
  return (
    formatterFor(format, timeZone)
      .format(new Date(unixTimestamp * 1000))
      // Normalize spacing across ICU versions.
      .replace(/[\u202f\u00a0]/g, " ")
  );
}
