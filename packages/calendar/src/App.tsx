import { useState } from "react";

import type { AppView } from "@/components/AppViewSwitch";
import { CalendarDataProvider } from "@/features/calendar/data/CalendarDataProvider";
import { ThemeProvider } from "@/features/theme/ThemeProvider";
import { CalendarView } from "@/features/calendar/CalendarView";
import { ChartsDataProvider } from "@/features/charts/data/ChartsDataProvider";
import { ChartsSection } from "@/features/charts/ChartsSection";

export function App() {
  const [view, setView] = useState<AppView>("calendar");

  return (
    <ThemeProvider>
      <CalendarDataProvider>
        <ChartsDataProvider>
          <main className="min-h-dvh bg-paper">
            <CalendarView
              active={view === "calendar"}
              view={view}
              onViewChange={setView}
            />
            {view === "charts" ? (
              <ChartsSection onViewChange={setView} />
            ) : null}
          </main>
        </ChartsDataProvider>
      </CalendarDataProvider>
    </ThemeProvider>
  );
}
