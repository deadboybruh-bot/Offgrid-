import { ActivityEntry, Goal, Habit } from '../types/goals';
import { formatDateISO } from './blueprintEngine';

const KEYS = {
  goals: 'offgrid_goals_v2',
  habits: 'offgrid_habits_v2',
  activity: 'offgrid_activity_v2',
  lastActive: 'offgrid_last_active_v2',
  migratedV1: 'offgrid_migrated_v1_clean',
};

const OLD_SEED_GOAL_IDS = new Set([
  'goal_10k_monthly',
  'goal_portfolio_weekly',
  'goal_reading_yearly',
  'goal_cert_yearly',
  'goal_strength_weekly',
]);

const OLD_SEED_HABIT_IDS = new Set([
  'habit_mobility',
  'habit_deepwork',
  'habit_run',
  'habit_reading',
  'habit_weekly_review',
]);

export interface PersistedWorkspace {
  goals: Goal[];
  habits: Habit[];
  activityLog: ActivityEntry[];
  previousVisitIso: string | null;
}

const IDB_NAME = 'offgrid_remembrance_db';
const IDB_STORE = 'workspace';
const IDB_KEY = 'state_v2';

function openRemembranceDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveBackupToIndexedDB(
  snapshot: Omit<PersistedWorkspace, 'previousVisitIso'> & { lastActiveAt: string }
): Promise<void> {
  const db = await openRemembranceDB();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(snapshot, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore IndexedDB quota/privacy errors
  } finally {
    db.close();
  }
}

export async function loadBackupFromIndexedDB(): Promise<
  (Omit<PersistedWorkspace, 'previousVisitIso'> & { lastActiveAt?: string }) | null
> {
  const db = await openRemembranceDB();
  if (!db) return null;
  try {
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  } finally {
    db.close();
  }
}

export function loadWorkspaceSync(): PersistedWorkspace {
  let goals: Goal[] = [];
  let habits: Habit[] = [];
  let activityLog: ActivityEntry[] = [];
  let previousVisitIso: string | null = null;

  try {
    const migrated = localStorage.getItem(KEYS.migratedV1);
    if (!migrated) {
      const v1GoalsRaw = localStorage.getItem('offgrid_goals_v1');
      if (v1GoalsRaw) {
        const parsed = JSON.parse(v1GoalsRaw);
        if (Array.isArray(parsed)) {
          goals = parsed.filter((g: Goal) => g?.id && !OLD_SEED_GOAL_IDS.has(g.id));
        }
      }

      const v1HabitsRaw = localStorage.getItem('offgrid_habits_v1');
      if (v1HabitsRaw) {
        const parsed = JSON.parse(v1HabitsRaw);
        if (Array.isArray(parsed)) {
          habits = parsed.filter((h: Habit) => h?.id && !OLD_SEED_HABIT_IDS.has(h.id));
        }
      }

      localStorage.setItem(KEYS.goals, JSON.stringify(goals));
      localStorage.setItem(KEYS.habits, JSON.stringify(habits));
      localStorage.setItem(KEYS.activity, JSON.stringify(activityLog));
      localStorage.setItem(KEYS.migratedV1, 'true');
    } else {
      const gRaw = localStorage.getItem(KEYS.goals);
      if (gRaw) {
        const parsed = JSON.parse(gRaw);
        if (Array.isArray(parsed)) goals = parsed;
      }

      const hRaw = localStorage.getItem(KEYS.habits);
      if (hRaw) {
        const parsed = JSON.parse(hRaw);
        if (Array.isArray(parsed)) habits = parsed;
      }

      const aRaw = localStorage.getItem(KEYS.activity);
      if (aRaw) {
        const parsed = JSON.parse(aRaw);
        if (Array.isArray(parsed)) activityLog = parsed;
      }
    }

    previousVisitIso = localStorage.getItem(KEYS.lastActive);
    localStorage.setItem(KEYS.lastActive, new Date().toISOString());
  } catch {
    // Fallback to clean empty state
  }

  return {
    goals,
    habits,
    activityLog,
    previousVisitIso,
  };
}

export function saveWorkspaceLocal(data: {
  goals: Goal[];
  habits: Habit[];
  activityLog: ActivityEntry[];
}): void {
  const nowIso = new Date().toISOString();
  try {
    localStorage.setItem(KEYS.goals, JSON.stringify(data.goals));
    localStorage.setItem(KEYS.habits, JSON.stringify(data.habits));
    localStorage.setItem(KEYS.activity, JSON.stringify(data.activityLog));
    localStorage.setItem(KEYS.lastActive, nowIso);
  } catch {
    // Ignore storage quota errors
  }
  void saveBackupToIndexedDB({ ...data, lastActiveAt: nowIso });
}

