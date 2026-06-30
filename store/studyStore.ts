"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type StudyPhase = "idle" | "study" | "break" | "review" | "completed";
export type AmbientTheme =
  | "forest"
  | "rain"
  | "cafe"
  | "night"
  | "aurora"
  | "sunset"
  | "ocean"
  | "library"
  | "snow"
  | "ember"
  | "space"
  | "blossom"
  | "lavender"
  | "mint"
  | "peach";
export type AmbientSound = "none" | "rain" | "lofi" | "waves" | "cafe" | "fire";
export type RoutineMode = "general" | "focus";

export const TRAINING_LEVELS = [
  {
    key: "starter",
    label: "Starter",
    studyMinutes: 25,
    breakMinutes: 5,
    description: "뇌과학 기반 포모도로. 25분 집중, 5분 완전한 휴식.",
  },
  {
    key: "steady",
    label: "Steady",
    studyMinutes: 45,
    breakMinutes: 10,
    description: "집중 지속 시간을 한 단계 늘려 안정적인 흐름을 만듭니다.",
  },
  {
    key: "deep",
    label: "Deep",
    studyMinutes: 60,
    breakMinutes: 15,
    description: "한 단원 이상을 끊기지 않고 밀어붙이는 단계입니다.",
  },
  {
    key: "master",
    label: "Master",
    studyMinutes: 90,
    breakMinutes: 20,
    description: "긴 몰입을 유지하는 최종 집중 루틴입니다.",
  },
] as const;

type StudyStore = {
  sessionId: string | null;
  phase: StudyPhase;
  isRunning: boolean;
  studyStartedAt: number | null;
  studyEndsAt: number | null;
  breakStartedAt: number | null;
  breakEndsAt: number | null;
  studySecondsLeft: number;
  breakSecondsLeft: number;
  studyDurationSeconds: number;
  breakDurationSeconds: number;
  trainingLevel: number;
  weeklyCompletedCount: number;
  studyActivity: string[];
  activeWeekKey: string;
  totalCompletedSessions: number;
  lastAlert: string | null;
  routineMode: RoutineMode;
  focusLockActive: boolean;
  ambientTheme: AmbientTheme;
  ambientSound: AmbientSound;
  volume: number;
  syncTimers: (now?: number) => void;
  syncTrainingWeek: (now?: number) => void;
  startStudySession: () => void;
  pauseTimer: () => void;
  resumeTimer: () => void;
  moveToReview: () => void;
  recordStudyDay: () => void;
  completeSession: () => void;
  resetSession: () => void;
  setTrainingLevel: (level: number) => void;
  setRoutineMode: (mode: RoutineMode) => void;
  setAmbientTheme: (theme: AmbientTheme) => void;
  setAmbientSound: (sound: AmbientSound) => void;
  setVolume: (value: number) => void;
  clearAlert: () => void;
};

function getTrainingPlan(level: number) {
  return TRAINING_LEVELS[Math.max(0, Math.min(level, TRAINING_LEVELS.length - 1))];
}

function getDurationSeconds(level: number) {
  const plan = getTrainingPlan(level);

  return {
    studyDurationSeconds: plan.studyMinutes * 60,
    breakDurationSeconds: plan.breakMinutes * 60,
  };
}

function clampSeconds(value: number) {
  return Math.max(0, Math.ceil(value));
}

function getWeekKey(now = new Date()) {
  const date = new Date(now);
  const day = date.getDay();
  const offset = day === 0 ? -6 : 1 - day;

  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + offset);

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const dayOfMonth = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${dayOfMonth}`;
}

function getDayKey(now = new Date()) {
  const date = new Date(now);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const dayOfMonth = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${dayOfMonth}`;
}

function buildStudyDayProgress<T extends Pick<
  StudyStore,
  | "activeWeekKey"
  | "weeklyCompletedCount"
  | "studyActivity"
