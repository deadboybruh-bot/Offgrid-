import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowDownUp,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Goal, GoalHorizon, Habit, RecommendedHabit } from '../types/goals';
import {
  createId,
  formatDateISO,
  formatDisplayDate,
  generateGoalBlueprint,
  getDefaultTargetDate,
  getHorizonLabel,
  getMilestoneDescription,
} from '../utils/blueprintEngine';

export type GoalSortBy = 'newest' | 'targetDate' | 'progress' | 'horizon' | 'title';
export type SortDirection = 'asc' | 'desc';

interface GoalListAndDetailProps {
  goals: Goal[];
  habits: Habit[];
  selectedHorizon: GoalHorizon | 'all';
  focusedGoalId?: string | null;
  onChangeHorizon: (h: GoalHorizon | 'all') => void;
  onQuickCreateGoal: (goal: Goal, habits: Habit[]) => void;
  onToggleMilestone: (goalId: string, milestoneId: string) => void;
  onAddMilestone: (goalId: string, title: string, description?: string) => void;
  onDeleteMilestone: (goalId: string, milestoneId: string) => void;
  onDeleteGoal: (goalId: string) => void;
  onAddHabitFromBlueprint: (habit: Habit) => void;
  onOpenCustomModal: () => void;
}

const HORIZON_RANK: Record<GoalHorizon, number> = {
  weekly: 1,
  monthly: 2,
  yearly: 3,
};

const SORT_LABELS: { id: GoalSortBy; label: string }[] = [
  { id: 'newest', label: 'Newest' },
  { id: 'targetDate', label: 'Due Date' },
  { id: 'progress', label: 'Progress' },
  { id: 'horizon', label: 'Horizon' },
  { id: 'title', label: 'A–Z' },
];

