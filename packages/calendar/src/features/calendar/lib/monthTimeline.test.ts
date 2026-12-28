import { describe, expect, it } from "vitest";

import {
  MAX_MONTH_INDEX,
  MIN_MONTH_INDEX,
  createTimelineWindow,
  findSnapTarget,
  getMonthHeight,
  getMonthIndexAtOffset,
  getMonthIndexForDate,
  getMonthStartOffset,
  getReadingMonthIndex,
  getScrollTopForDateRow,
  getScrollTopForMonthStart,
  getTimelineDateRow,
  getTimelineMetrics,
  getTimelineScrollHeight,
  getTimelineTailSpacer,
  getTimelineWindowSize,
  getVisibleAnchor,
  getWindowHeight,
  monthIndexToView,
  monthViewToIndex,
  rebaseTimelineWindow,
  restoreTimelineWindowForAnchor,
} from "./monthTimeline";

const metrics = getTimelineMetrics(1024, 600);

describe("month timeline conversions and metrics", () => {
  it("在四位数年份范围内双向转换月份索引", () => {
    expect(monthViewToIndex({ year: 1000, month: 0 })).toBe(MIN_MONTH_INDEX);
    expect(monthViewToIndex({ year: 9999, month: 11 })).toBe(MAX_MONTH_INDEX);
    expect(monthIndexToView(MAX_MONTH_INDEX)).toEqual({
      year: 9999,
      month: 11,
    });
    expect(getMonthIndexForDate("2026-10-27")).toBe(2026 * 12 + 9);
  });

  it("按视口确定行高，并为窗口保留少量缓冲月份", () => {
    expect(getTimelineMetrics(320, 540).rowHeight).toBe(90);
    expect(getTimelineMetrics(1024, 540).rowHeight).toBe(112);
    expect(getTimelineMetrics(1024, 900).rowHeight).toBe(148);
    expect(getTimelineMetrics(1440, 654).rowHeight).toBe(131);
    expect(metrics.rowHeight).toBe(120);
    expect(metrics.separatorHeight).toBe(36);
    expect(getTimelineWindowSize(metrics)).toBe(7);
    expect(getTimelineWindowSize(getTimelineMetrics(1024, 8000))).toBe(14);
  });

  it("窗口始终落在四位数月份范围内", () => {
    const first = createTimelineWindow(monthViewToIndex({ year: 1000, month: 0 }), metrics, 7);
    const last = createTimelineWindow(MAX_MONTH_INDEX, metrics, 7);

    expect(first.startIndex).toBe(MIN_MONTH_INDEX);
    expect(last.startIndex + last.count - 1).toBe(MAX_MONTH_INDEX);
  });
});

