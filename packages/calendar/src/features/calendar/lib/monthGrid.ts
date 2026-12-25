import type { CalendarDay, CalendarWeek } from "../types";
import { formatDateKey } from "./date";

export type MonthLayoutInfo = {
  daysInMonth: number;
  firstWeekday: number;
  rowCount: number;
};

export function getMonthLayoutInfo(
  year: number,
  month: number,
): MonthLayoutInfo {
  const firstDay = new Date(Date.UTC(year, month, 1));
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const firstWeekday = firstDay.getUTCDay();

  return {
    daysInMonth,
    firstWeekday,
    rowCount: Math.max(5, Math.ceil((firstWeekday + daysInMonth) / 7)),
  };
}

export function getMonthRowCount(year: number, month: number): number {
  return getMonthLayoutInfo(year, month).rowCount;
}

export function buildMonthMatrix(year: number, month: number): CalendarWeek[] {
  const { daysInMonth, firstWeekday, rowCount } = getMonthLayoutInfo(
    year,
    month,
  );
  const today = new Date();
  const todayYear = today.getFullYear();
  const todayMonth = today.getMonth();
  const todayDay = today.getDate();

  const weeks: CalendarWeek[] = [];

  for (let row = 0; row < rowCount; row += 1) {
    const week: CalendarWeek = [];

    for (let column = 0; column < 7; column += 1) {
      const dayOfMonth = row * 7 + column - firstWeekday + 1;

      if (dayOfMonth < 1 || dayOfMonth > daysInMonth) {
        week.push(null);
        continue;
      }

      const day: CalendarDay = {
        date: formatDateKey(year, month, dayOfMonth),
        dayOfMonth,
        weekday: column,
        isToday:
          year === todayYear &&
          month === todayMonth &&
          dayOfMonth === todayDay,
      };

      week.push(day);
    }

    weeks.push(week);
  }

  return weeks;
}
