import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { Pencil, Trash2 } from "lucide-react";

import type { AppView } from "@/components/AppViewSwitch";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EventEditModal } from "@/features/events/EventEditModal";
import { TemplateModal } from "@/features/templates/TemplateModal";
import { useCalendarData } from "@/features/calendar/data/CalendarDataProvider";
import {
  countEventsOnDates,
  deleteAllEventsOnDates,
} from "@/features/calendar/data/events";
import { cn } from "@/lib/utils";

import { CalendarHeader } from "./components/CalendarHeader";
import {
  MonthTimeline,
  type MonthTimelineHandle,
} from "./components/MonthTimeline";
import { WeekdayHeader } from "./components/WeekdayHeader";
import { useCalendarSelection } from "./hooks/useCalendarSelection";
import { getTodayDateKey, parseDateKey } from "./lib/date";
import {
  clampMonthIndex,
  monthIndexToView,
  monthViewToIndex,
} from "./lib/monthTimeline";
import type { MonthView } from "./types";

type CalendarViewProps = {
  active: boolean;
  view: AppView;
  onViewChange: (view: AppView) => void;
};

function getTodayMonth(): MonthView {
  const today = parseDateKey(getTodayDateKey());
  return { year: today.year, month: today.month };
}

export function CalendarView({
  active,
  view,
  onViewChange,
}: CalendarViewProps) {
  const { data, commitData } = useCalendarData();
  const [monthView, setMonthView] = useState<MonthView>(getTodayMonth);
  const [scrollbarWidth, setScrollbarWidth] = useState(0);
  const timelineRef = useRef<MonthTimelineHandle>(null);
  const {
    selectedDates,
    clearSelection,
    handlePointerDown,
    handlePointerEnter,
    handleClick,
    ensureDateSelected,
    isSelectionDragging,
  } = useCalendarSelection();
  const [editDates, setEditDates] = useState<string[] | null>(null);
  const [clearDates, setClearDates] = useState<string[] | null>(null);
  const [isClearing, setIsClearing] = useState(false);
  const [clearError, setClearError] = useState<string | null>(null);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);

  const handleVisibleMonthChange = useCallback((next: MonthView) => {
    setMonthView((current) =>
      current.year === next.year && current.month === next.month
        ? current
        : next,
    );
  }, []);

  useEffect(() => {
    if (!active) {
      return;
    }

    function handleDocumentPointerDown(event: PointerEvent) {
      if (event.button !== 0) {
        return;
      }

      const target = event.target;

      if (!(target instanceof Element)) {
        return;
      }

      if (
        target.closest(
          '[role="grid"], [role="menu"], [role="dialog"], [data-slot="dialog-overlay"], [data-ignore-selection]',
        )
      ) {
        return;
      }

      clearSelection();
    }

    document.addEventListener("pointerdown", handleDocumentPointerDown);

    return () => {
      document.removeEventListener("pointerdown", handleDocumentPointerDown);
    };
  }, [active, clearSelection]);

  const selectedDateList = Array.from(selectedDates).sort();
  const selectedEventCount = countEventsOnDates(data, selectedDateList);
  const clearEventCount = clearDates ? countEventsOnDates(data, clearDates) : 0;

  function jumpToMonth(next: MonthView) {
    setMonthView(next);
    timelineRef.current?.goToMonth(next);
  }

  function handleYearChange(year: number) {
    jumpToMonth({ year, month: monthView.month });
  }

  function handleMonthSelect(month: number) {
    jumpToMonth({ year: monthView.year, month });
  }

  function handlePrev() {
    jumpToMonth(
      monthIndexToView(clampMonthIndex(monthViewToIndex(monthView) - 1)),
    );
  }

  function handleNext() {
    jumpToMonth(
      monthIndexToView(clampMonthIndex(monthViewToIndex(monthView) + 1)),
    );
  }

  function handleToday() {
    timelineRef.current?.goToday();
  }

  function openEdit(dates: string[]) {
    setEditDates(Array.from(new Set(dates)).sort());
  }

  function openClear(dates: string[]) {
    setClearError(null);
    setClearDates(Array.from(new Set(dates)).sort());
  }

  function handleContextMenu(event: MouseEvent<HTMLDivElement>) {
    const target = event.target;

    if (!(target instanceof Element)) {
      event.preventDefault();
      return;
    }

    const date = target.closest<HTMLElement>("[data-date]")?.dataset.date;

    if (!date) {
      event.preventDefault();
      return;
    }

    ensureDateSelected(date);
  }

  const handleDayDoubleClick = useCallback(
    (date: string) => {
      ensureDateSelected(date);
      setEditDates([date]);
    },
    [ensureDateSelected],
  );

  async function handleConfirmClear() {
    if (!clearDates || isClearing) {
      return;
    }

    setIsClearing(true);
    setClearError(null);

    try {
      await commitData(deleteAllEventsOnDates(data, clearDates));
      setClearDates(null);
      clearSelection();
    } catch (error) {
      setClearError(error instanceof Error ? error.message : "清空失败");
    } finally {
      setIsClearing(false);
    }
  }

  return (
    <section
      id="calendar"
      aria-label="月历"
      className={cn(
        "flex h-dvh flex-col overflow-hidden bg-paper",
        !active && "hidden",
      )}
    >
      <CalendarHeader
        year={monthView.year}
        month={monthView.month}
        view={view}
        onViewChange={onViewChange}
        onYearChange={handleYearChange}
        onMonthChange={handleMonthSelect}
        onPrev={handlePrev}
        onNext={handleNext}
        onToday={handleToday}
        onOpenTemplates={() => setTemplateModalOpen(true)}
      />
      <WeekdayHeader rightInset={scrollbarWidth} />
      <ContextMenu>
        <ContextMenuTrigger
          className="flex min-h-0 flex-1 flex-col"
          onContextMenu={handleContextMenu}
        >
          <MonthTimeline
            ref={timelineRef}
            active={active}
            templates={data.templates}
            events={data.events}
            selectedDates={selectedDates}
            onMonthChange={handleVisibleMonthChange}
            onScrollbarWidthChange={setScrollbarWidth}
            onDayPointerDown={handlePointerDown}
            onDayPointerEnter={handlePointerEnter}
            onDayClick={handleClick}
            onDayDoubleClick={handleDayDoubleClick}
            isSelectionDragging={isSelectionDragging}
          />
        </ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuLabel>已选 {selectedDates.size} 天</ContextMenuLabel>
          <ContextMenuSeparator />
          <ContextMenuItem
            disabled={selectedDates.size === 0}
            onSelect={() => openEdit(selectedDateList)}
          >
            <Pencil aria-hidden="true" className="size-3.5" />
            编辑
          </ContextMenuItem>
          <ContextMenuItem
            disabled={selectedDates.size === 0 || selectedEventCount === 0}
            onSelect={() => openClear(selectedDateList)}
            className="text-destructive data-[highlighted]:bg-destructive/10 data-[highlighted]:text-destructive"
          >
            <Trash2 aria-hidden="true" className="size-3.5" />
            清空
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>

      <Dialog
        open={clearDates !== null}
        onOpenChange={(open) => {
          if (!open && !isClearing) {
            setClearDates(null);
          }
        }}
      >
        <DialogContent
          scrollable={false}
          className="max-w-md p-6"
          onInteractOutside={(event) => event.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>清空选中日期？</DialogTitle>
            <DialogDescription>
              将清空这些日期的全部事项，共 {clearEventCount} 条记录，此操作不可撤销。
            </DialogDescription>
          </DialogHeader>

          <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto border border-rule bg-paper p-3">
            {(clearDates ?? []).map((date) => (
              <span
                key={date}
                className="border border-rule bg-sheet px-1.5 py-0.5 font-mono text-[11px] text-ink/80"
              >
                {date}
              </span>
            ))}
          </div>

          {clearError ? (
            <p className="mt-3 text-xs text-destructive">{clearError}</p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isClearing}
              onClick={() => setClearDates(null)}
            >
              取消
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isClearing}
              onClick={() => void handleConfirmClear()}
            >
              {isClearing ? "清空中…" : "清空"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <EventEditModal
        open={editDates !== null}
        dates={editDates ?? []}
        onOpenChange={(open) => {
          if (!open) {
            setEditDates(null);
          }
        }}
        onOpenTemplates={() => {
          setEditDates(null);
          setTemplateModalOpen(true);
        }}
      />

      <TemplateModal open={templateModalOpen} onOpenChange={setTemplateModalOpen} />
    </section>
  );
}
