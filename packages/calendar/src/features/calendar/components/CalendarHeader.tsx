import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, LayoutTemplate } from "lucide-react";

import { AppViewSwitch, type AppView } from "@/components/AppViewSwitch";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { DataBackupButton } from "@/features/backup/DataBackupButton";
import { ThemeSwitcher } from "@/features/theme/ThemeSwitcher";

import { MAX_YEAR, MIN_YEAR, MONTH_LABELS } from "../lib/date";

type CalendarHeaderProps = {
  year: number;
  month: number;
  view: AppView;
  onViewChange: (view: AppView) => void;
  onYearChange: (year: number) => void;
  onMonthChange: (month: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  onOpenTemplates: () => void;
};

function parseYear(value: string): number | null {
  if (!/^\d{4}$/.test(value)) {
    return null;
  }

  const year = Number(value);

  return year >= MIN_YEAR && year <= MAX_YEAR ? year : null;
}

function YearInput({
  year,
  onYearChange,
}: {
  year: number;
  onYearChange: (year: number) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const skipBlurRef = useRef(false);
  const [draft, setDraft] = useState(() => String(year));

  useEffect(() => {
    setDraft(String(year));
  }, [year]);

  function applyDraft() {
    const next = parseYear(draft);

    if (next === null) {
      setDraft(String(year));
      return;
    }

    setDraft(String(next));

    if (next !== year) {
      onYearChange(next);
    }
  }

  function finish(commit: boolean) {
    skipBlurRef.current = true;

    if (commit) {
      applyDraft();
    } else {
      setDraft(String(year));
    }

    inputRef.current?.blur();
  }

  return (
    <input
      ref={inputRef}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      spellCheck={false}
      aria-label="年份"
      title="输入 1000–9999 年，回车确认"
      maxLength={4}
      value={draft}
      data-ignore-selection
      onChange={(event) => {
        setDraft(event.target.value.replace(/\D/g, "").slice(0, 4));
      }}
      onFocus={(event) => event.currentTarget.select()}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          finish(true);
        } else if (event.key === "Escape") {
          event.preventDefault();
          finish(false);
        }
      }}
      onBlur={() => {
        if (skipBlurRef.current) {
          skipBlurRef.current = false;
          return;
        }

        applyDraft();
      }}
      className="w-[4.4ch] shrink-0 border-b border-transparent bg-transparent text-center font-mono text-2xl font-medium leading-none tracking-tight text-ink outline-none transition-colors hover:border-rule focus:border-blueprint sm:text-5xl"
    />
  );
}

export function CalendarHeader({
  year,
  month,
  view,
  onViewChange,
  onYearChange,
  onMonthChange,
  onPrev,
  onNext,
  onToday,
  onOpenTemplates,
}: CalendarHeaderProps) {
  return (
    <header
      data-ignore-selection
      className="shrink-0 border-b border-rule bg-paper px-2 py-2 sm:px-6 sm:py-3 lg:px-8"
    >
      <div className="flex items-center justify-between gap-2 sm:gap-4">
        <AppViewSwitch active={view} onChange={onViewChange} />

        <div className="flex shrink-0 items-center gap-1">
          <ThemeSwitcher />
          <DataBackupButton />
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="事项模板"
            className="h-8 px-2.5 max-[359px]:h-7 max-[359px]:w-7 max-[359px]:px-0 sm:h-9 sm:px-3"
            onClick={onOpenTemplates}
          >
            <LayoutTemplate aria-hidden="true" className="size-4" />
            <span className="hidden sm:inline">模板</span>
          </Button>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-center gap-x-1 gap-y-1 sm:mt-1 sm:gap-x-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="上个月"
          className="size-8 max-[359px]:size-7 sm:size-9"
          onClick={onPrev}
        >
          <ChevronLeft
            aria-hidden="true"
            className="size-4 max-[359px]:size-3.5 sm:size-[18px]"
          />
        </Button>

        <YearInput year={year} onYearChange={onYearChange} />

        <Select
          value={String(month)}
          onValueChange={(value) => onMonthChange(Number(value))}
        >
          <SelectTrigger
            aria-label="选择月份"
            className="text-lg font-medium leading-none transition-colors hover:text-blueprint data-[state=open]:text-blueprint max-[359px]:text-base sm:text-2xl"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MONTH_LABELS.map((label, index) => (
              <SelectItem key={label} value={String(index)}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="下个月"
          className="size-8 max-[359px]:size-7 sm:size-9"
          onClick={onNext}
        >
          <ChevronRight
            aria-hidden="true"
            className="size-4 max-[359px]:size-3.5 sm:size-[18px]"
          />
        </Button>

        <div aria-hidden="true" className="hidden h-6 w-px bg-rule sm:block" />

        <Button
          type="button"
          variant="default"
          className="h-8 whitespace-nowrap px-2 text-xs font-medium max-[359px]:h-7 max-[359px]:px-1.5 max-[359px]:text-[10px] sm:h-9 sm:px-3 sm:text-sm"
          aria-label="回到今日"
          onClick={onToday}
        >
          回到今日
        </Button>
      </div>
    </header>
  );
}
