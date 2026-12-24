export interface WeightEntry {
  date: string;
  weightKg: number;
}

export interface JourneyBase {
  id: string;
  startedOn: string;
  endedOn?: string;
  shownMilestones: string[];
}

export interface CutJourney extends JourneyBase {
  kind: "cut";
  planName: string;
}

export interface MaintenanceJourney extends JourneyBase {
  kind: "maintenance";
  baselineMa7: number;
}

export type Journey = CutJourney | MaintenanceJourney;

export type VerdictTone = "neutral" | "good" | "attention";

export interface MorningVerdict {
  key: string;
  title: string;
  summary: string;
  action?: string;
  tone: VerdictTone;
}

export interface CheckinFacts {
  weightKg: number;
  ma7: number;
  deltaKg: number | null;
  trendKgPerWeek: number | null;
  targetDistanceKg: number | null;
  baselineDeltaKg: number | null;
  progressPct: number | null;
}

export interface DailyCheckin {
  id: string;
  journeyId: string;
  date: string;
  facts: CheckinFacts;
  verdict: MorningVerdict;
  completedAt: string;
  updatedAt: string;
}

export interface JourneyStore {
  version: 1;
  journeys: Journey[];
  checkins: DailyCheckin[];
}

export interface MorningCard {
  checkedIn: boolean;
  date: string;
  journey: Journey;
  latestDate: string;
  record: DailyCheckin | null;
  newMilestones: string[];
  recent: { date: string; checkedIn: boolean }[];
  currentStreak: number;
  totalCheckins: number;
  candidate: boolean;
}
