import type { MonthView } from "../types";
import {
  MAX_YEAR,
  MIN_YEAR,
  formatDateKey,
  parseDateKey,
} from "./date";
import { getMonthLayoutInfo } from "./monthGrid";

export const MONTH_SEPARATOR_HEIGHT = 36;
export const TIMELINE_READING_RATIO = 1 / 3;
export const SNAP_MAX_DISTANCE = 48;
export const SNAP_VIEWPORT_RATIO = 0.08;
export const WINDOW_BUFFER_MONTHS = 2;

export const MIN_MONTH_INDEX = MIN_YEAR * 12;
export const MAX_MONTH_INDEX = MAX_YEAR * 12 + 11;

export type TimelineMetrics = {
  separatorHeight: number;
  rowHeight: number;
  viewportWidth: number;
  viewportHeight: number;
};

export type TimelineWindow = {
  startIndex: number;
  count: number;
};

export type TimelineLocation = {
  monthIndex: number;
  monthStartOffset: number;
  monthHeight: number;
  offsetInMonth: number;
};

export type TimelineDateAnchor = {
  date: string;
  rowTopViewportOffset: number;
};

export type TimelineDateRow = {
  monthIndex: number;
  rowIndex: number;
  rowTop: number;
  rowHeight: number;
};

export type TimelineSnapTarget = {
  monthIndex: number;
  scrollTop: number;
  distance: number;
};

export function clampMonthIndex(index: number): number {
  return Math.min(MAX_MONTH_INDEX, Math.max(MIN_MONTH_INDEX, index));
}

export function monthViewToIndex(view: MonthView): number {
  return view.year * 12 + view.month;
}

export function monthIndexToView(index: number): MonthView {
  const clamped = clampMonthIndex(index);

  return {
    year: Math.floor(clamped / 12),
    month: clamped % 12,
  };
}

export function getMonthIndexForDate(dateKey: string): number {
  const date = parseDateKey(dateKey);
  return monthViewToIndex({ year: date.year, month: date.month });
}

export function getTimelineMetrics(
  viewportWidth: number,
  viewportHeight: number,
): TimelineMetrics {
  const width = Math.max(1, Math.floor(viewportWidth));
  const height = Math.max(1, Math.floor(viewportHeight));
  const isDesktop = width >= 640;
  // 桌面按视口 1/5 取行高并夹在 112–148px：含多字段事项的日期会转单列，
  // 行高太矮时「训练 / 训练内容」会被挤进 +N。1440×900 可放 4 行，1080p 放 5 行。
  const minRowHeight = isDesktop ? 112 : 72;
  const maxRowHeight = isDesktop ? 148 : 96;
  const rowsPerViewport = isDesktop ? 5 : 6;
  const rowHeight = Math.round(
    Math.max(
      minRowHeight,
      Math.min(maxRowHeight, height / rowsPerViewport),
    ),
  );

  return {
    separatorHeight: MONTH_SEPARATOR_HEIGHT,
    rowHeight,
    viewportWidth: width,
    viewportHeight: height,
  };
}

export function getTimelineWindowSize(metrics: TimelineMetrics): number {
  const minimumMonthHeight =
    metrics.separatorHeight + metrics.rowHeight * 5;
  const visibleMonths = Math.max(
    1,
    Math.ceil(metrics.viewportHeight / minimumMonthHeight),
  );

  return Math.min(14, Math.max(7, visibleMonths + 6));
}

export function createTimelineWindow(
  index: number,
  metrics: TimelineMetrics,
  count = getTimelineWindowSize(metrics),
): TimelineWindow {
  const safeCount = Math.max(
    1,
    Math.min(count, MAX_MONTH_INDEX - MIN_MONTH_INDEX + 1),
  );
  const maxStart = MAX_MONTH_INDEX - safeCount + 1;
  const centered = clampMonthIndex(index) - Math.floor(safeCount / 2);

  return {
    startIndex: Math.min(maxStart, Math.max(MIN_MONTH_INDEX, centered)),
    count: safeCount,
  };
}

