import { CalendarDays, ChartColumn } from "lucide-react";

import { cn } from "@/lib/utils";

export type AppView = "calendar" | "charts";

type AppViewSwitchProps = {
  active: AppView;
  onChange: (view: AppView) => void;
};

const ITEMS: Array<{
  view: AppView;
  label: string;
  icon: typeof CalendarDays;
}> = [
  { view: "calendar", label: "月历", icon: CalendarDays },
  { view: "charts", label: "图表", icon: ChartColumn },
];

export function AppViewSwitch({ active, onChange }: AppViewSwitchProps) {
  return (
    <div
      role="group"
      aria-label="视图切换"
      data-ignore-selection
      className="inline-flex shrink-0 border border-rule bg-sheet p-0.5"
      style={{ borderRadius: "var(--radius-control)" }}
    >
      {ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = active === item.view;

        return (
          <button
            key={item.view}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(item.view)}
            className={cn(
              "inline-flex h-7 items-center gap-1 px-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-signal sm:px-2.5",
              isActive
                ? "bg-blueprint text-white"
                : "text-ink hover:bg-blueprint-soft",
            )}
            style={{ borderRadius: "var(--radius-control)" }}
          >
            <Icon aria-hidden="true" className="size-3.5" />
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