export function clearAllWorkspaceData(): PersistedWorkspace {
  const empty: PersistedWorkspace = {
    goals: [],
    habits: [],
    activityLog: [],
    previousVisitIso: null,
  };
  saveWorkspaceLocal({
    goals: [],
    habits: [],
    activityLog: [],
  });
  return empty;
}

export interface WeekBucket {
  key: string;
  label: string;
  startDateIso: string;
  endDateIso: string;
  entries: ActivityEntry[];
  milestonesCompleted: number;
  habitsLogged: number;
  goalsCreated: number;
}

function getStartOfWeek(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay();
  const diff = (day + 6) % 7;
  d.setDate(d.getDate() - diff);
  return d;
}

export function groupActivityByWeek(
  activityLog: ActivityEntry[],
  goals: Goal[],
  habits: Habit[]
): WeekBucket[] {
  const seenKeys = new Set<string>();
  const combined: ActivityEntry[] = [];

  for (const entry of activityLog) {
    const dedupe = `${entry.type}_${entry.goalId || ''}_${entry.habitId || ''}_${entry.title}_${entry.dateIso}`;
    if (!seenKeys.has(dedupe)) {
      seenKeys.add(dedupe);
      combined.push(entry);
    }
  }

  for (const g of goals) {
    for (const ms of g.milestones) {
      if (ms.completed && ms.completedAt) {
        const dedupe = `milestone_completed_${g.id}__${ms.title}_${ms.completedAt}`;
        if (!seenKeys.has(dedupe)) {
          seenKeys.add(dedupe);
          combined.push({
            id: `hist_ms_${ms.id}`,
            type: 'milestone_completed',
            title: ms.title,
            subtitle: g.title,
            goalId: g.id,
            dateIso: ms.completedAt,
            timestamp: `${ms.completedAt}T12:00:00.000Z`,
          });
        }
      }
    }
  }

  for (const h of habits) {
    for (const dateIso of h.completedDates) {
      const dedupe = `habit_completed__${h.id}_${h.title}_${dateIso}`;
      if (!seenKeys.has(dedupe)) {
        seenKeys.add(dedupe);
        combined.push({
          id: `hist_hb_${h.id}_${dateIso}`,
          type: 'habit_completed',
          title: h.title,
          habitId: h.id,
          dateIso,
          timestamp: `${dateIso}T12:00:00.000Z`,
        });
      }
    }
  }

  const now = new Date();
  const thisWeekStart = getStartOfWeek(now);
  const bucketMap = new Map<string, WeekBucket>();

  for (const entry of combined) {
    const [y, m, d] = entry.dateIso.split('-').map(Number);
    if (!y || !m || !d) continue;
    const entryDate = new Date(y, m - 1, d);
    const weekStart = getStartOfWeek(entryDate);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6);

    const diffWeeks = Math.round(
      (thisWeekStart.getTime() - weekStart.getTime()) / (7 * 24 * 60 * 60 * 1000)
    );

    const key = formatDateISO(weekStart);
    let label = `${weekStart.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    })} – ${weekEnd.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;

    if (diffWeeks === 0) label = 'This Week';
    else if (diffWeeks === 1) label = 'Last Week';
    else if (diffWeeks === 2) label = '2 Weeks Ago';
    else if (diffWeeks > 2) label = `${diffWeeks} Weeks Ago (${label})`;

    if (!bucketMap.has(key)) {
      bucketMap.set(key, {
        key,
        label,
        startDateIso: key,
        endDateIso: formatDateISO(weekEnd),
        entries: [],
        milestonesCompleted: 0,
        habitsLogged: 0,
        goalsCreated: 0,
      });
    }

    const bucket = bucketMap.get(key)!;
    bucket.entries.push(entry);
    if (entry.type === 'milestone_completed') bucket.milestonesCompleted++;
    if (entry.type === 'habit_completed') bucket.habitsLogged++;
    if (entry.type === 'goal_created') bucket.goalsCreated++;
  }

  return Array.from(bucketMap.values())
    .map((b) => ({
      ...b,
      entries: [...b.entries].sort((a, b2) => b2.timestamp.localeCompare(a.timestamp)),
    }))
    .sort((a, b) => b.startDateIso.localeCompare(a.startDateIso));
}

export function formatTimeSince(previousVisitIso: string | null): string | null {
  if (!previousVisitIso) return null;
  const prev = new Date(previousVisitIso);
  if (Number.isNaN(prev.getTime())) return null;
  const diffMs = Date.now() - prev.getTime();
  const diffDays = Math.floor(diffMs / (24 * 60 * 60 * 1000));
  const diffHours = Math.floor(diffMs / (60 * 60 * 1000));

  if (diffDays >= 14) {
    const weeks = Math.floor(diffDays / 7);
    return `${weeks} weeks ago (${diffDays} days)`;
  }
  if (diffDays >= 2) return `${diffDays} days ago`;
  if (diffDays === 1) return 'Yesterday';
  if (diffHours >= 1) return `${diffHours}h ago`;
  return null;
}
