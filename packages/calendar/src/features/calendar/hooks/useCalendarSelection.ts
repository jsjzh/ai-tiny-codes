import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";

import { isMultiSelectModifier } from "../lib/platform";
import { datesBetween } from "../lib/selection";

type SelectionModifiers = {
  shiftKey: boolean;
  multiKey: boolean;
};

type TouchCandidate = {
  date: string;
  pointerId: number;
  startX: number;
  startY: number;
  modifiers: SelectionModifiers;
};

type MouseDrag = {
  startDate: string;
  pointerId: number;
  scrollElement: HTMLElement | null;
};

const TOUCH_MOVE_THRESHOLD = 8;
const AUTO_SCROLL_EDGE = 48;
const AUTO_SCROLL_MAX_STEP = 18;

function isWithinTouchThreshold(
  candidate: TouchCandidate,
  clientX: number,
  clientY: number,
): boolean {
  const dx = clientX - candidate.startX;
  const dy = clientY - candidate.startY;

  return dx * dx + dy * dy <= TOUCH_MOVE_THRESHOLD * TOUCH_MOVE_THRESHOLD;
}

export function useCalendarSelection() {
  const [selectedDates, setSelectedDates] = useState<Set<string>>(
    () => new Set(),
  );
  const selectedRef = useRef<Set<string>>(new Set());
  const anchorRef = useRef<string | null>(null);
  const dragRef = useRef<MouseDrag | null>(null);
  const touchCandidateRef = useRef<TouchCandidate | null>(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const animationFrameRef = useRef<number | null>(null);

  const commit = useCallback((next: Set<string>) => {
    selectedRef.current = next;
    setSelectedDates(next);
  }, []);

  const stopAutoScroll = useCallback(() => {
    if (animationFrameRef.current !== null) {
      window.cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
  }, []);

  const endDrag = useCallback(() => {
    dragRef.current = null;
    stopAutoScroll();
  }, [stopAutoScroll]);

  const clearSelection = useCallback(() => {
    anchorRef.current = null;
    touchCandidateRef.current = null;
    endDrag();
    commit(new Set());
  }, [commit, endDrag]);

  const applySelection = useCallback(
    (date: string, modifiers: SelectionModifiers) => {
      if (modifiers.shiftKey) {
        const anchor = anchorRef.current ?? date;
        const range = new Set(datesBetween(anchor, date));
        const next = modifiers.multiKey
          ? new Set([...selectedRef.current, ...range])
          : range;

        commit(next);
        if (!anchorRef.current) {
          anchorRef.current = date;
        }
        return;
      }

      if (modifiers.multiKey) {
        const next = new Set(selectedRef.current);

        if (next.has(date)) {
          next.delete(date);
          if (anchorRef.current === date) {
            anchorRef.current = null;
          }
        } else {
          next.add(date);
          anchorRef.current = date;
        }

        commit(next);
        return;
      }

      if (selectedRef.current.size === 1 && selectedRef.current.has(date)) {
        anchorRef.current = null;
        commit(new Set());
        return;
      }

      anchorRef.current = date;
      commit(new Set([date]));
    },
    [commit],
  );

  const findDateAtPoint = useCallback(
    (
      scrollElement: HTMLElement,
      x: number,
      y: number,
      direction: -1 | 0 | 1,
    ): string | null => {
      const rect = scrollElement.getBoundingClientRect();

      if (x < rect.left || x > rect.right || rect.height <= 0) {
        return null;
      }

      const clampX = Math.min(rect.right - 1, Math.max(rect.left + 1, x));
      const samplePoints: number[] = [];

      if (direction < 0) {
        samplePoints.push(
          Math.min(rect.bottom - 1, rect.top + 40),
          rect.top + 4,
        );
      } else if (direction > 0) {
        samplePoints.push(
          Math.max(rect.top + 1, rect.bottom - 4),
          rect.bottom - 40,
        );
      } else {
        samplePoints.push(
          Math.min(rect.bottom - 1, Math.max(rect.top + 1, y)),
        );
      }

      for (const sampleY of samplePoints) {
        const element = document.elementFromPoint(clampX, sampleY);
        const cell =
          element instanceof Element
            ? element.closest<HTMLElement>("[data-date]")
            : null;

        if (cell && scrollElement.contains(cell) && cell.dataset.date) {
          return cell.dataset.date;
        }
      }

      return null;
    },
    [],
  );

  const updateDragSelectionAtPoint = useCallback(
    (direction: -1 | 0 | 1 = 0) => {
      const drag = dragRef.current;

      if (!drag?.scrollElement) {
        return;
      }

      const date = findDateAtPoint(
        drag.scrollElement,
        pointerRef.current.x,
        pointerRef.current.y,
        direction,
      );

      if (date) {
        commit(new Set(datesBetween(drag.startDate, date)));
      }
    },
    [commit, findDateAtPoint],
  );

  const autoScrollTick = useCallback(() => {
    const drag = dragRef.current;

    if (!drag) {
      animationFrameRef.current = null;
      return;
    }

    const scrollElement = drag.scrollElement;

    if (scrollElement) {
      const rect = scrollElement.getBoundingClientRect();
      const { x, y } = pointerRef.current;

      if (x >= rect.left && x <= rect.right) {
        const topBoundary = rect.top + AUTO_SCROLL_EDGE;
        const bottomBoundary = rect.bottom - AUTO_SCROLL_EDGE;
        let direction: -1 | 0 | 1 = 0;
        let strength = 0;

        if (y < topBoundary) {
          direction = -1;
          strength = Math.min(1, (topBoundary - y) / AUTO_SCROLL_EDGE);
        } else if (y > bottomBoundary) {
          direction = 1;
          strength = Math.min(1, (y - bottomBoundary) / AUTO_SCROLL_EDGE);
        }

        if (direction !== 0) {
          const step = Math.max(
            3,
            Math.round(AUTO_SCROLL_MAX_STEP * strength),
          );
          const previous = scrollElement.scrollTop;

          scrollElement.scrollTop = previous + direction * step;

          if (scrollElement.scrollTop !== previous) {
            updateDragSelectionAtPoint(direction);
          }
        }
      }
    }

    animationFrameRef.current = window.requestAnimationFrame(autoScrollTick);
  }, [updateDragSelectionAtPoint]);

  const handlePointerDown = useCallback(
    (date: string, event: ReactPointerEvent<HTMLElement>) => {
      if (event.button !== 0) {
        return;
      }

      const modifiers = {
        shiftKey: event.shiftKey,
        multiKey: isMultiSelectModifier(event),
      };

      if (event.pointerType === "touch") {
        endDrag();
        touchCandidateRef.current = {
          date,
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          modifiers,
        };
        return;
      }

      touchCandidateRef.current = null;
      endDrag();
      applySelection(date, modifiers);

      if (!modifiers.shiftKey && !modifiers.multiKey) {
        const scrollElement = event.currentTarget.closest<HTMLElement>(
          "[data-calendar-scroll]",
        );

        pointerRef.current = { x: event.clientX, y: event.clientY };
        dragRef.current = {
          startDate: date,
          pointerId: event.pointerId,
          scrollElement,
        };

        if (animationFrameRef.current === null) {
          animationFrameRef.current =
            window.requestAnimationFrame(autoScrollTick);
        }
      }
    },
    [applySelection, autoScrollTick, endDrag],
  );

  const handlePointerEnter = useCallback(
    (date: string, event: ReactPointerEvent<HTMLElement>) => {
      const drag = dragRef.current;

      if (!drag) {
        return;
      }

      if (drag.pointerId !== event.pointerId) {
        return;
      }

      if ((event.buttons & 1) === 0) {
        endDrag();
        return;
      }

      commit(new Set(datesBetween(drag.startDate, date)));
    },
    [commit, endDrag],
  );

  const handleClick = useCallback(
    (date: string, event: MouseEvent<HTMLElement>) => {
      if (event.detail !== 0) {
        return;
      }

      applySelection(date, {
        shiftKey: event.shiftKey,
        multiKey: isMultiSelectModifier(event),
      });
    },
    [applySelection],
  );

  const ensureDateSelected = useCallback(
    (date: string) => {
      if (selectedRef.current.has(date)) {
        return;
      }

      anchorRef.current = date;
      touchCandidateRef.current = null;
      endDrag();
      commit(new Set([date]));
    },
    [commit, endDrag],
  );

  const isSelectionDragging = useCallback(() => dragRef.current !== null, []);

  useEffect(() => {
    function handlePointerMove(event: globalThis.PointerEvent) {
      const candidate = touchCandidateRef.current;

      if (candidate && candidate.pointerId === event.pointerId) {
        if (!isWithinTouchThreshold(candidate, event.clientX, event.clientY)) {
          touchCandidateRef.current = null;
        }
        return;
      }

      const drag = dragRef.current;

      if (drag && drag.pointerId === event.pointerId) {
        pointerRef.current = { x: event.clientX, y: event.clientY };
        updateDragSelectionAtPoint();
      }
    }

    function handlePointerEnd(event: globalThis.PointerEvent) {
      const candidate = touchCandidateRef.current;

      if (candidate && candidate.pointerId === event.pointerId) {
        touchCandidateRef.current = null;

        if (
          event.type === "pointerup" &&
          isWithinTouchThreshold(candidate, event.clientX, event.clientY)
        ) {
          applySelection(candidate.date, candidate.modifiers);
        }
      }

      const drag = dragRef.current;

      if (drag && drag.pointerId === event.pointerId) {
        endDrag();
      }
    }

    function handleWindowBlur() {
      touchCandidateRef.current = null;
      endDrag();
    }

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerEnd);
    window.addEventListener("pointercancel", handlePointerEnd);
    window.addEventListener("blur", handleWindowBlur);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerEnd);
      window.removeEventListener("pointercancel", handlePointerEnd);
      window.removeEventListener("blur", handleWindowBlur);
      stopAutoScroll();
    };
  }, [
    applySelection,
    endDrag,
    stopAutoScroll,
    updateDragSelectionAtPoint,
  ]);

  return {
    selectedDates,
    clearSelection,
    handlePointerDown,
    handlePointerEnter,
    handleClick,
    ensureDateSelected,
    isSelectionDragging,
  };
}
