import {
  memo,
  useCallback,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type Ref,
} from "react";

import { useReducedMotion } from "@/lib/useReducedMotion";
import { cn } from "@/lib/utils";

import type { CalendarEventDisplay } from "../data/events";
import type { CalendarEventValue, CalendarTemplate } from "../data/types";
import { getNumericFields, sortTemplates } from "../data/types";
import { getTodayDateKey } from "../lib/date";
import { getDayCellLayout, type DayCellLayout } from "../lib/eventLayout";
import { buildMonthMatrix, getMonthLayoutInfo } from "../lib/monthGrid";
import {
  MAX_MONTH_INDEX,
  TIMELINE_READING_RATIO,
  clampMonthIndex,
  createTimelineWindow,
  findSnapTarget,
  getMonthIndexAtOffset,
  getMonthIndexForDate,
  getMonthStartOffset,
  getReadingMonthIndex,
  getScrollTopForDateRow,
  getScrollTopForMonthStart,
  getTimelineMetrics,
  getTimelineTailSpacer,
  getVisibleAnchor,
  monthIndexToView,
  monthViewToIndex,
  rebaseTimelineWindow,
  restoreTimelineWindowForAnchor,
  type TimelineDateAnchor,
  type TimelineMetrics,
  type TimelineWindow,
} from "../lib/monthTimeline";
import type { MonthView } from "../types";
import { DayCell } from "./DayCell";

const SNAP_IDLE_DELAY_MS = 150;
const PROGRAMMATIC_SUPPRESS_MS = 400;
const MONTH_START_EPSILON = 1;

export type MonthTimelineHandle = {
  goToMonth: (view: MonthView) => void;
  goToday: () => void;
  refresh: () => void;
};

type MonthTimelineProps = {
  ref?: Ref<MonthTimelineHandle>;
  active: boolean;
  templates: CalendarTemplate[];
  events: Record<string, Record<string, CalendarEventValue>>;
  selectedDates: ReadonlySet<string>;
  onMonthChange: (view: MonthView) => void;
  onScrollbarWidthChange?: (width: number) => void;
  onDayPointerDown: (date: string, event: PointerEvent<HTMLElement>) => void;
  onDayPointerEnter: (date: string, event: PointerEvent<HTMLElement>) => void;
  onDayClick: (date: string, event: MouseEvent<HTMLElement>) => void;
  onDayDoubleClick: (date: string) => void;
  isSelectionDragging: () => boolean;
};

type TimelineView = {
  metrics: TimelineMetrics;
  timelineWindow: TimelineWindow;
};

function isSameMetrics(a: TimelineMetrics, b: TimelineMetrics): boolean {
  return (
    a.viewportWidth === b.viewportWidth &&
    a.viewportHeight === b.viewportHeight &&
    a.rowHeight === b.rowHeight &&
    a.separatorHeight === b.separatorHeight
  );
}

function buildEventItems(
  date: string,
  events: Record<string, Record<string, CalendarEventValue>>,
  templates: CalendarTemplate[],
): CalendarEventDisplay[] {
  const dayEvents = events[date];

  if (!dayEvents) {
    return [];
  }

  const items: CalendarEventDisplay[] = [];

  for (const template of templates) {
    if (!Object.prototype.hasOwnProperty.call(dayEvents, template.code)) {
      continue;
    }

    items.push({
      code: template.code,
      title: template.title,
      kind: template.kind,
      unit: template.unit,
      color: template.color,
      sortOrder: template.sortOrder,
      fields: getNumericFields(template),
      value: dayEvents[template.code],
    });
  }

  return items;
}

function getFocusedMonthIndex(): number | null {
  const activeElement = document.activeElement;

  if (!(activeElement instanceof Element)) {
    return null;
  }

  const date = activeElement.closest<HTMLElement>("[data-date]")?.dataset.date;

  if (!date) {
    return null;
  }

  try {
    return getMonthIndexForDate(date);
  } catch {
    return null;
  }
}

type MonthBlockProps = {
  monthIndex: number;
  metrics: TimelineMetrics;
  dayLayout: DayCellLayout;
  templates: CalendarTemplate[];
  events: Record<string, Record<string, CalendarEventValue>>;
  selectedDates: ReadonlySet<string>;
  onDayPointerDown: (date: string, event: PointerEvent<HTMLElement>) => void;
  onDayPointerEnter: (date: string, event: PointerEvent<HTMLElement>) => void;
  onDayClick: (date: string, event: MouseEvent<HTMLElement>) => void;
  onDayDoubleClick: (date: string) => void;
};

