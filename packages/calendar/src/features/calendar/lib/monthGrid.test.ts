import dayjs from "dayjs";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { CalendarDay } from "../types";
import { buildMonthMatrix, getMonthRowCount } from "./monthGrid";

function realDays(weeks: ReturnType<typeof buildMonthMatrix>): CalendarDay[] {
  return weeks
    .flat()
    .filter((day): day is CalendarDay => day !== null);
}

afterEach(() => {
  vi.useRealTimers();
});

describe("buildMonthMatrix", () => {
  it("按真实周数生成 5 行，并在月初补空格", () => {
    const weeks = buildMonthMatrix(2026, 9);

    expect(weeks).toHaveLength(5);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(weeks[0].slice(0, 4)).toEqual([null, null, null, null]);
    expect(weeks[0][4]?.date).toBe("2026-10-01");
    expect(weeks[0][4]?.weekday).toBe(4);
    expect(weeks.at(-1)?.[6]?.date).toBe("2026-10-31");
  });

  it("月初、月末不足一周时只补空格，不显示相邻月份日期", () => {
    const weeks = buildMonthMatrix(2026, 7);
    const days = realDays(weeks);

    expect(weeks).toHaveLength(6);
    expect(weeks[0].slice(0, 6)).toEqual([
      null,
      null,
      null,
      null,
      null,
      null,
    ]);
    expect(weeks[0][6]?.date).toBe("2026-08-01");
    expect(weeks.at(-1)?.slice(0, 2).map((day) => day?.date)).toEqual([
      "2026-08-30",
      "2026-08-31",
    ]);
    expect(weeks.at(-1)?.slice(2)).toEqual([
      null,
      null,
      null,
      null,
      null,
    ]);
    expect(weeks.at(-1)?.[6]).toBeNull();
    expect(days).toHaveLength(31);
  });

  it("周日开始的 2 月补足 5 行，最后一行全部为空", () => {
    const weeks = buildMonthMatrix(2026, 1);

    expect(getMonthRowCount(2026, 1)).toBe(5);
    expect(weeks).toHaveLength(5);
    expect(weeks[0][0]?.date).toBe("2026-02-01");
    expect(weeks[3][6]?.date).toBe("2026-02-28");
    expect(weeks[4]).toEqual([null, null, null, null, null, null, null]);
  });

  it("闰年 2 月包含 2 月 29 日", () => {
    const weeks = buildMonthMatrix(2028, 1);
    const dates = realDays(weeks).map((day) => day.date);

    expect(weeks).toHaveLength(5);
    expect(dates).toContain("2028-02-29");
    expect(dates.at(-1)).toBe("2028-02-29");
    expect(weeks[0].slice(0, 2)).toEqual([null, null]);
  });

  it("周六开头的月份生成 6 行", () => {
    const weeks = buildMonthMatrix(2025, 10);

    expect(weeks).toHaveLength(6);
    expect(weeks[0].slice(0, 6)).toEqual([
      null,
      null,
      null,
      null,
      null,
      null,
    ]);
    expect(weeks[0][6]?.date).toBe("2025-11-01");
    expect(weeks.at(-1)?.[0]?.date).toBe("2025-11-30");
    expect(weeks.at(-1)?.slice(1)).toEqual([
      null,
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  it("跨年月份仍只包含本月的 7 列日期", () => {
    const december = buildMonthMatrix(2025, 11);
    const january = buildMonthMatrix(2026, 0);

    expect(realDays(december).every((day) => day.date.startsWith("2025-12-"))).toBe(true);
    expect(realDays(january).every((day) => day.date.startsWith("2026-01-"))).toBe(true);
    expect(january[0][4]?.date).toBe("2026-01-01");
    expect(january[4][6]?.date).toBe("2026-01-31");
  });

  it("正确标记今天，且同一天只出现一次", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 9, 27, 12));

    const weeks = buildMonthMatrix(2026, 9);
    const days = realDays(weeks);
    const todays = days.filter((day) => day.isToday);

    expect(todays.map((day) => day.date)).toEqual(["2026-10-27"]);
    expect(new Set(days.map((day) => day.date)).size).toBe(days.length);
  });

  it("支持四位数年份边界", () => {
    const earliest = buildMonthMatrix(1000, 0);
    const latest = buildMonthMatrix(9999, 11);

    expect(realDays(earliest)[0].date).toBe("1000-01-01");
    expect(realDays(latest).at(-1)?.date).toBe("9999-12-31");
  });

  it("全年月份都只有 5 或 6 行", () => {
    for (const year of [2025, 2026, 2028]) {
      for (let month = 0; month < 12; month += 1) {
        expect([5, 6]).toContain(buildMonthMatrix(year, month).length);
      }
    }
  });

  it("连续月份拼接后日期不重复、不缺失", () => {
    const dates: string[] = [];

    for (let year = 2027; year <= 2028; year += 1) {
      for (let month = 0; month < 12; month += 1) {
        dates.push(
          ...realDays(buildMonthMatrix(year, month)).map((day) => day.date),
        );
      }
    }

    expect(new Set(dates).size).toBe(dates.length);
    expect(dates[0]).toBe("2027-01-01");
    expect(dates.at(-1)).toBe("2028-12-31");

    for (let index = 1; index < dates.length; index += 1) {
      expect(dates[index]).toBe(
        dayjs(dates[index - 1]).add(1, "day").format("YYYY-MM-DD"),
      );
    }
  });
});
