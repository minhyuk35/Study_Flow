"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import {
  ArrowRight,
  BookCheck,
  BookOpenText,
  Layers3,
  LoaderCircle,
  X,
} from "lucide-react";

import {
  AMBIENT_THEME_BACKGROUNDS,
  AMBIENT_THEME_OPTIONS,
} from "@/components/AmbientPlayer";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  getTodayReviewTodosAction,
  submitReviewTodoAction,
} from "@/server/actions/memoryActions";
import {
  TRAINING_LEVELS,
  useStudyStore,
} from "@/store/studyStore";

const THEME_COPY = {
  forest: {
    label: "forest",
  },
  rain: {
    label: "rain",
  },
  cafe: {
    label: "cafe",
  },
  night: {
    label: "night",
  },
  aurora: {
    label: "aurora",
  },
  sunset: {
    label: "sunset",
  },
  ocean: {
    label: "ocean",
  },
  library: {
    label: "library",
  },
  snow: {
    label: "snow",
  },
  ember: {
    label: "ember",
  },
  space: {
    label: "space",
  },
  blossom: {
    label: "blossom",
  },
  lavender: {
    label: "lavender",
  },
  mint: {
    label: "mint",
  },
  peach: {
    label: "peach",
  },
} as const;

const TRAINING_COPY = {
  starter: {
    label: "Starter",
    description: "첫 주는 짧고 확실하게 앉는 습관부터 만듭니다.",
  },
  steady: {
    label: "Steady",
    description: "집중 지속 시간을 한 단계 늘려 안정적인 흐름을 만듭니다.",
  },
  deep: {
    label: "Deep",
    description: "한 단원 이상을 끊기지 않고 밀어보는 단계입니다.",
  },
  master: {
    label: "Master",
    description: "긴 몰입을 유지하는 최종 집중 루틴입니다.",
  },
} as const;

const GARDEN_ROW_LABELS = [
  { label: "월", row: 1 },
  { label: "수", row: 3 },
  { label: "금", row: 5 },
] as const;

const GARDEN_LABEL_WIDTH = 18;
const GARDEN_CELL_SIZE = 8;

function toDayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(date.getDate()).padStart(2, "0")}`;
}

function getWeekStart(date: Date) {
  const next = new Date(date);
  const day = next.getDay();
  const offset = day === 0 ? -6 : 1 - day;

  next.setDate(next.getDate() + offset);
  next.setHours(0, 0, 0, 0);

  return next;
}

function uniqueDays(days: string[]) {
  return [...new Set(days)];
}

function buildGarden(days: string[], year: number) {
  const countMap = days.reduce<Record<string, number>>((acc, key) => {
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});

  const start = getWeekStart(new Date(year, 0, 1));
  const lastWeekStart = getWeekStart(new Date(year, 11, 31));
  const end = new Date(lastWeekStart);

  end.setDate(lastWeekStart.getDate() + 6);

  const weeks: Array<
    Array<{ key: string; count: number; date: Date }>
  > = [];

  for (const cursor = new Date(start); cursor <= end; cursor.setDate(cursor.getDate() + 7)) {
    const week: Array<{ key: string; count: number; date: Date }> = [];

    for (let row = 0; row < 7; row += 1) {
      const current = new Date(cursor);
      current.setDate(cursor.getDate() + row);
      const key = toDayKey(current);

      week.push({
        key,
        count: countMap[key] ?? 0,
        date: current,
      });
    }

    weeks.push(week);
  }

  return weeks;
}

type ReviewTodoItem = {
  id: string;
  topic: string;
  stageIndex: number;
  stageLabel: string;
  dueAt: string;
};

function TodayReviewTodoPopup() {
  const [items, setItems] = useState<ReviewTodoItem[]>([]);
  const [answer, setAnswer] = useState("");
  const [open, setOpen] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, startLoading] = useTransition();
  const [isSubmitting, startSubmitting] = useTransition();

  const currentItem = useMemo(() => items[0] ?? null, [items]);

  useEffect(() => {
    startLoading(async () => {
      const result = await getTodayReviewTodosAction();

      if (result.success) {
        setItems(result.data);
      } else {
        setError(result.message);
      }
    });
  }, []);

  if (isLoading || !open || !currentItem) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/64 px-4 py-6 backdrop-blur-sm md:px-8">
      <div className="page-shell h-full">
        <div className="mx-auto flex h-full max-w-2xl items-center justify-center">
          <section className="w-full rounded-[2rem] border border-white/10 bg-[#081a2b] px-5 py-6 shadow-2xl md:px-8 md:py-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-white/52">오늘의 할 일</p>
                <h2 className="type-title mt-3">망각 곡선 복습 퀴즈</h2>
              </div>

              <button
                type="button"
                className="rounded-full border border-white/10 p-2 text-white/68 transition hover:bg-white/8 hover:text-white"
                onClick={() => setOpen(false)}
                aria-label="복습 팝업 닫기"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="editor-section mt-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-white/52">
                    {currentItem.stageLabel}
                  </p>
                  <p className="mt-2 text-2xl font-semibold text-white">
                    {currentItem.topic}
                  </p>
                </div>

                <span className="editor-chip">{items.length}개 남음</span>
              </div>

              <p className="type-meta mt-4">
                예정 시각{" "}
                {new Intl.DateTimeFormat("ko-KR", {
                  month: "long",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                }).format(new Date(currentItem.dueAt))}
                . 책을 보지 말고 지금 기억나는 핵심만 짧게 적어 보세요.
              </p>

              <textarea
                value={answer}
                onChange={(event) => setAnswer(event.target.value)}
                placeholder="지금 기억나는 핵심을 한두 문장으로 적어 보세요."
                className="editor-textarea mt-6 min-h-44 text-[1rem] leading-8"
              />

              {message ? <p className="mt-3 text-sm text-white/74">{message}</p> : null}
              {error ? <p className="mt-3 text-sm text-rose-300">{error}</p> : null}

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  className="h-11 rounded-full bg-white px-5 text-slate-950 hover:bg-white/88"
                  disabled={isSubmitting}
                  onClick={() => {
                    startSubmitting(async () => {
                      const result = await submitReviewTodoAction({
                        scheduleId: currentItem.id,
                        answer,
                      });

                      if (result.success) {
                        setMessage(result.message);
                        setAnswer("");
                        setItems((prev) => prev.slice(1));

                        if (items.length <= 1) {
                          setTimeout(() => setOpen(false), 900);
                        }
                        return;
                      }

                      setError(result.message);
                    });
                  }}
                >
                  {isSubmitting ? (
                    <>
                      <LoaderCircle className="animate-spin" />
                      제출 중
                    </>
                  ) : (
                    <>
                      <BookCheck />
                      복습 통과하기
                    </>
                  )}
                </Button>

                <Button
                  type="button"
                  variant="secondary"
                  className="h-11 rounded-full bg-white/10 px-5 text-white hover:bg-white/18"
                  onClick={() => setOpen(false)}
                >
                  나중에 보기
                </Button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  const ambientTheme = useStudyStore((state) => state.ambientTheme);
  const setAmbientTheme = useStudyStore((state) => state.setAmbientTheme);
  const trainingLevel = useStudyStore((state) => state.trainingLevel);
  const weeklyCompletedCount = useStudyStore(
    (state) => state.weeklyCompletedCount
  );
  const studyActivity = useStudyStore((state) => state.studyActivity);
  const totalCompletedSessions = useStudyStore(
    (state) => state.totalCompletedSessions
  );
  const setTrainingLevel = useStudyStore((state) => state.setTrainingLevel);

  const currentPlan = TRAINING_LEVELS[trainingLevel];
  const currentTrainingCopy = TRAINING_COPY[currentPlan.key];
  const themeCopy = THEME_COPY[ambientTheme];

  const weeklyCheckInMessage = (() => {
    if (weeklyCompletedCount === 0) return "이번 주 첫 방문을 기다리고 있어요.";
    if (weeklyCompletedCount === 1) return "이번 주 첫 걸음을 뗐어요.";
    if (weeklyCompletedCount === 2) return "이틀째 이어가고 있어요.";
    if (weeklyCompletedCount === 3) return "꾸준히 하고 있어요. 좋은 흐름이에요.";
    if (weeklyCompletedCount === 4) return "이번 주 정말 잘 하고 있어요.";
    if (weeklyCompletedCount === 5) return "거의 매일이에요. 대단해요.";
    return "이번 주를 꽉 채웠어요.";
  })();

  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const availableYears = [
    currentYear,
    currentYear - 1,
    currentYear - 2,
    currentYear - 3,
  ];

  const garden = useMemo(
    () => buildGarden(studyActivity, selectedYear),
    [selectedYear, studyActivity]
  );

  const monthLabels = useMemo(() => {
    const labels: Array<{ label: string; index: number }> = [];
    let previousMonth = -1;

    garden.forEach((week, index) => {
      const firstDate = week[0]?.date;

      if (!firstDate) {
        return;
      }

      const currentMonth = firstDate.getMonth();

      if (currentMonth !== previousMonth) {
        labels.push({
          label: `${currentMonth + 1}월`,
          index,
        });
        previousMonth = currentMonth;
      }
    });

    return labels;
  }, [garden]);

  const currentStreak = useMemo(() => {
    const days = uniqueDays(studyActivity);

    if (days.length === 0) {
      return 0;
    }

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
      day.startsWith(`${selectedYear}-`)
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
  }, [selectedYear, studyActivity]);

  return (
    <main
      className={cn(
        "min-h-screen overflow-x-hidden px-5 py-6 text-white md:px-8",
        AMBIENT_THEME_BACKGROUNDS[ambientTheme]
      )}
    >
      <TodayReviewTodoPopup />

      <div className="page-shell flex flex-col gap-14">
        <section className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_380px] xl:gap-12">
          <div>
            <h1 className="type-display max-w-none">
              <span className="block sm:inline">방해 없이,</span><br></br>
              <span className="block sm:inline">
              오직 공부에만 집중하는 곳
              </span>
            </h1>

            <p className="type-body mt-6">
              <span className="block">
                처음부터 90분을 강요하지 않습니다. 지금 단계에 맞는 루틴으로 시작하고,<br></br>
                성공이 쌓일 때마다 집중 시간을 조금씩 늘립니다.
              </span>
            <div className=" mt-8 flex flex-wrap gap-3">
              <Button
                asChild
                size="lg"
                className="h-12 rounded-full bg-white px-5 text-slate-950 hover:bg-white/80!"
              >
                <Link href="/study">
                  공부 시작하기
                  <ArrowRight />
                </Link>
              </Button>

              <Button
                asChild
                size="lg"
                variant="secondary"
                className="h-12 rounded-full bg-white/10 px-5 text-white hover:bg-white/18"
              >
                <Link href="/review">
                  단원 정리하기
                  <BookOpenText />
                </Link>
              </Button>
            </div>
            </p>

            <br></br>
            <br></br>
            <br></br>

            <div className="mt-7 flex flex-wrap gap-2">
              <span className="editor-chip">
                현재 루틴 {currentPlan.studyMinutes}분 / {currentPlan.breakMinutes}분
              </span>
              <span className="editor-chip">이번 주 {weeklyCompletedCount}일 방문</span>
              <span className="editor-chip">선택 테마 {themeCopy.label}</span>
            </div>


            <div className="editor-section mt-8">
              <div className="grid gap-4 md:grid-cols-3">
                <div>
                  <p className="mt-3 text-lg font-semibold text-white">
                    {currentPlan.studyMinutes}분 집중
                  </p>
                  <p className="type-meta mt-2">
                    종료되면 {currentPlan.breakMinutes}분 휴식으로 이어집니다.
                  </p>
                </div>

                <div>
                  <p className="mt-3 text-lg font-semibold text-white">
                    단원마다 짧게 정리
                  </p>
                  <p className="type-meta mt-2">
                    루틴 중 단원 정리하기에 들어가도 공부 시간은 그대로 포함됩니다.
                  </p>
                </div>

                <div>
                  <p className="mt-3 text-lg font-semibold text-white">
                    누적 {totalCompletedSessions}회
                  </p>
                  <p className="type-meta mt-2">
                    짧아도 쌓인 세션이 늘수록 다음 루틴이 더 선명하게 보입니다.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <aside className="editor-side-rail xl:sticky xl:top-8 xl:self-start">
            <div className="editor-side-rail-icon-row">
              <Layers3 className="editor-side-rail-icon" />
            </div>

            <div className="mt-6 sm:mt-8">
              <h2 className="type-side-title">
                집중력 훈련은
                <br />
                단계적으로 올라갑니다
              </h2>
            </div>

            <div className="editor-list mt-8">
              {TRAINING_LEVELS.map((level, index) => {
                const copy = TRAINING_COPY[level.key];

                return (
                  <div key={level.key} className="py-4">
                    <div className="flex items-baseline justify-between gap-4">
                      <p className="text-lg font-semibold text-white">{copy.label}</p>

                    </div>

                    <p className="mt-2 text-sm text-white/72">
                      {level.studyMinutes}분 공부 / {level.breakMinutes}분 휴식
                    </p>
                    <p className="type-meta mt-2">{copy.description}</p>
                  </div>
                );
              })}
            </div>
          </aside>
        </section>

        <section className="editor-section">
          <div className="grid gap-10 xl:grid-cols-[380px_minmax(0,1fr)] xl:gap-12">
            <aside className="pt-0">
              <h2 className="type-side-title">
                이번 주
                <br />
                {weeklyCompletedCount}일 방문했어요
              </h2>

              <p className="type-body mt-4 max-w-[28ch]">
                <span className="block">{weeklyCheckInMessage}</span>
              </p>

              <div className="editor-list mt-8">
                <div className="py-4">
                  <p className="type-meta">루틴 선택</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {TRAINING_LEVELS.map((level, index) => (
                      <button
                        key={level.key}
                        type="button"
                        onClick={() => setTrainingLevel(index)}
                        className={cn(
                          "editor-button",
                          trainingLevel === index && "editor-button-active"
                        )}
                      >
                        {level.studyMinutes}분
                      </button>
                    ))}
                  </div>
                </div>

                <div className="py-4">
                  <p className="mt-2 text-lg font-semibold text-white">
                    현재 {currentPlan.studyMinutes}분 공부 / {currentPlan.breakMinutes}분 휴식
                  </p>
                  <p className="type-meta mt-2">{currentTrainingCopy.description}</p>
                </div>

                <div className="py-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.24em] text-white/42">
                    스트릭
                  </p>
                  <p className="mt-3 text-2xl font-semibold text-white">
                    {currentStreak}일
                  </p>
                  <p className="type-meta mt-2">
                    {currentStreak === 0 
                      ? "새로운 시작을 준비 중이에요."
                      : currentStreak === 1
                      ? "첫 날을 시작했어요. 화이팅!"
                      : `${currentStreak}일 동안 꾸준히 이어가고 있어요.`}
                  </p>
                </div>

                <div className="py-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.24em] text-white/42">
                    {selectedYear}년 누적
                  </p>
                  <p className="mt-3 text-2xl font-semibold text-white">
                    {yearlySummary.activeDays}일
                  </p>
                  <p className="type-meta mt-2">
                    가장 열심히 한 달은 {yearlySummary.strongestMonthLabel}으로 {yearlySummary.strongestMonthCount}일이에요.
                  </p>
                </div>
              </div>
            </aside>

            <section className="min-w-0">
              <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                <div>
                  <h2 className="type-title">최근 1년 동안의 공부 기록</h2>
                </div>

                <div className="flex flex-wrap gap-2">
                  {availableYears.map((year) => (
                    <button
                      key={year}
                      type="button"
                      onClick={() => setSelectedYear(year)}
                      className={cn(
                        "editor-button",
                        selectedYear === year && "editor-button-active"
                      )}
                    >
                      {year}년
                    </button>
                  ))}
                </div>
              </div>

              <p className="type-body mt-4">
                <span className="block">
                  칸이 진해질수록 그날의 공부 세션이 더 많이 쌓였다는 뜻입니다.
                </span>
                <span className="mt-1 block">
                  빈칸이 있다고 해서 실패는 아닙니다. 중요한 건 다시 돌아오는 용기입니다.
                </span>
              </p>

              <div className="mt-8 max-w-full min-w-0 border border-white/10 px-4 py-4 sm:px-5 sm:py-5">
                <div className="thin-scroll -mx-4 overflow-x-scroll overflow-y-hidden px-4 pb-2 [touch-action:pan-x] md:mx-0 md:overflow-x-visible md:px-0">
                  <div
                    className="inline-grid min-w-max gap-x-1 gap-y-2 align-top"
                    style={{
                      gridTemplateColumns: `${GARDEN_LABEL_WIDTH}px repeat(${garden.length}, ${GARDEN_CELL_SIZE}px)`,
                    }}
                  >
                    <div />

                    {garden.map((_, index) => {
                      const month = monthLabels.find((item) => item.index === index);

                      return (
                        <div
                          key={`month-${index}`}
                          className="text-[10px] text-white/46 sm:text-[11px]"
                        >
                          {month?.label ?? ""}
                        </div>
                      );
                    })}

                    {Array.from({ length: 7 }).map((_, row) => (
                      <div key={`row-${row}`} className="contents">
                        <div className="flex items-center text-[10px] text-white/40 sm:text-[11px]">
                          {GARDEN_ROW_LABELS.find((item) => item.row === row)?.label ?? ""}
                        </div>

                        {garden.map((week, columnIndex) => {
                          const cell = week[row];

                          return (
                            <div
                              key={`${cell.key}-${columnIndex}`}
                              title={`${cell.key} · ${cell.count}회`}
                              style={{
                                width: `${GARDEN_CELL_SIZE}px`,
                                height: `${GARDEN_CELL_SIZE}px`,
                              }}
                              className={cn(
                                "rounded-[3px] border border-white/6",
                                cell.count >= 3
                                  ? "bg-emerald-300"
                                  : cell.count === 2
                                    ? "bg-emerald-400/80"
                                    : cell.count === 1
                                      ? "bg-emerald-500/55"
                                      : "bg-white/10"
                              )}
                            />
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-xs text-white/54">
                  <p>옅음에서 많음으로 갈수록 같은 날에 더 많은 세션이 쌓인 것입니다.</p>

                  <div className="flex items-center gap-2">
                    <span>적음</span>
                    <span className="size-3 rounded-[3px] bg-white/10" />
                    <span className="size-3 rounded-[3px] bg-emerald-500/55" />
                    <span className="size-3 rounded-[3px] bg-emerald-400/80" />
                    <span className="size-3 rounded-[3px] bg-emerald-300" />
                    <span>많음</span>
                  </div>
                </div>
              </div>

              <div className="editor-list mt-8 grid gap-0 md:grid-cols-3 md:[&>*:not(:first-child)]:border-l md:[&>*:not(:first-child)]:border-white/10">
                <div className="py-4 md:pr-5">
                  <p className="mt-2 text-2xl font-semibold text-white">
                    {totalCompletedSessions}회
                  </p>
                  <p className="type-meta mt-2">
                    누적으로 완료한 세션 수입니다.
                  </p>
                </div>

                <div className="py-4 md:px-5">
                  <p className="mt-2 text-2xl font-semibold text-white">
                    {useMemo(() => {
                      const activeDays = uniqueDays(studyActivity).length;
                      const weeks = Math.max(1, Math.ceil(activeDays / 7));
                      return Math.round((activeDays / weeks) * 10) / 10;
                    }, [studyActivity])}일
                  </p>
                  <p className="type-meta mt-2">
                    평균적으로 주당 이 정도 방문하고 있어요.
                  </p>
                </div>

                <div className="py-4 md:pl-5">
                  <p className="mt-2 text-2xl font-semibold text-white">
                    {TRAINING_LEVELS[trainingLevel].studyMinutes}분
                  </p>
                  <p className="type-meta mt-2">
                    현재 선택한 집중 루틴의 길이입니다.
                  </p>
                </div>
              </div>
            </section>
          </div>
        </section>

        <section className="editor-section">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <h2 className="type-title">
                오늘의 공부 분위기를 정합니다.
              </h2>
            </div>
          </div>

          <div className="thin-scroll mt-8 flex gap-4 overflow-x-auto pb-2 sm:gap-5">
            {AMBIENT_THEME_OPTIONS.map((theme) => {
              const ThemeIcon = theme.icon;
              const selected = ambientTheme === theme.value;
              const copy = THEME_COPY[theme.value];

              return (
                <button
                  key={theme.value}
                  type="button"
                  onClick={() => setAmbientTheme(theme.value)}
                  className={cn(
                    "min-w-[220px] border-b border-white/10 pb-4 text-left transition sm:min-w-[240px]",
                    selected ? "text-white" : "text-white/58 hover:text-white"
                  )}
                >
                  <div
                    className={cn(
                      "h-24 w-full rounded-[1.2rem]",
                      AMBIENT_THEME_BACKGROUNDS[theme.value]
                    )}
                  />

                  <div className="mt-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <ThemeIcon className="size-4" />
                      <p className="text-lg font-semibold">{copy.label}</p>
                    </div>

                    <span className="text-[11px] uppercase tracking-[0.24em] text-white/42">
                      {selected ? "현재" : "선택"}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
}
