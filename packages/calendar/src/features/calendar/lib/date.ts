export const WEEKDAY_LABELS = [
  "周日",
  "周一",
  "周二",
  "周三",
  "周四",
  "周五",
  "周六",
] as const;

export const MONTH_LABELS = [
  "1月",
  "2月",
  "3月",
  "4月",
  "5月",
  "6月",
  "7月",
  "8月",
  "9月",
  "10月",
  "11月",
  "12月",
] as const;

export const MIN_YEAR = 1000;
export const MAX_YEAR = 9999;

export function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

export function formatDateKey(
  year: number,
  month: number,
  dayOfMonth: number,
): string {
  return `${String(year).padStart(4, "0")}-${pad2(month + 1)}-${pad2(dayOfMonth)}`;
}

export function parseDateKey(dateKey: string): {
  year: number;
  month: number;
  day: number;
} {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);

  if (!match) {
    throw new Error(`Invalid date key: ${dateKey}`);
  }

  return {
    year: Number(match[1]),
    month: Number(match[2]) - 1,
    day: Number(match[3]),
  };
}

export function getTodayDateKey(now = new Date()): string {
  return formatDateKey(now.getFullYear(), now.getMonth(), now.getDate());
}