describe("month heights, offsets and locations", () => {
  const october = monthViewToIndex({ year: 2026, month: 9 });
  const november = october + 1;
  const december = october + 2;
  const january = october + 3;
  const august = monthViewToIndex({ year: 2026, month: 7 });
  const timelineWindow = { startIndex: october, count: 4 };

  it("5 周和 6 周月份有确定高度", () => {
    expect(getMonthHeight(october, metrics)).toBe(36 + 5 * 120);
    expect(getMonthHeight(august, metrics)).toBe(36 + 6 * 120);
  });

  it("计算窗口累计偏移并反查月份", () => {
    expect(getMonthStartOffset(timelineWindow, october, metrics)).toBe(0);
    expect(getMonthStartOffset(timelineWindow, november, metrics)).toBe(636);
    expect(getMonthStartOffset(timelineWindow, december, metrics)).toBe(1272);
    expect(getMonthStartOffset(timelineWindow, january, metrics)).toBe(1908);
    expect(getWindowHeight(timelineWindow, metrics)).toBe(2664);
    expect(getMonthIndexAtOffset(timelineWindow, 635, metrics)).toBe(october);
    expect(getMonthIndexAtOffset(timelineWindow, 636, metrics)).toBe(november);
    expect(getMonthIndexAtOffset(timelineWindow, 700, metrics)).toBe(november);
    expect(getMonthIndexAtOffset(timelineWindow, 2000, metrics)).toBe(january);
  });

  it("在时间线末尾预留视口高度，让最后一个月能对齐顶部", () => {
    const finalWindow = { startIndex: MAX_MONTH_INDEX - 2, count: 3 };
    const monthOffset = getMonthStartOffset(finalWindow, MAX_MONTH_INDEX, metrics);

    expect(getTimelineTailSpacer(metrics)).toBe(
      Math.max(
        0,
        metrics.viewportHeight - getMonthHeight(MAX_MONTH_INDEX, metrics),
      ),
    );
    expect(getTimelineScrollHeight(finalWindow, metrics)).toBe(
      getWindowHeight(finalWindow, metrics) + getTimelineTailSpacer(metrics),
    );
    expect(getScrollTopForMonthStart(finalWindow, MAX_MONTH_INDEX, metrics)).toBe(
      monthOffset,
    );
  });

  it("计算日期所在周及定位滚动位置", () => {
    const row = getTimelineDateRow(timelineWindow, "2026-10-27", metrics);
    const scrollTop = getScrollTopForDateRow(
      timelineWindow,
      "2026-10-27",
      metrics,
      metrics.viewportHeight / 3,
      "center",
    );

    expect(row?.rowIndex).toBe(4);
    expect(row?.rowTop).toBe(36 + 4 * 120);
    expect(scrollTop).toBe(516 + 60 - 200);
  });

  it("空白补齐行不产生无效日期锚点", () => {
    const february = monthViewToIndex({ year: 2026, month: 1 });
    const window = { startIndex: february, count: 1 };
    const anchor = getVisibleAnchor(
      window,
      getMonthStartOffset(window, february, metrics)! + 36 + 4 * 120 + 12,
      metrics,
    );

    expect(anchor.date).toBe("2026-02-22");
  });

  it("顶部阅读位置与顶部可见日期分别计算", () => {
    expect(getReadingMonthIndex(timelineWindow, 526, metrics)).toBe(november);
    expect(getVisibleAnchor(timelineWindow, 526, metrics).date).toBe(
      "2026-10-25",
    );
  });
});

describe("snap boundaries", () => {
  const october = monthViewToIndex({ year: 2026, month: 9 });
  const november = october + 1;
  const timelineWindow = { startIndex: october, count: 3 };

  it("仅在月份开头不超过 min(48, 视口 8%) 时吸附", () => {
    expect(findSnapTarget(timelineWindow, 0, metrics)).toBeNull();
    expect(findSnapTarget(timelineWindow, 450, metrics)).toBeNull();

    const fromAbove = findSnapTarget(timelineWindow, 600, metrics);
    expect(fromAbove).toMatchObject({
      monthIndex: november,
      scrollTop: 636,
    });

    const fromBelow = findSnapTarget(timelineWindow, 660, metrics);
    expect(fromBelow).toMatchObject({
      monthIndex: november,
      scrollTop: 636,
    });
  });

  it("小视口使用 8% 阈值而不是固定 48px", () => {
    const compactMetrics = getTimelineMetrics(1024, 400);

    expect(compactMetrics.viewportHeight * 0.08).toBe(32);
    expect(findSnapTarget(timelineWindow, 560, compactMetrics)).toBeNull();
    expect(findSnapTarget(timelineWindow, 580, compactMetrics)?.monthIndex).toBe(
      november,
    );
  });

  it("已经位于月份开头或时间线边界时不重复吸附", () => {
    expect(findSnapTarget(timelineWindow, 636, metrics)).toBeNull();

    const firstWindow = { startIndex: MIN_MONTH_INDEX, count: 3 };
    expect(findSnapTarget(firstWindow, 0, metrics)).toBeNull();

    const finalWindow = { startIndex: MAX_MONTH_INDEX - 2, count: 3 };
    const maxScrollTop =
      getTimelineScrollHeight(finalWindow, metrics) - metrics.viewportHeight;

    expect(
      getMonthIndexAtOffset(finalWindow, maxScrollTop, metrics),
    ).toBe(MAX_MONTH_INDEX);
    expect(
      findSnapTarget(
        finalWindow,
        getMonthStartOffset(finalWindow, MAX_MONTH_INDEX, metrics)!,
        metrics,
      ),
    ).toBeNull();
  });
});

