import { useEffect, useState } from 'react';
import { Check, ChevronDown, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ExperienceLevel,
  Goal,
  GoalBlueprint,
  GoalHorizon,
  Habit,
  Milestone,
} from '../types/goals';
import {
  createId,
  formatDateISO,
  generateGoalBlueprint,
  getDefaultTargetDate,
  getHorizonLabel,
  getMilestoneDescription,
} from '../utils/blueprintEngine';

interface BlueprintBuilderProps {
  onSaveGoal: (goal: Goal, habitsToCreate: Habit[]) => void;
  onCancel?: () => void;
  initialHorizon?: GoalHorizon;
}

export function BlueprintBuilder({
  onSaveGoal,
  onCancel,
  initialHorizon = 'monthly',
}: BlueprintBuilderProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [horizon, setHorizon] = useState<GoalHorizon>(initialHorizon);
  const [targetDate, setTargetDate] = useState(() => getDefaultTargetDate(initialHorizon));
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>('building');
  const [weeklyHours, setWeeklyHours] = useState<number>(5);

  const [draftBlueprint, setDraftBlueprint] = useState<GoalBlueprint>(() =>
    generateGoalBlueprint({
      title: 'Your Goal',
      horizon: initialHorizon,
      experienceLevel: 'building',
      weeklyCommitmentHours: 5,
    }).blueprint
  );
  const [draftMilestones, setDraftMilestones] = useState<Milestone[]>(() =>
    generateGoalBlueprint({
      title: 'Your Goal',
      horizon: initialHorizon,
      experienceLevel: 'building',
      weeklyCommitmentHours: 5,
    }).milestones
  );
  const [selectedHabitIndices, setSelectedHabitIndices] = useState<number[]>([0, 1]);
  const [expandedDraftMsIds, setExpandedDraftMsIds] = useState<Record<string, boolean>>({});
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');
  const [newMilestoneDesc, setNewMilestoneDesc] = useState('');
  const [hasManualEdits, setHasManualEdits] = useState(false);

  useEffect(() => {
    setTargetDate(getDefaultTargetDate(horizon));
  }, [horizon]);

  useEffect(() => {
    if (hasManualEdits) return;
    const generated = generateGoalBlueprint({
      title: title.trim() || 'Your Goal',
      horizon,
      experienceLevel,
      weeklyCommitmentHours: weeklyHours,
    });
    setDraftBlueprint(generated.blueprint);
    setDraftMilestones(generated.milestones);
    setSelectedHabitIndices(generated.blueprint.recommendedHabits.map((_, idx) => idx));
  }, [title, horizon, experienceLevel, weeklyHours, hasManualEdits]);

  const handleRegenerate = () => {
    const generated = generateGoalBlueprint({
      title: title.trim() || 'Your Goal',
      horizon,
      experienceLevel,
      weeklyCommitmentHours: weeklyHours,
    });
    setDraftBlueprint(generated.blueprint);
    setDraftMilestones(generated.milestones);
    setSelectedHabitIndices(generated.blueprint.recommendedHabits.map((_, idx) => idx));
    setHasManualEdits(false);
  };

  const handleUpdateMilestoneTitle = (id: string, value: string) => {
    setHasManualEdits(true);
    setDraftMilestones((prev) =>
      prev.map((m) => (m.id === id ? { ...m, title: value } : m))
    );
  };

  const handleUpdateMilestoneDescription = (id: string, value: string) => {
    setHasManualEdits(true);
    setDraftMilestones((prev) =>
      prev.map((m) => (m.id === id ? { ...m, description: value } : m))
    );
  };

  const handleRemoveMilestone = (id: string) => {
    setHasManualEdits(true);
    setDraftMilestones((prev) => prev.filter((m) => m.id !== id));
  };

  const handleAddMilestone = () => {
    if (!newMilestoneTitle.trim()) return;
    setHasManualEdits(true);
    const id = createId('ms');
    setDraftMilestones((prev) => [
      ...prev,
      {
        id,
        title: newMilestoneTitle.trim(),
        description: newMilestoneDesc.trim() || undefined,
        phase: draftBlueprint.phases[draftBlueprint.phases.length - 1]?.title || 'Execution',
        dueLabel: getHorizonLabel(horizon),
        completed: false,
      },
    ]);
    setNewMilestoneTitle('');
    setNewMilestoneDesc('');
  };

  const toggleDraftMilestoneExpand = (id: string) => {
    setExpandedDraftMsIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleRecommendedHabit = (idx: number) => {
    setSelectedHabitIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const goalId = createId('goal');
    const todayIso = formatDateISO(new Date());

    const cleanMilestones = draftMilestones.filter((m) => m.title.trim().length > 0);
    const goal: Goal = {
      id: goalId,
      title: title.trim(),
      description:
        description.trim() || `${getHorizonLabel(horizon)} execution plan`,
      horizon,
      targetDate,
      milestones: cleanMilestones,
      blueprint: {
        ...draftBlueprint,
        strategySummary: `A ${
          horizon === 'weekly'
            ? '7-day sprint'
            : horizon === 'monthly'
            ? '30-day cycle'
            : '12-month roadmap'
        } for "${title.trim()}" calibrated at ${weeklyHours}h/week.`,
      },
      createdAt: todayIso,
    };

    const habitsToCreate: Habit[] = selectedHabitIndices
      .map((idx) => draftBlueprint.recommendedHabits[idx])
      .filter(Boolean)
      .map((rec) => ({
        id: createId('habit'),
        title: rec.title,
        frequency: rec.frequency,
        reminderTime: rec.reminderTime,
        remindersEnabled: true,
        completedDates: [],
        linkedGoalId: goalId,
        createdAt: todayIso,
      }));

    onSaveGoal(goal, habitsToCreate);

    if (!onCancel) {
      setTitle('');
      setDescription('');
      setHasManualEdits(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
    >
      {/* Left Configuration Column */}
      <div className="lg:col-span-5 rounded-2xl border border-white/[0.08] bg-[#10131C] p-6 space-y-5">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-blue-300">
            Goal Blueprint Builder
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Define your target and offgrid builds a phased roadmap, milestone guide, and habit anchors.
          </p>
        </div>

        <div>
          <label
            htmlFor="goal-title"
            className="block text-xs font-medium text-blue-300 mb-1.5"
          >
            Goal Title
          </label>
          <input
            id="goal-title"
            type="text"
            required
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Run a sub-45 minute 10K or Launch Portfolio"
            className="w-full rounded-xl border border-white/[0.1] bg-[#161925] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-400"
          />
        </div>

        <div>
          <label
            htmlFor="goal-description"
            className="block text-xs font-medium text-blue-300 mb-1.5"
          >
            Outcome Definition (optional)
          </label>
          <textarea
            id="goal-description"
            rows={2}
            maxLength={300}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What does finished look like?"
            className="w-full rounded-xl border border-white/[0.1] bg-[#161925] px-3.5 py-2 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-400 resize-none"
          />
        </div>

        <div>
          <span className="block text-xs font-medium text-blue-300 mb-1.5">Horizon</span>
          <div className="grid grid-cols-3 gap-1 p-1 rounded-full border border-white/[0.08] bg-[#161925]">
            {(['weekly', 'monthly', 'yearly'] as const).map((hor) => (
              <button
                key={hor}
                type="button"
                onClick={() => setHorizon(hor)}
                className={`py-1.5 text-xs font-medium rounded-full border border-transparent transition-all whitespace-nowrap cursor-pointer ${
                  horizon === hor
                    ? 'blue-pill-active text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {getHorizonLabel(hor)}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="goal-target-date"
              className="block text-xs font-medium text-blue-300 mb-1.5"
            >
              Target Date
            </label>
            <input
              id="goal-target-date"
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="w-full rounded-xl border border-white/[0.1] bg-[#161925] px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-blue-400"
            />
          </div>

          <div>
            <label
              htmlFor="goal-level"
              className="block text-xs font-medium text-blue-300 mb-1.5"
            >
              Starting Baseline
            </label>
            <select
              id="goal-level"
              value={experienceLevel}
              onChange={(e) => setExperienceLevel(e.target.value as ExperienceLevel)}
              className="w-full rounded-xl border border-white/[0.1] bg-[#161925] px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-400"
            >
              <option value="starting">Starting Out</option>
              <option value="building">Building Momentum</option>
              <option value="optimizing">Optimizing Peak</option>
            </select>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-blue-300">Weekly Commitment</span>
            <span className="font-mono text-xs font-semibold text-blue-300 tabular-nums">
              {weeklyHours}h / week
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {[2, 5, 8, 12].map((hrs) => (
              <button
                key={hrs}
                type="button"
                onClick={() => setWeeklyHours(hrs)}
                className={`py-1.5 text-xs font-mono font-medium rounded-full border transition-colors cursor-pointer tabular-nums ${
                  weeklyHours === hrs
                    ? 'blue-pill-active text-white'
                    : 'border-white/[0.1] text-slate-400 hover:text-white'
                }`}
              >
                {hrs}h
              </button>
            ))}
          </div>
        </div>

        <div className="pt-2 flex items-center justify-between gap-3 border-t border-white/[0.06]">
          {onCancel ? (
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 text-xs font-medium rounded-full border border-white/[0.12] text-slate-300 hover:bg-white/[0.05] transition-colors cursor-pointer"
            >
              Cancel
            </button>
          ) : (
            <button
              type="button"
              onClick={handleRegenerate}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-full border border-white/[0.12] text-blue-300 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Regenerate
            </button>
          )}

          <motion.button
            type="submit"
            whileTap={{ scale: 0.97 }}
            className="px-5 py-2 text-xs font-semibold rounded-full blue-cta-pill text-white hover:brightness-110 transition-all cursor-pointer whitespace-nowrap"
          >
            Save Goal &amp; Blueprint
          </motion.button>
        </div>
      </div>

      {/* Right Live Blueprint Preview */}
      <motion.div
        key={`${horizon}-${experienceLevel}-${weeklyHours}`}
        initial={{ opacity: 0.7, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="lg:col-span-7 rounded-2xl border border-white/[0.08] bg-[#10131C] divide-y divide-white/[0.06]"
      >
        <div className="p-6">
          <div className="flex items-center justify-between gap-4">
            <div className="text-xs font-medium text-blue-300">
              <span>{getHorizonLabel(horizon)} Blueprint</span>
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              <span className="font-mono tabular-nums">{weeklyHours}h/wk</span>
            </div>
            {hasManualEdits && (
              <button
                type="button"
                onClick={handleRegenerate}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-300 hover:text-white cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                Reset Draft
              </button>
            )}
          </div>
          <p className="text-sm font-medium text-white mt-2 leading-relaxed">
            {draftBlueprint.strategySummary}
          </p>
        </div>

        <div className="p-6">
          <h3 className="text-xs font-semibold text-blue-300 mb-4">
            Phased Execution Roadmap
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            {draftBlueprint.phases.map((phase, idx) => (
              <div key={phase.id} className="space-y-2">
                <div className="text-xs font-medium text-blue-300">
                  0{idx + 1}. {phase.timeframe}
                </div>
                <div className="text-sm font-semibold text-white">{phase.title}</div>
                <p className="text-xs text-slate-400 leading-relaxed">{phase.focus}</p>
                <ul className="space-y-1 pt-1">
                  {phase.actions.map((act, aIdx) => (
                    <li
                      key={aIdx}
                      className="text-xs text-slate-400 leading-snug flex items-start gap-1.5"
                    >
                      <span className="text-blue-400 select-none">–</span>
                      <span>{act}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="p-6">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold text-blue-300">
              Editable Milestone Sequence &amp; Descriptions
            </h3>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {draftMilestones.length} milestones
            </span>
          </div>

          <div className="space-y-2.5">
            {draftMilestones.map((ms, idx) => {
              const descOpen = Boolean(expandedDraftMsIds[ms.id]);
              return (
                <div key={ms.id} className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-blue-300 w-5 tabular-nums">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <input
                      type="text"
                      value={ms.title}
                      onChange={(e) => handleUpdateMilestoneTitle(ms.id, e.target.value)}
                      className="flex-1 rounded-xl border border-white/[0.08] bg-[#161925] px-3 py-1.5 text-xs text-white focus:outline-none focus:border-blue-400"
                    />
                    <span className="text-[11px] font-mono text-slate-500 w-14 text-right shrink-0">
                      {ms.dueLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleDraftMilestoneExpand(ms.id)}
                      aria-expanded={descOpen}
                      aria-label={descOpen ? 'Hide milestone description' : 'Edit milestone description'}
                      title={descOpen ? 'Hide description' : 'View / edit description'}
                      className="p-1.5 rounded-full text-slate-400 hover:text-blue-300 hover:bg-white/[0.06] transition-colors cursor-pointer"
                    >
                      <motion.span
                        animate={{ rotate: descOpen ? 180 : 0 }}
                        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                        className="inline-flex"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </motion.span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveMilestone(ms.id)}
                      aria-label="Remove milestone"
                      className="p-1.5 text-slate-400 hover:text-red-400 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <AnimatePresence initial={false}>
                    {descOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="pl-7 pr-8">
                          <textarea
                            rows={2}
                            value={ms.description ?? getMilestoneDescription(ms)}
                            onChange={(e) => handleUpdateMilestoneDescription(ms.id, e.target.value)}
                            placeholder="Short description for completing this milestone…"
                            className="w-full rounded-xl border border-white/[0.07] bg-[#0C0E15] px-3 py-2 text-[11px] leading-relaxed text-slate-300 placeholder:text-slate-500 focus:outline-none focus:border-blue-400/60 resize-none"
                          />
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>

          <div className="mt-3 space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newMilestoneTitle}
                onChange={(e) => setNewMilestoneTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddMilestone();
                  }
                }}
                placeholder="Add another milestone…"
                className="flex-1 rounded-full border border-white/[0.1] bg-[#161925] px-4 py-1.5 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-400"
              />
              <button
                type="button"
                onClick={handleAddMilestone}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-medium rounded-full border blue-outline-pill transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
            <input
              type="text"
              value={newMilestoneDesc}
              onChange={(e) => setNewMilestoneDesc(e.target.value)}
              placeholder="Short description (optional)…"
              className="w-full rounded-full border border-white/[0.06] bg-[#0C0E15] px-4 py-1.5 text-[11px] text-slate-300 placeholder:text-slate-500 focus:outline-none focus:border-blue-400/60"
            />
          </div>
        </div>

        <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h3 className="text-xs font-semibold text-blue-300 mb-3">Obstacle Protocol</h3>
            <div className="space-y-3">
              {draftBlueprint.obstacles.map((obs, idx) => (
                <div key={idx} className="text-xs space-y-1">
                  <p className="font-medium text-slate-200">If: {obs.trigger}</p>
                  <p className="text-slate-400 leading-relaxed">Then: {obs.mitigation}</p>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-blue-300 mb-3">
              Recommended Habit Reminders
            </h3>
            <div className="space-y-2">
              {draftBlueprint.recommendedHabits.map((hab, idx) => {
                const selected = selectedHabitIndices.includes(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => toggleRecommendedHabit(idx)}
                    className={`w-full flex items-start gap-2.5 p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-blue-500/40 bg-blue-950/30'
                        : 'border-white/[0.08] hover:bg-white/[0.03]'
                    }`}
                  >
                    <span
                      className={`mt-0.5 w-4 h-4 rounded-full flex items-center justify-center border shrink-0 ${
                        selected ? 'bg-blue-500 border-blue-500 text-white' : 'border-slate-600'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3 stroke-[2.5]" />}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white">{hab.title}</p>
                      <p className="text-[11px] text-blue-300 font-mono tabular-nums mt-0.5">
                        {hab.frequency} · {hab.reminderTime}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </motion.div>
    </form>
  );
}
