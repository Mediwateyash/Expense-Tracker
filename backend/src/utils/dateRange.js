const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Extract IST (Asia/Kolkata) calendar parts from a Date.
 */
export function getISTParts(date = new Date()) {
  const shifted = new Date(date.getTime() + IST_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1, // 1-12
    day: shifted.getUTCDate(), // 1-31
    hours: shifted.getUTCHours(),
    minutes: shifted.getUTCMinutes(),
    seconds: shifted.getUTCSeconds(),
    dayOfWeek: shifted.getUTCDay(), // 0=Sun..6=Sat
  };
}

/**
 * Construct a UTC Date from IST wall-clock components.
 */
export function makeISTDate(year, month, day, hours = 0, minutes = 0, seconds = 0, ms = 0) {
  return new Date(Date.UTC(year, month - 1, day, hours, minutes, seconds, ms) - IST_OFFSET_MS);
}

/**
 * Format Date as DD/MM/YY in Asia/Kolkata.
 */
export function formatDateDDMMYY(date) {
  if (!date) return '';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  const { year, month, day } = getISTParts(d);
  const dd = String(day).padStart(2, '0');
  const mm = String(month).padStart(2, '0');
  const yy = String(year).slice(-2);
  return `${dd}/${mm}/${yy}`;
}

/**
 * Format Date as DD/MM/YY hh:mm AM/PM in Asia/Kolkata.
 */
export function formatDateTimeDDMMYY(date) {
  if (!date) return '';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  const { hours, minutes } = getISTParts(d);
  const ampm = hours >= 12 ? 'PM' : 'AM';
  const h12 = hours % 12 === 0 ? 12 : hours % 12;
  const hh = String(h12).padStart(2, '0');
  const min = String(minutes).padStart(2, '0');
  return `${formatDateDDMMYY(d)} ${hh}:${min} ${ampm}`;
}

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SHORT_WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function getISTWeekday(date) {
  if (!date) return { dayName: '', shortDay: '', dayIndex: -1 };
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return { dayName: '', shortDay: '', dayIndex: -1 };
  const { dayOfWeek } = getISTParts(d);
  return {
    dayName: WEEKDAY_NAMES[dayOfWeek],
    shortDay: SHORT_WEEKDAY_NAMES[dayOfWeek],
    dayIndex: dayOfWeek,
  };
}

/**
 * Parse a YYYY-MM-DD string as IST start or end of day.
 */
export function parseYMDInIST(ymd, endOfDay = false) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || '').trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const test = makeISTDate(year, month, day);
  const check = getISTParts(test);
  if (check.year !== year || check.month !== month || check.day !== day) return null;
  return endOfDay
    ? makeISTDate(year, month, day, 23, 59, 59, 999)
    : makeISTDate(year, month, day, 0, 0, 0, 0);
}

/**
 * Parse an incoming transaction date string/Date safely in Asia/Kolkata.
 * Supports:
 * - ISO timestamps with timezone offset or Z
 * - 'YYYY-MM-DDTHH:mm' or 'YYYY-MM-DDTHH:mm:ss' (interpreted in IST!)
 * - 'YYYY-MM-DD' (interpreted as IST 12:00 PM or 00:00 if specified)
 * - 'DD/MM/YY' or 'DD/MM/YYYY' (with optional 'h:mm AM/PM' or 'HH:mm')
 */
export function parseTransactionDate(input) {
  if (!input) return null;
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }
  const str = String(input).trim();
  if (!str) return null;

  // ISO with explicit timezone (Z or +HH:MM / -HH:MM)
  if (/[zZ]$|[+-]\d{2}:\d{2}$/.test(str)) {
    const d = new Date(str);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // HTML datetime-local: YYYY-MM-DDTHH:mm(:ss)?
  const isoLocal = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(str);
  if (isoLocal) {
    const [, y, m, d, hh, mm, ss] = isoLocal;
    return makeISTDate(Number(y), Number(m), Number(d), Number(hh), Number(mm), Number(ss || 0), 0);
  }

  // YYYY-MM-DD
  const ymdOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  if (ymdOnly) {
    return makeISTDate(Number(ymdOnly[1]), Number(ymdOnly[2]), Number(ymdOnly[3]), 0, 0, 0, 0);
  }

  // DD/MM/YY(YY) with optional time
  const dmyMatch = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?$/i.exec(str);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    let year = Number(dmyMatch[3]);
    if (year < 100) year += 2000;
    let hours = dmyMatch[4] !== undefined ? Number(dmyMatch[4]) : 0;
    const minutes = dmyMatch[5] !== undefined ? Number(dmyMatch[5]) : 0;
    const seconds = dmyMatch[6] !== undefined ? Number(dmyMatch[6]) : 0;
    const meridiem = dmyMatch[7] ? dmyMatch[7].toUpperCase() : null;
    if (meridiem === 'PM' && hours < 12) hours += 12;
    if (meridiem === 'AM' && hours === 12) hours = 0;
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const candidate = makeISTDate(year, month, day, hours, minutes, seconds, 0);
    const check = getISTParts(candidate);
    if (check.year !== year || check.month !== month || check.day !== day) return null;
    return candidate;
  }

  const fallback = new Date(str);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

