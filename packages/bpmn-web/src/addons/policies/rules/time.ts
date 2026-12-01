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

/** A time of the calendar a rule waits for (language.ts ScheduleSpec): the next one strictly after `after`. */
export function nextOccurrence(schedule: { every: string; weekday?: number; at: string }, after: Date): Date {
    const [hours, minutes] = String(schedule.at ?? '00:00').split(':').map(Number);
    const at = (d: Date) => { const x = new Date(d); x.setHours(hours || 0, minutes || 0, 0, 0); return x; };
    const monthDay = (year: number, month: number, last: boolean) => {
        const d = last ? new Date(year, month + 1, 0) : new Date(year, month, 1);
        while (isWeekend(d)) d.setDate(d.getDate() + (last ? -1 : 1));
        return at(d);
    };
    if (schedule.every === 'month-end' || schedule.every === 'month-start') {
        const last = schedule.every === 'month-end';
        for (let k = 0; k < 24; k++) {
            const d = monthDay(after.getFullYear(), after.getMonth() + k, last);
            if (d.getTime() > after.getTime()) return d;
        }
    }
    for (let k = 0; k < 15; k++) {
        const d = at(new Date(after.getFullYear(), after.getMonth(), after.getDate() + k));
        if (d.getTime() <= after.getTime()) continue;
        if (schedule.every === 'working day' && isWeekend(d)) continue;
        if (schedule.every === 'weekday' && d.getDay() !== schedule.weekday) continue;
        return d;
    }
    return at(new Date(after.getTime() + DAY));
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const DAYS = ['sunday', 'monday','tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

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
    // a date in words: (Friday) 30 January (2026) (17:00); the year of `week` when none is given
    const d = /^(?:(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday),?\s+)?(\d{1,2})\s+(january|february|march|april|may|june|july|august|september|october|november|december)(?:\s+(\d{4}))?(?:\s+(\d{1,2}):(\d{2}))?$/i.exec(value);
    if (d) {
        const month = MONTHS.indexOf(d[2].toLowerCase());
        return new Date(d[3] ? Number(d[3]) : week.getFullYear(), month, Number(d[1]), d[4] ? Number(d[4]) : 0, d[5] ? Number(d[5]) : 0, 0, 0);
    }
    const m = /^(sunday|monday|tuesday|wednesday|thursday|friday|saturday)(?:\s+(\d{1,2}):(\d{2}))?$/i.exec(value);
    if (!m) return null;
    const monday = new Date(week.getFullYear(), week.getMonth(), week.getDate());
    const offset = (DAYS.indexOf(m[1].toLowerCase()) + 6) % 7;
    monday.setDate(monday.getDate() + offset);
    monday.setHours(m[2] ? Number(m[2]) : 0, m[3] ? Number(m[3]) : 0, 0, 0);
    return monday;
}
