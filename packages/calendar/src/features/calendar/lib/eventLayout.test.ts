import { describe, expect, it } from "vitest";

import { getDayCellLayout } from "./eventLayout";
import { getTimelineMetrics } from "./monthTimeline";

describe("getDayCellLayout", () => {
  it("1440x900 下两列各 4 条", () => {
    expect(getDayCellLayout(205, 132, true)).toMatchObject({
      columns: 2,
      rows: 4,
      maxVisible: 8,
    });
  });

  it("1920x1080 下两列各 5 条", () => {
    expect(getDayCellLayout(274, 162, true)).toMatchObject({
      columns: 2,
      rows: 5,
      maxVisible: 10,
    });
  });

  it("窄屏 PC 退回单列", () => {
    expect(getDayCellLayout(146, 132, true)).toMatchObject({
      columns: 1,
      rows: 4,
      maxVisible: 4,
    });
  });

  it("390x844 移动端 5 条", () => {
    expect(getDayCellLayout(55, 124, false)).toMatchObject({
      columns: 1,
      rows: 5,
      maxVisible: 5,
    });
  });

  it("320x700 移动端按高度降到 3 条", () => {
    expect(getDayCellLayout(45, 92, false)).toMatchObject({
      columns: 1,
      rows: 3,
      maxVisible: 3,
    });
  });

  it("时间流桌面行高：小窗 3 行、1440x900 4 行、1080p 5 行", () => {
    const small = getTimelineMetrics(1440, 534);
    const laptop = getTimelineMetrics(1440, 654);
    const fullHd = getTimelineMetrics(1920, 834);

    expect(getDayCellLayout(1440 / 7, small.rowHeight, true).rows).toBe(3);
    expect(getDayCellLayout(1440 / 7, laptop.rowHeight, true).rows).toBe(4);
    expect(getDayCellLayout(1920 / 7, fullHd.rowHeight, true).rows).toBe(5);
  });
});
