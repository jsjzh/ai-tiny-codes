import { cn } from "@/lib/utils";

import { WEEKDAY_LABELS } from "../lib/date";

type WeekdayHeaderProps = {
  rightInset?: number;
};

export function WeekdayHeader({ rightInset = 0 }: WeekdayHeaderProps) {
  return (
    <div
      className="flex shrink-0 border-b border-rule bg-paper"
      role="presentation"
    >
      <div className="grid min-w-0 flex-1 grid-cols-7">
        {WEEKDAY_LABELS.map((label, index) => (
          <div
            key={label}
            className={cn(
              "border-r border-rule bg-paper py-2 text-center text-[11px] font-medium tracking-[0.08em] last:border-r-0 sm:text-xs",
              index === 0 || index === 6 ? "text-ink/70" : "text-muted-foreground",
            )}
          >
            {label}
          </div>
        ))}
      </div>

      {rightInset > 0 ? (
        <div
          aria-hidden="true"
          className="shrink-0 bg-paper"
          style={{ width: rightInset }}
        />
      ) : null}
    </div>
  );
}