export function GoalListAndDetail({
  goals,
  habits,
  selectedHorizon,
  focusedGoalId,
  onChangeHorizon,
  onQuickCreateGoal,
  onToggleMilestone,
  onAddMilestone,
  onDeleteMilestone,
  onDeleteGoal,
  onAddHabitFromBlueprint,
  onOpenCustomModal,
}: GoalListAndDetailProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<GoalSortBy>(() => {
    try {
      const saved = localStorage.getItem('offgrid_goal_sort_by') as GoalSortBy | null;
      return saved || 'newest';
    } catch {
      return 'newest';
    }
  });
  const [sortDir, setSortDir] = useState<SortDirection>(() => {
    try {
      const saved = localStorage.getItem('offgrid_goal_sort_dir') as SortDirection | null;
      return saved === 'asc' || saved === 'desc' ? saved : 'desc';
    } catch {
      return 'desc';
    }
  });

  const [activeGoalId, setActiveGoalId] = useState<string | null>(
    () => focusedGoalId || goals[0]?.id || null
  );
  const [expandedGoalIds, setExpandedGoalIds] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    const firstId = focusedGoalId || goals[0]?.id;
    if (firstId) initial[firstId] = true;
    return initial;
  });
  const [expandedMilestoneIds, setExpandedMilestoneIds] = useState<Record<string, boolean>>({});
  const [expandedInlineMsIds, setExpandedInlineMsIds] = useState<Record<string, boolean>>({});

  const [detailTab, setDetailTab] = useState<'milestones' | 'roadmap' | 'obstacles'>('milestones');
  const [newMilestoneText, setNewMilestoneText] = useState('');
  const [newMilestoneDesc, setNewMilestoneDesc] = useState('');
  const [inlineMilestoneInputs, setInlineMilestoneInputs] = useState<Record<string, string>>({});
  const [pendingDeleteGoal, setPendingDeleteGoal] = useState<Goal | null>(null);

  const [quickTitle, setQuickTitle] = useState('');
  const [quickHorizon, setQuickHorizon] = useState<GoalHorizon>('weekly');

  useEffect(() => {
    try {
      localStorage.setItem('offgrid_goal_sort_by', sortBy);
      localStorage.setItem('offgrid_goal_sort_dir', sortDir);
    } catch {
      // Ignore storage failures
    }
  }, [sortBy, sortDir]);

  useEffect(() => {
    if (focusedGoalId) {
      setActiveGoalId(focusedGoalId);
      setExpandedGoalIds((prev) => ({ ...prev, [focusedGoalId]: true }));
    }
  }, [focusedGoalId]);

  useEffect(() => {
    if (!pendingDeleteGoal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPendingDeleteGoal(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingDeleteGoal]);

  const handleSelectSort = (nextSort: GoalSortBy) => {
    if (sortBy === nextSort) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSortBy(nextSort);
    if (nextSort === 'targetDate' || nextSort === 'horizon' || nextSort === 'title') {
      setSortDir('asc');
    } else {
      setSortDir('desc');
    }
  };

  const filteredAndSortedGoals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = goals.filter((g) => {
      if (selectedHorizon !== 'all' && g.horizon !== selectedHorizon) return false;
      if (
        q &&
        !g.title.toLowerCase().includes(q) &&
        !g.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    const getPct = (g: Goal) => {
      if (g.milestones.length === 0) return 0;
      return g.milestones.filter((m) => m.completed).length / g.milestones.length;
    };

    const indexed = filtered.map((g, idx) => ({ g, idx }));
    indexed.sort((a, b) => {
      let cmp = 0;
      switch (sortBy) {
        case 'newest':
          cmp = a.g.createdAt.localeCompare(b.g.createdAt);
          if (cmp === 0) cmp = b.idx - a.idx;
          break;
        case 'targetDate':
          cmp = a.g.targetDate.localeCompare(b.g.targetDate);
          break;
        case 'progress':
          cmp = getPct(a.g) - getPct(b.g);
          break;
        case 'horizon':
          cmp = HORIZON_RANK[a.g.horizon] - HORIZON_RANK[b.g.horizon];
          break;
        case 'title':
          cmp = a.g.title.localeCompare(b.g.title);
          break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return indexed.map((item) => item.g);
  }, [goals, selectedHorizon, searchQuery, sortBy, sortDir]);

  const activeGoal = useMemo(() => {
    return (
      filteredAndSortedGoals.find((g) => g.id === activeGoalId) ||
      filteredAndSortedGoals[0] ||
      null
    );
  }, [filteredAndSortedGoals, activeGoalId]);

  const allExpanded =
    filteredAndSortedGoals.length > 0 &&
    filteredAndSortedGoals.every((g) => Boolean(expandedGoalIds[g.id]));

  const allActiveDescriptionsExpanded =
    Boolean(activeGoal) &&
    activeGoal!.milestones.length > 0 &&
    activeGoal!.milestones.every((ms) => Boolean(expandedMilestoneIds[ms.id]));

  const handleToggleExpandAll = () => {
    if (allExpanded) {
      setExpandedGoalIds({});
    } else {
      const next: Record<string, boolean> = {};
      filteredAndSortedGoals.forEach((g) => {
        next[g.id] = true;
      });
      setExpandedGoalIds(next);
    }
  };

  const handleToggleAllDescriptions = () => {
    if (!activeGoal) return;
    if (allActiveDescriptionsExpanded) {
      setExpandedMilestoneIds((prev) => {
        const next = { ...prev };
        activeGoal.milestones.forEach((ms) => {
          delete next[ms.id];
        });
        return next;
      });
    } else {
      setExpandedMilestoneIds((prev) => {
        const next = { ...prev };
        activeGoal.milestones.forEach((ms) => {
          next[ms.id] = true;
        });
        return next;
      });
    }
  };

  const toggleGoalExpand = (goalId: string) => {
    setExpandedGoalIds((prev) => ({
      ...prev,
      [goalId]: !prev[goalId],
    }));
  };

  const toggleMilestoneExpand = (milestoneId: string) => {
    setExpandedMilestoneIds((prev) => ({
      ...prev,
      [milestoneId]: !prev[milestoneId],
    }));
  };

  const toggleInlineMsExpand = (milestoneId: string) => {
    setExpandedInlineMsIds((prev) => ({
      ...prev,
      [milestoneId]: !prev[milestoneId],
    }));
  };

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed) return;

    const generated = generateGoalBlueprint({
      title: trimmed,
      horizon: quickHorizon,
      experienceLevel: 'building',
      weeklyCommitmentHours: quickHorizon === 'weekly' ? 5 : quickHorizon === 'monthly' ? 6 : 4,
    });

    const goalId = createId('goal');
    const todayIso = formatDateISO(new Date());

    const newGoal: Goal = {
      id: goalId,
      title: trimmed,
      description: `${getHorizonLabel(quickHorizon)} goal with execution blueprint`,
      horizon: quickHorizon,
      targetDate: getDefaultTargetDate(quickHorizon),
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

    onQuickCreateGoal(newGoal, recommendedHabits);
    setActiveGoalId(goalId);
    setExpandedGoalIds((prev) => ({ ...prev, [goalId]: true }));
    setQuickTitle('');
  };

  const handleAddMilestoneSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGoal || !newMilestoneText.trim()) return;
    onAddMilestone(activeGoal.id, newMilestoneText.trim(), newMilestoneDesc.trim() || undefined);
    setNewMilestoneText('');
    setNewMilestoneDesc('');
  };

  const handleInlineMilestoneSubmit = (e: React.FormEvent, goalId: string) => {
    e.preventDefault();
    const text = (inlineMilestoneInputs[goalId] || '').trim();
    if (!text) return;
    onAddMilestone(goalId, text);
    setInlineMilestoneInputs((prev) => ({ ...prev, [goalId]: '' }));
  };

  const handleAdoptHabit = (goal: Goal, rec: RecommendedHabit) => {
    const exists = habits.some(
      (h) => h.title.toLowerCase() === rec.title.toLowerCase() && h.linkedGoalId === goal.id
    );
    if (exists) return;

    onAddHabitFromBlueprint({
      id: createId('habit'),
      title: rec.title,
      frequency: rec.frequency,
      reminderTime: rec.reminderTime,
      remindersEnabled: true,
      completedDates: [],
      linkedGoalId: goal.id,
      createdAt: formatDateISO(new Date()),
    });
  };

  const confirmDelete = () => {
    if (!pendingDeleteGoal) return;
    onDeleteGoal(pendingDeleteGoal.id);
    if (activeGoalId === pendingDeleteGoal.id) {
      setActiveGoalId(null);
    }
    setPendingDeleteGoal(null);
  };

  return (
    <div className="space-y-5">
      {/* Instant 1-Line Quick Add Goal Bar */}
      <form
        onSubmit={handleQuickAdd}
        className="rounded-2xl border p-4 sm:p-5 obsidian-card blue-glow-card"
      >
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="flex-1">
            <label htmlFor="quick-goal-input" className="sr-only">
              Add a goal
            </label>
            <input
              id="quick-goal-input"
              type="text"
              maxLength={120}
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder="Quick add a goal (e.g., Run 5K under 24 mins, Ship personal site)…"
              className="w-full rounded-full border border-white/[0.09] bg-[#10131C] px-4 py-2.5 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-400 transition-colors"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="inline-flex items-center p-1 rounded-full border border-white/[0.08] bg-[#0C0E15]">
              {(['weekly', 'monthly', 'yearly'] as const).map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setQuickHorizon(h)}
                  className={`px-3 py-1 text-xs font-medium rounded-full border border-transparent transition-all whitespace-nowrap cursor-pointer ${
                    quickHorizon === h
                      ? 'blue-pill-active text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {getHorizonLabel(h)}
                </button>
              ))}
            </div>

            <motion.button
              type="submit"
              whileTap={{ scale: 0.97 }}
              disabled={!quickTitle.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-full blue-cta-pill text-white hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed transition-all whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add &amp; Build Blueprint
            </motion.button>

            <button
              type="button"
              onClick={onOpenCustomModal}
              title="Open detailed blueprint builder"
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium rounded-full border blue-outline-pill transition-colors whitespace-nowrap cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Customize
            </button>
          </div>
        </div>
      </form>

      {goals.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-2xl border p-12 text-center obsidian-card blue-glow-cta-card"
        >
          <h3 className="text-base font-semibold text-blue-300">No goals tracked yet</h3>
          <p className="text-sm text-slate-400 mt-1 mb-5 max-w-md mx-auto">
            Type any goal above or open the Blueprint Builder to map out a weekly, monthly, or yearly roadmap.
          </p>
          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            onClick={onOpenCustomModal}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold rounded-full blue-cta-pill text-white hover:brightness-110 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Build Custom Blueprint
          </motion.button>
        </motion.div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Goal Directory */}
          <div className="lg:col-span-5 rounded-2xl border obsidian-card overflow-hidden">
            <div className="p-4 border-b border-white/[0.06] space-y-3">
              <div
                role="group"
                aria-label="Filter by horizon"
                className="inline-flex items-center p-1 rounded-full border border-white/[0.08] bg-[#0C0E15] w-full"
              >
                {(['all', 'weekly', 'monthly', 'yearly'] as const).map((hor) => (
                  <button
                    key={hor}
                    type="button"
                    onClick={() => onChangeHorizon(hor)}
                    className={`flex-1 py-1.5 text-xs font-medium rounded-full border border-transparent transition-all whitespace-nowrap cursor-pointer ${
                      selectedHorizon === hor
                        ? 'blue-pill-active text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {hor === 'all' ? 'All' : getHorizonLabel(hor)}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-blue-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search goals…"
                    className="w-full rounded-full border border-white/[0.08] bg-[#10131C] pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-400 transition-colors"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleToggleExpandAll}
                  title={allExpanded ? 'Collapse all goals' : 'Expand all goals'}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full border border-white/[0.09] bg-[#10131C] text-xs font-medium text-slate-300 hover:border-blue-400/50 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {allExpanded ? (
                    <>
                      <ChevronsDownUp className="w-3.5 h-3.5 text-blue-400" />
                      <span>Collapse</span>
                    </>
                  ) : (
                    <>
                      <ChevronsUpDown className="w-3.5 h-3.5 text-blue-400" />
                      <span>Expand</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div
                  role="group"
                  aria-label="Sort goals"
                  className="flex items-center gap-1 overflow-x-auto no-scrollbar"
                >
                  <ArrowDownUp className="w-3.5 h-3.5 text-slate-500 shrink-0 mr-1" />
                  {SORT_LABELS.map((option) => {
                    const active = sortBy === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => handleSelectSort(option.id)}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded-full border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'blue-pill-active text-white'
                            : 'blue-outline-pill'
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                  aria-label={`Sort direction: ${sortDir === 'asc' ? 'ascending' : 'descending'}`}
                  title={sortDir === 'asc' ? 'Ascending order' : 'Descending order'}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-white/[0.09] bg-[#10131C] text-[11px] font-mono text-slate-300 hover:border-blue-400/50 shrink-0 cursor-pointer transition-colors"
                >
                  {sortDir === 'asc' ? (
                    <ArrowUp className="w-3 h-3 text-blue-400" />
                  ) : (
                    <ArrowDown className="w-3 h-3 text-blue-400" />
                  )}
                  <span>{sortDir === 'asc' ? 'Asc' : 'Desc'}</span>
                </button>
              </div>
            </div>

            {filteredAndSortedGoals.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-medium text-slate-200">No matching goals</p>
                <p className="text-xs text-slate-400 mt-1">
                  Try another horizon or search term.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {filteredAndSortedGoals.map((goal) => {
                  const totalMs = goal.milestones.length;
                  const doneMs = goal.milestones.filter((m) => m.completed).length;
                  const progress = totalMs > 0 ? Math.round((doneMs / totalMs) * 100) : 0;
                  const isSelected = activeGoal?.id === goal.id;
                  const isExpanded = Boolean(expandedGoalIds[goal.id]);

                  return (
                    <div
                      key={goal.id}
                      className={`p-4 sm:p-5 transition-colors ${
                        isSelected ? 'blue-nav-active' : 'hover:bg-white/[0.02]'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <button
                          type="button"
                          onClick={() => toggleGoalExpand(goal.id)}
                          aria-expanded={isExpanded}
                          aria-label={isExpanded ? `Collapse ${goal.title}` : `Expand ${goal.title}`}
                          title={isExpanded ? 'Collapse goal' : 'Expand goal'}
                          className="mt-0.5 w-7 h-7 rounded-full border border-white/[0.1] bg-[#141722] flex items-center justify-center text-slate-400 hover:border-blue-400/50 hover:text-blue-300 transition-colors shrink-0 cursor-pointer"
                        >
                          <motion.span
                            animate={{ rotate: isExpanded ? 90 : 0 }}
                            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                            className="inline-flex"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </motion.span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setActiveGoalId(goal.id)}
                          className="flex-1 min-w-0 text-left cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-[11px] font-medium text-blue-300 truncate">
                              <span>{getHorizonLabel(goal.horizon)}</span>
                              <span className="mx-1.5" aria-hidden="true">
                                ·
                              </span>
                              <span className="font-mono tabular-nums text-slate-400 font-normal">
                                {formatDisplayDate(goal.targetDate)}
                              </span>
                            </div>

                            <span className="font-mono text-xs font-semibold text-blue-300 tabular-nums shrink-0">
                              {progress}%
                            </span>
                          </div>

                          <h3 className="text-sm font-semibold text-white leading-snug mt-0.5 truncate">
                            {goal.title}
                          </h3>

                          <div className="mt-2.5 flex items-center gap-2.5">
                            <div className="flex-1 h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                              <motion.div
                                initial={false}
                                animate={{ scaleX: progress / 100 }}
                                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                                style={{ transformOrigin: 'left' }}
                                className="h-full w-full rounded-full bg-blue-400"
                              />
                            </div>
                            <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                              {doneMs}/{totalMs}
                            </span>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPendingDeleteGoal(goal);
                          }}
                          aria-label={`Delete ${goal.title}`}
                          title={`Delete ${goal.title}`}
                          className="mt-0.5 w-7 h-7 rounded-full border border-transparent flex items-center justify-center text-slate-500 hover:text-red-400 hover:bg-red-500/10 hover:border-red-500/20 transition-colors shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Expandable Goal Body: Inline Milestones with Expandable Short Descriptions */}
                      <AnimatePresence initial={false}>
                        {isExpanded && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                            className="overflow-hidden"
                          >
                            <div className="mt-3.5 pl-9 space-y-3">
                              {goal.description && (
                                <p className="text-xs text-slate-400 leading-relaxed">
                                  {goal.description}
                                </p>
                              )}

                              <div className="space-y-1.5">
                                {goal.milestones.map((ms) => {
                                  const msDescOpen = Boolean(expandedInlineMsIds[ms.id]);
                                  return (
                                    <div key={ms.id} className="space-y-1">
                                      <div className="flex items-center justify-between gap-2 group">
                                        <button
                                          type="button"
                                          onClick={() => onToggleMilestone(goal.id, ms.id)}
                                          className="flex items-center gap-2 text-left text-xs min-w-0 flex-1 cursor-pointer py-0.5"
                                        >
                                          <motion.span
                                            whileTap={{ scale: 0.85 }}
                                            className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                                              ms.completed
                                                ? 'bg-blue-500 border-blue-500 text-white shadow-[0_0_10px_rgba(59,130,246,0.45)]'
                                                : 'border-blue-400/60 group-hover:border-blue-400'
                                            }`}
                                          >
                                            {ms.completed && (
                                              <Check className="w-2.5 h-2.5 stroke-[2.75]" />
                                            )}
                                          </motion.span>
                                          <span
                                            className={`truncate transition-colors ${
                                              ms.completed
                                                ? 'line-through text-slate-500'
                                                : 'text-slate-200 group-hover:text-blue-300'
                                            }`}
                                          >
                                            {ms.title}
                                          </span>
                                        </button>

                                        <div className="flex items-center gap-1.5 shrink-0">
                                          <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                                            {ms.dueLabel}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() => toggleInlineMsExpand(ms.id)}
                                            aria-expanded={msDescOpen}
                                            aria-label={
                                              msDescOpen
                                                ? `Hide description for ${ms.title}`
                                                : `Show description for ${ms.title}`
                                            }
                                            title={msDescOpen ? 'Hide description' : 'Show description'}
                                            className="w-5 h-5 rounded-full flex items-center justify-center text-slate-400 hover:text-blue-300 hover:bg-white/[0.06] transition-colors cursor-pointer"
                                          >
                                            <motion.span
                                              animate={{ rotate: msDescOpen ? 180 : 0 }}
                                              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                                              className="inline-flex"
                                            >
                                              <ChevronDown className="w-3 h-3" />
                                            </motion.span>
                                          </button>
                                        </div>
                                      </div>

                                      <AnimatePresence initial={false}>
                                        {msDescOpen && (
                                          <motion.div
                                            initial={{ height: 0, opacity: 0 }}
                                            animate={{ height: 'auto', opacity: 1 }}
                                            exit={{ height: 0, opacity: 0 }}
                                            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                                            className="overflow-hidden"
                                          >
                                            <p className="ml-6 text-[11px] leading-relaxed text-slate-300/85 bg-white/[0.03] border border-white/[0.06] rounded-lg px-2.5 py-1.5">
                                              {getMilestoneDescription(ms)}
                                            </p>
                                          </motion.div>
                                        )}
                                      </AnimatePresence>
                                    </div>
                                  );
                                })}
                              </div>

                              <form
                                onSubmit={(e) => handleInlineMilestoneSubmit(e, goal.id)}
                                className="flex items-center gap-1.5 pt-1"
                              >
                                <input
                                  type="text"
                                  value={inlineMilestoneInputs[goal.id] || ''}
                                  onChange={(e) =>
                                    setInlineMilestoneInputs((prev) => ({
                                      ...prev,
                                      [goal.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Quick add step…"
                                  className="flex-1 rounded-full border border-white/[0.08] bg-[#10131C] px-3 py-1.5 text-[11px] text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-400"
                                />
                                <button
                                  type="submit"
                                  disabled={!(inlineMilestoneInputs[goal.id] || '').trim()}
                                  className="px-2.5 py-1.5 text-[11px] font-semibold rounded-full blue-cta-pill text-white hover:brightness-110 disabled:opacity-40 cursor-pointer shrink-0 transition-all"
                                >
                                  Add
                                </button>
                              </form>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Active Goal & Blueprint Inspector */}
          <div className="lg:col-span-7">
            <AnimatePresence mode="wait">
              {activeGoal && (
                <motion.div
                  key={activeGoal.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="rounded-[22px] border obsidian-card divide-y divide-white/[0.06]"
                >
                  <div className="p-6">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <div className="text-xs font-medium text-blue-300 mb-1.5">
                          <span>{getHorizonLabel(activeGoal.horizon)} Goal</span>
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-slate-400 font-normal">
                            Target {formatDisplayDate(activeGoal.targetDate)}
                          </span>
                        </div>
                        <h2 className="text-lg font-semibold tracking-tight text-white text-balance">
                          {activeGoal.title}
                        </h2>
                        <p className="text-sm text-slate-400 mt-1.5 leading-relaxed">
                          {activeGoal.description}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setPendingDeleteGoal(activeGoal)}
                        aria-label="Delete goal"
                        title="Delete goal"
                        className="p-2 rounded-full border border-white/[0.08] text-slate-400 hover:text-red-400 hover:border-red-500/30 hover:bg-red-500/10 transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="mt-5 flex items-center justify-between flex-wrap gap-3">
                      <div
                        role="tablist"
                        className="inline-flex items-center p-1 rounded-full border border-white/[0.08] bg-[#0C0E15]"
                      >
                        {(
                          [
                            { id: 'milestones', label: 'Milestones' },
                            { id: 'roadmap', label: 'Blueprint Roadmap' },
                            { id: 'obstacles', label: 'Guardrails & Habits' },
                          ] as const
                        ).map((t) => (
                          <button
                            key={t.id}
                            role="tab"
                            type="button"
                            aria-selected={detailTab === t.id}
                            onClick={() => setDetailTab(t.id)}
                            className={`px-3.5 py-1.5 text-xs font-medium rounded-full border border-transparent transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                              detailTab === t.id
                                ? 'blue-pill-active text-white'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>

                      <span className="font-mono text-xs font-medium text-blue-300 tabular-nums">
                        {activeGoal.milestones.filter((m) => m.completed).length} of{' '}
                        {activeGoal.milestones.length} complete
                      </span>
                    </div>
                  </div>

                  {detailTab === 'milestones' && (
                    <div className="p-6">
                      {activeGoal.milestones.length > 0 && (
                        <div className="flex items-center justify-between gap-2 pb-4 mb-2 border-b border-white/[0.06]">
                          <p className="text-xs text-slate-400">
                            Click any milestone&apos;s arrow to expand its short guide.
                          </p>
                          <button
                            type="button"
                            onClick={handleToggleAllDescriptions}
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-white/[0.1] bg-[#10131C] text-[11px] font-medium text-blue-300 hover:border-blue-400/50 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {allActiveDescriptionsExpanded ? (
                              <>
                                <ChevronsDownUp className="w-3 h-3" />
                                <span>Collapse descriptions</span>
                              </>
                            ) : (
                              <>
                                <ChevronsUpDown className="w-3 h-3" />
                                <span>Expand descriptions</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}

                      <div className="divide-y divide-white/[0.06]">
                        {activeGoal.milestones.map((ms) => {
                          const descExpanded = Boolean(expandedMilestoneIds[ms.id]);
                          const descriptionText = getMilestoneDescription(ms);

                          return (
                            <div key={ms.id} className="py-3.5 first:pt-1">
                              <div className="flex items-start justify-between gap-3 group">
                                <button
                                  type="button"
                                  onClick={() => onToggleMilestone(activeGoal.id, ms.id)}
                                  aria-label={`Mark "${ms.title}" as ${ms.completed ? 'incomplete' : 'complete'}`}
                                  className="mt-0.5 shrink-0 cursor-pointer"
                                >
                                  <motion.span
                                    whileTap={{ scale: 0.84 }}
                                    className={`w-5 h-5 rounded-full border flex items-center justify-center transition-colors ${
                                      ms.completed
                                        ? 'bg-blue-500 border-blue-500 text-white shadow-[0_0_12px_rgba(59,130,246,0.45)]'
                                        : 'border-blue-400/60 bg-transparent hover:border-blue-400'
                                    }`}
                                  >
                                    {ms.completed && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                                  </motion.span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => toggleMilestoneExpand(ms.id)}
                                  aria-expanded={descExpanded}
                                  className="flex-1 min-w-0 text-left cursor-pointer"
                                >
                                  <p
                                    className={`text-sm leading-snug transition-colors ${
                                      ms.completed
                                        ? 'line-through text-slate-500'
                                        : 'text-slate-100 group-hover:text-blue-200'
                                    }`}
                                  >
                                    {ms.title}
                                  </p>
                                  <p className="text-[11px] text-slate-400 mt-0.5">
                                    <span className="text-blue-300">{ms.phase}</span> · {ms.dueLabel}
                                    {ms.completedAt
                                      ? ` · Done ${formatDisplayDate(ms.completedAt)}`
                                      : ''}
                                  </p>
                                </button>

                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => toggleMilestoneExpand(ms.id)}
                                    aria-expanded={descExpanded}
                                    aria-label={
                                      descExpanded ? 'Collapse milestone description' : 'Expand milestone description'
                                    }
                                    title={descExpanded ? 'Hide description' : 'Show description'}
                                    className="w-7 h-7 rounded-full border border-white/[0.08] bg-[#10131C] flex items-center justify-center text-slate-400 hover:border-blue-400/50 hover:text-blue-300 transition-colors cursor-pointer"
                                  >
                                    <motion.span
                                      animate={{ rotate: descExpanded ? 180 : 0 }}
                                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                                      className="inline-flex"
                                    >
                                      <ChevronDown className="w-3.5 h-3.5" />
                                    </motion.span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => onDeleteMilestone(activeGoal.id, ms.id)}
                                    aria-label="Delete milestone"
                                    className="p-1.5 rounded-full text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              <AnimatePresence initial={false}>
                                {descExpanded && (
                                  <motion.div
                                    initial={{ height: 0, opacity: 0 }}
                                    animate={{ height: 'auto', opacity: 1 }}
                                    exit={{ height: 0, opacity: 0 }}
                                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                                    className="overflow-hidden"
                                  >
                                    <div className="mt-2.5 ml-8 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-2.5">
                                      <p className="text-xs leading-relaxed text-slate-300">
                                        {descriptionText}
                                      </p>
                                    </div>
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </div>
                          );
                        })}
                      </div>

                      <form
                        onSubmit={handleAddMilestoneSubmit}
                        className="mt-4 pt-4 border-t border-white/[0.06] space-y-2"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={newMilestoneText}
                            onChange={(e) => setNewMilestoneText(e.target.value)}
                            placeholder="Add a milestone to this goal…"
                            className="flex-1 rounded-full border border-white/[0.08] bg-[#10131C] px-4 py-2 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-400"
                          />
                          <motion.button
                            type="submit"
                            whileTap={{ scale: 0.96 }}
                            disabled={!newMilestoneText.trim()}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full blue-cta-pill text-white hover:brightness-110 disabled:opacity-45 transition-all cursor-pointer shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Add
                          </motion.button>
                        </div>
                        <input
                          type="text"
                          maxLength={220}
                          value={newMilestoneDesc}
                          onChange={(e) => setNewMilestoneDesc(e.target.value)}
                          placeholder="Short description (optional) — how to complete this milestone…"
                          className="w-full rounded-full border border-white/[0.06] bg-[#0B0D14] px-4 py-1.5 text-[11px] text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-blue-400/60"
                        />
                      </form>
                    </div>
                  )}

                  {detailTab === 'roadmap' && (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                      className="p-6 space-y-6"
                    >
                      <p className="text-sm text-slate-300 leading-relaxed">
                        {activeGoal.blueprint.strategySummary}
                      </p>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                        {activeGoal.blueprint.phases.map((phase, idx) => (
                          <div key={phase.id} className="space-y-2">
                            <div className="text-xs font-medium text-blue-300">
                              0{idx + 1}. {phase.timeframe}
                            </div>
                            <h4 className="text-sm font-semibold text-white">{phase.title}</h4>
                            <p className="text-xs text-slate-400 leading-relaxed">{phase.focus}</p>
                            <ul className="space-y-1.5 pt-1">
                              {phase.actions.map((action, aIdx) => (
                                <li
                                  key={aIdx}
                                  className="text-xs text-slate-400 flex items-start gap-1.5"
                                >
                                  <span className="text-blue-400">–</span>
                                  <span>{action}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}

                  {detailTab === 'obstacles' && (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                      className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6"
                    >
                      <div>
                        <h4 className="text-xs font-semibold text-blue-300 mb-3">
                          If-Then Contingency Plan
                        </h4>
                        <div className="space-y-4">
                          {activeGoal.blueprint.obstacles.map((obs, idx) => (
                            <div key={idx} className="text-xs space-y-1">
                              <p className="font-medium text-slate-200">If: {obs.trigger}</p>
                              <p className="text-slate-400 leading-relaxed">
                                Then: {obs.mitigation}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div>
                        <h4 className="text-xs font-semibold text-blue-300 mb-3">
                          Blueprint Habit Anchors
                        </h4>
                        <div className="space-y-2.5">
                          {activeGoal.blueprint.recommendedHabits.map((rec, idx) => {
                            const alreadyAdded = habits.some(
                              (h) =>
                                h.title.toLowerCase() === rec.title.toLowerCase() &&
                                h.linkedGoalId === activeGoal.id
                            );
                            return (
                              <div
                                key={idx}
                                className="flex items-center justify-between gap-3 p-3 rounded-xl border border-white/[0.08] bg-[#10131C]"
                              >
                                <div className="min-w-0">
                                  <p className="text-xs font-medium text-slate-100 truncate">
                                    {rec.title}
                                  </p>
                                  <p className="text-[11px] font-mono text-blue-300 tabular-nums">
                                    {rec.frequency} · {rec.reminderTime}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  disabled={alreadyAdded}
                                  onClick={() => handleAdoptHabit(activeGoal, rec)}
                                  className={`px-3 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 ${
                                    alreadyAdded
                                      ? 'text-blue-300 bg-blue-500/15 cursor-default'
                                      : 'blue-cta-pill text-white hover:brightness-110 cursor-pointer'
                                  }`}
                                >
                                  {alreadyAdded ? 'Active' : 'Add Reminder'}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      )}

      {/* Confirmation Modal for Deleting a Goal */}
      <AnimatePresence>
        {pendingDeleteGoal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-goal-dialog-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setPendingDeleteGoal(null);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 6 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="w-full max-w-md rounded-2xl border border-white/[0.12] bg-[#0E1017] p-6 shadow-2xl blue-glow-card"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-full bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-400 shrink-0">
                    <Trash2 className="w-4 h-4" />
                  </span>
                  <div>
                    <h3
                      id="delete-goal-dialog-title"
                      className="text-base font-semibold text-white"
                    >
                      Delete Goal?
                    </h3>
                    <p className="text-xs text-slate-400">This action cannot be undone.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingDeleteGoal(null)}
                  aria-label="Cancel delete"
                  className="p-1.5 rounded-full text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="mt-4 text-sm text-slate-300 leading-relaxed">
                Are you sure you want to delete{' '}
                <span className="font-semibold text-white">
                  &ldquo;{pendingDeleteGoal.title}&rdquo;
                </span>
                ? All of its milestones and blueprint phases will be removed.
              </p>

              <div className="mt-6 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setPendingDeleteGoal(null)}
                  className="px-4 py-2 text-xs font-medium rounded-full border border-white/[0.12] text-slate-300 hover:bg-white/[0.06] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmDelete}
                  className="px-4 py-2 text-xs font-semibold rounded-full bg-red-600 text-white hover:bg-red-500 shadow-[0_0_20px_-4px_rgba(220,38,38,0.55)] transition-colors cursor-pointer"
                >
                  Delete Goal
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
