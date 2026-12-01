import type {
  RecurrenceUnit,
  RecurringFrequency,
  RecurringFrequencyKey,
  RecurringRule,
} from "./types";

const DAY_MS = 86_400_000;

export const FREQUENCY_OPTIONS: {
  key: RecurringFrequencyKey;
  label: string;
  shortLabel: string;
  frequency: RecurringFrequency;
}[] = [
  { key: "weekly", label: "Every week", shortLabel: "Weekly", frequency: { unit: "week", interval: 1 } },
  {
    key: "fortnightly",
    label: "Every 2 weeks",
    shortLabel: "Fortnightly",
    frequency: { unit: "week", interval: 2 },
  },
  { key: "monthly", label: "Every month", shortLabel: "Monthly", frequency: { unit: "month", interval: 1 } },
  {
    key: "quarterly",
    label: "Every 3 months",
    shortLabel: "Quarterly",
    frequency: { unit: "month", interval: 3 },
  },
  { key: "yearly", label: "Every year", shortLabel: "Yearly", frequency: { unit: "year", interval: 1 } },
];

export function frequencyFromKey(key: string | undefined | null): RecurringFrequency | null {
  return FREQUENCY_OPTIONS.find((option) => option.key === key)?.frequency ?? null;
}

export function frequencyKey(frequency: RecurringFrequency): RecurringFrequencyKey | null {
  return (
    FREQUENCY_OPTIONS.find(
      (option) =>
        option.frequency.unit === frequency.unit && option.frequency.interval === frequency.interval,
    )?.key ?? null
  );
}

export function frequencyLabel(frequency: RecurringFrequency) {
  const preset = FREQUENCY_OPTIONS.find(
    (option) => option.frequency.unit === frequency.unit && option.frequency.interval === frequency.interval,
  );
  if (preset) return preset.label;

  const interval = Math.max(1, frequency.interval);
  const unit = frequency.unit === "week" ? "week" : frequency.unit === "month" ? "month" : "year";
  return interval === 1 ? `Every ${unit}` : `Every ${interval} ${unit}s`;
}

export function frequencyShortLabel(frequency: RecurringFrequency) {
  const preset = FREQUENCY_OPTIONS.find(
    (option) => option.frequency.unit === frequency.unit && option.frequency.interval === frequency.interval,
  );
  if (preset) return preset.shortLabel;

  const interval = Math.max(1, frequency.interval);
  const unit = frequency.unit === "week" ? "wk" : frequency.unit === "month" ? "mo" : "yr";
  return interval === 1 ? `1 ${unit}` : `${interval} ${unit}`;
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

export function parseISODate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function isoFromParts(year: number, month: number, day: number) {
  return `${year}-${pad(month)}-${pad(day)}`;
}

export function daysInUTCMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function addDays(isoDate: string, days: number) {
  const parts = parseISODate(isoDate);
  if (!parts) return isoDate;
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));
  return isoFromParts(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

export function addMonthsClamped(isoDate: string, months: number) {
  const parts = parseISODate(isoDate);
  if (!parts) return isoDate;
  const total = parts.year * 12 + (parts.month - 1) + months;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  const day = Math.min(parts.day, daysInUTCMonth(year, month));
  return isoFromParts(year, month, day);
}

function diffDays(from: string, to: string) {
  const a = parseISODate(from);
  const b = parseISODate(to);
  if (!a || !b) return 0;
  return Math.round(
    (Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day)) / DAY_MS,
  );
}

function diffMonths(from: string, to: string) {
  const a = parseISODate(from);
  const b = parseISODate(to);
  if (!a || !b) return 0;
  return (b.year - a.year) * 12 + (b.month - a.month);
}

export type RecurrenceSchedule = {
  startDate: string;
  endDate?: string;
  frequency: RecurringFrequency;
  nextOccurrenceIndex?: number;
};

function scheduleOf(rule: RecurringRule | RecurrenceSchedule): RecurrenceSchedule {
  return {
    startDate: rule.startDate,
    endDate: rule.endDate,
    frequency: rule.frequency,
    nextOccurrenceIndex: "nextOccurrenceIndex" in rule ? rule.nextOccurrenceIndex : undefined,
  };
}

