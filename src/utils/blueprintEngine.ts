import {
  BlueprintInput,
  BlueprintObstacle,
  BlueprintPhase,
  GoalBlueprint,
  GoalHorizon,
  Milestone,
  RecommendedHabit,
} from '../types/goals';

export function createId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
}

export function getHorizonLabel(horizon: GoalHorizon): string {
  switch (horizon) {
    case 'weekly':
      return 'Weekly';
    case 'monthly':
      return 'Monthly';
    case 'yearly':
      return 'Yearly';
  }
}

export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDefaultTargetDate(horizon: GoalHorizon): string {
  const now = new Date();
  const target = new Date(now);
  if (horizon === 'weekly') {
    target.setDate(now.getDate() + 7);
  } else if (horizon === 'monthly') {
    target.setMonth(now.getMonth() + 1);
  } else {
    target.setFullYear(now.getFullYear() + 1);
  }
  return formatDateISO(target);
}

export function formatDisplayDate(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3) return isoDate;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function getMilestoneDescription(milestone: Pick<Milestone, 'title' | 'description' | 'phase'>): string {
  const trimmed = milestone.description?.trim();
  if (trimmed) return trimmed;
  return `Break "${milestone.title}" into a focused 20–30 minute action block during ${milestone.phase} and verify completion before moving on.`;
}

function getTimeframeSlots(horizon: GoalHorizon): {
  phaseNames: string[];
  dueLabels: string[];
} {
  if (horizon === 'weekly') {
    return {
      phaseNames: ['Days 1–2 · Setup', 'Days 3–5 · Execution', 'Days 6–7 · Review'],
      dueLabels: ['Day 1', 'Day 2', 'Day 4', 'Day 5', 'Day 7'],
    };
  }
  if (horizon === 'monthly') {
    return {
      phaseNames: ['Week 1 · Foundation', 'Weeks 2–3 · Momentum', 'Week 4 · Consolidation'],
      dueLabels: ['Week 1', 'Week 2', 'Week 2', 'Week 3', 'Week 4'],
    };
  }
  return {
    phaseNames: [
      'Q1 · Architecture',
      'Q2 · Core Output',
      'Q3 · Acceleration',
      'Q4 · Mastery & Review',
    ],
    dueLabels: ['Month 1', 'Month 3', 'Month 6', 'Month 9', 'Month 12'],
  };
}

interface MilestoneTemplate {
  title: string;
  description: string;
}