>>(state: T) {
  const rolled = rollWeekState(state);
  const todayKey = getDayKey();
  const hasTodayActivity = rolled.studyActivity.includes(todayKey);

  const updatedActivity = hasTodayActivity
    ? rolled.studyActivity
    : [...rolled.studyActivity, todayKey].slice(-180);

  // 현재 주의 활동 일 수 계산
  const weekStart = new Date(rolled.activeWeekKey);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);

  const weeklyActivities = new Set(
    updatedActivity.filter(day => {
      const dayDate = new Date(day + "T00:00:00");
      return dayDate >= weekStart && dayDate < weekEnd;
    })
  );

  return {
    ...rolled,
    weeklyCompletedCount: weeklyActivities.size,
    studyActivity: updatedActivity,
    addedToday: !hasTodayActivity,
  };
}

function createBaseState() {
  const initialDuration = getDurationSeconds(0);

  return {
    sessionId: null,
    phase: "idle" as StudyPhase,
    isRunning: false,
    studyStartedAt: null,
    studyEndsAt: null,
    breakStartedAt: null,
    breakEndsAt: null,
    studySecondsLeft: initialDuration.studyDurationSeconds,
    breakSecondsLeft: initialDuration.breakDurationSeconds,
    studyDurationSeconds: initialDuration.studyDurationSeconds,
    breakDurationSeconds: initialDuration.breakDurationSeconds,
    trainingLevel: 0,
    weeklyCompletedCount: 0,
    studyActivity: [],
    activeWeekKey: getWeekKey(),
    totalCompletedSessions: 0,
    lastAlert: null,
    routineMode: "general" as RoutineMode,
    focusLockActive: false,
    ambientTheme: "forest" as AmbientTheme,
    ambientSound: "rain" as AmbientSound,
    volume: 0.45,
  };
}

function rollWeekState<
  T extends Pick<
    StudyStore,
    | "activeWeekKey"
    | "weeklyCompletedCount"
  >,
>(state: T): T {
  const nextWeekKey = getWeekKey();

  if (state.activeWeekKey === nextWeekKey) {
    return state;
  }

  return {
    ...state,
    activeWeekKey: nextWeekKey,
    weeklyCompletedCount: 0,
  } as T;
}