/**
 * Resolve dashboard/filter date range bounds in Asia/Kolkata.
 * @param {string} range - today | yesterday | this_week | this_month | last_month | this_year | custom | all_time
 * @param {string} startDate - YYYY-MM-DD or DD/MM/YY
 * @param {string} endDate - YYYY-MM-DD or DD/MM/YY
 * @param {Date} now - reference Date (injectable for testing)
 */
export function resolveDateRange(range = 'all_time', startDate = null, endDate = null, now = new Date()) {
  const key = String(range || 'all_time').toLowerCase().replace(/[\s-]+/g, '_');
  const today = getISTParts(now);

  switch (key) {
    case 'today': {
      return {
        start: makeISTDate(today.year, today.month, today.day, 0, 0, 0, 0),
        end: makeISTDate(today.year, today.month, today.day, 23, 59, 59, 999),
      };
    }
    case 'yesterday': {
      const startToday = makeISTDate(today.year, today.month, today.day, 0, 0, 0, 0);
      const yParts = getISTParts(new Date(startToday.getTime() - 12 * 3600 * 1000));
      return {
        start: makeISTDate(yParts.year, yParts.month, yParts.day, 0, 0, 0, 0),
        end: makeISTDate(yParts.year, yParts.month, yParts.day, 23, 59, 59, 999),
      };
    }
    case 'this_week': {
      // Week starts Monday in India
      const diffToMonday = today.dayOfWeek === 0 ? 6 : today.dayOfWeek - 1;
      const startToday = makeISTDate(today.year, today.month, today.day, 0, 0, 0, 0);
      const monday = new Date(startToday.getTime() - diffToMonday * 24 * 3600 * 1000);
      const mParts = getISTParts(monday);
      const sunday = new Date(monday.getTime() + 6 * 24 * 3600 * 1000);
      const sParts = getISTParts(sunday);
      return {
        start: makeISTDate(mParts.year, mParts.month, mParts.day, 0, 0, 0, 0),
        end: makeISTDate(sParts.year, sParts.month, sParts.day, 23, 59, 59, 999),
      };
    }
    case 'this_month': {
      const lastDay = new Date(Date.UTC(today.year, today.month, 0)).getUTCDate();
      return {
        start: makeISTDate(today.year, today.month, 1, 0, 0, 0, 0),
        end: makeISTDate(today.year, today.month, lastDay, 23, 59, 59, 999),
      };
    }
    case 'last_month': {
      const prevMonth = today.month === 1 ? 12 : today.month - 1;
      const prevYear = today.month === 1 ? today.year - 1 : today.year;
      const lastDay = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
      return {
        start: makeISTDate(prevYear, prevMonth, 1, 0, 0, 0, 0),
        end: makeISTDate(prevYear, prevMonth, lastDay, 23, 59, 59, 999),
      };
    }
    case 'this_year': {
      return {
        start: makeISTDate(today.year, 1, 1, 0, 0, 0, 0),
        end: makeISTDate(today.year, 12, 31, 23, 59, 59, 999),
      };
    }
    case 'custom': {
      const s = startDate ? (parseYMDInIST(startDate, false) || parseTransactionDate(startDate)) : null;
      let e = endDate ? (parseYMDInIST(endDate, true) || parseTransactionDate(endDate)) : null;
      if (e && !parseYMDInIST(endDate, true)) {
        const ep = getISTParts(e);
        e = makeISTDate(ep.year, ep.month, ep.day, 23, 59, 59, 999);
      }
      return { start: s, end: e };
    }
    case 'all_time':
    default: {
      // Allow custom bounds even when range isn't explicitly 'custom' if provided
      if (startDate || endDate) {
        const s = startDate ? (parseYMDInIST(startDate, false) || parseTransactionDate(startDate)) : null;
        const e = endDate ? (parseYMDInIST(endDate, true) || parseTransactionDate(endDate)) : null;
        return { start: s, end: e };
      }
      return { start: null, end: null };
    }
  }
}