function getContextualTemplates(title: string): {
  milestones: MilestoneTemplate[];
  phaseFocus: string[];
  actionsByPhase: string[][];
  obstacles: BlueprintObstacle[];
  habits: RecommendedHabit[];
} {
  const lower = title.toLowerCase();

  if (/run|10k|5k|marathon|cardio|mile|pace/.test(lower)) {
    return {
      milestones: [
        {
          title: 'Complete baseline pace test and set target heart-rate zones',
          description:
            'Run a controlled 20-minute time trial on a flat route and record your split and effort so your training paces stay realistic.',
        },
        {
          title: 'Build consistent 3-run weekly cadence without missed sessions',
          description:
            'Lock three fixed days onto your calendar and prioritize showing up for an easy aerobic jog even on busy days.',
        },
        {
          title: 'Reach 75% of target distance at conversational aerobic pace',
          description:
            'Extend your weekend long run gradually while keeping your breathing steady enough to speak in full sentences.',
        },
        {
          title: 'Complete tempo & interval progression block',
          description:
            'Introduce one structured speed session per week (e.g., 4x800m or 20-min threshold) with full warm-up and cool-down.',
        },
        {
          title: 'Execute final race-pace benchmark and recovery taper',
          description:
            'Cut volume by 30% during the final few days so legs feel fresh, then run your full target benchmark.',
        },
      ],
      phaseFocus: [
        'Establish aerobic base, footwear check, and injury-free cadence',
        'Layer threshold intervals and progressive long-run distance',
        'Sharpen target pace and lock in pre-run recovery protocol',
      ],
      actionsByPhase: [
        [
          'Run a 20-minute baseline time trial',
          'Schedule fixed running days on calendar',
          'Add 10-minute post-run calf & hip mobility',
        ],
        [
          'Increase weekly mileage by max 10%',
          'Run one structured interval session per week',
          'Track perceived exertion and sleep quality',
        ],
        [
          'Simulate target pace for 70% of distance',
          'Reduce volume 30% before benchmark day',
          'Review pace splits and hydration notes',
        ],
      ],
      obstacles: [
        {
          trigger: 'Soreness or heavy legs before a scheduled run',
          mitigation:
            'Swap speed work for an easy 20-minute Zone 2 jog or mobility walk instead of skipping completely.',
        },
        {
          trigger: 'Tight schedule on busy workdays',
          mitigation:
            'Keep running kit packed the night before and run the minimum 20-minute loop to protect consistency.',
        },
      ],
      habits: [
        { title: '10-min morning mobility & warm-up', frequency: 'daily', reminderTime: '07:15' },
        { title: 'Structured run session', frequency: '3x-week', reminderTime: '17:30' },
      ],
    };
  }

  if (/lift|strength|muscle|gym|squat|bench|deadlift|workout|fitness/.test(lower)) {
    return {
      milestones: [
        {
          title: 'Log baseline working weights across primary compound lifts',
          description:
            'Test comfortable 5–8 rep sets on your core movements and note starting weights so every progression is measurable.',
        },
        {
          title: 'Lock in 3–4 weekly training blocks with progressive overload',
          description:
            'Follow the same core lift rotation each week and add either 2.5–5 lb or 1 clean rep whenever target reps are met.',
        },
        {
          title: 'Hit protein and hydration target for 80% of training days',
          description:
            'Anchor recovery by preparing high-protein staples ahead of time and keeping a 1L water bottle within reach.',
        },
        {
          title: 'Achieve mid-cycle strength benchmark with clean form',
          description:
            'Film or audit your heaviest working set to confirm full range of motion and controlled tempo without form breakdown.',
        },
        {
          title: 'Complete cycle peak test and deload recovery week',
          description:
            'Record your new top working numbers, then drop volume by ~40% for a week so joints and nervous system rebound.',
        },
      ],
      phaseFocus: [
        'Standardize exercise selection, warm-up sequence, and tracking log',
        'Apply progressive overload (+2.5–5 lb or +1 rep weekly)',
        'Peak working sets, verify form, and schedule active deload',
      ],
      actionsByPhase: [
        [
          'Select 4–5 primary movement patterns',
          'Record starting reps and working loads',
          'Set sleep & protein floor',
        ],
        [
          'Add small load or rep increments each week',
          'Rest 2–3 minutes between heavy compound sets',
          'Log every set immediately after completion',
        ],
        [
          'Test controlled top-set benchmark',
          'Run a 4-day deload at 60% volume',
          'Set next cycle starting numbers',
        ],
      ],
      obstacles: [
        {
          trigger: 'Plateau on primary compound lift',
          mitigation:
            'Hold weight steady, improve bar speed and sleep for 7 days, or add one back-off volume set.',
        },
        {
          trigger: 'Low motivation after work',
          mitigation:
            'Commit to the first 10 minutes (warm-up + first lift); leave only if energy stays depleted.',
        },
      ],
      habits: [
        { title: 'Strength training session', frequency: '3x-week', reminderTime: '18:00' },
        { title: 'Hit daily protein & 2.5L water target', frequency: 'daily', reminderTime: '20:00' },
      ],
    };
  }

  if (/build|launch|ship|portfolio|code|design|learn|cert|skill|project|app|work/.test(lower)) {
    return {
      milestones: [
        {
          title: 'Define concrete deliverable scope and quality criteria',
          description:
            'Write a brief 1-page spec stating what v1 includes, what is explicitly out of scope, and how you will know it is done.',
        },
        {
          title: 'Complete core architecture or curriculum outline',
          description:
            'Map out the main building blocks or study modules in order so daily work sessions start with zero hesitation.',
        },
        {
          title: 'Ship first working draft / prototype for feedback',
          description:
            'Put together an end-to-end usable version quickly—skip cosmetic tweaks until the core flow actually works.',
        },
        {
          title: 'Incorporate structured critique and refine edge cases',
          description:
            'Share your draft with a peer or test it against real scenarios, then fix the top friction points in priority order.',
        },
        {
          title: 'Publish final deliverable and document measurable outcomes',
          description:
            'Release the finished work publicly, archive key lessons learned, and capture concrete before/after results.',
        },
      ],
      phaseFocus: [
        'Scope tightly so momentum beats perfectionism',
        'Protect daily deep-work blocks to build core artifacts',
        'Gather external feedback, polish, and ship publicly',
      ],
      actionsByPhase: [
        [
          'Write a 1-page scope brief with non-goals',
          'Break deliverable into verifiable sub-tasks',
          'Protect recurring morning focus blocks',
        ],
        [
          'Execute core build without premature polishing',
          'Document decisions and progress notes weekly',
          'Share early work-in-progress with a peer',
        ],
        [
          'Resolve critical feedback items',
          'Write clean summary or case study',
          'Publish and review outcomes',
        ],
      ],
      obstacles: [
        {
          trigger: 'Scope creep expanding the project endlessly',
          mitigation:
            'Move any new idea to a v2 backlog list and finish the committed v1 milestones first.',
        },
        {
          trigger: 'Context switching from daily messages & meetings',
          mitigation: 'Batch inbox checks after the first 60-minute deep-work block.',
        },
      ],
      habits: [
        { title: '60-min distraction-free deep work', frequency: 'weekdays', reminderTime: '09:00' },
        { title: 'Write 3-line daily progress log', frequency: 'weekdays', reminderTime: '17:00' },
      ],
    };
  }

  if (/read|book|write|journal|language|study/.test(lower)) {
    return {
      milestones: [
        {
          title: 'Curate reading or study queue and remove choice friction',
          description:
            'Pick your exact books or study materials in advance and keep the current one open on your desk or nightstand.',
        },
        {
          title: 'Establish daily protected page or session floor',
          description:
            'Set an achievable minimum (e.g., 15 pages or 20 minutes) tied to an existing routine like morning coffee or bedtime.',
        },
        {
          title: 'Reach 40% completion with concise synthesis notes',
          description:
            'Capture short 2-line summaries in your own words at the end of key chapters rather than passively highlighting.',
        },
        {
          title: 'Apply 3 key takeaways in real projects or conversations',
          description:
            'Turn ideas into retention by testing at least three concepts in daily work, writing, or a discussion with a friend.',
        },
        {
          title: 'Complete full cycle and archive structured notes',
          description:
            'Distill your favorite insights into a 5-bullet reference summary you can revisit months later.',
        },
      ],
      phaseFocus: [
        'Remove friction and anchor practice to an existing daily cue',
        'Maintain steady daily volume without binge-and-burnout swings',
        'Distill insights into lasting notes or practical application',
      ],
      actionsByPhase: [
        [
          'Place study material in visible workspace',
          'Set minimum daily floor (15 pages or 20 min)',
          'Create a simple note template',
        ],
        [
          'Complete session right after morning coffee or before sleep',
          'Highlight only ideas worth revisiting',
          'Review notes every Sunday',
        ],
        [
          'Write a 5-bullet synthesis of top insights',
          'Select next title or topic cleanly',
          'Review consistency streak',
        ],
      ],
      obstacles: [
        {
          trigger: 'Mental fatigue in the evening',
          mitigation:
            'Lower the daily floor to 5 pages or 10 minutes—protect the chain over volume.',
        },
        {
          trigger: 'Losing interest midway through a dense section',
          mitigation:
            'Skim non-essential parts or switch to a complementary resource to maintain momentum.',
        },
      ],
      habits: [
        { title: '25-min screen-free reading & notes', frequency: 'daily', reminderTime: '21:30' },
        { title: 'Weekly synthesis & note review', frequency: 'weekly', reminderTime: '10:00' },
      ],
    };
  }

  return {
    milestones: [
      {
        title: 'Clarify exact target outcome and observable finish line',
        description:
          'Define a concrete, verifiable outcome so you always know what completed looks like without second-guessing.',
      },
      {
        title: 'Design environment and eliminate top two friction points',
        description:
          'Prepare your tools or workspace the night before and mute the biggest distractions during your focus window.',
      },
      {
        title: 'Reach halfway checkpoint with steady weekly review',
        description:
          'Check what moved the needle most so far, drop low-impact busywork, and adjust your schedule for the second half.',
      },
      {
        title: 'Refine daily routine based on first-half progress',
        description:
          'Double down on the time of day and habit cues that yielded your highest consistency over the past sessions.',
      },
      {
        title: 'Complete goal target and conduct calm retrospective',
        description:
          'Verify every deliverable is wrapped up, note what worked well, and decide which daily habits to keep permanently.',
      },
    ],
    phaseFocus: [
      'Simplify your environment so starting is effortless',
      'Build steady, guilt-free momentum through small daily wins',
      'Close out the final stretch and lock in lasting habits',
    ],
    actionsByPhase: [
      [
        'Write down your specific finish line',
        'Remove obvious distractions from daily environment',
        'Set recurring reminder times',
      ],
      [
        'Track completion honestly each evening',
        'Do a 10-minute mid-cycle course correction',
        'Protect rest days to avoid burnout',
      ],
      [
        'Verify all remaining milestones',
        'Document lessons learned',
        'Transition key behaviors into permanent habits',
      ],
    ],
    obstacles: [
      {
        trigger: 'Perfectionism causing procrastination',
        mitigation: 'Define a 10-minute minimum viable step to start immediately.',
      },
      {
        trigger: 'Unexpected busy week derailing cadence',
        mitigation: 'Trim non-essential tasks and keep only your primary keystone habit alive.',
      },
    ],
    habits: [
      { title: 'Morning intention & priority check (5 min)', frequency: 'daily', reminderTime: '08:00' },
      { title: 'Evening reset & next-day prep', frequency: 'daily', reminderTime: '21:00' },
    ],
  };
}

