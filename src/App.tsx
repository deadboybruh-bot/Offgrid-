import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  CalendarCheck,
  Check,
  LayoutDashboard,
  Menu,
  Plus,
  RotateCcw,
  Target,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { BlueprintBuilder } from './components/BlueprintBuilder';
import { DashboardBento } from './components/DashboardBento';
import { GoalListAndDetail } from './components/GoalListAndDetail';
import { HabitTracker } from './components/HabitTracker';
import {
  ActivityEntry,
  Goal,
  GoalHorizon,
  Habit,
  ViewTab,
} from './types/goals';
import {
  createId,
  formatDateISO,
  generateGoalBlueprint,
  getDefaultTargetDate,
  getHorizonLabel,
} from './utils/blueprintEngine';
import {
  clearAllWorkspaceData,
  loadBackupFromIndexedDB,
  loadWorkspaceSync,
  saveWorkspaceLocal,
} from './utils/remembranceStore';

export default function App() {
  const initialWorkspace = useMemo(() => loadWorkspaceSync(), []);

  const [goals, setGoals] = useState<Goal[]>(initialWorkspace.goals);
  const [habits, setHabits] = useState<Habit[]>(initialWorkspace.habits);
  const [activityLog, setActivityLog] = useState<ActivityEntry[]>(initialWorkspace.activityLog);
  const [previousVisitIso, setPreviousVisitIso] = useState<string | null>(
    initialWorkspace.previousVisitIso
  );

  const [activeTab, setActiveTab] = useState<ViewTab>('dashboard');
  const [selectedHorizon, setSelectedHorizon] = useState<GoalHorizon | 'all'>('all');
  const [focusedGoalId, setFocusedGoalId] = useState<string | null>(null);
  const [isNewGoalOpen, setIsNewGoalOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [activeReminder, setActiveReminder] = useState<Habit | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [quickHeaderGoal, setQuickHeaderGoal] = useState('');

  // Ensure dark mode stays locked on document root
  useEffect(() => {
    document.documentElement.classList.add('dark');
  }, []);

  // Restore from IndexedDB backup if localStorage was cleared between multi-week sessions
  useEffect(() => {
    if (
      initialWorkspace.goals.length === 0 &&
      initialWorkspace.habits.length === 0 &&
      initialWorkspace.activityLog.length === 0
    ) {
      void loadBackupFromIndexedDB().then((backup) => {
        if (
          backup &&
          (backup.goals.length > 0 || backup.habits.length > 0 || backup.activityLog.length > 0)
        ) {
          setGoals(backup.goals);
          setHabits(backup.habits);
          setActivityLog(backup.activityLog);
          if (backup.lastActiveAt) {
            setPreviousVisitIso(backup.lastActiveAt);
          }
        }
      });
    }
  }, [initialWorkspace]);

  useEffect(() => {
    saveWorkspaceLocal({ goals, habits, activityLog });
  }, [goals, habits, activityLog]);

  useEffect(() => {
    if (!isNewGoalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsNewGoalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isNewGoalOpen]);

  const todayIso = useMemo(() => formatDateISO(new Date()), []);

  const kpis = useMemo(() => {
    const totalGoals = goals.length;
    const totalMilestones = goals.reduce((acc, g) => acc + g.milestones.length, 0);
    const doneMilestones = goals.reduce(
      (acc, g) => acc + g.milestones.filter((m) => m.completed).length,
      0
    );
    const pct = totalMilestones > 0 ? Math.round((doneMilestones / totalMilestones) * 100) : 0;
    const habitsDoneToday = habits.filter((h) => h.completedDates.includes(todayIso)).length;
    return {
      totalGoals,
      totalMilestones,
      doneMilestones,
      pct,
      habitsDoneToday,
      totalHabits: habits.length,
    };
  }, [goals, habits, todayIso]);

  const appendActivity = useCallback((entries: Omit<ActivityEntry, 'id' | 'timestamp'>[]) => {
    const nowTimestamp = new Date().toISOString();
    const withIds: ActivityEntry[] = entries.map((e) => ({
      ...e,
      id: createId('act'),
      timestamp: nowTimestamp,
    }));
    setActivityLog((prev) => [...withIds, ...prev].slice(0, 500));
  }, []);

  const handleSaveGoal = useCallback(
    (goal: Goal, habitsToCreate: Habit[]) => {
      setGoals((prev) => [goal, ...prev]);
      if (habitsToCreate.length > 0) {
        setHabits((prev) => [...habitsToCreate, ...prev]);
      }
      appendActivity([
        {
          type: 'goal_created',
          title: `Created goal: ${goal.title}`,
          goalId: goal.id,
          dateIso: todayIso,
        },
      ]);
      setFocusedGoalId(goal.id);
      setIsNewGoalOpen(false);
      setActiveTab('goals');
    },
    [appendActivity, todayIso]
  );

  const handleQuickCreateGoal = useCallback(
    (goal: Goal, habitsToCreate: Habit[]) => {
      setGoals((prev) => [goal, ...prev]);
      if (habitsToCreate.length > 0) {
        setHabits((prev) => [...habitsToCreate, ...prev]);
      }
      appendActivity([
        {
          type: 'goal_created',
          title: `Created goal: ${goal.title}`,
          goalId: goal.id,
          dateIso: todayIso,
        },
      ]);
    },
    [appendActivity, todayIso]
  );

  const handleHeaderQuickGoalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickHeaderGoal.trim();
    if (!trimmed) return;

    const horizon: GoalHorizon = selectedHorizon === 'all' ? 'weekly' : selectedHorizon;
    const generated = generateGoalBlueprint({
      title: trimmed,
      horizon,
      experienceLevel: 'building',
      weeklyCommitmentHours: horizon === 'weekly' ? 5 : horizon === 'monthly' ? 6 : 4,
    });

    const goalId = createId('goal');
    const newGoal: Goal = {
      id: goalId,
      title: trimmed,
      description: `${getHorizonLabel(horizon)} goal with execution blueprint`,
      horizon,
      targetDate: getDefaultTargetDate(horizon),
      milestones: generated.milestones,
      blueprint: generated.blueprint,
      createdAt: todayIso,
    };

    const recommendedHabits: Habit[] = generated.blueprint.recommendedHabits.map((rec) => ({
      id: createId('habit'),
      title: rec.title,
      frequency: rec.frequency,
      reminderTime: rec.reminderTime,
      remindersEnabled: true,
      completedDates: [],
      linkedGoalId: goalId,
      createdAt: todayIso,
    }));

    handleQuickCreateGoal(newGoal, recommendedHabits);
    setQuickHeaderGoal('');
    setFocusedGoalId(goalId);
    setActiveTab('goals');
  };

  const handleToggleMilestone = useCallback(
    (goalId: string, milestoneId: string) => {
      let loggedEntry: Omit<ActivityEntry, 'id' | 'timestamp'> | null = null;
      setGoals((prev) =>
        prev.map((goal) => {
          if (goal.id !== goalId) return goal;
          return {
            ...goal,
            milestones: goal.milestones.map((ms) => {
              if (ms.id !== milestoneId) return ms;
              const nextCompleted = !ms.completed;
              loggedEntry = {
                type: nextCompleted ? 'milestone_completed' : 'milestone_reopened',
                title: ms.title,
                subtitle: goal.title,
                goalId: goal.id,
                dateIso: todayIso,
              };
              return {
                ...ms,
                completed: nextCompleted,
                completedAt: nextCompleted ? todayIso : undefined,
              };
            }),
          };
        })
      );
      if (loggedEntry) {
        appendActivity([loggedEntry]);
      }
    },
    [appendActivity, todayIso]
  );

  const handleAddMilestone = useCallback(
    (goalId: string, title: string, description?: string) => {
      setGoals((prev) =>
        prev.map((goal) => {
          if (goal.id !== goalId) return goal;
          return {
            ...goal,
            milestones: [
              ...goal.milestones,
              {
                id: createId('ms'),
                title,
                description: description?.trim() || undefined,
                phase: goal.blueprint.phases[goal.blueprint.phases.length - 1]?.title || 'Execution',
                dueLabel: 'Custom',
                completed: false,
              },
            ],
          };
        })
      );
    },
    []
  );

  const handleDeleteMilestone = useCallback((goalId: string, milestoneId: string) => {
    setGoals((prev) =>
      prev.map((goal) => {
        if (goal.id !== goalId) return goal;
        return {
          ...goal,
          milestones: goal.milestones.filter((m) => m.id !== milestoneId),
        };
      })
    );
  }, []);

  const handleDeleteGoal = useCallback((goalId: string) => {
    setGoals((prev) => prev.filter((g) => g.id !== goalId));
  }, []);

  const handleToggleHabitDate = useCallback(
    (habitId: string, dateIso: string) => {
      let completedHabitTitle: string | null = null;
      setHabits((prev) =>
        prev.map((h) => {
          if (h.id !== habitId) return h;
          const exists = h.completedDates.includes(dateIso);
          if (!exists) {
            completedHabitTitle = h.title;
          }
          return {
            ...h,
            completedDates: exists
              ? h.completedDates.filter((d) => d !== dateIso)
              : [...h.completedDates, dateIso],
          };
        })
      );
      if (completedHabitTitle) {
        appendActivity([
          {
            type: 'habit_completed',
            title: completedHabitTitle,
            habitId,
            dateIso,
          },
        ]);
      }
    },
    [appendActivity]
  );

  const handleAddHabit = useCallback((habit: Habit) => {
    setHabits((prev) => [habit, ...prev]);
  }, []);

  const handleToggleReminder = useCallback((habitId: string) => {
    setHabits((prev) =>
      prev.map((h) =>
        h.id === habitId ? { ...h, remindersEnabled: !h.remindersEnabled } : h
      )
    );
  }, []);

  const handleDeleteHabit = useCallback((habitId: string) => {
    setHabits((prev) => prev.filter((h) => h.id !== habitId));
  }, []);

  const handleTriggerAlert = useCallback((habit: Habit) => {
    setActiveReminder(habit);
  }, []);

  const handleResetWorkspace = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      window.setTimeout(() => setConfirmReset(false), 3500);
      return;
    }
    const clean = clearAllWorkspaceData();
    setGoals(clean.goals);
    setHabits(clean.habits);
    setActivityLog(clean.activityLog);
    setPreviousVisitIso(null);
    setFocusedGoalId(null);
    setConfirmReset(false);
    setMobileNavOpen(false);
  };

  const navItems: { id: ViewTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'goals', label: 'Goals', icon: Target },
    { id: 'habits', label: 'Habits', icon: CalendarCheck },
  ];

  const renderSidebar = () => (
    <div className="flex flex-col justify-between h-full py-6 px-3.5">
      <div>
        <div className="flex items-center gap-2.5 px-3 mb-8">
          <svg
            className="w-5 h-5 text-white shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
          >
            <path d="M6 5v14M18 5v14M6 12h12" strokeLinecap="round" />
          </svg>
          <span className="font-display text-[17px] font-semibold tracking-tight text-white">
            offgrid
          </span>
        </div>

        <nav aria-label="Sidebar navigation" className="space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <motion.button
                key={item.id}
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-medium transition-all cursor-pointer ${
                  active
                    ? 'blue-nav-active text-white'
                    : 'text-slate-300/80 hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-all ${
                    active
                      ? 'bg-blue-300/20 border border-blue-200/30 text-white'
                      : 'text-slate-400'
                  }`}
                >
                  <Icon className="w-[16px] h-[16px]" strokeWidth={1.6} />
                </span>
                <span>{item.label}</span>
              </motion.button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-1 pt-4">
        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          onClick={() => {
            setIsNewGoalOpen(true);
            setMobileNavOpen(false);
          }}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-[13px] font-medium text-blue-300 hover:bg-blue-950/30 transition-colors cursor-pointer"
        >
          <span className="w-7 h-7 rounded-full flex items-center justify-center shrink-0">
            <Plus className="w-[16px] h-[16px]" strokeWidth={1.6} />
          </span>
          <span>New Goal</span>
        </motion.button>
        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          onClick={handleResetWorkspace}
          className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-[13px] font-medium transition-colors cursor-pointer ${
            confirmReset
              ? 'text-red-400 bg-red-500/10'
              : 'text-slate-300/80 hover:text-red-400 hover:bg-red-500/5'
          }`}
        >
          <span className="w-7 h-7 rounded-full flex items-center justify-center shrink-0">
            <RotateCcw className="w-[16px] h-[16px]" strokeWidth={1.6} />
          </span>
          <span>{confirmReset ? 'Click again to reset' : 'Reset All'}</span>
        </motion.button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen obsidian-outer-canvas text-slate-100 p-0 sm:p-4 lg:p-6">
      <div className="mx-auto max-w-[1400px] min-h-[calc(100vh-3rem)] rounded-none sm:rounded-[28px] border-0 sm:border-[3px] obsidian-shell-surface overflow-hidden flex sm:p-3.5 gap-0 sm:gap-5">
        <aside className="hidden md:block w-56 lg:w-60 shrink-0 rounded-none sm:rounded-[22px] border-r sm:border obsidian-sidebar">
          {renderSidebar()}
        </aside>

        <AnimatePresence>
          {mobileNavOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="md:hidden fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs"
              onClick={(e) => {
                if (e.target === e.currentTarget) setMobileNavOpen(false);
              }}
            >
              <motion.aside
                initial={{ x: -240 }}
                animate={{ x: 0 }}
                exit={{ x: -240 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="w-64 h-full obsidian-sidebar border-r border-white/[0.08]"
              >
                {renderSidebar()}
              </motion.aside>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex-1 min-w-0 p-4 sm:py-4 sm:pr-4 sm:pl-1 space-y-5 overflow-x-hidden">
          <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open menu"
                className="md:hidden p-2 rounded-full border border-white/[0.1] bg-[#0D0F16] text-slate-200 cursor-pointer"
              >
                <Menu className="w-4 h-4" strokeWidth={1.7} />
              </button>
              <div>
                <h1 className="font-display text-2xl sm:text-[26px] font-normal tracking-[-0.02em] text-white leading-tight">
                  Welcome, <span className="text-[#93B8F8] font-normal">offgrid</span>
                </h1>
                <p className="text-[12px] text-[#A5AEBE] mt-0.5">
                  Here&apos;s your weekly, monthly &amp; yearly goal overview
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 self-start sm:self-auto">
              <div className="flex items-center gap-2">
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => {
                    const nextPending =
                      habits.find((h) => h.remindersEnabled && !h.completedDates.includes(todayIso)) ||
                      habits[0];
                    if (nextPending) {
                      setActiveReminder(nextPending);
                    } else {
                      setActiveTab('habits');
                    }
                  }}
                  aria-label="Check habit reminder"
                  title="Preview upcoming habit reminder"
                  className="w-10 h-10 rounded-full border border-white/[0.08] bg-[#08090E]/90 flex items-center justify-center text-slate-200 hover:border-blue-400 hover:text-blue-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-colors cursor-pointer"
                >
                  <Bell className="w-[17px] h-[17px]" strokeWidth={1.6} />
                </motion.button>

                <motion.button
                  type="button"
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setIsNewGoalOpen(true)}
                  aria-label="Create new goal"
                  title="Create new goal & blueprint"
                  className="w-10 h-10 rounded-full border border-white/[0.08] bg-[#08090E]/90 flex items-center justify-center text-slate-200 hover:border-blue-400 hover:text-blue-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-colors cursor-pointer"
                >
                  <Plus className="w-[17px] h-[17px]" strokeWidth={1.7} />
                </motion.button>
              </div>

              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setActiveTab('goals')}
                className="flex items-center gap-2.5 pl-1 pr-1 py-0.5 rounded-full hover:opacity-90 transition-opacity cursor-pointer"
              >
                <span className="w-10 h-10 rounded-full bg-blue-500/25 border border-blue-300/45 flex items-center justify-center font-display text-[12px] font-semibold text-blue-100 tabular-nums shadow-[0_0_22px_-4px_rgba(96,165,250,0.55)]">
                  {kpis.pct}%
                </span>
                <div className="text-left leading-tight">
                  <p className="text-[13px] font-medium text-white whitespace-nowrap">
                    {kpis.totalGoals} {kpis.totalGoals === 1 ? 'Goal' : 'Goals'}
                  </p>
                  <p className="text-[11px] text-slate-300/75 tabular-nums whitespace-nowrap">
                    {kpis.habitsDoneToday}/{kpis.totalHabits} habits today
                  </p>
                </div>
              </motion.button>
            </div>
          </header>

          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pt-0.5">
            <div
              role="tablist"
              aria-label="Workspace sections"
              className="inline-flex items-center gap-1.5 self-start overflow-x-auto max-w-full"
            >
              {(
                [
                  { id: 'dashboard', label: 'Dashboard' },
                  { id: 'goals', label: 'Goals' },
                  { id: 'habits', label: 'Habits' },
                ] as const
              ).map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <motion.button
                    key={tab.id}
                    role="tab"
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    aria-selected={isActive}
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-5 py-2 text-[13px] font-medium rounded-full border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'blue-pill-active text-white'
                        : 'blue-pill-inactive hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </motion.button>
                );
              })}
            </div>

            <form onSubmit={handleHeaderQuickGoalSubmit} className="w-full md:w-80 lg:w-96">
              <div className="relative">
                <Target
                  className="w-4 h-4 text-[#8F98AD] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.6}
                />
                <input
                  type="text"
                  maxLength={120}
                  value={quickHeaderGoal}
                  onChange={(e) => setQuickHeaderGoal(e.target.value)}
                  placeholder="Quick add a goal & build blueprint…"
                  className="w-full rounded-full border border-white/[0.1] bg-[#0B0D14]/65 pl-10 pr-5 py-2.5 text-[13px] text-white placeholder:text-[#9CA5B8] focus:outline-none focus:border-blue-400/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_8px_20px_rgba(0,0,0,0.45)] transition-colors"
                />
              </div>
            </form>
          </div>

          <AnimatePresence mode="wait">
            {activeTab === 'dashboard' && (
              <motion.div
                key="dashboard"
                initial={{ opacity: 0, y: 10, scale: 0.995 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.995 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              >
                <DashboardBento
                  goals={goals}
                  habits={habits}
                  activityLog={activityLog}
                  previousVisitIso={previousVisitIso}
                  onToggleMilestone={handleToggleMilestone}
                  onToggleHabitToday={(habitId) => handleToggleHabitDate(habitId, todayIso)}
                  onOpenGoal={(goalId) => {
                    setFocusedGoalId(goalId);
                    setActiveTab('goals');
                  }}
                  onGoToGoals={() => setActiveTab('goals')}
                  onOpenNewGoal={() => setIsNewGoalOpen(true)}
                />
              </motion.div>
            )}

            {activeTab === 'goals' && (
              <motion.div
                key="goals"
                initial={{ opacity: 0, y: 10, scale: 0.995 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.995 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              >
                <GoalListAndDetail
                  goals={goals}
                  habits={habits}
                  selectedHorizon={selectedHorizon}
                  focusedGoalId={focusedGoalId}
                  onChangeHorizon={setSelectedHorizon}
                  onQuickCreateGoal={handleQuickCreateGoal}
                  onToggleMilestone={handleToggleMilestone}
                  onAddMilestone={handleAddMilestone}
                  onDeleteMilestone={handleDeleteMilestone}
                  onDeleteGoal={handleDeleteGoal}
                  onAddHabitFromBlueprint={handleAddHabit}
                  onOpenCustomModal={() => setIsNewGoalOpen(true)}
                />
              </motion.div>
            )}

            {activeTab === 'habits' && (
              <motion.div
                key="habits"
                initial={{ opacity: 0, y: 10, scale: 0.995 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.995 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              >
                <HabitTracker
                  habits={habits}
                  goals={goals}
                  onToggleDate={handleToggleHabitDate}
                  onAddHabit={handleAddHabit}
                  onToggleReminder={handleToggleReminder}
                  onDeleteHabit={handleDeleteHabit}
                  onTriggerAlert={handleTriggerAlert}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <AnimatePresence>
        {isNewGoalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/75 backdrop-blur-xs p-4 sm:p-6 lg:p-10"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsNewGoalOpen(false);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="w-full max-w-5xl rounded-3xl border border-white/[0.1] bg-[#0B0D14] p-5 sm:p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-base font-semibold text-blue-300">
                  Create Goal &amp; Execution Blueprint
                </h2>
                <button
                  type="button"
                  onClick={() => setIsNewGoalOpen(false)}
                  aria-label="Close modal"
                  className="p-1.5 rounded-full text-slate-400 hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <BlueprintBuilder
                onSaveGoal={handleSaveGoal}
                onCancel={() => setIsNewGoalOpen(false)}
                initialHorizon={selectedHorizon === 'all' ? 'weekly' : selectedHorizon}
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {activeReminder && (
          <motion.aside
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="fixed bottom-5 right-5 z-50 w-[calc(100vw-2.5rem)] max-w-sm rounded-2xl border border-blue-400/30 bg-[#0D1018] p-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-full bg-blue-500/20 text-blue-300 shrink-0">
                  <Bell className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-medium text-blue-300">
                    Habit Reminder · {activeReminder.reminderTime}
                  </p>
                  <p className="text-sm font-semibold text-white mt-0.5">
                    {activeReminder.title}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveReminder(null)}
                aria-label="Dismiss reminder"
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveReminder(null)}
                className="px-3 py-1.5 text-xs font-medium rounded-full text-slate-400 hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                Snooze
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!activeReminder.completedDates.includes(todayIso)) {
                    handleToggleHabitDate(activeReminder.id, todayIso);
                  }
                  setActiveReminder(null);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full blue-cta-pill text-white hover:brightness-110 transition-all cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                Mark Complete
              </button>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
}