export function getMonthHeight(
  monthIndex: number,
  metrics: TimelineMetrics,
): number {
  const view = monthIndexToView(monthIndex);
  const rowCount = getMonthLayoutInfo(view.year, view.month).rowCount;
  return metrics.separatorHeight + rowCount * metrics.rowHeight;
}

export function getWindowHeight(
  timelineWindow: TimelineWindow,
  metrics: TimelineMetrics,
): number {
  let height = 0;

  for (let index = 0; index < timelineWindow.count; index += 1) {
    height += getMonthHeight(timelineWindow.startIndex + index, metrics);
  }

  return height;
}

export function getTimelineTailSpacer(metrics: TimelineMetrics): number {
  return Math.max(
    0,
    metrics.viewportHeight - getMonthHeight(MAX_MONTH_INDEX, metrics),
  );
}

export function getTimelineScrollHeight(
  timelineWindow: TimelineWindow,
  metrics: TimelineMetrics,
): number {
  const monthHeight = getWindowHeight(timelineWindow, metrics);
  const includesTimelineEnd =
    timelineWindow.startIndex + timelineWindow.count - 1 >= MAX_MONTH_INDEX;

  return monthHeight + (includesTimelineEnd ? getTimelineTailSpacer(metrics) : 0);
}

export function clampTimelineScrollTop(
  timelineWindow: TimelineWindow,
  scrollTop: number,
  metrics: TimelineMetrics,
): number {
  const maxScrollTop = Math.max(
    0,
    getTimelineScrollHeight(timelineWindow, metrics) -
      metrics.viewportHeight,
  );

  return Math.min(maxScrollTop, Math.max(0, scrollTop));
}

export function getMonthStartOffset(
  timelineWindow: TimelineWindow,
  monthIndex: number,
  metrics: TimelineMetrics,
): number | null {
  const endIndex = timelineWindow.startIndex + timelineWindow.count - 1;

  if (
    monthIndex < timelineWindow.startIndex ||
    monthIndex > endIndex
  ) {
    return null;
  }

  let offset = 0;

  for (
    let index = timelineWindow.startIndex;
    index < monthIndex;
    index += 1
  ) {
    offset += getMonthHeight(index, metrics);
  }

  return offset;
}

export function locateTimelineOffset(
  timelineWindow: TimelineWindow,
  offset: number,
  metrics: TimelineMetrics,
): TimelineLocation {
  const startIndex = timelineWindow.startIndex;
  const endIndex = startIndex + timelineWindow.count - 1;
  let monthStartOffset = 0;

  for (let index = startIndex; index <= endIndex; index += 1) {
    const monthHeight = getMonthHeight(index, metrics);
    const monthEnd = monthStartOffset + monthHeight;

    if (offset < monthEnd || index === endIndex) {
      return {
        monthIndex: index,
        monthStartOffset,
        monthHeight,
        offsetInMonth: Math.max(
          0,
          Math.min(monthHeight, offset - monthStartOffset),
        ),
      };
    }

    monthStartOffset = monthEnd;
  }

  return {
    monthIndex: endIndex,
    monthStartOffset: 0,
    monthHeight: getMonthHeight(endIndex, metrics),
    offsetInMonth: 0,
  };
}

export function getMonthIndexAtOffset(
  timelineWindow: TimelineWindow,
  offset: number,
  metrics: TimelineMetrics,
): number {
  return locateTimelineOffset(timelineWindow, offset, metrics).monthIndex;
}

export function getReadingMonthIndex(
  timelineWindow: TimelineWindow,
  scrollTop: number,
  metrics: TimelineMetrics,
): number {
  return getMonthIndexAtOffset(
    timelineWindow,
    scrollTop + metrics.viewportHeight * TIMELINE_READING_RATIO,
    metrics,
  );
}