export function generateGoalBlueprint(input: BlueprintInput): {
  blueprint: GoalBlueprint;
  milestones: Milestone[];
} {
  const { title, horizon, experienceLevel, weeklyCommitmentHours } = input;
  const slots = getTimeframeSlots(horizon);
  const templates = getContextualTemplates(title);

  const levelCopy =
    experienceLevel === 'starting'
      ? 'low-friction fundamentals and consistency first'
      : experienceLevel === 'building'
      ? 'structured progression and measurable weekly checkpoints'
      : 'high-precision execution, bottleneck removal, and peak output';

  const horizonCopy =
    horizon === 'weekly'
      ? '7-day sprint'
      : horizon === 'monthly'
      ? '30-day cycle'
      : '12-month roadmap';

  const strategySummary = `A ${horizonCopy} for "${title.trim() || 'your goal'}" calibrated at ${weeklyCommitmentHours}h/week, prioritizing ${levelCopy}.`;

  const phases: BlueprintPhase[] = slots.phaseNames.map((phaseName, index) => {
    const templateIdx = Math.min(index, templates.phaseFocus.length - 1);
    const [timeframe, shortTitle] = phaseName.split(' · ');
    return {
      id: createId('phase'),
      title: shortTitle || phaseName,
      timeframe: timeframe || phaseName,
      focus: templates.phaseFocus[templateIdx],
      actions: templates.actionsByPhase[templateIdx],
    };
  });

  const milestones: Milestone[] = templates.milestones.map((msTpl, idx) => {
    const phaseIndex = Math.min(
      Math.floor((idx / templates.milestones.length) * phases.length),
      phases.length - 1
    );
    return {
      id: createId('ms'),
      title: msTpl.title,
      description: msTpl.description,
      phase: phases[phaseIndex].title,
      dueLabel: slots.dueLabels[idx] || slots.dueLabels[slots.dueLabels.length - 1],
      completed: false,
    };
  });

  return {
    blueprint: {
      strategySummary,
      weeklyCommitmentHours,
      experienceLevel,
      phases,
      obstacles: templates.obstacles,
      recommendedHabits: templates.habits,
    },
    milestones,
  };
}
