/**
 * Durations and times as work rules write them (docs/design/work-rules.md §3.5): `4 hours`, `2 days`, `2 working days`,
 * `30 minutes`, `1 week`; `the next working day at 9:00`. Working days are Monday to Friday: a weekend day is skipped,
 * nothing else (the business calendar, with working hours and holidays, is future).
 */

export interface Duration {
    amount: number;
    unit: 'minute' | 'hour' | 'day' | 'week';
    working: boolean;
}

const WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

/** The pattern of a duration, for the vocabulary's sentences: `2 working days`, `an hour`, `30 minutes`. */
export const DURATION = String.raw`(?:\d+(?:\.\d+)?|a|an|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:more\s+)?(?:working\s+)?(?:minute|hour|day|week)s?`;

/** A duration's text as a Duration, or null when it is not one. */
export function parseDuration(text: string): Duration | null {
    const m = /^\s*(\d+(?:\.\d+)?|[a-z]+)\s+(?:more\s+)?(working\s+)?(minute|hour|day|week)s?\s*$/i.exec(String(text ?? ''));
    if (!m) return null;
    const amount = /^\d/.test(m[1]) ? Number(m[1]) : WORDS[m[1].toLowerCase()];
    if (amount === undefined || !Number.isFinite(amount)) return null;
    return { amount, unit: m[3].toLowerCase() as Duration['unit'], working: !!m[2] };
}

const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
const isWeekend = (date: Date) => date.getDay() === 0 || date.getDay() === 6;

/** `date` moved on by `duration` (back, with `sign` -1). Working days skip Saturday and Sunday. */
export function addDuration(date: Date, duration: Duration, sign: 1 | -1 = 1): Date {
    const at = new Date(date.getTime());
    if (duration.unit === 'minute') return new Date(at.getTime() + sign * duration.amount * MINUTE);
    if (duration.unit === 'hour') return new Date(at.getTime() + sign * duration.amount * HOUR);
    const days = duration.amount * (duration.unit === 'week' ? 7 : 1);
    if (!duration.working) return new Date(at.getTime() + sign * days * DAY);
    let left = days;
    while (left > 0) {
        at.setDate(at.getDate() + sign);
        if (!isWeekend(at)) left--;
    }
    // a whole number of working days from a weekend lands on the next working day
    while (isWeekend(at)) at.setDate(at.getDate() + sign);
    return at;
}

/** The next working day after `date`, at `hh:mm` (or the same time of day). */
export function nextWorkingDay(date: Date, time?: string): Date {
    const at = addDuration(date, { amount: 1, unit: 'day', working: true });
    const m = time && /^(\d{1,2}):(\d{2})$/.exec(time.trim());
    if (m) at.setHours(Number(m[1]), Number(m[2]), 0, 0);
    return at;
}

/** A duration said back in words, for the Rationale and the tests' messages. */
export function durationText(duration: Duration): string {
    return `${duration.amount} ${duration.working ? 'working ' : ''}${duration.unit}${duration.amount === 1 ? '' : 's'}`;
}

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/**
 * A moment as a test (or a rule) writes it: an ISO date (`2026-05-04`, `2026-05-04T09:00`), or a weekday and a time
 * (`Monday 9:00`) in the week of `week` (a test's first Monday, by default 2026-01-05).
 */
export function parseMoment(text: string, week: Date = new Date(2026, 0, 5)): Date | null {
    const value = String(text ?? '').trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(value)) {
        const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
        return Number.isNaN(date.getTime()) ? null : date;
    }
    const m = /^(sunday|monday|tuesday|wednesday|thursday|friday|saturday)(?:\s+(\d{1,2}):(\d{2}))?$/i.exec(value);
    if (!m) return null;
    const monday = new Date(week.getFullYear(), week.getMonth(), week.getDate());
    const offset = (DAYS.indexOf(m[1].toLowerCase()) + 6) % 7;
    monday.setDate(monday.getDate() + offset);
    monday.setHours(m[2] ? Number(m[2]) : 0, m[3] ? Number(m[3]) : 0, 0, 0);
    return monday;
}