/** Occurrence number `index` measured from the original anchor date. */
export function occurrenceAt(schedule: RecurringRule | RecurrenceSchedule, index: number) {
  const rule = scheduleOf(schedule);
  const frequency = rule.frequency;
  const safeIndex = Math.max(0, Math.floor(index));
  const interval = Math.max(1, Math.floor(frequency.interval));

  if (frequency.unit === "week") {
    return addDays(rule.startDate, safeIndex * interval * 7);
  }
  if (frequency.unit === "year") {
    return addMonthsClamped(rule.startDate, safeIndex * interval * 12);
  }
  return addMonthsClamped(rule.startDate, safeIndex * interval);
}

export function firstIndexOnOrAfter(schedule: RecurringRule | RecurrenceSchedule, date: string) {
  const rule = scheduleOf(schedule);
  const target = date <= rule.startDate ? rule.startDate : date;
  if (target <= rule.startDate) return 0;

  const interval = Math.max(1, Math.floor(rule.frequency.interval));
  let estimate = 0;

  if (rule.frequency.unit === "week") {
    estimate = Math.max(0, Math.ceil(diffDays(rule.startDate, target) / (interval * 7)));
  } else {
    const months = diffMonths(rule.startDate, target);
    const stepMonths = rule.frequency.unit === "year" ? interval * 12 : interval;
    estimate = Math.max(0, Math.ceil(months / stepMonths));
  }

  while (estimate > 0 && occurrenceAt(rule, estimate - 1) >= target) {
    estimate -= 1;
  }
  while (occurrenceAt(rule, estimate) < target) {
    estimate += 1;
  }
  return estimate;
}

export type RecurrenceOccurrence = {
  index: number;
  date: string;
};

export function projectOccurrences(
  schedule: RecurringRule | RecurrenceSchedule,
  fromDate: string,
  toDate: string,
  options: { startIndex?: number; limit?: number } = {},
): RecurrenceOccurrence[] {
  const rule = scheduleOf(schedule);
  const limit = Math.min(Math.max(options.limit ?? 24, 1), 120);
  const startIndex = options.startIndex ?? firstIndexOnOrAfter(rule, fromDate);
  const occurrences: RecurrenceOccurrence[] = [];

  for (let offset = 0; offset < limit; offset += 1) {
    const index = startIndex + offset;
    const date = occurrenceAt(rule, index);
    if (rule.endDate && date > rule.endDate) break;
    if (date > toDate) break;
    occurrences.push({ index, date });
  }

  return occurrences;
}

export function previewOccurrences(
  schedule: RecurrenceSchedule,
  count = 3,
  fromDate: string,
): RecurrenceOccurrence[] {
  return projectOccurrences(schedule, fromDate, "9999-12-31", {
    startIndex: firstIndexOnOrAfter(schedule, fromDate),
    limit: count,
  });
}

export function isPastEnd(schedule: RecurringRule | RecurrenceSchedule, date: string) {
  const rule = scheduleOf(schedule);
  return Boolean(rule.endDate && date > rule.endDate);
}

export function isRuleFinished(rule: Pick<RecurringRule, "isActive" | "endDate" | "nextDueDate">) {
  return !rule.isActive && Boolean(rule.endDate && rule.nextDueDate > rule.endDate);
}

/** Rough monthly cost/income for commitment summaries. */
export function monthlyEquivalent(amount: number, frequency: RecurringFrequency) {
  const interval = Math.max(1, frequency.interval);
  const annualCount =
    frequency.unit === "week" ? 52 / interval : frequency.unit === "month" ? 12 / interval : 1 / interval;
  return (amount * annualCount) / 12;
}

export function frequencyUnitLabel(unit: RecurrenceUnit, interval: number) {
  const safeInterval = Math.max(1, interval);
  const suffix = safeInterval === 1 ? "" : "s";
  if (unit === "week") return `${safeInterval} week${suffix}`;
  if (unit === "month") return `${safeInterval} month${suffix}`;
  return `${safeInterval} year${suffix}`;
}