function MonthBlock({
  monthIndex,
  metrics,
  dayLayout,
  templates,
  events,
  selectedDates,
  onDayPointerDown,
  onDayPointerEnter,
  onDayClick,
  onDayDoubleClick,
}: MonthBlockProps) {
  const { year, month } = monthIndexToView(monthIndex);
  const { rowCount } = getMonthLayoutInfo(year, month);
  const weeks = useMemo(() => buildMonthMatrix(year, month), [year, month]);
  const height = metrics.separatorHeight + rowCount * metrics.rowHeight;

  return (
    <div
      role="grid"
      aria-label={`${year}年${month + 1}月`}
      aria-multiselectable="true"
      aria-rowcount={rowCount}
      aria-colcount={7}
      className="select-none"
      style={{ height }}
    >
      <div
        aria-hidden="true"
        className="flex items-center justify-between border-b border-rule bg-paper px-2 sm:px-4"
        style={{ height: metrics.separatorHeight }}
      >
        <span className="font-mono text-sm font-medium tracking-tight text-ink sm:text-base">
          {year}年{month + 1}月
        </span>
        <span className="font-mono text-[10px] tabular-nums text-muted-foreground sm:text-[11px]">
          {rowCount} 周
        </span>
      </div>

      {weeks.map((week, rowIndex) => (
        <div
          key={rowIndex}
          role="row"
          className="grid grid-cols-7"
          style={{ height: metrics.rowHeight }}
        >
          {week.map((day, column) =>
            day ? (
              <DayCell
                key={day.date}
                day={day}
                eventItems={buildEventItems(day.date, events, templates)}
                layout={dayLayout}
                isSelected={selectedDates.has(day.date)}
                isLastColumn={column === 6}
                onPointerDown={onDayPointerDown}
                onPointerEnter={onDayPointerEnter}
                onClick={onDayClick}
                onDoubleClick={onDayDoubleClick}
              />
            ) : (
              <div
                key={`blank-${rowIndex}-${column}`}
                role="gridcell"
                aria-disabled="true"
                className={cn(
                  "border-b border-rule bg-paper",
                  column === 6 ? "border-r-0" : "border-r",
                )}
              />
            ),
          )}
        </div>
      ))}
    </div>
  );
}