export const useStudyStore = create<StudyStore>()(
  persist(
    (set, get) => ({
      ...createBaseState(),
      syncTrainingWeek: () => {
        const rolled = rollWeekState(get());

        if (rolled.activeWeekKey !== get().activeWeekKey) {
          set(rolled);
        }
      },
      startStudySession: () => {
        const currentState = get();
        const rolled = rollWeekState(currentState);
        const nextLevel = currentState.trainingLevel;
        const duration = getDurationSeconds(nextLevel);
        const now = Date.now();

        set({
          ...rolled,
          sessionId: crypto.randomUUID(),
          phase: "study",
          isRunning: true,
          studyStartedAt: now,
          studyEndsAt: now + duration.studyDurationSeconds * 1000,
          breakStartedAt: null,
          breakEndsAt: null,
          studyDurationSeconds: duration.studyDurationSeconds,
          breakDurationSeconds: duration.breakDurationSeconds,
          studySecondsLeft: duration.studyDurationSeconds,
          breakSecondsLeft: duration.breakDurationSeconds,
          focusLockActive: rolled.routineMode === "focus",
          lastAlert: null,
        });
      },
      syncTimers: (now = Date.now()) => {
        const state = get();

        if (!state.isRunning) {
          return;
        }

        if (state.phase === "study" && state.studyEndsAt) {
          const secondsLeft = clampSeconds((state.studyEndsAt - now) / 1000);

          if (secondsLeft <= 0) {
            set({
              phase: "break",
              studyEndsAt: null,
              studySecondsLeft: 0,
              breakStartedAt: now,
              breakEndsAt: now + state.breakDurationSeconds * 1000,
              breakSecondsLeft: state.breakDurationSeconds,
              lastAlert: `${Math.floor(
                state.studyDurationSeconds / 60
              )}분 집중이 끝났습니다. ${Math.floor(
                state.breakDurationSeconds / 60
              )}분 휴식을 시작하세요.`,
            });

            return;
          }

          set({ studySecondsLeft: secondsLeft });
          return;
        }

        if (state.phase === "break" && state.breakEndsAt) {
          const secondsLeft = clampSeconds((state.breakEndsAt - now) / 1000);

          if (secondsLeft <= 0) {
            set({
              phase: "study",
              isRunning: true,
              studyStartedAt: now,
              studyEndsAt: now + state.studyDurationSeconds * 1000,
              studySecondsLeft: state.studyDurationSeconds,
              breakStartedAt: null,
              breakEndsAt: null,
              breakSecondsLeft: 0,
              lastAlert: `${Math.floor(
                state.breakDurationSeconds / 60
              )}분 휴식이 끝났습니다. 다시 ${Math.floor(
                state.studyDurationSeconds / 60
              )}분 집중을 시작합니다.`,
            });

            return;
          }

          set({ breakSecondsLeft: secondsLeft });
        }
      },
      pauseTimer: () => {
        const now = Date.now();
        const state = get();

        if (!state.isRunning) {
          return;
        }

        if (state.phase === "study" && state.studyEndsAt) {
          set({
            isRunning: false,
            studyEndsAt: null,
            studySecondsLeft: clampSeconds((state.studyEndsAt - now) / 1000),
          });
          return;
        }

        if (state.phase === "break" && state.breakEndsAt) {
          set({
            isRunning: false,
            breakEndsAt: null,
            breakSecondsLeft: clampSeconds((state.breakEndsAt - now) / 1000),
          });
        }
      },
      resumeTimer: () => {
        const now = Date.now();
        const state = get();

        if (state.isRunning) {
          return;
        }

        if (state.phase === "study" && state.studySecondsLeft > 0) {
          set({
            isRunning: true,
            studyEndsAt: now + state.studySecondsLeft * 1000,
          });
          return;
        }

        if (state.phase === "break" && state.breakSecondsLeft > 0) {
          set({
            isRunning: true,
            breakEndsAt: now + state.breakSecondsLeft * 1000,
          });
        }
      },
      moveToReview: () => {
        set({
          phase: "review",
          isRunning: false,
          breakEndsAt: null,
        });
      },
      recordStudyDay: () => {
        const state = get();
        const progress = buildStudyDayProgress(state);

        set({
          ...progress,
        });
      },
      completeSession: () => {
        const state = get();
        const progress = buildStudyDayProgress(state);

        set({
          ...progress,
          phase: "completed",
          isRunning: false,
          studyEndsAt: null,
          breakEndsAt: null,
          totalCompletedSessions: state.totalCompletedSessions + 1,
          focusLockActive: false,
          lastAlert: "복습 저장이 완료되었습니다. 오늘 세션을 마쳤습니다.",
        });
      },
      resetSession: () => {
        const state = get();
        const duration = getDurationSeconds(state.trainingLevel);

        set({
          sessionId: null,
          phase: "idle",
          isRunning: false,
          studyStartedAt: null,
          studyEndsAt: null,
          breakStartedAt: null,
          breakEndsAt: null,
          studyDurationSeconds: duration.studyDurationSeconds,
          breakDurationSeconds: duration.breakDurationSeconds,
          studySecondsLeft: duration.studyDurationSeconds,
          breakSecondsLeft: duration.breakDurationSeconds,
          focusLockActive: false,
          lastAlert: null,
        });
      },
      setRoutineMode: (mode) =>
        set((state) => {
          if (state.focusLockActive || state.isRunning) {
            return {};
          }

          return { routineMode: mode };
        }),
      setAmbientTheme: (theme) => set({ ambientTheme: theme }),
      setAmbientSound: (sound) => set({ ambientSound: sound }),
      setVolume: (value) => set({ volume: Math.max(0, Math.min(1, value)) }),
      setTrainingLevel: (level) => {
        const state = get();

        if (state.isRunning) {
          return;
        }

        const clamped = Math.max(0, Math.min(level, TRAINING_LEVELS.length - 1));
        const duration = getDurationSeconds(clamped);
        const plan = getTrainingPlan(clamped);

        set({
          trainingLevel: clamped,
          studyDurationSeconds: duration.studyDurationSeconds,
          breakDurationSeconds: duration.breakDurationSeconds,
          studySecondsLeft: duration.studyDurationSeconds,
          breakSecondsLeft: duration.breakDurationSeconds,
        });
      },
      clearAlert: () => set({ lastAlert: null }),
    }),
    {
      name: "study-training-store",
      storage: createJSONStorage(() => localStorage),
    }
  )
);