export function getTimelineDateRow(
  timelineWindow: TimelineWindow,
  dateKey: string,
  metrics: TimelineMetrics,
): TimelineDateRow | null {
  const date = parseDateKey(dateKey);
  const monthIndex = monthViewToIndex({
    year: date.year,
    month: date.month,
  });
  const monthStartOffset = getMonthStartOffset(
    timelineWindow,
    monthIndex,
    metrics,
  );

  if (monthStartOffset === null) {
    return null;
  }

  const info = getMonthLayoutInfo(date.year, date.month);
  const rowIndex = Math.floor(
    (info.firstWeekday + date.day - 1) / 7,
  );

  return {
    monthIndex,
    rowIndex,
    rowTop:
      monthStartOffset +
      metrics.separatorHeight +
      rowIndex * metrics.rowHeight,
    rowHeight: metrics.rowHeight,
  };
}

export function getVisibleAnchor(
  timelineWindow: TimelineWindow,
  scrollTop: number,
  metrics: TimelineMetrics,
): TimelineDateAnchor {
  const location = locateTimelineOffset(
    timelineWindow,
    scrollTop,
    metrics,
  );
  const view = monthIndexToView(location.monthIndex);
  const info = getMonthLayoutInfo(view.year, view.month);
  const rawRowIndex =
    location.offsetInMonth < metrics.separatorHeight
      ? 0
      : Math.floor(
          (location.offsetInMonth - metrics.separatorHeight) /
            metrics.rowHeight,
        );
  const lastRealRow = Math.floor(
    (info.firstWeekday + info.daysInMonth - 1) / 7,
  );
  const rowIndex = Math.min(
    Math.max(0, rawRowIndex),
    Math.max(0, lastRealRow),
  );
  const day = Math.max(
    1,
    rowIndex * 7 - info.firstWeekday + 1,
  );
  const rowTop =
    location.monthStartOffset +
    metrics.separatorHeight +
    rowIndex * metrics.rowHeight;

  return {
    date: formatDateKey(view.year, view.month, day),
    rowTopViewportOffset: rowTop - scrollTop,
  };
}

export function getScrollTopForDateRow(
  timelineWindow: TimelineWindow,
  dateKey: string,
  metrics: TimelineMetrics,
  targetViewportY: number,
  mode: "top" | "center" = "top",
): number | null {
  const row = getTimelineDateRow(timelineWindow, dateKey, metrics);

  if (!row) {
    return null;
  }

  const anchorOffset =
    mode === "center" ? row.rowHeight / 2 : 0;

  return clampTimelineScrollTop(
    timelineWindow,
    row.rowTop + anchorOffset - targetViewportY,
    metrics,
  );
}

export function getScrollTopForMonthStart(
  timelineWindow: TimelineWindow,
  monthIndex: number,
  metrics: TimelineMetrics,
): number | null {
  const offset = getMonthStartOffset(timelineWindow, monthIndex, metrics);

  if (offset === null) {
    return null;
  }

  return clampTimelineScrollTop(timelineWindow, offset, metrics);
}

export function findSnapTarget(
  timelineWindow: TimelineWindow,
  scrollTop: number,
  metrics: TimelineMetrics,
): TimelineSnapTarget | null {
  const threshold = Math.min(
    SNAP_MAX_DISTANCE,
    metrics.viewportHeight * SNAP_VIEWPORT_RATIO,
  );
  const endIndex =
    timelineWindow.startIndex + timelineWindow.count - 1;
  let offset = 0;
  let closest: TimelineSnapTarget | null = null;

  for (
    let index = timelineWindow.startIndex;
    index <= endIndex;
    index += 1
  ) {
    const targetScrollTop = clampTimelineScrollTop(
      timelineWindow,
      offset,
      metrics,
    );
    const distance = targetScrollTop - scrollTop;

    if (
      Math.abs(distance) <= threshold &&
      Math.abs(distance) >= 0.75 &&
      (!closest || Math.abs(distance) < Math.abs(closest.distance))
    ) {
      closest = {
        monthIndex: index,
        scrollTop: targetScrollTop,
        distance,
      };
    }

    offset += getMonthHeight(index, metrics);
  }

  return closest;
}

