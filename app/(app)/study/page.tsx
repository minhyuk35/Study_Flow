"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  BellRing,
  BookOpenText,
  BrainCircuit,
  ChevronDown,
  Coffee,
  Headphones,
  Layers3,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";

import {
  AMBIENT_SOUND_OPTIONS,
  AMBIENT_THEME_BACKGROUNDS,
  AMBIENT_THEME_OPTIONS,
  AmbientPlayer,
} from "@/components/AmbientPlayer";
import { Button } from "@/components/ui/button";
import { FOCUS_MODE_TIPS } from "@/constants/focusTips";
import { getPlaylistIdForSound } from "@/constants/youtubePlaylists";
import { cn } from "@/lib/utils";
import {
  nextYouTubeAudioTrack,
  pauseYouTubeAudio,
  playSelectedYouTubeSound,
  playYouTubeAudio,
  stopYouTubeAudio,
} from "@/lib/youtube-audio-controller";
import { type RoutineMode, TRAINING_LEVELS, useStudyStore } from "@/store/studyStore";

function toDayKey(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function uniqueDays(activity: string[]) {
  return [...new Set(activity)].sort();
}

function formatClock(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(
    2,
    "0"
  )}`;
}

function buildStudyTip(phase: string, progress: number) {
  if (phase === "study" && progress < 70) {
    return "중요한 문장을 보면 10초 정도 눈을 감고, 머릿속에 그림 그리듯 장면으로 떠올려 보세요.";
  }

  if (phase === "study") {
    return "방금 읽은 내용을 정의, 예시, 비교 중 하나로 바로 바꿔 적을 수 있는지 잠깐 떠올려 보세요.";
  }

  if (phase === "break") {
    return "쉬는 동안에도 방금 본 핵심 개념 하나만 장면처럼 다시 떠올리고, 나머지는 내려놓으세요.";
  }

  if (phase === "review") {
    return "이제는 기억을 꺼내는 단계입니다. 책 문장을 그대로 베끼지 말고 내 표현으로 다시 쓰세요.";
  }

  return "정해진 시간을 무리하게 버티는 것보다\n오늘 루틴을 정확하게 끝내는 쪽이 더 중요합니다.";
}

const PHASE_LABELS = {
  idle: "시작 전",
  study: "집중 세션",
  break: "휴식 세션",
  review: "복습 이동 전",
  completed: "오늘 세션 완료",
} as const;

const ROUTINE_MODE_OPTIONS: Array<{
  value: RoutineMode;
  label: string;
}> = [
  { value: "general", label: "일반 모드" },
  { value: "focus", label: "포커스 모드" },
];

export default function StudyPage() {
  const [isThemeMenuOpen, setIsThemeMenuOpen] = useState(false);
  const [isSoundMenuOpen, setIsSoundMenuOpen] = useState(false);
  const [isModeMenuOpen, setIsModeMenuOpen] = useState(false);
  const [isLevelMenuOpen, setIsLevelMenuOpen] = useState(false);
  const [focusTipIndex, setFocusTipIndex] = useState(0);
  const [isFocusTipVisible, setIsFocusTipVisible] = useState(true);
  const phase = useStudyStore((state) => state.phase);
  const isRunning = useStudyStore((state) => state.isRunning);
  const ambientTheme = useStudyStore((state) => state.ambientTheme);
  const ambientSound = useStudyStore((state) => state.ambientSound);
  const studySecondsLeft = useStudyStore((state) => state.studySecondsLeft);
  const breakSecondsLeft = useStudyStore((state) => state.breakSecondsLeft);
  const studyDurationSeconds = useStudyStore(
    (state) => state.studyDurationSeconds
  );
  const breakDurationSeconds = useStudyStore(
    (state) => state.breakDurationSeconds
  );
  const trainingLevel = useStudyStore((state) => state.trainingLevel);
  const studyActivity = useStudyStore((state) => state.studyActivity);
  const routineMode = useStudyStore((state) => state.routineMode);
  const focusLockActive = useStudyStore((state) => state.focusLockActive);
  const weeklyCompletedCount = useStudyStore((state) => state.weeklyCompletedCount);
  const startStudySession = useStudyStore((state) => state.startStudySession);
  const pauseTimer = useStudyStore((state) => state.pauseTimer);
  const resumeTimer = useStudyStore((state) => state.resumeTimer);
  const resetSession = useStudyStore((state) => state.resetSession);
  const setRoutineMode = useStudyStore((state) => state.setRoutineMode);
  const setTrainingLevel = useStudyStore((state) => state.setTrainingLevel);
  const setAmbientTheme = useStudyStore((state) => state.setAmbientTheme);
  const setAmbientSound = useStudyStore((state) => state.setAmbientSound);
  const currentPlan = TRAINING_LEVELS[trainingLevel];
  const currentPlaylistId = getPlaylistIdForSound(ambientSound);
  const currentSoundLabel =
    AMBIENT_SOUND_OPTIONS.find((sound) => sound.value === ambientSound)?.label ??
    ambientSound;
  const canStartSession = phase === "idle" || phase === "completed";
  const hasActiveSession = phase === "study" || phase === "break" || phase === "review";
  const canUseAudioControls = hasActiveSession || isRunning;
  const shouldShowImmersiveView =
    focusLockActive || (routineMode === "general" && hasActiveSession);

  const studyProgress = useMemo(() => {
    const elapsed = studyDurationSeconds - studySecondsLeft;
    return Math.max(0, Math.min(100, (elapsed / studyDurationSeconds) * 100));
  }, [studyDurationSeconds, studySecondsLeft]);

  const canOpenChapterReview =
    phase === "study" ||
    phase === "break" ||
    phase === "review" ||
    phase === "completed";

  const currentYear = new Date().getFullYear();

  const currentStreak = useMemo(() => {
    const days = uniqueDays(studyActivity);
    if (days.length === 0) return 0;
    const daySet = new Set(days);
    const cursor = new Date();
    let streak = 0;
    cursor.setHours(0, 0, 0, 0);
    while (daySet.has(toDayKey(cursor))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }, [studyActivity]);

  const yearlySummary = useMemo(() => {
    const yearlyDays = uniqueDays(studyActivity).filter((day) =>
      day.startsWith(`${currentYear}-`)
    );
    const monthCounts = new Map<number, number>();
    yearlyDays.forEach((day) => {
      const monthIndex = Number(day.slice(5, 7)) - 1;
      monthCounts.set(monthIndex, (monthCounts.get(monthIndex) ?? 0) + 1);
    });
    let strongestMonth = 0;
    let strongestCount = 0;
    monthCounts.forEach((count, monthIndex) => {
      if (count > strongestCount) {
        strongestMonth = monthIndex;
        strongestCount = count;
      }
    });
    return {
      activeDays: yearlyDays.length,
      strongestMonthLabel: `${strongestMonth + 1}월`,
      strongestMonthCount: strongestCount,
    };
  }, [studyActivity, currentYear]);

  const studyTip = buildStudyTip(phase, studyProgress);
  const focusTips = FOCUS_MODE_TIPS.filter((tip) => tip.trim().length > 0);
  const currentFocusTip =
    focusTips.length > 0 ? focusTips[focusTipIndex % focusTips.length] : null;
  const currentRoutineModeLabel =
    ROUTINE_MODE_OPTIONS.find((option) => option.value === routineMode)?.label ??
    "일반 모드";

  const handleRoutineModeChange = (mode: RoutineMode) => {
    setFocusTipIndex(0);
    setRoutineMode(mode);
    setIsModeMenuOpen(false);
  };

useEffect(() => {
    if (!focusLockActive || focusTips.length <= 1) {
      return;
    }

    const timerId = window.setInterval(() => {
      setIsFocusTipVisible(false);

      window.setTimeout(() => {
        setFocusTipIndex((prev) => (prev + 1) % focusTips.length);
        setIsFocusTipVisible(true);
      }, 450);
    }, 5000);

    return () => window.clearInterval(timerId);
  }, [focusLockActive, focusTips.length]);

  if (shouldShowImmersiveView) {
    return (
      <main
        className={cn(
          "min-h-screen overflow-x-hidden px-5 py-6 text-white md:px-8",
          AMBIENT_THEME_BACKGROUNDS[ambientTheme]
        )}
      >
        <div className="page-shell relative flex min-h-[calc(100vh-3rem)] flex-col justify-between">
          <div />

          {!focusLockActive ? (
            <div className="pointer-events-none absolute right-0 top-0 z-10">
              <p className="font-heading text-[clamp(1.2rem,2.4vw,2rem)] font-semibold tracking-[-0.05em] text-white/88">
                {phase === "break"
                  ? formatClock(breakSecondsLeft)
                  : formatClock(studySecondsLeft)}
              </p>
            </div>
          ) : null}

          <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 px-4">
            <div className="mx-auto max-w-[44rem] px-4 text-center">
              {focusLockActive && phase === "break" ? (
                <>
                  <p className="text-sm font-semibold uppercase tracking-[0.34em] text-white/44">
                    break time
                  </p>
                  <p className="mt-5 font-heading text-[clamp(3rem,8vw,6rem)] font-semibold tracking-[-0.04em] text-white">
                    {formatClock(breakSecondsLeft)}
                  </p>
                  <p className="mt-5 text-base leading-8 text-white/68">
                    휴대폰은 잠깐 내려두고, 급한 연락만 처리하세요.
                    <br />
                    최대한 뇌를 쉬게 해주는 게 다음 집중의 질을 높입니다.
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm font-semibold uppercase tracking-[0.34em] text-white/44">
                    {phase === "break" ? "break time" : "study loop"}
                  </p>
                  <p className="mt-5 text-base leading-8 text-white/68">
                    {phase === "break"
                      ? "휴식이 끝나면 자동으로 공부 흐름으로 복귀합니다."
                      : focusLockActive
                        ? "타이머는 숨겨 두고, 전환 순간에만 짧은 알림으로 알려줍니다."
                        : "오른쪽 위 타이머가 남은 시간을 알려줍니다. 전환 순간엔 짧은 알림이 울립니다."}
                  </p>
                </>
              )}
            </div>
          </div>

          {currentFocusTip ? (
            <div className="pointer-events-none absolute left-0 top-0 z-10 text-left">
              <p
                className={cn(
                  "whitespace-nowrap text-sm leading-7 text-white/46 transition-all duration-500 ease-out",
                  isFocusTipVisible
                    ? "translate-y-0 opacity-100"
                    : "translate-y-2 opacity-0"
                )}
              >
                {currentFocusTip}
              </p>
            </div>
          ) : null}

          <div className="relative">
            <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setIsThemeMenuOpen((prev) => !prev);
                    setIsSoundMenuOpen(false);
                    setIsModeMenuOpen(false);
                  }}
                  className="inline-flex h-11 items-center gap-2 rounded-full border border-white/10 bg-white/6 px-4 text-[13px] font-semibold text-white transition hover:bg-white/10 sm:h-12 sm:px-5 sm:text-sm"
                >
                  <Layers3 className="size-4" />
                  테마 설정
                </button>

                {isThemeMenuOpen ? (
                  <div className="thin-scroll absolute bottom-[calc(100%+0.75rem)] left-0 z-20 flex w-[min(86vw,22rem)] gap-2 overflow-x-auto overscroll-x-contain rounded-[1.4rem] border border-white/10 bg-[#071420]/88 p-3 backdrop-blur touch-pan-x sm:grid sm:max-h-[min(58vh,28rem)] sm:w-[min(88vw,38rem)] sm:grid-cols-2 sm:gap-3 sm:overflow-y-auto sm:p-4 xl:grid-cols-5">
                    {AMBIENT_THEME_OPTIONS.map((theme) => (
                      <button
                        key={theme.value}
                        type="button"
                        onClick={() => {
                          setAmbientTheme(theme.value);
                          setIsThemeMenuOpen(false);
                        }}
                        className={cn(
                          "min-w-[10.5rem] shrink-0 rounded-[1.1rem] border border-white/10 p-2.5 text-left transition sm:min-w-0 sm:rounded-[1.2rem] sm:p-3",
                          ambientTheme === theme.value
                            ? "bg-white/12 text-white"
                            : "bg-white/4 text-white/64 hover:bg-white/8 hover:text-white"
                        )}
                      >
                        <div
                          className={cn(
                            "h-16 rounded-[0.95rem] sm:h-20 sm:rounded-[1rem]",
                            AMBIENT_THEME_BACKGROUNDS[theme.value]
                          )}
                        />
                        <p className="mt-2 text-sm font-semibold">{theme.label}</p>
                        <p className="mt-1 text-[11px] leading-5 text-white/54 sm:text-xs"></p>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setIsSoundMenuOpen((prev) => !prev);
                    setIsThemeMenuOpen(false);
                    setIsModeMenuOpen(false);
                  }}
                  className="inline-flex h-11 items-center gap-2 rounded-full border border-white/10 bg-white/6 px-4 text-[13px] font-semibold text-white transition hover:bg-white/10 sm:h-12 sm:px-5 sm:text-sm"
                >
                  <Headphones className="size-4" />
                  노래 설정
                </button>

                {isSoundMenuOpen ? (
                  <div className="absolute bottom-[calc(100%+0.75rem)] left-1/2 z-20 w-[min(76vw,18rem)] -translate-x-1/2 rounded-[1.25rem] border border-white/10 bg-[#071420]/88 p-3 backdrop-blur sm:w-[min(88vw,26rem)] sm:rounded-[1.4rem]">
                    <div className="flex flex-wrap gap-2">
                      {AMBIENT_SOUND_OPTIONS.map((sound) => (
                        <button
                          key={sound.value}
                          type="button"
                          onClick={() => {
                            setAmbientSound(sound.value);
                            if (sound.value === "none") {
                              stopYouTubeAudio();
                            } else if (canUseAudioControls) {
                              playSelectedYouTubeSound(sound.value);
                            }
                            setIsSoundMenuOpen(false);
                          }}
                          className={cn(
                            "rounded-full border px-3 py-1.5 text-sm font-semibold transition",
                            ambientSound === sound.value
                              ? "border-white/20 bg-white text-slate-950"
                              : "border-white/10 bg-white/4 text-white/68 hover:bg-white/8 hover:text-white"
                          )}
                        >
                          {sound.label}
                        </button>
                      ))}
                    </div>

                    <div className="mt-3 border-t border-white/10 pt-3">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (ambientSound === "none") {
                              return;
                            }
                            if (!canUseAudioControls) {
                              return;
                            }
                            if (currentPlaylistId) {
                              playSelectedYouTubeSound(ambientSound);
                              return;
                            }
                            playYouTubeAudio();
                          }}
                          disabled={ambientSound === "none" || !canUseAudioControls}
                          className="rounded-full border border-white/10 bg-white/4 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-white/8 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          재생
                        </button>
                        <button
                          type="button"
                          onClick={pauseYouTubeAudio}
                          disabled={ambientSound === "none" || !canUseAudioControls}
                          className="rounded-full border border-white/10 bg-white/4 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-white/8 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          일시정지
                        </button>
                        <button
                          type="button"
                          onClick={nextYouTubeAudioTrack}
                          disabled={ambientSound === "none" || !canUseAudioControls}
                          className="rounded-full border border-white/10 bg-white/4 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-white/8 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          다음 곡
                        </button>
                      </div>

                      <p className="type-meta mt-3">
                        공부 화면에서는 재생, 일시 정지, 다음 곡만 바로 조절합니다.
                      </p>
                    </div>
                  </div>
                ) : null}
              </div>

              <button
                type="button"
                onClick={() => {
                  if (canStartSession) {
                    setFocusTipIndex(0);
                    startStudySession();
                    playSelectedYouTubeSound(ambientSound);
                    document.documentElement.requestFullscreen().catch(() => {});
                    return;
                  }

                  if (isRunning) {
                    pauseTimer();
                    return;
                  }

                  resumeTimer();
                  if (canUseAudioControls && ambientSound !== "none") {
                    playYouTubeAudio();
                  }
                }}
                className="inline-flex h-11 items-center gap-2 rounded-full border border-white/10 bg-white px-4 text-[13px] font-semibold text-slate-950 transition hover:bg-white/88 sm:h-12 sm:px-5 sm:text-sm"
              >
                {canStartSession ? (
                  <Play className="size-4" />
                ) : isRunning ? (
                  <Pause className="size-4" />
                ) : (
                  <Play className="size-4" />
                )}
                {canStartSession
                  ? `${currentPlan.studyMinutes}분 루틴 시작`
                  : isRunning
                    ? "일시 정지"
                    : "다시 시작"}
              </button>

              <Link
                href="/review"
                className="inline-flex h-11 items-center gap-2 rounded-full border border-white/10 bg-white/6 px-4 text-[13px] font-semibold text-white transition hover:bg-white/10 sm:h-12 sm:px-5 sm:text-sm"
              >
                <BookOpenText className="size-4" />
                단원 정리하기
              </Link>

              {!focusLockActive ? (
                <Button
                  type="button"
                  variant="secondary"
                  className="h-11 rounded-full bg-black/20 px-4 text-[13px] text-white hover:bg-black/35 sm:h-12 sm:px-5 sm:text-sm"
                  onClick={() => {
                    stopYouTubeAudio();
                    resetSession();
                  }}
                >
                  <RotateCcw />
                  세션 초기화
                </Button>
              ) : null}

              {!focusLockActive && !hasActiveSession ? (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setIsModeMenuOpen((prev) => !prev);
                      setIsThemeMenuOpen(false);
                      setIsSoundMenuOpen(false);
                    }}
                    disabled={hasActiveSession || isRunning}
                    className="inline-flex h-11 min-w-[9.5rem] items-center justify-between gap-3 rounded-full border border-white/10 bg-white/8 px-4 text-[13px] font-semibold text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50 sm:h-12 sm:min-w-[10.5rem] sm:px-5 sm:text-sm"
                  >
                    <span>{currentRoutineModeLabel}</span>
                    <ChevronDown
                      className={cn(
                        "size-4 text-white/62 transition-transform",
                        isModeMenuOpen && "rotate-180"
                      )}
                    />
                  </button>

                  {isModeMenuOpen ? (
                    <div className="absolute bottom-[calc(100%+0.75rem)] left-1/2 z-20 w-[10.5rem] -translate-x-1/2 rounded-[1.25rem] border border-white/10 bg-[#071420]/92 p-2 backdrop-blur">
                      {ROUTINE_MODE_OPTIONS.map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => handleRoutineModeChange(option.value)}
                          className={cn(
                            "flex h-10 w-full items-center rounded-[0.95rem] px-3 text-left text-sm font-semibold transition",
                            routineMode === option.value
                              ? "bg-white text-slate-950"
                              : "text-white/72 hover:bg-white/8 hover:text-white"
                          )}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>

            {focusLockActive && !isRunning ? (
              <div className="mt-5 flex justify-center">
                <button
                  type="button"
                  onClick={() => {
                    stopYouTubeAudio();
                    resetSession();
                  }}
                  className="rounded-full border border-white/10 bg-black/20 px-4 py-2 text-sm font-semibold text-white/76 transition hover:bg-black/32 hover:text-white"
                >
                  포커스 종료
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </main>
    );
  }

  return (
    <main
        className={cn(
          "min-h-screen overflow-x-hidden px-5 py-6 text-white md:px-8",
          AMBIENT_THEME_BACKGROUNDS[ambientTheme]
        )}
    >
      <div className="page-shell flex flex-col gap-12">

        <section className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_380px] xl:gap-12">
          <section>
            <h1 className="type-display">
              지금은 {currentPlan.studyMinutes}분을
              <br />
              정확하게 끝내는 단계입니다
            </h1>
            <p className="type-body mt-6">
              <span className="block">
                남은 시간을 계속 보여 주지 않아도 루틴은 흐를 수 있게 만들었습니다.
              </span>
              <span className="mt-1 block">
                타이머는 숨겨져 있고, 공부와 휴식이 바뀌는 순간에만 짧은 띵 소리로 알려줍니다.
              </span>
            </p>

            <div className="editor-section mt-8 grid gap-5 md:grid-cols-3">
              <div>
                <p className="mt-3 text-xl font-semibold text-white sm:text-2xl">
                  {PHASE_LABELS[phase]}
                </p>
                <p className="type-meta mt-2">사운드 {currentSoundLabel}</p>
              </div>
              <div>
                <p className="mt-3 text-xl font-semibold text-white sm:text-2xl">
                  {studyProgress.toFixed(0)}%
                </p>
                <div className="mt-4 h-[2px] bg-white/12">
                  <div
                    className="h-[2px] bg-white transition-[width]"
                    style={{ width: `${studyProgress}%` }}
                  />
                </div>
              </div>
              <div>
                <p className="mt-3 text-xl font-semibold text-white sm:text-2xl">
                  {currentStreak}일 연속
                </p>
                <p className="type-meta mt-2">오늘 기준 연속 학습 기록</p>
              </div>
            </div>

            <div className="editor-section mt-8">
              <h2 className="type-title">
                한 단원이 끝났다면
                <br />
                바로 정리하러 가세요
              </h2>
              <p className="type-body mt-4">
                단원 정리하기로 들어가도 공부 타이머는 멈추지 않습니다.
                <br />
                핵심만 짧게 적고, 루틴 흐름 안에서 다시 공부로 돌아오면 됩니다.
              </p>

              <div className="mt-6 flex flex-wrap gap-2.5 sm:gap-3">
                {(phase === "idle" || phase === "completed") && (
                  <Button
                    type="button"
                    size="lg"
                    className="h-11 rounded-full bg-white px-4 text-[13px] text-slate-950 hover:bg-white/88 sm:h-12 sm:px-5 sm:text-sm"
                    onClick={() => {
                      setFocusTipIndex(0);
                      setIsModeMenuOpen(false);
                      startStudySession();
                      playSelectedYouTubeSound(ambientSound);
                      document.documentElement.requestFullscreen().catch(() => {});
                    }}
                  >
                    <Play />
                    {currentPlan.studyMinutes}분 루틴 시작
                  </Button>
                )}

                {(phase === "study" || phase === "break") && isRunning && (
                  <Button
                    type="button"
                    size="lg"
                    variant="secondary"
                    className="h-11 rounded-full bg-white/10 px-4 text-[13px] text-white hover:bg-white/18 sm:h-12 sm:px-5 sm:text-sm"
                    onClick={pauseTimer}
                  >
                    <Pause />
                    잠깐 멈추기
                  </Button>
                )}

                {(phase === "study" || phase === "break") && !isRunning && (
                  <Button
                    type="button"
                    size="lg"
                    className="h-11 rounded-full bg-white px-4 text-[13px] text-slate-950 hover:bg-white/88 sm:h-12 sm:px-5 sm:text-sm"
                    onClick={resumeTimer}
                  >
                    <Play />
                    다시 이어가기
                  </Button>
                )}

                {canOpenChapterReview ? (
                  <Button
                    asChild
                    size="lg"
                    className="h-11 rounded-full bg-white/10 px-4 text-[13px] text-white hover:bg-white/18 sm:h-12 sm:px-5 sm:text-sm"
                  >
                    <Link href="/review">
                      <BookOpenText />
                      단원 정리하러 가기
                    </Link>
                  </Button>
                ) : null}

                <Button
                  type="button"
                  size="lg"
                  variant="secondary"
                  className="h-11 rounded-full bg-black/20 px-4 text-[13px] text-white hover:bg-black/35 sm:h-12 sm:px-5 sm:text-sm"
                    onClick={() => {
                      stopYouTubeAudio();
                      setIsModeMenuOpen(false);
                      resetSession();
                    }}
                >
                  <RotateCcw />
                  세션 초기화
                </Button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setIsModeMenuOpen((prev) => !prev);
                      setIsThemeMenuOpen(false);
                      setIsSoundMenuOpen(false);
                    }}
                    disabled={isRunning}
                    className="inline-flex h-11 min-w-[9.5rem] items-center justify-between gap-3 rounded-full border border-white/10 bg-white/8 px-4 text-[13px] font-semibold text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50 sm:h-12 sm:min-w-[10.5rem] sm:px-5 sm:text-sm"
                  >
                    <span>{currentRoutineModeLabel}</span>
                    <ChevronDown
                      className={cn(
                        "size-4 text-white/62 transition-transform",
                        isModeMenuOpen && "rotate-180"
                      )}
                    />
                  </button>

                  {isModeMenuOpen ? (
                    <div className="absolute bottom-[calc(100%+0.75rem)] left-1/2 z-20 w-[10.5rem] -translate-x-1/2 rounded-[1.25rem] border border-white/10 bg-[#071420]/92 p-2 backdrop-blur">
                      {ROUTINE_MODE_OPTIONS.map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => handleRoutineModeChange(option.value)}
                          className={cn(
                            "flex h-10 w-full items-center rounded-[0.95rem] px-3 text-left text-sm font-semibold transition",
                            routineMode === option.value
                              ? "bg-white text-slate-950"
                              : "text-white/72 hover:bg-white/8 hover:text-white"
                          )}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>


          </section>

          <aside className="editor-side-rail xl:sticky xl:top-8 xl:self-start">
            <div className="editor-side-rail-icon-row">
              <BellRing className="editor-side-rail-icon" />
            </div>

            <div className="mt-6 sm:mt-8">
              <h2 className="type-side-title">
                루틴을
                <br />
                직접 고릅니다
              </h2>
            </div>

            <div className="mt-6 sm:mt-8">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setIsLevelMenuOpen((prev) => !prev);
                  }}
                  disabled={isRunning}
                  className="inline-flex h-11 w-full items-center justify-between gap-3 rounded-full border border-white/10 bg-white/8 px-4 text-[13px] font-semibold text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50 sm:h-12 sm:px-5 sm:text-sm"
                >
                  <span>{TRAINING_LEVELS[trainingLevel].label}</span>
                  <ChevronDown
                    className={cn(
                      "size-4 text-white/62 transition-transform",
                      isLevelMenuOpen && "rotate-180"
                    )}
                  />
                </button>

                {isLevelMenuOpen ? (
                  <div className="absolute top-[calc(100%+0.75rem)] left-0 right-0 z-20 rounded-[1.25rem] border border-white/10 bg-[#071420]/92 p-2 backdrop-blur">
                    {TRAINING_LEVELS.map((plan, index) => (
                      <button
                        key={plan.key}
                        type="button"
                        onClick={() => {
                          setTrainingLevel(index);
                          setIsLevelMenuOpen(false);
                        }}
                        className={cn(
                          "flex h-auto w-full flex-col rounded-[0.95rem] px-3 py-3 text-left text-sm font-semibold transition",
                          trainingLevel === index
                            ? "bg-white text-slate-950"
                            : "text-white/72 hover:bg-white/8 hover:text-white"
                        )}
                      >
                        <div className="flex items-baseline justify-between gap-4">
                          <p className="text-base font-semibold">{plan.label}</p>
                          <span className={cn(
                            "text-[11px] uppercase tracking-[0.24em]",
                            trainingLevel === index ? "text-slate-950/42" : "text-white/42"
                          )}>
                            {trainingLevel === index ? "현재" : "선택"}
                          </span>
                        </div>
                        <p className={cn(
                          "mt-1 text-xs",
                          trainingLevel === index ? "text-slate-950/68" : "text-white/68"
                        )}>
                          {plan.studyMinutes}분 공부 / {plan.breakMinutes}분 휴식
                        </p>
                        <p className={cn(
                          "mt-1 text-[11px]",
                          trainingLevel === index ? "text-slate-950/56" : "text-white/56"
                        )}>
                          {plan.description}
                        </p>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>

            <div className="mt-8 border-t border-white/10 pt-6 sm:mt-10 sm:pt-8">
              <div className="flex items-center gap-3">
                <BrainCircuit className="size-5 text-amber-200" />
                <p className="text-sm font-semibold text-white">Study Tip</p>
              </div>
              <p className="type-body mt-5 max-w-none whitespace-pre-line">{studyTip}</p>
            </div>

            <div className="mt-8 border-t border-white/10 pt-6 sm:mt-10 sm:pt-8">
              <div className="flex items-center gap-3">
                <Coffee className="size-5 text-emerald-200" />
                <p className="text-sm font-semibold text-white">Break Snapshot</p>
              </div>
              <p className="mt-5 font-heading text-[2.2rem] font-semibold tracking-[-0.04em] text-white">
                {phase === "break"
                  ? formatClock(breakSecondsLeft)
                  : `${Math.floor(breakDurationSeconds / 60)}분`}
              </p>
              <p className="type-meta mt-4">
                휴식이 끝나면 간단한 띵 소리와 함께 다음 집중 루틴이 자동으로 다시 시작됩니다.
              </p>
            </div>
          </aside>
        </section>

        <AmbientPlayer />
      </div>
    </main>
  );
}
