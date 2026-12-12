import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  History,
  Layers,
  MoreHorizontal,
  Plus,
  Target,
  TrendingUp,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { ActivityEntry, Goal, GoalHorizon, Habit } from '../types/goals';
import {
  formatDateISO,
  formatDisplayDate,
  getHorizonLabel,
  getMilestoneDescription,
} from '../utils/blueprintEngine';
import {
  formatTimeSince,
  groupActivityByWeek,
} from '../utils/remembranceStore';

interface DashboardBentoProps {
  goals: Goal[];
  habits: Habit[];
  activityLog: ActivityEntry[];
  previousVisitIso: string | null;
  onToggleMilestone: (goalId: string, milestoneId: string) => void;
  onToggleHabitToday: (habitId: string) => void;
  onOpenGoal: (goalId: string) => void;
  onGoToGoals: () => void;
  onOpenNewGoal: () => void;
}

type WatchTab = 'milestones' | 'habits' | 'done';
type ChartRange = '7D' | '2W' | '1M' | '1Y';

export function DashboardBento({
  goals,
  habits,
  activityLog,
  previousVisitIso,
  onToggleMilestone,
  onToggleHabitToday,
  onOpenGoal,
  onGoToGoals,
  onOpenNewGoal,
}: DashboardBentoProps) {
  const [holdingHorizon, setHoldingHorizon] = useState<GoalHorizon | 'all'>('all');
  const [horizonMenuOpen, setHorizonMenuOpen] = useState(false);
  const [watchTab, setWatchTab] = useState<WatchTab>('milestones');
  const [expandedWatchIds, setExpandedWatchIds] = useState<Record<string, boolean>>({});
  const [chartRange, setChartRange] = useState<ChartRange>('2W');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const todayIso = useMemo(() => formatDateISO(new Date()), []);
  const timeSinceLabel = useMemo(() => formatTimeSince(previousVisitIso), [previousVisitIso]);
  const weeklyBuckets = useMemo(
    () => groupActivityByWeek(activityLog, goals, habits),
    [activityLog, goals, habits]
  );

  const progressSummary = useMemo(() => {
    const subset =
      holdingHorizon === 'all'
        ? goals
        : goals.filter((g) => g.horizon === holdingHorizon);
    const total = subset.reduce((acc, g) => acc + g.milestones.length, 0);
    const done = subset.reduce(
      (acc, g) => acc + g.milestones.filter((m) => m.completed).length,
      0
    );
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { pct, done, total, goalCount: subset.length };
  }, [goals, holdingHorizon]);

  const watchItems = useMemo(() => {
    if (watchTab === 'habits') {
      return habits.slice(0, 4).map((h) => ({
        id: h.id,
        title: h.title,
        subtitle: h.frequency.toUpperCase(),
        description: null as string | null,
        done: h.completedDates.includes(todayIso),
        metric: h.reminderTime,
        badge: h.completedDates.includes(todayIso) ? '+Done' : 'Pending',
        onToggle: () => onToggleHabitToday(h.id),
      }));
    }

    const items: {
      id: string;
      title: string;
      subtitle: string;
      description: string | null;
      done: boolean;
      metric: string;
      badge: string;
      onToggle: () => void;
    }[] = [];

    goals.forEach((g) => {
      const gTotal = g.milestones.length;
      const gDone = g.milestones.filter((ms) => ms.completed).length;
      const gPct = gTotal > 0 ? Math.round((gDone / gTotal) * 100) : 0;

      g.milestones.forEach((m) => {
        if (watchTab === 'done' && !m.completed) return;
        if (watchTab === 'milestones' && m.completed) return;
        items.push({
          id: m.id,
          title: m.title,
          subtitle: `${getHorizonLabel(g.horizon).toUpperCase()} · ${m.dueLabel.toUpperCase()}`,
          description: getMilestoneDescription(m),
          done: m.completed,
          metric: `${gDone}/${gTotal}`,
          badge: m.completed ? '+Done' : `+${gPct}%`,
          onToggle: () => onToggleMilestone(g.id, m.id),
        });
      });
    });

    return items.slice(0, 4);
  }, [goals, habits, watchTab, todayIso, onToggleHabitToday, onToggleMilestone]);

  const topGoals = useMemo(() => goals.slice(0, 4), [goals]);

  const chartPoints = useMemo(() => {
    const countActionsOnDate = (iso: string) => {
      const habitCount = habits.filter((h) => h.completedDates.includes(iso)).length;
      const milestoneCount = goals.reduce(
        (acc, g) =>
          acc + g.milestones.filter((m) => m.completed && m.completedAt === iso).length,
        0
      );
      return habitCount + milestoneCount;
    };

    const denominator = Math.max(habits.length + 1, 1);

    if (chartRange === '7D' || chartRange === '2W') {
      const span = chartRange === '7D' ? 6 : 13;
      const pts: { label: string; fullDate: string; value: number; count: number }[] = [];
      for (let i = span; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const iso = formatDateISO(d);
        const count = countActionsOnDate(iso);
        const pct =
          goals.length === 0 && habits.length === 0
            ? 0
            : Math.min(100, Math.round((count / denominator) * 100));
        pts.push({
          label:
            chartRange === '7D'
              ? d.toLocaleDateString('en-US', { weekday: 'short' })
              : i % 2 === 0
              ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
              : '',
          fullDate: d.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          }),
          value: pct,
          count,
        });
      }
      return pts;
    }

    if (chartRange === '1M') {
      const pts: { label: string; fullDate: string; value: number; count: number }[] = [];
      for (let i = 9; i >= 0; i--) {
        const end = new Date();
        end.setDate(end.getDate() - i * 3);
        let bucketCount = 0;
        for (let j = 0; j < 3; j++) {
          const day = new Date(end);
          day.setDate(end.getDate() - j);
          bucketCount += countActionsOnDate(formatDateISO(day));
        }
        const pct =
          goals.length === 0 && habits.length === 0
            ? 0
            : Math.min(100, Math.round((bucketCount / (denominator * 2)) * 100));
        pts.push({
          label: end.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          fullDate: `3 days ending ${end.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
          })}`,
          value: pct,
          count: bucketCount,
        });
      }
      return pts;
    }

    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const currentYear = new Date().getFullYear();
    return months.map((m, idx) => {
      const monthPrefix = `${currentYear}-${String(idx + 1).padStart(2, '0')}`;
      const habitHits = habits.reduce(
        (acc, h) => acc + h.completedDates.filter((d) => d.startsWith(monthPrefix)).length,
        0
      );
      const msHits = goals.reduce(
        (acc, g) =>
          acc +
          g.milestones.filter((ms) => ms.completed && ms.completedAt?.startsWith(monthPrefix))
            .length,
        0
      );
      const totalHits = habitHits + msHits;
      const pct = totalHits > 0 ? Math.min(100, Math.round((totalHits / 15) * 100)) : 0;
      return {
        label: m,
        fullDate: `${m} ${currentYear}`,
        value: pct,
        count: totalHits,
      };
    });
  }, [goals, habits, chartRange]);

  const activePointIdx = hoveredIdx !== null ? hoveredIdx : Math.floor(chartPoints.length / 2);
  const activePoint = chartPoints[activePointIdx] || chartPoints[0];

  const width = 920;
  const height = 210;
  const padX = 24;
  const padTop = 20;
  const padBottom = 18;
  const innerW = width - padX * 2;
  const innerH = height - padTop - padBottom;

  const coords = chartPoints.map((pt, i) => {
    const x =
      chartPoints.length > 1
        ? padX + (i / (chartPoints.length - 1)) * innerW
        : padX + innerW / 2;
    const y = padTop + ((100 - pt.value) / 100) * innerH;
    return { x, y, ...pt };
  });

  const linePath = coords.reduce((acc, pt, i, arr) => {
    if (i === 0) return `M ${pt.x} ${pt.y}`;
    const prev = arr[i - 1];
    const cx = (prev.x + pt.x) / 2;
    return `${acc} C ${cx} ${prev.y}, ${cx} ${pt.y}, ${pt.x} ${pt.y}`;
  }, '');

  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x} ${height - padBottom} L ${coords[0].x} ${height - padBottom} Z`
      : '';

  const hoveredCoord = coords[activePointIdx] || coords[0];
  const lastWeekBucket = weeklyBuckets.find((b) => b.label !== 'This Week');

  const toggleWatchExpand = (id: string) => {
    setExpandedWatchIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-5">
      {(timeSinceLabel || lastWeekBucket) && (goals.length > 0 || habits.length > 0) && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-2xl border border-blue-400/20 bg-[#111728] px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-8 h-8 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center shrink-0">
              <History className="w-4 h-4" />
            </span>
            <p className="text-xs text-slate-200 leading-relaxed">
              <span className="font-semibold text-blue-400">Progress remembered</span>
              {timeSinceLabel ? ` · Last visited ${timeSinceLabel}` : ''}
              {lastWeekBucket
                ? ` · ${lastWeekBucket.label}: ${lastWeekBucket.milestonesCompleted} milestones & ${lastWeekBucket.habitsLogged} habits logged`
                : ` · ${weeklyBuckets[0]?.milestonesCompleted || 0} milestones & ${weeklyBuckets[0]?.habitsLogged || 0} habits logged this week`}
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToGoals}
            className="text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto transition-colors"
          >
            Continue tracking →
          </button>
        </motion.div>
      )}

      {/* Row 1: 3-Column Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left Column */}
        <div className="lg:col-span-4 flex flex-col gap-5">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.03, ease: [0.16, 1, 0.3, 1] }}
            className="relative rounded-[22px] border p-5 sm:p-6 obsidian-card blue-glow-card flex flex-col justify-between min-h-[164px]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[15px] font-normal text-[#E6EAF2]">
                Overall Progress
              </span>

              <div className="relative flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setHorizonMenuOpen((v) => !v)}
                  className="rounded-full border px-4 py-1 text-xs font-medium blue-outline-pill transition-colors cursor-pointer"
                >
                  {holdingHorizon === 'all' ? 'All' : getHorizonLabel(holdingHorizon)}
                </button>
                <button
                  type="button"
                  onClick={() => setHorizonMenuOpen((v) => !v)}
                  aria-label="Choose horizon filter"
                  className="w-7 h-7 rounded-full border flex items-center justify-center blue-outline-pill transition-colors cursor-pointer"
                >
                  <motion.span
                    animate={{ rotate: horizonMenuOpen ? 180 : 0 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    className="inline-flex"
                  >
                    <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.7} />
                  </motion.span>
                </button>

                <AnimatePresence>
                  {horizonMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -4, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.96 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute right-0 top-9 z-30 w-32 rounded-xl border border-white/[0.12] bg-[#131621] p-1 shadow-xl"
                    >
                      {(['all', 'weekly', 'monthly', 'yearly'] as const).map((hor) => (
                        <button
                          key={hor}
                          type="button"
                          onClick={() => {
                            setHoldingHorizon(hor);
                            setHorizonMenuOpen(false);
                          }}
                          className={`w-full text-left px-3 py-1.5 text-xs rounded-lg transition-colors cursor-pointer ${
                            holdingHorizon === hor
                              ? 'bg-blue-500/25 text-blue-200'
                              : 'text-slate-300 hover:bg-white/[0.06]'
                          }`}
                        >
                          {hor === 'all' ? 'All Goals' : getHorizonLabel(hor)}
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            <div className="mt-5 flex items-baseline justify-between gap-3">
              <motion.div
                key={progressSummary.pct}
                initial={{ opacity: 0.6, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22 }}
                className="font-display text-3xl sm:text-[38px] font-semibold tracking-[-0.02em] text-white tabular-nums leading-none"
              >
                {progressSummary.pct}%
              </motion.div>
              <span className="text-xs font-medium text-blue-200/80 tabular-nums">
                {progressSummary.done}/{progressSummary.total} milestones
              </span>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="flex-1 rounded-[22px] border p-6 obsidian-card blue-glow-cta-card flex flex-col items-center justify-center text-center min-h-[196px]"
          >
            <h3 className="font-display text-[17px] font-medium tracking-[-0.01em] text-white">
              Structured Goal Blueprints
            </h3>
            <p className="text-xs text-[#A5AEBE] mt-2 max-w-[265px] leading-relaxed">
              Turn any weekly, monthly, or yearly target into clear phases, milestones, and habits.
            </p>
            <div className="mt-5 flex flex-col items-center gap-2">
              <motion.button
                type="button"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={onOpenNewGoal}
                className="inline-flex items-center gap-1.5 rounded-full blue-cta-pill px-6 py-2.5 text-[13px] font-medium text-white hover:brightness-110 transition-all cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" strokeWidth={1.7} />
                Create Blueprint
              </motion.button>
              <button
                type="button"
                onClick={onGoToGoals}
                className="text-[11px] font-medium text-blue-200/75 hover:text-white transition-colors cursor-pointer"
              >
                View all goals →
              </button>
            </div>
          </motion.div>
        </div>

        {/* Middle Column: Focus Queue */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-4 rounded-[22px] border p-5 sm:p-6 obsidian-card flex flex-col"
        >
          <div className="flex items-center justify-between gap-2 mb-3.5">
            <h3 className="font-display text-[17px] font-medium tracking-[-0.01em] text-white">
              Focus Queue
            </h3>
          </div>

          <div className="inline-flex items-center gap-1.5 self-start mb-4">
            {(
              [
                { id: 'milestones', label: 'Milestones' },
                { id: 'habits', label: 'Habits' },
                { id: 'done', label: 'Completed' },
              ] as const
            ).map((tab) => (
              <motion.button
                key={tab.id}
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => setWatchTab(tab.id)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-full border transition-all cursor-pointer ${
                  watchTab === tab.id
                    ? 'blue-pill-active text-white'
                    : 'blue-outline-pill'
                }`}
              >
                {tab.label}
              </motion.button>
            ))}
          </div>

          <div className="flex-1 divide-y divide-white/[0.05]">
            {watchItems.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <p className="text-xs text-slate-400">
                  {goals.length === 0 && habits.length === 0
                    ? 'Start fresh — add your own goal or create a custom blueprint.'
                    : 'No items in this view yet.'}
                </p>
              </div>
            ) : (
              watchItems.map((item) => {
                const isExpanded = Boolean(expandedWatchIds[item.id]);
                return (
                  <div key={item.id} className="py-3 first:pt-1 last:pb-1">
                    <div className="flex items-center justify-between gap-2.5">
                      <button
                        type="button"
                        onClick={item.onToggle}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left group cursor-pointer"
                      >
                        <motion.span
                          whileTap={{ scale: 0.88 }}
                          className={`w-9 h-9 rounded-full flex items-center justify-center border shrink-0 transition-colors ${
                            item.done
                              ? 'bg-blue-500/20 border-blue-400/45 text-blue-200'
                              : 'bg-[#171A23] border-white/[0.06] text-slate-300 group-hover:border-blue-400 group-hover:text-blue-300'
                          }`}
                        >
                          {item.done ? (
                            <Check className="w-4 h-4" strokeWidth={2.2} />
                          ) : watchTab === 'habits' ? (
                            <Clock className="w-4 h-4" strokeWidth={1.6} />
                          ) : (
                            <Target className="w-4 h-4" strokeWidth={1.6} />
                          )}
                        </motion.span>

                        <div className="min-w-0">
                          <p
                            className={`text-[13px] font-medium truncate transition-colors ${
                              item.done ? 'line-through text-slate-500' : 'text-slate-100'
                            }`}
                          >
                            {item.title}
                          </p>
                          <p className="text-[10px] tracking-[0.02em] text-slate-400 truncate mt-0.5">
                            {item.subtitle}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right">
                          <p className="text-[12px] font-semibold text-slate-100 tabular-nums">
                            {item.metric}
                          </p>
                          <p className="text-[10px] font-medium text-emerald-400 tabular-nums">
                            {item.badge}
                          </p>
                        </div>

                        {item.description && (
                          <button
                            type="button"
                            onClick={() => toggleWatchExpand(item.id)}
                            aria-expanded={isExpanded}
                            aria-label={isExpanded ? 'Collapse description' : 'Expand description'}
                            className="w-6 h-6 rounded-full border border-white/[0.08] bg-[#141722] flex items-center justify-center text-slate-400 hover:text-blue-300 hover:border-blue-400/40 transition-colors cursor-pointer"
                          >
                            <motion.span
                              animate={{ rotate: isExpanded ? 180 : 0 }}
                              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                              className="inline-flex"
                            >
                              <ChevronDown className="w-3 h-3" />
                            </motion.span>
                          </button>
                        )}
                      </div>
                    </div>

                    <AnimatePresence initial={false}>
                      {item.description && isExpanded && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                          className="overflow-hidden"
                        >
                          <p className="mt-2 ml-12 text-[11px] leading-relaxed text-slate-300/90 bg-white/[0.03] border border-white/[0.06] rounded-xl px-3 py-2">
                            {item.description}
                          </p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })
            )}
          </div>
        </motion.div>

        {/* Right Column: My Goals */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-4 rounded-[22px] border p-5 sm:p-6 obsidian-card flex flex-col"
        >
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="font-display text-[17px] font-medium tracking-[-0.01em] text-white">
              My Goals
            </h3>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onGoToGoals}
                className="rounded-full border px-3.5 py-1.5 text-xs font-medium blue-outline-pill transition-colors cursor-pointer"
              >
                See all
              </button>
              <button
                type="button"
                onClick={onGoToGoals}
                aria-label="Open all goals"
                className="w-8 h-8 rounded-full border flex items-center justify-center blue-outline-pill transition-colors cursor-pointer"
              >
                <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.7} />
              </button>
            </div>
          </div>

          {topGoals.length === 0 ? (
            <div className="flex-1 rounded-2xl border border-dashed border-white/[0.1] p-6 flex flex-col items-center justify-center text-center">
              <p className="text-xs font-medium text-slate-200">No goals added yet</p>
              <p className="text-[11px] text-slate-400 mt-1 mb-4">
                Only goals you create appear here.
              </p>
              <motion.button
                type="button"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={onOpenNewGoal}
                className="inline-flex items-center gap-1.5 rounded-full blue-cta-pill px-4 py-2 text-xs font-semibold text-white hover:brightness-110 transition-all cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.8} />
                Add First Goal
              </motion.button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 flex-1">
              {topGoals.map((goal) => {
                const total = goal.milestones.length;
                const done = goal.milestones.filter((m) => m.completed).length;
                const pct = total > 0 ? Math.round((done / total) * 100) : 0;

                return (
                  <motion.button
                    key={goal.id}
                    type="button"
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => onOpenGoal(goal.id)}
                    className="text-left rounded-2xl border p-4 blue-glow-tile hover:border-blue-300/45 transition-all flex flex-col justify-between cursor-pointer"
                  >
                    <div>
                      <div className="font-display text-lg font-semibold text-white tabular-nums leading-tight">
                        {pct}%
                      </div>
                      <div className="text-[11px] font-medium text-emerald-400 tabular-nums mt-0.5">
                        +{done}/{total} done
                      </div>
                    </div>

                    <div className="mt-4 pt-2 space-y-1.5">
                      <p className="text-xs font-medium text-slate-100 line-clamp-1 leading-snug">
                        {goal.title}
                      </p>
                      <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Target className="w-3 h-3 text-blue-300" strokeWidth={1.7} />
                          <span>{getHorizonLabel(goal.horizon)}</span>
                        </span>
                        <span className="tabular-nums">
                          {formatDisplayDate(goal.targetDate).replace(/, \d{4}$/, '')}
                        </span>
                      </div>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          )}
        </motion.div>
      </div>

      {/* Row 2: Full-width Smooth Area Performance Chart */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="rounded-[22px] border p-5 sm:p-6 obsidian-card"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <h3 className="font-display text-[17px] font-medium tracking-[-0.01em] text-white">
              Execution Performance
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Real-time goal &amp; habit completion across days and weeks
            </p>
          </div>

          <div className="inline-flex items-center gap-1.5 self-start">
            {(['7D', '2W', '1M', '1Y'] as const).map((range) => (
              <motion.button
                key={range}
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => {
                  setChartRange(range);
                  setHoveredIdx(null);
                }}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-full border transition-all cursor-pointer ${
                  chartRange === range
                    ? 'blue-pill-active text-white'
                    : 'blue-outline-pill'
                }`}
              >
                {range}
              </motion.button>
            ))}
          </div>
        </div>

        <div className="relative w-full overflow-hidden">
          {hoveredCoord && activePoint && (
            <div
              style={{
                left: `${Math.min(Math.max((hoveredCoord.x / width) * 100, 14), 86)}%`,
              }}
              className="absolute top-0 -translate-x-1/2 z-20 pointer-events-none transition-all duration-150 ease-out"
            >
              <div className="rounded-xl border border-white/[0.12] bg-[#191D29]/95 px-3.5 py-2.5 shadow-2xl backdrop-blur-md min-w-[148px]">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] text-slate-300/80 whitespace-nowrap">
                    {activePoint.fullDate}
                  </span>
                  <MoreHorizontal className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.8} />
                </div>
                <div className="flex items-center justify-between gap-3 mt-1.5">
                  <span className="font-display text-sm font-semibold text-white tabular-nums">
                    {activePoint.value}%
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/25 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400 tabular-nums">
                    <TrendingUp className="w-2.5 h-2.5" strokeWidth={2} />+{activePoint.count}
                  </span>
                </div>
              </div>
              <div className="mx-auto w-0 h-0 border-x-[6px] border-x-transparent border-t-[6px] border-t-[#191D29]" />
            </div>
          )}

          <div className="flex items-stretch gap-3 pt-16">
            <div className="flex flex-col justify-between py-2 text-[11px] text-slate-400/75 tabular-nums select-none">
              <span>100%</span>
              <span>75%</span>
              <span>50%</span>
              <span>25%</span>
              <span>0%</span>
            </div>

            <div className="flex-1">
              <svg
                viewBox={`0 0 ${width} ${height}`}
                className="w-full h-48 sm:h-52 overflow-visible"
                onMouseLeave={() => setHoveredIdx(null)}
              >
                <defs>
                  <linearGradient id="offgridBlueArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#93C5FD" stopOpacity="0.34" />
                    <stop offset="65%" stopColor="#3B82F6" stopOpacity="0.1" />
                    <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.01" />
                  </linearGradient>
                  <filter id="offgridOrbGlow" x="-60%" y="-60%" width="220%" height="220%">
                    <feGaussianBlur stdDeviation="4" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                  const y = padTop + t * innerH;
                  return (
                    <line
                      key={t}
                      x1={padX}
                      x2={width - padX}
                      y1={y}
                      y2={y}
                      stroke="currentColor"
                      className="text-white/[0.05]"
                      strokeDasharray="3 4"
                    />
                  );
                })}

                {areaPath && <path d={areaPath} fill="url(#offgridBlueArea)" />}
                {linePath && (
                  <motion.path
                    key={chartRange}
                    initial={{ pathLength: 0.2, opacity: 0.4 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                    d={linePath}
                    fill="none"
                    stroke="#BFDBFE"
                    strokeOpacity="0.88"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                )}

                {hoveredCoord && (
                  <g>
                    <line
                      x1={hoveredCoord.x}
                      x2={hoveredCoord.x}
                      y1={hoveredCoord.y}
                      y2={height - padBottom}
                      stroke="#BFDBFE"
                      strokeOpacity="0.55"
                      strokeDasharray="4 4"
                    />
                    <circle
                      cx={hoveredCoord.x}
                      cy={hoveredCoord.y}
                      r="11"
                      fill="#60A5FA"
                      fillOpacity="0.28"
                      filter="url(#offgridOrbGlow)"
                    />
                    <circle
                      cx={hoveredCoord.x}
                      cy={hoveredCoord.y}
                      r="5"
                      fill="#DBEAFE"
                      stroke="#FFFFFF"
                      strokeWidth="1.5"
                    />
                  </g>
                )}

                {coords.map((pt, i) => {
                  const colW = innerW / Math.max(coords.length, 1);
                  return (
                    <rect
                      key={i}
                      x={pt.x - colW / 2}
                      y={0}
                      width={colW}
                      height={height}
                      fill="transparent"
                      className="cursor-crosshair"
                      onMouseEnter={() => setHoveredIdx(i)}
                    />
                  );
                })}
              </svg>

              <div className="flex items-center justify-between px-2 pt-1 text-[11px] text-slate-400/75">
                {chartPoints.map((pt, idx) => (
                  <span
                    key={`${pt.label}-${idx}`}
                    className={idx === activePointIdx ? 'text-blue-200 font-semibold' : ''}
                  >
                    {pt.label}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Row 3: Multi-Week Remembrance History */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, delay: 0.24, ease: [0.16, 1, 0.3, 1] }}
        className="rounded-[22px] border p-5 sm:p-6 obsidian-card"
      >
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <Calendar className="w-4 h-4 text-blue-300" strokeWidth={1.7} />
            <div>
              <h3 className="font-display text-[17px] font-medium tracking-[-0.01em] text-white">
                Weekly Remembrance Log
              </h3>
              <p className="text-xs text-slate-400">
                Your saved weekly milestones and habit activity—kept across sessions and weeks
              </p>
            </div>
          </div>
        </div>

        {weeklyBuckets.length === 0 ? (
          <p className="text-xs text-slate-400 py-4">
            Your progress log will automatically record every goal, milestone, and habit you complete week by week.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {weeklyBuckets.slice(0, 6).map((bucket) => (
              <div
                key={bucket.key}
                className="rounded-2xl border p-4 blue-glow-tile space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-blue-300">
                    {bucket.label}
                  </span>
                  <span className="text-[11px] font-medium text-slate-400 tabular-nums">
                    {bucket.milestonesCompleted}m · {bucket.habitsLogged}h
                  </span>
                </div>
                <div className="space-y-1.5">
                  {bucket.entries.slice(0, 3).map((entry) => (
                    <div
                      key={entry.id}
                      className="text-xs text-slate-300 flex items-center justify-between gap-2"
                    >
                      <span className="truncate">{entry.title}</span>
                      <span className="text-[10px] text-slate-500 shrink-0 tabular-nums">
                        {formatDisplayDate(entry.dateIso).replace(/, \d{4}$/, '')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </motion.div>
    </div>
  );
}