function MonthTimelineImpl({
  ref,
  active,
  templates,
  events,
  selectedDates,
  onMonthChange,
  onScrollbarWidthChange,
  onDayPointerDown,
  onDayPointerEnter,
  onDayClick,
  onDayDoubleClick,
  isSelectionDragging,
}: MonthTimelineProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<TimelineView | null>(null);
  const viewRef = useRef<TimelineView | null>(null);
  const pendingScrollTopRef = useRef<number | null>(null);
  const anchorRef = useRef<TimelineDateAnchor | null>(null);
  const reportedMonthRef = useRef<MonthView | null>(null);
  const scrollbarWidthRef = useRef<number | null>(null);
  const snapTimerRef = useRef<number | null>(null);
  const suppressSnapUntilRef = useRef(0);
  const reducedMotion = useReducedMotion();

  const sortedTemplates = useMemo(() => sortTemplates(templates), [templates]);

  const reportMonth = useCallback(
    (next: MonthView) => {
      const previous = reportedMonthRef.current;

      if (
        previous &&
        previous.year === next.year &&
        previous.month === next.month
      ) {
        return;
      }

      reportedMonthRef.current = next;
      onMonthChange(next);
    },
    [onMonthChange],
  );

  const applyView = useCallback(
    (next: TimelineView, scrollTop: number | null) => {
      viewRef.current = next;

      if (scrollTop !== null) {
        pendingScrollTopRef.current = scrollTop;
      }

      setView(next);
    },
    [],
  );

  /**
   * 阅读位置在视口上三分之一附近；若恰好在月份开头（例如吸附或跳转后），
   * 以顶部月份为准，避免超高视口下阅读线落入下一个月导致顶部年月与分隔带不一致。
   */
  const reportMonthAtOffset = useCallback(
    (timelineWindow: TimelineWindow, scrollTop: number, metrics: TimelineMetrics) => {
      const readingIndex = getReadingMonthIndex(timelineWindow, scrollTop, metrics);
      const topIndex = getMonthIndexAtOffset(timelineWindow, scrollTop, metrics);
      const topOffset = getMonthStartOffset(timelineWindow, topIndex, metrics);

      if (
        readingIndex !== topIndex &&
        topOffset !== null &&
        Math.abs(scrollTop - topOffset) <= MONTH_START_EPSILON
      ) {
        reportMonth(monthIndexToView(topIndex));
        return;
      }

      reportMonth(monthIndexToView(readingIndex));
    },
    [reportMonth],
  );

  const syncLayout = useCallback(() => {
    const element = scrollRef.current;

    if (!element) {
      return;
    }

    const rect = element.getBoundingClientRect();

    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }

    const nextMetrics = getTimelineMetrics(rect.width, rect.height);
    const scrollbarWidth = Math.max(0, element.offsetWidth - element.clientWidth);

    if (scrollbarWidth !== scrollbarWidthRef.current) {
      scrollbarWidthRef.current = scrollbarWidth;
      onScrollbarWidthChange?.(scrollbarWidth);
    }

    const current = viewRef.current;
    const anchor = anchorRef.current;
    const focusedMonthIndex = getFocusedMonthIndex();

    if (!current) {
      const today = getTodayDateKey();
      const todayIndex = getMonthIndexForDate(today);
      const timelineWindow = createTimelineWindow(todayIndex, nextMetrics);
      const scrollTop =
        getScrollTopForDateRow(
          timelineWindow,
          today,
          nextMetrics,
          nextMetrics.viewportHeight * TIMELINE_READING_RATIO,
          "center",
        ) ?? 0;

      anchorRef.current = getVisibleAnchor(timelineWindow, scrollTop, nextMetrics);
      applyView({ metrics: nextMetrics, timelineWindow }, scrollTop);
      reportMonthAtOffset(timelineWindow, scrollTop, nextMetrics);
      return;
    }

    if (!isSameMetrics(current.metrics, nextMetrics)) {
      const visibleAnchor =
        anchor ??
        getVisibleAnchor(current.timelineWindow, element.scrollTop, current.metrics);
      const restored = restoreTimelineWindowForAnchor(
        visibleAnchor,
        nextMetrics,
        focusedMonthIndex,
      );

      anchorRef.current = visibleAnchor;
      applyView(
        { metrics: nextMetrics, timelineWindow: restored.timelineWindow },
        restored.scrollTop,
      );
      reportMonthAtOffset(restored.timelineWindow, restored.scrollTop, nextMetrics);
      return;
    }

    if (!anchor) {
      return;
    }

    const restoredScrollTop = getScrollTopForDateRow(
      current.timelineWindow,
      anchor.date,
      current.metrics,
      anchor.rowTopViewportOffset,
      "top",
    );

    if (restoredScrollTop === null) {
      const restored = restoreTimelineWindowForAnchor(
        anchor,
        nextMetrics,
        focusedMonthIndex,
      );

      anchorRef.current = anchor;
      applyView(
        { metrics: nextMetrics, timelineWindow: restored.timelineWindow },
        restored.scrollTop,
      );
      reportMonthAtOffset(restored.timelineWindow, restored.scrollTop, nextMetrics);
      return;
    }

    if (Math.abs(element.scrollTop - restoredScrollTop) > 1) {
      element.scrollTop = restoredScrollTop;
    }

    reportMonthAtOffset(current.timelineWindow, restoredScrollTop, current.metrics);
  }, [applyView, onScrollbarWidthChange, reportMonthAtOffset]);

  const runSnap = useCallback(() => {
    const element = scrollRef.current;
    const state = viewRef.current;

    if (!element || !state) {
      return;
    }

    if (Date.now() < suppressSnapUntilRef.current) {
      return;
    }

    if (isSelectionDragging()) {
      return;
    }

    const target = findSnapTarget(
      state.timelineWindow,
      element.scrollTop,
      state.metrics,
    );

    if (!target) {
      return;
    }

    if (reducedMotion) {
      element.scrollTop = target.scrollTop;
      return;
    }

    suppressSnapUntilRef.current = Date.now() + PROGRAMMATIC_SUPPRESS_MS;
    element.scrollTo({ top: target.scrollTop, behavior: "smooth" });
  }, [isSelectionDragging, reducedMotion]);

  const handleScroll = useCallback(() => {
    const element = scrollRef.current;
    const state = viewRef.current;

    if (
      !element ||
      !state ||
      pendingScrollTopRef.current !== null
    ) {
      return;
    }

    const scrollTop = element.scrollTop;
    const focusedMonthIndex = getFocusedMonthIndex();

    reportMonthAtOffset(state.timelineWindow, scrollTop, state.metrics);
    anchorRef.current = getVisibleAnchor(
      state.timelineWindow,
      scrollTop,
      state.metrics,
    );

    const rebased = rebaseTimelineWindow(
      state.timelineWindow,
      scrollTop,
      state.metrics,
      focusedMonthIndex,
    );

    if (rebased) {
      const nextView: TimelineView = {
        metrics: state.metrics,
        timelineWindow: rebased.timelineWindow,
      };

      anchorRef.current = getVisibleAnchor(
        rebased.timelineWindow,
        rebased.scrollTop,
        state.metrics,
      );
      applyView(nextView, rebased.scrollTop);
    }

    if (snapTimerRef.current !== null) {
      window.clearTimeout(snapTimerRef.current);
      snapTimerRef.current = null;
    }

    if (Date.now() < suppressSnapUntilRef.current) {
      return;
    }

    snapTimerRef.current = window.setTimeout(() => {
      snapTimerRef.current = null;
      runSnap();
    }, SNAP_IDLE_DELAY_MS);
  }, [applyView, reportMonthAtOffset, runSnap]);

  const goToMonth = useCallback(
    (target: MonthView) => {
      const state = viewRef.current;

      if (!scrollRef.current || !state) {
        return;
      }

      const targetIndex = clampMonthIndex(monthViewToIndex(target));
      const timelineWindow = createTimelineWindow(targetIndex, state.metrics);
      const scrollTop =
        getScrollTopForMonthStart(timelineWindow, targetIndex, state.metrics) ?? 0;

      suppressSnapUntilRef.current = Date.now() + PROGRAMMATIC_SUPPRESS_MS;
      anchorRef.current = getVisibleAnchor(
        timelineWindow,
        scrollTop,
        state.metrics,
      );
      applyView({ metrics: state.metrics, timelineWindow }, scrollTop);
      reportMonth(monthIndexToView(targetIndex));
    },
    [applyView, reportMonth],
  );

  const goToday = useCallback(() => {
    const state = viewRef.current;

    if (!scrollRef.current || !state) {
      return;
    }

    const today = getTodayDateKey();
    const todayIndex = getMonthIndexForDate(today);
    const timelineWindow = createTimelineWindow(todayIndex, state.metrics);
    const scrollTop =
      getScrollTopForDateRow(
        timelineWindow,
        today,
        state.metrics,
        state.metrics.viewportHeight * TIMELINE_READING_RATIO,
        "center",
      ) ?? 0;

    suppressSnapUntilRef.current = Date.now() + PROGRAMMATIC_SUPPRESS_MS;
    anchorRef.current = getVisibleAnchor(timelineWindow, scrollTop, state.metrics);
    applyView({ metrics: state.metrics, timelineWindow }, scrollTop);
    reportMonth(monthIndexToView(todayIndex));
  }, [applyView, reportMonth]);

  const refresh = useCallback(() => {
    syncLayout();
  }, [syncLayout]);

  useImperativeHandle(
    ref,
    () => ({ goToMonth, goToday, refresh }),
    [goToMonth, goToday, refresh],
  );

  useLayoutEffect(() => {
    if (!active) {
      return;
    }

    syncLayout();

    const element = scrollRef.current;

    if (!element) {
      return;
    }

    const observer = new ResizeObserver(() => {
      syncLayout();
    });
    observer.observe(element);

    return () => {
      observer.disconnect();
    };
  }, [active, syncLayout]);

  useLayoutEffect(() => {
    const element = scrollRef.current;

    if (!element) {
      return;
    }

    const pending = pendingScrollTopRef.current;

    if (pending === null) {
      return;
    }

    pendingScrollTopRef.current = null;

    if (Math.abs(element.scrollTop - pending) > 0.5) {
      element.scrollTop = pending;
    }
  }, [view]);

  useLayoutEffect(
    () => () => {
      if (snapTimerRef.current !== null) {
        window.clearTimeout(snapTimerRef.current);
        snapTimerRef.current = null;
      }
    },
    [],
  );

  const metrics = view?.metrics ?? null;
  const timelineWindow = view?.timelineWindow ?? null;

  const dayLayout = useMemo(
    () =>
      metrics
        ? getDayCellLayout(
            metrics.viewportWidth / 7,
            metrics.rowHeight,
            metrics.viewportWidth >= 640,
          )
        : null,
    [metrics],
  );

  const monthIndices = useMemo(() => {
    if (!timelineWindow) {
      return [];
    }

    return Array.from(
      { length: timelineWindow.count },
      (_, offset) => timelineWindow.startIndex + offset,
    );
  }, [timelineWindow]);

  const includesTimelineEnd = timelineWindow
    ? timelineWindow.startIndex + timelineWindow.count - 1 >= MAX_MONTH_INDEX
    : false;

  return (
    <div
      ref={scrollRef}
      data-calendar-scroll
      role="region"
      aria-label="月份时间流"
      onScroll={handleScroll}
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-paper"
      style={{ overflowAnchor: "none" }}
    >
      {metrics && dayLayout
        ? monthIndices.map((monthIndex) => (
            <MonthBlock
              key={monthIndex}
              monthIndex={monthIndex}
              metrics={metrics}
              dayLayout={dayLayout}
              templates={sortedTemplates}
              events={events}
              selectedDates={selectedDates}
              onDayPointerDown={onDayPointerDown}
              onDayPointerEnter={onDayPointerEnter}
              onDayClick={onDayClick}
              onDayDoubleClick={onDayDoubleClick}
            />
          ))
        : null}
      {metrics && includesTimelineEnd ? (
        <div
          aria-hidden="true"
          style={{ height: getTimelineTailSpacer(metrics) }}
        />
      ) : null}
    </div>
  );
}

export const MonthTimeline = memo(MonthTimelineImpl);