function includeFocusedMonth(
  startIndex: number,
  count: number,
  anchorMonthIndex: number,
  focusedMonthIndex: number | null,
): number {
  if (focusedMonthIndex === null) {
    return startIndex;
  }

  const maxStart = MAX_MONTH_INDEX - count + 1;
  const canIncludeFocus =
    focusedMonthIndex >= anchorMonthIndex - (count - 3) &&
    focusedMonthIndex <= anchorMonthIndex + (count - 3);

  if (!canIncludeFocus) {
    return startIndex;
  }

  let nextStart = startIndex;

  if (focusedMonthIndex < nextStart) {
    nextStart = focusedMonthIndex;
  } else if (focusedMonthIndex > nextStart + count - 1) {
    nextStart = focusedMonthIndex - count + 1;
  }

  return Math.min(maxStart, Math.max(MIN_MONTH_INDEX, nextStart));
}

export function rebaseTimelineWindow(
  timelineWindow: TimelineWindow,
  scrollTop: number,
  metrics: TimelineMetrics,
  focusedMonthIndex: number | null = null,
): { timelineWindow: TimelineWindow; scrollTop: number } | null {
  const count = timelineWindow.count;
  const startIndex = timelineWindow.startIndex;
  const endIndex = startIndex + count - 1;
  const topMonthIndex = getMonthIndexAtOffset(
    timelineWindow,
    scrollTop,
    metrics,
  );
  const readingMonthIndex = getReadingMonthIndex(
    timelineWindow,
    scrollTop,
    metrics,
  );

  if (
    topMonthIndex >= startIndex + WINDOW_BUFFER_MONTHS &&
    readingMonthIndex <= endIndex - WINDOW_BUFFER_MONTHS
  ) {
    return null;
  }

  const maxStart = MAX_MONTH_INDEX - count + 1;
  let nextStart = clampMonthIndex(topMonthIndex - Math.floor(count / 2));
  nextStart = Math.min(maxStart, nextStart);
  nextStart = includeFocusedMonth(
    nextStart,
    count,
    topMonthIndex,
    focusedMonthIndex,
  );

  if (nextStart === startIndex) {
    return null;
  }

  const nextWindow: TimelineWindow = {
    startIndex: nextStart,
    count,
  };
  const oldMonthOffset =
    getMonthStartOffset(timelineWindow, topMonthIndex, metrics) ?? 0;
  const newMonthOffset =
    getMonthStartOffset(nextWindow, topMonthIndex, metrics) ?? 0;
  const offsetInMonth = Math.max(0, scrollTop - oldMonthOffset);

  return {
    timelineWindow: nextWindow,
    scrollTop: clampTimelineScrollTop(
      nextWindow,
      newMonthOffset + offsetInMonth,
      metrics,
    ),
  };
}

export function restoreTimelineWindowForAnchor(
  anchor: TimelineDateAnchor,
  metrics: TimelineMetrics,
  focusedMonthIndex: number | null = null,
): { timelineWindow: TimelineWindow; scrollTop: number } {
  const anchorMonthIndex = getMonthIndexForDate(anchor.date);
  const centered = createTimelineWindow(anchorMonthIndex, metrics);
  const startIndex = includeFocusedMonth(
    centered.startIndex,
    centered.count,
    anchorMonthIndex,
    focusedMonthIndex,
  );
  const timelineWindow: TimelineWindow = {
    startIndex,
    count: centered.count,
  };

  return {
    timelineWindow,
    scrollTop:
      getScrollTopForDateRow(
        timelineWindow,
        anchor.date,
        metrics,
        anchor.rowTopViewportOffset,
        "top",
      ) ?? 0,
  };
}
