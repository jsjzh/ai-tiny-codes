export type CalendarDay = {
  date: string;
  dayOfMonth: number;
  weekday: number;
  isToday: boolean;
};

export type CalendarWeek = Array<CalendarDay | null>;

export type MonthView = {
  year: number;
  month: number;
};
