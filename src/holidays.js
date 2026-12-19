// When TC is closed: weekends and the holidays employees get off. On a closed day nothing runs:
// crops don't grow or dry out, the office plants don't get thirsty, nobody comes in, and there's
// no check-in or Tuesday meeting. (Settings → Testing → "Keep the office open..." overrides it.)
//
// HOLIDAYS lists the days off. Each one is either a fixed date ({ m, d }: month 1-12 and day) or
// "the nth weekday of a month" ({ m, weekday: 0-6 with 0 = Sunday, nth: 1-4, or -1 for the last
// one }). A fixed-date holiday that falls on a Saturday is taken on the Friday before, and one on a
// Sunday on the Monday after. Add or remove lines to match the real calendar.
export const HOLIDAYS = [
  { name: "New Year's Day", m: 1, d: 1 },
  { name: 'Martin Luther King Jr. Day', m: 1, weekday: 1, nth: 3 },
  { name: 'Memorial Day', m: 5, weekday: 1, nth: -1 },
  { name: 'Juneteenth', m: 6, d: 19 },
  { name: 'Independence Day', m: 7, d: 4 },
  { name: 'Labor Day', m: 9, weekday: 1, nth: 1 },
  { name: 'Thanksgiving', m: 11, weekday: 4, nth: 4 },
  { name: 'Day after Thanksgiving', m: 11, weekday: 4, nth: 4, plus: 1 },
  { name: 'Christmas Eve', m: 12, d: 24 },
  { name: 'Christmas Day', m: 12, d: 25 },
  { name: "New Year's Eve", m: 12, d: 31 },
];

const key = (y, m, d) => `${y}-${m}-${d}`;
const cache = new Map(); // year -> Map(key -> name)

/** The holidays taken in a year: Map of "y-m-d" -> name (weekdays only, after moving weekend ones). */
function holidaysOf(y) {
  if (cache.has(y)) return cache.get(y);
  const out = new Map();
  for (const h of HOLIDAYS) {
    let date;
    if (h.d) {
      date = new Date(y, h.m - 1, h.d);
      if (date.getDay() === 6) date.setDate(date.getDate() - 1); // Saturday: the Friday before
      else if (date.getDay() === 0) date.setDate(date.getDate() + 1); // Sunday: the Monday after
    } else if (h.nth === -1) {
      date = new Date(y, h.m, 0); // last day of the month
      while (date.getDay() !== h.weekday) date.setDate(date.getDate() - 1);
    } else {
      date = new Date(y, h.m - 1, 1);
      while (date.getDay() !== h.weekday) date.setDate(date.getDate() + 1);
      date.setDate(date.getDate() + (h.nth - 1) * 7);
    }
    if (h.plus) date.setDate(date.getDate() + h.plus);
    const k = key(date.getFullYear(), date.getMonth() + 1, date.getDate());
    if (!out.has(k)) out.set(k, h.name);
  }
  cache.set(y, out);
  return out;
}

/** The holiday on this date (its name), or null. */
export function holidayName(date = new Date()) {
  const y = date.getFullYear();
  const k = key(y, date.getMonth() + 1, date.getDate());
  // (a Dec 31 Saturday holiday can be taken on Friday Dec 30 of the same year, and New Year's on
  // a Saturday is taken on Friday Dec 31 of the year before: check both years)
  return holidaysOf(y).get(k) || holidaysOf(y + 1).get(k) || null;
}

/** Why TC is closed on this date ('Weekend' or the holiday's name), or null when it's open. */
export function closedWhy(date = new Date()) {
  if (date.getDay() === 0 || date.getDay() === 6) return 'Weekend';
  return holidayName(date);
}

/**
 * Holidays only count from this date on (when they were added to the game), so the day numbers
 * already in saves (crops, plants) stay the same.
 */
const COUNT_FROM = new Date(2026, 11, 1).getTime(); // 1 December 2026

/** How many weekday holidays there are from COUNT_FROM up to (not including) this date. */
const beforeCache = new Map();
export function holidaysBefore(date) {
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  if (beforeCache.has(target)) return beforeCache.get(target); // (it's asked a lot, keep the answers)
  let n = 0;
  const seen = new Set();
  for (let y = 2026; y <= date.getFullYear() + 1; y++) {
    holidaysOf(y).forEach((_, k) => {
      if (seen.has(k)) return;
      seen.add(k);
      const [yy, mm, dd] = k.split('-').map(Number);
      const t = new Date(yy, mm - 1, dd).getTime();
      if (t >= COUNT_FROM && t < target) n++; // (holidaysOf only has weekdays)
    });
  }
  beforeCache.set(target, n);
  return n;
}
