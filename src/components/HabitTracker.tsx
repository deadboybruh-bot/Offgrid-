import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  Trash2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Goal, Habit, HabitFrequency } from '../types/goals';
import { createId, formatDateISO } from '../utils/blueprintEngine';

interface HabitTrackerProps {
  habits: Habit[];
  goals: Goal[];
  onToggleDate: (habitId: string, dateIso: string) => void;
  onAddHabit: (habit: Habit) => void;
  onToggleReminder: (habitId: string) => void;
  onDeleteHabit: (habitId: string) => void;
  onTriggerAlert: (habit: Habit) => void;
}

function getWindow7Days(weekOffset: number): {
  iso: string;
  dayShort: string;
  dateNum: string;
  monthShort: string;
  isToday: boolean;
}[] {
  const days = [];
  const todayIso = formatDateISO(new Date());
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i - weekOffset * 7);
    const iso = formatDateISO(d);
    days.push({
      iso,
      dayShort: d.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 2),
      dateNum: String(d.getDate()),
      monthShort: d.toLocaleDateString('en-US', { month: 'short' }),
      isToday: iso === todayIso,
    });
  }
  return days;
}

function computeStreak(completedDates: string[]): number {
  const set = new Set(completedDates);
  let streak = 0;
  const cursor = new Date();
  const todayIso = formatDateISO(cursor);

  if (!set.has(todayIso)) {
    cursor.setDate(cursor.getDate() - 1);
  }

  for (let i = 0; i < 365; i++) {
    const iso = formatDateISO(cursor);
    if (set.has(iso)) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

function formatFrequency(freq: HabitFrequency): string {
  switch (freq) {
    case 'daily':
      return 'Daily';
    case 'weekdays':
      return 'Weekdays';
    case '3x-week':
      return '3x / week';
    case 'weekly':
      return 'Weekly';
  }
}

export function HabitTracker({
  habits,
  goals,
  onToggleDate,
  onAddHabit,
  onToggleReminder,
  onDeleteHabit,
  onTriggerAlert,
}: HabitTrackerProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [weekOffset, setWeekOffset] = useState(0);
  const [title, setTitle] = useState('');
  const [frequency, setFrequency] = useState<HabitFrequency>('daily');
  const [reminderTime, setReminderTime] = useState('08:00');
  const [linkedGoalId, setLinkedGoalId] = useState('');
  const [permissionState, setPermissionState] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  const days = useMemo(() => getWindow7Days(weekOffset), [weekOffset]);
  const todayIso = useMemo(() => formatDateISO(new Date()), []);

  const windowLabel = useMemo(() => {
    if (weekOffset === 0) return 'This Week';
    if (weekOffset === 1) return 'Last Week';
    return `${weekOffset} Weeks Ago (${days[0].monthShort} ${days[0].dateNum}–${days[6].dateNum})`;
  }, [weekOffset, days]);

  useEffect(() => {
    const firedToday = new Set<string>();
    const checkReminders = () => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const dateIso = formatDateISO(now);

      habits.forEach((habit) => {
        if (!habit.remindersEnabled) return;
        if (habit.completedDates.includes(dateIso)) return;
        const key = `${habit.id}_${dateIso}_${hhmm}`;
        if (habit.reminderTime === hhmm && !firedToday.has(key)) {
          firedToday.add(key);
          onTriggerAlert(habit);
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            try {
              new Notification(`offgrid Reminder: ${habit.title}`, {
                body: `Scheduled for ${habit.reminderTime}`,
              });
            } catch {
              // Ignore sandboxed notification restrictions
            }
          }
        }
      });
    };

    const timer = window.setInterval(checkReminders, 30000);
    return () => window.clearInterval(timer);
  }, [habits, onTriggerAlert]);

  const handleRequestNotifications = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const result = await Notification.requestPermission();
      setPermissionState(result);
    } catch {
      setPermissionState('denied');
    }
  };

  const handleCreateHabit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAddHabit({
      id: createId('habit'),
      title: title.trim(),
      frequency,
      reminderTime,
      remindersEnabled: true,
      completedDates: [],
      linkedGoalId: linkedGoalId || undefined,
      createdAt: todayIso,
    });
    setTitle('');
    setLinkedGoalId('');
    setShowAddForm(false);
  };

  return (
    <section aria-label="Habit reminders" className="rounded-[22px] border obsidian-card overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-6 border-b border-white/[0.06]">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-white">
            Habit Reminders &amp; Multi-Week Cadence
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Track today or step back to previous weeks to review and update past check-ins
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="inline-flex items-center gap-1 rounded-full border border-white/[0.1] bg-[#10131C] px-1.5 py-1">
            <button
              type="button"
              onClick={() => setWeekOffset((w) => w + 1)}
              aria-label="Previous week"
              title="Previous week"
              className="p-1 rounded-full text-slate-400 hover:text-blue-300 hover:bg-white/[0.06] cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setWeekOffset(0)}
              className="px-2 text-xs font-medium text-blue-300 whitespace-nowrap cursor-pointer"
            >
              {windowLabel}
            </button>
            <button
              type="button"
              disabled={weekOffset === 0}
              onClick={() => setWeekOffset((w) => Math.max(0, w - 1))}
              aria-label="Next week"
              title="Next week"
              className="p-1 rounded-full text-slate-400 hover:text-blue-300 disabled:opacity-30 cursor-pointer disabled:cursor-default transition-colors"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {permissionState === 'default' && (
            <button
              type="button"
              onClick={handleRequestNotifications}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-full border blue-outline-pill transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
              Enable Alerts
            </button>
          )}

          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-full blue-cta-pill text-white hover:brightness-110 transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {showAddForm ? 'Close' : 'Add Habit'}
          </motion.button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {showAddForm && (
          <motion.form
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onSubmit={handleCreateHabit}
            className="overflow-hidden border-b border-white/[0.06] bg-[#101420]"
          >
            <div className="p-6">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="md:col-span-5">
                  <label className="block text-xs font-medium text-blue-300 mb-1.5">
                    Habit Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., 20-min evening mobility"
                    className="w-full rounded-full border border-white/[0.1] bg-[#0B0D14] px-4 py-2 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-400"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-xs font-medium text-blue-300 mb-1.5">
                    Frequency
                  </label>
                  <select
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value as HabitFrequency)}
                    className="w-full rounded-full border border-white/[0.1] bg-[#0B0D14] px-4 py-2 text-sm text-white focus:outline-none focus:border-blue-400"
                  >
                    <option value="daily">Daily</option>
                    <option value="weekdays">Weekdays</option>
                    <option value="3x-week">3x / week</option>
                    <option value="weekly">Weekly</option>
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-blue-300 mb-1.5">
                    Reminder
                  </label>
                  <input
                    type="time"
                    value={reminderTime}
                    onChange={(e) => setReminderTime(e.target.value)}
                    className="w-full rounded-full border border-white/[0.1] bg-[#0B0D14] px-4 py-2 text-sm font-mono text-white focus:outline-none focus:border-blue-400"
                  />
                </div>

                <div className="md:col-span-2 flex items-end">
                  <button
                    type="submit"
                    className="w-full px-4 py-2 text-sm font-semibold rounded-full blue-cta-pill text-white hover:brightness-110 transition-all cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              </div>

              {goals.length > 0 && (
                <div className="mt-3 flex items-center gap-3">
                  <label className="text-xs text-slate-400 whitespace-nowrap">
                    Link to goal (optional):
                  </label>
                  <select
                    value={linkedGoalId}
                    onChange={(e) => setLinkedGoalId(e.target.value)}
                    className="max-w-xs rounded-full border border-white/[0.1] bg-[#0B0D14] px-3 py-1.5 text-xs text-slate-300"
                  >
                    <option value="">Standalone habit</option>
                    {goals.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {habits.length === 0 ? (
        <div className="p-10 text-center">
          <p className="text-sm font-medium text-slate-200">No habit reminders yet</p>
          <p className="text-xs text-slate-400 mt-1 mb-4">
            Add a habit above or create a goal to attach recommended habit reminders.
          </p>
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => setShowAddForm(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full blue-cta-pill text-white hover:brightness-110 transition-all cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Create First Habit
          </motion.button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <div className="min-w-[680px]">
            <div className="grid grid-cols-12 items-center px-6 py-2.5 text-[11px] font-medium text-slate-500 border-b border-white/[0.06]">
              <div className="col-span-5">Habit &amp; Reminder</div>
              <div className="col-span-5 grid grid-cols-7 gap-1 text-center">
                {days.map((d) => (
                  <div
                    key={d.iso}
                    className={d.isToday ? 'text-blue-300 font-semibold' : ''}
                  >
                    <div>{d.dayShort}</div>
                    <div className="font-mono tabular-nums text-[10px]">{d.dateNum}</div>
                  </div>
                ))}
              </div>
              <div className="col-span-2 text-right">Streak · Actions</div>
            </div>

            <div className="divide-y divide-white/[0.06]">
              {habits.map((habit) => {
                const streak = computeStreak(habit.completedDates);
                const linkedGoal = goals.find((g) => g.id === habit.linkedGoalId);

                return (
                  <div
                    key={habit.id}
                    className="grid grid-cols-12 items-center px-6 py-3.5 hover:bg-white/[0.02] transition-colors"
                  >
                    <div className="col-span-5 pr-4 min-w-0">
                      <p className="text-sm font-medium text-white truncate">{habit.title}</p>
                      <div className="flex items-center gap-1.5 text-xs text-slate-400 mt-0.5 truncate">
                        <span className="text-blue-300 font-medium">
                          {formatFrequency(habit.frequency)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <Clock className="w-3 h-3 text-blue-400" />
                          {habit.reminderTime}
                        </span>
                        {linkedGoal && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{linkedGoal.title}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="col-span-5 grid grid-cols-7 gap-1 justify-items-center">
                      {days.map((d) => {
                        const checked = habit.completedDates.includes(d.iso);
                        return (
                          <motion.button
                            key={d.iso}
                            type="button"
                            whileTap={{ scale: 0.86 }}
                            onClick={() => onToggleDate(habit.id, d.iso)}
                            aria-label={`${habit.title} on ${d.iso}: ${
                              checked ? 'Completed' : 'Not completed'
                            }`}
                            className={`w-8 h-8 rounded-full flex items-center justify-center border transition-colors cursor-pointer ${
                              checked
                                ? 'bg-blue-500 border-blue-500 text-white shadow-[0_0_12px_rgba(59,130,246,0.45)]'
                                : d.isToday
                                ? 'border-blue-400/70 bg-transparent hover:border-blue-400'
                                : 'border-white/[0.08] bg-transparent hover:border-blue-400/60'
                            }`}
                          >
                            {checked && <Check className="w-4 h-4 stroke-[2.5]" />}
                          </motion.button>
                        );
                      })}
                    </div>

                    <div className="col-span-2 flex items-center justify-end gap-1.5">
                      <span className="font-mono text-xs font-semibold text-blue-300 tabular-nums mr-1">
                        {streak}d
                      </span>
                      <button
                        type="button"
                        onClick={() => onToggleReminder(habit.id)}
                        title={habit.remindersEnabled ? 'Pause reminder' : 'Enable reminder'}
                        aria-label={habit.remindersEnabled ? 'Pause reminder' : 'Enable reminder'}
                        className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                          habit.remindersEnabled
                            ? 'text-blue-300 hover:bg-blue-950/50'
                            : 'text-slate-500 hover:bg-white/[0.06]'
                        }`}
                      >
                        {habit.remindersEnabled ? (
                          <Bell className="w-3.5 h-3.5" />
                        ) : (
                          <BellOff className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onTriggerAlert(habit)}
                        title="Preview reminder alert"
                        className="px-2 py-1 text-[11px] font-medium rounded-full text-blue-300 hover:bg-blue-950/40 transition-colors cursor-pointer"
                      >
                        Ping
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteHabit(habit.id)}
                        title="Delete habit"
                        aria-label={`Delete ${habit.title}`}
                        className="p-1.5 rounded-full text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