describe("virtual window rebasing and restoration", () => {
  const october = monthViewToIndex({ year: 2026, month: 9 });
  const count = 7;
  const initialWindow = { startIndex: october, count };

  it("接近窗口顶部时向前换基准且画面锚点不变", () => {
    const scrollTop = 636 + 20;
    const anchor = getVisibleAnchor(initialWindow, scrollTop, metrics);
    const rebased = rebaseTimelineWindow(initialWindow, scrollTop, metrics);

    expect(rebased).not.toBeNull();
    expect(rebased!.timelineWindow.count).toBe(count);
    expect(rebased!.timelineWindow.startIndex).toBeLessThan(initialWindow.startIndex);

    const nextAnchor = getVisibleAnchor(
      rebased!.timelineWindow,
      rebased!.scrollTop,
      metrics,
    );
    expect(nextAnchor).toEqual(anchor);
  });

  it("接近窗口底部时向后换基准且顶部可见日期不变", () => {
    const nearEndMonth = initialWindow.startIndex + count - 1;
    const scrollTop = getMonthStartOffset(initialWindow, nearEndMonth, metrics)! + 10;
    const anchor = getVisibleAnchor(initialWindow, scrollTop, metrics);
    const rebased = rebaseTimelineWindow(initialWindow, scrollTop, metrics);

    expect(rebased).not.toBeNull();
    expect(rebased!.timelineWindow.startIndex).toBeGreaterThan(
      initialWindow.startIndex,
    );
    expect(
      getVisibleAnchor(
        rebased!.timelineWindow,
        rebased!.scrollTop,
        metrics,
      ),
    ).toEqual(anchor);
  });

  it("换基准时保留轻微滚动后的已聚焦月份", () => {
    const july = monthViewToIndex({ year: 2026, month: 6 });
    const scrollTop = 636 + 20;
    const rebased = rebaseTimelineWindow(
      initialWindow,
      scrollTop,
      metrics,
      july,
    );

    expect(rebased!.timelineWindow.startIndex).toBeLessThanOrEqual(july);
    expect(
      rebased!.timelineWindow.startIndex + rebased!.timelineWindow.count - 1,
    ).toBeGreaterThanOrEqual(july);
  });

  it("窗口或行高变化后恢复到同一可见日期及视口偏移", () => {
    const scrollTop = 636 + 36 + 120 + 9;
    const anchor = getVisibleAnchor(initialWindow, scrollTop, metrics);
    const newMetrics = getTimelineMetrics(390, 480);
    const restored = restoreTimelineWindowForAnchor(anchor, newMetrics);
    const restoredAnchor = getVisibleAnchor(
      restored.timelineWindow,
      restored.scrollTop,
      newMetrics,
    );

    expect(restoredAnchor.date).toBe(anchor.date);
    expect(restoredAnchor.rowTopViewportOffset).toBeCloseTo(
      anchor.rowTopViewportOffset,
      0,
    );
  });

  it("在四位数年份上下边界不再换基准", () => {
    const firstWindow = { startIndex: MIN_MONTH_INDEX, count };
    const lastWindow = {
      startIndex: MAX_MONTH_INDEX - count + 1,
      count,
    };
    const maxScrollTop =
      getTimelineScrollHeight(lastWindow, metrics) - metrics.viewportHeight;

    expect(rebaseTimelineWindow(firstWindow, 0, metrics)).toBeNull();
    expect(rebaseTimelineWindow(lastWindow, maxScrollTop, metrics)).toBeNull();
  });
});
