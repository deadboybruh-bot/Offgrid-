export type GoalHorizon = 'weekly' | 'monthly' | 'yearly';

export type ExperienceLevel = 'starting' | 'building' | 'optimizing';

export type HabitFrequency = 'daily' | 'weekdays' | '3x-week' | 'weekly';

export type ViewTab = 'dashboard' | 'goals' | 'habits';

export interface Milestone {
  id: string;
  title: string;
  description?: string;
  phase: string;
  dueLabel: string;
  completed: boolean;
  completedAt?: string;
}

export interface BlueprintPhase {
  id: string;
  title: string;
  timeframe: string;
  focus: string;
  actions: string[];
}

export interface BlueprintObstacle {
  trigger: string;
  mitigation: string;
}

export interface RecommendedHabit {
  title: string;
  frequency: HabitFrequency;
  reminderTime: string;
}

export interface GoalBlueprint {
  strategySummary: string;
  weeklyCommitmentHours: number;
  experienceLevel: ExperienceLevel;
  phases: BlueprintPhase[];
  obstacles: BlueprintObstacle[];
  recommendedHabits: RecommendedHabit[];
}

export interface Goal {
  id: string;
  title: string;
  description: string;
  horizon: GoalHorizon;
  targetDate: string; // YYYY-MM-DD
  milestones: Milestone[];
  blueprint: GoalBlueprint;
  createdAt: string;
}

export interface Habit {
  id: string;
  title: string;
  frequency: HabitFrequency;
  reminderTime: string; // HH:mm
  remindersEnabled: boolean;
  completedDates: string[]; // YYYY-MM-DD
  linkedGoalId?: string;
  createdAt: string;
}

export interface BlueprintInput {
  title: string;
  description?: string;
  horizon: GoalHorizon;
  experienceLevel: ExperienceLevel;
  weeklyCommitmentHours: number;
}

export type ActivityType =
  | 'goal_created'
  | 'milestone_completed'
  | 'milestone_reopened'
  | 'habit_completed';

export interface ActivityEntry {
  id: string;
  type: ActivityType;
  title: string;
  subtitle?: string;
  goalId?: string;
  habitId?: string;
  dateIso: string; // YYYY-MM-DD
  timestamp: string; // Full ISO timestamp
}
