"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { signIn, useSession } from "next-auth/react";
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  LoaderCircle,
  Lock,
  RotateCcw,
  Sparkles,
  TimerReset,
} from "lucide-react";

import { AiQaSidebar } from "@/components/AiQaSidebar";
import { AMBIENT_THEME_BACKGROUNDS } from "@/components/AmbientPlayer";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  evaluateReviewUnderstandingAction,
  generateReferenceAnswersAction,
  saveReviewAction,
} from "@/server/actions/reviewActions";
import { useStudyStore } from "@/store/studyStore";
import {
  reviewChapterNoteSchema,
  reviewOutputSchema,
  reviewTopicSchema,
} from "@/validations/reviewSchema";

type ReviewFormState = {
  topic: string;
  chapterNote: string;
  outputs: [string, string, string];
};

type LockedState = [boolean, boolean, boolean];
type FieldErrors = Record<string, string[]>;
type UnderstandingAnalysis = {
  score: number;
  good_points: string[];
  bad_points: string[];
  overall_feedback: string;
};
type ReferenceAnswers = {
  answers: [string, string, string];
  sourceTitle: string;
  sourceUrl: string;
  sourceSummary: string;
  sourceLanguage: "ko" | "en";
};

const initialState: ReviewFormState = {
  topic: "",
  chapterNote: "",
  outputs: ["", "", ""],
};

const initialLockedState: LockedState = [false, false, false];

const reviewSteps = [
  {
    title: "첫 번째로 같은 핵심을 다시 적어 보세요.",
    hint: "같은 핵심을 첫 번째로 꺼내 적습니다. 문장을 예쁘게 바꾸는 것보다 떠올리는 게 중요합니다.",
    placeholder:
      "예: 미토콘드리아는 세포가 ATP를 만들 때 중심 역할을 맡는 기관이다.",
  },
  {
    title: "두 번째로 같은 핵심을 다시 적어 보세요.",
    hint: "두 번째도 같은 핵심입니다. 첫 번째와 거의 같아도 괜찮고, 다시 꺼내 적는 데 집중하면 됩니다.",
    placeholder:
      "예: 미토콘드리아는 세포 호흡 과정에서 에너지를 만드는 중심 기관이다.",
  },
  {
    title: "세 번째로 같은 핵심을 다시 적어 보세요.",
    hint: "세 번째도 같은 핵심을 적습니다. 책을 보지 말고 다시 떠올려 적어 보세요.",
    placeholder:
      "예: 미토콘드리아는 세포 안에서 ATP 생산을 담당하는 핵심 기관이다.",
  },
] as const;
const AUTO_SAVE_SCORE_THRESHOLD = 60;

const referenceLabels = ["정의 참고", "예시 참고", "연결 참고"] as const;

function buildBaseFieldErrors(state: ReviewFormState) {
  const nextErrors: FieldErrors = {};
  const topicResult = reviewTopicSchema.safeParse(state.topic);
  const noteResult = reviewChapterNoteSchema.safeParse(state.chapterNote);

  if (!topicResult.success) {
    nextErrors.topic = topicResult.error.issues.map((issue) => issue.message);
  }

  if (!noteResult.success) {
    nextErrors.chapterNote = noteResult.error.issues.map(
      (issue) => issue.message
    );
  }

  return nextErrors;
}

function mergeFieldErrors(
  currentErrors: FieldErrors,
  nextErrors: FieldErrors,
  keysToClear: string[]
) {
  const merged = { ...currentErrors };

  for (const key of keysToClear) {
    delete merged[key];
  }

  for (const [key, value] of Object.entries(nextErrors)) {
    merged[key] = value;
  }

  return merged;
}

function getUnderstandingLevel(score: number): "높음" | "중간" | "낮음" {
  if (score >= 80) {
    return "높음";
  }

  if (score >= 55) {
    return "중간";
  }

  return "낮음";
}

function getUnderstandingTone(level: ReturnType<typeof getUnderstandingLevel>) {
  if (level === "높음") {
    return "text-emerald-300";
  }

  if (level === "중간") {
    return "text-amber-200";
  }

  return "text-rose-200";
}

export default function ReviewPage() {
  const { status } = useSession();
  const ambientTheme = useStudyStore((state) => state.ambientTheme);
  const sessionId = useStudyStore((state) => state.sessionId);
  const phase = useStudyStore((state) => state.phase);
  const isRunning = useStudyStore((state) => state.isRunning);
  const breakSecondsLeft = useStudyStore((state) => state.breakSecondsLeft);
  const recordStudyDay = useStudyStore((state) => state.recordStudyDay);
  const focusLockActive = useStudyStore((state) => state.focusLockActive);

  const [form, setForm] = useState<ReviewFormState>(initialState);
  const [lockedOutputs, setLockedOutputs] =
    useState<LockedState>(initialLockedState);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [serverMessage, setServerMessage] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<UnderstandingAnalysis | null>(null);
  const [referenceAnswers, setReferenceAnswers] =
    useState<ReferenceAnswers | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isEvaluating, startEvaluatingTransition] = useTransition();
  const [isGeneratingReference, startReferenceTransition] = useTransition();
  const [hasAutoSaved, setHasAutoSaved] = useState(false);
  const [hasConfirmedBase, setHasConfirmedBase] = useState(false);

  const isStudyingWhileWriting = phase === "study";
  const isBreakWhileWriting = phase === "break";
  const baseLocked = lockedOutputs.some(Boolean);
  const allLocked = lockedOutputs.every(Boolean);
  const canConfirmBase =
    form.topic.trim().length >= 3 && form.chapterNote.trim().length >= 8;
  const hasOpenedOutputs = hasConfirmedBase || baseLocked;
  const activeOutputIndex = hasOpenedOutputs
    ? lockedOutputs.findIndex((locked) => !locked)
    : -1;
  const currentOutputIndex = activeOutputIndex === -1 ? 0 : activeOutputIndex;
  const currentStep = reviewSteps[Math.min(currentOutputIndex, reviewSteps.length - 1)];
  const currentOutputValue =
    activeOutputIndex >= 0 ? form.outputs[activeOutputIndex] : "";
  const understandingLevel = analysis ? getUnderstandingLevel(analysis.score) : null;

  if (status === "loading") {
    return (
      <main
        className={cn(
          "min-h-screen px-5 py-6 text-white md:px-8",
          AMBIENT_THEME_BACKGROUNDS[ambientTheme]
        )}
      >
        <div className="page-shell flex min-h-[calc(100vh-3rem)] items-center justify-center">
          <div className="editor-card max-w-xl text-center">
            <p className="text-2xl font-semibold text-white">세션 확인 중</p>
            <p className="type-body mt-4 max-w-none">
              로그인 상태를 확인한 뒤 복습 화면을 열고 있습니다.
            </p>
          </div>
        </div>
      </main>
    );
  }

  if (status !== "authenticated") {
    return (
      <main
        className={cn(
          "min-h-screen px-5 py-6 text-white md:px-8",
          AMBIENT_THEME_BACKGROUNDS[ambientTheme]
        )}
      >
          <div className="page-shell flex min-h-[calc(100vh-3rem)] items-center justify-center">
            <div className="editor-card max-w-2xl">
              <p className="text-sm font-semibold tracking-[0.28em] text-white/46">
                REVIEW ACCESS
              </p>
              <div className="mt-5 font-heading font-semibold leading-[0.95] tracking-[-0.05em] text-white">
                <p className="text-[clamp(2.2rem,5vw,4.4rem)]">복습 기능은</p>
                <p className="mt-2 whitespace-nowrap text-[clamp(1.9rem,4.2vw,3.8rem)]">
                  로그인 후 열립니다
                </p>
              </div>
              <p className="type-body mt-6 max-w-[56ch]">
                <span className="block">
                  타이머와 루틴 시작은 로그인 없이 사용할 수 있습니다.
              </span>
              <span className="mt-1 block">
                복습 작성, 이해도 분석, 자동 저장, AI 질문은 로그인 또는 회원가입 후에만 사용할 수 있습니다.
              </span>
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Button
                type="button"
                className="h-11 rounded-full bg-white px-5 text-slate-950 hover:bg-white/88"
                onClick={() => signIn("google", { callbackUrl: "/review" })}
              >
                로그인 또는 회원가입
              </Button>
              <Button
                asChild
                type="button"
                variant="secondary"
                className="h-11 rounded-full bg-white/10 px-5 text-white hover:bg-white/18"
              >
                <Link href="/study">
                  <ArrowLeft />
                  루틴 화면으로 돌아가기
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const resetOutputFlow = () => {
    setLockedOutputs(initialLockedState);
    setAnalysis(null);
    setReferenceAnswers(null);
    setHasAutoSaved(false);
    setFieldErrors((prev) =>
      Object.fromEntries(
        Object.entries(prev).filter(
          ([key]) => key !== "topic" && key !== "chapterNote"
        )
      )
    );
    setForm((prev) => ({
      ...prev,
      outputs: ["", "", ""],
    }));
  };

  const handleTopicChange = (value: string) => {
    if (baseLocked) {
      return;
    }

    setHasConfirmedBase(false);
    setForm((prev) => ({ ...prev, topic: value }));
    setFieldErrors((prev) => mergeFieldErrors(prev, {}, ["topic"]));
    setServerMessage(null);
    resetOutputFlow();
  };

  const handleChapterNoteChange = (value: string) => {
    if (baseLocked) {
      return;
    }

    setHasConfirmedBase(false);
    setForm((prev) => ({ ...prev, chapterNote: value }));
    setFieldErrors((prev) => mergeFieldErrors(prev, {}, ["chapterNote"]));
    setServerMessage(null);
    resetOutputFlow();
  };

  const handleOutputChange = (index: number, value: string) => {
    if (lockedOutputs[index]) {
      return;
    }

    setForm((prev) => {
      const nextOutputs = [...prev.outputs] as ReviewFormState["outputs"];
      nextOutputs[index] = value;
      return { ...prev, outputs: nextOutputs };
    });

    setFieldErrors((prev) => mergeFieldErrors(prev, {}, [`outputs.${index}`]));
    setServerMessage(null);
    setHasAutoSaved(false);
  };

  const handleConfirmBase = () => {
    const baseErrors = buildBaseFieldErrors(form);

    if (Object.keys(baseErrors).length > 0) {
      setFieldErrors((prev) =>
        mergeFieldErrors(prev, baseErrors, ["topic", "chapterNote"])
      );
      setHasConfirmedBase(false);
      setServerMessage("핵심 주제와 챕터 메모를 먼저 확인해 주세요.");
      return;
    }

    setFieldErrors((prev) =>
      mergeFieldErrors(prev, {}, ["topic", "chapterNote"])
    );
    setHasConfirmedBase(true);
    setServerMessage("입력을 확인했습니다. 아래에서 같은 핵심을 세 번 반복해 적어 보세요.");
  };

  const handleConfirmOutput = (index: number) => {
    const baseErrors = buildBaseFieldErrors(form);

    if (!hasOpenedOutputs || Object.keys(baseErrors).length > 0) {
      setFieldErrors((prev) =>
        mergeFieldErrors(prev, baseErrors, ["topic", "chapterNote"])
      );
      setServerMessage("먼저 핵심 주제와 챕터 메모를 입력하고 확인해 주세요.");
      return;
    }

    if (index > 0 && !lockedOutputs[index - 1]) {
      setServerMessage("앞 문장을 먼저 확인한 뒤 다음 문장으로 넘어가 주세요.");
      return;
    }

    const outputResult = reviewOutputSchema.safeParse(form.outputs[index]);

    if (!outputResult.success) {
      setFieldErrors((prev) =>
        mergeFieldErrors(
          prev,
          {
            [`outputs.${index}`]: outputResult.error.issues.map(
              (issue) => issue.message
            ),
          },
          [`outputs.${index}`]
        )
      );
      setServerMessage(`${index + 1}번째 문장을 다시 확인해 주세요.`);
      return;
    }

    setAnalysis(null);
    setReferenceAnswers(null);
    setFieldErrors((prev) =>
      mergeFieldErrors(prev, {}, ["topic", "chapterNote", `outputs.${index}`])
    );

    setLockedOutputs((prev) => {
      const next = [...prev] as LockedState;
      next[index] = true;
      return next;
    });

    if (index < 2) {
      setServerMessage(
        `${index + 1}번째 문장을 고정했습니다. ${index + 2}번째 문장을 이어서 적어 보세요.`
      );
      return;
    }

    setServerMessage(
      "세 번째 문장을 고정했습니다. 이해도 분석과 함께 복습 내용을 자동 저장하고 있습니다."
    );

    startEvaluatingTransition(async () => {
      const result = await evaluateReviewUnderstandingAction({
        studySessionId: sessionId || undefined,
        topic: form.topic,
        chapterNote: form.chapterNote,
        outputs: form.outputs,
      });

      if (!result.success) {
        setFieldErrors(result.fieldErrors ?? {});
        setServerMessage(result.message);
        return;
      }

      setAnalysis(result.data);

      if (result.data.score < AUTO_SAVE_SCORE_THRESHOLD) {
        setHasAutoSaved(false);
        setServerMessage(
          `이해도 ${result.data.score}점으로 자동 저장 기준인 ${AUTO_SAVE_SCORE_THRESHOLD}점에 못 미쳤습니다. 다시 입력으로 세 문장을 다시 써 보세요.`
        );
        return;
      }

      setIsSaving(true);
      try {
        const saveResult = await saveReviewAction({
          studySessionId: sessionId || undefined,
          topic: form.topic,
          chapterNote: form.chapterNote,
          outputs: form.outputs,
        });

        if (!saveResult.success) {
          setFieldErrors(saveResult.fieldErrors ?? {});
          setServerMessage(saveResult.message);
          return;
        }

        recordStudyDay();
        setHasAutoSaved(true);
        setServerMessage(
          `이해도 ${result.data.score}점으로 자동 저장 기준을 넘겨 복습 내용이 저장되었습니다.`
        );
        setServerMessage("이해도 분석과 함께 복습 내용이 자동 저장되었습니다.");
        setServerMessage(
          `이해도 ${result.data.score}점으로 자동 저장 기준을 넘겨 복습 내용이 저장되었습니다.`
        );
      } finally {
        setIsSaving(false);
      }
    });

    startReferenceTransition(async () => {
      const result = await generateReferenceAnswersAction({
        studySessionId: sessionId || undefined,
        topic: form.topic,
        chapterNote: form.chapterNote,
        outputs: form.outputs,
      });

      if (!result.success) {
        setServerMessage(result.message);
        return;
      }

      setReferenceAnswers(result.data);
    });
  };

  const handleResetOutputs = () => {
    setHasConfirmedBase(true);
    setServerMessage(null);
    resetOutputFlow();
  };

  return (
    <main
      className={cn(
        "min-h-screen px-5 py-6 text-white md:px-8",
        AMBIENT_THEME_BACKGROUNDS[ambientTheme]
      )}
    >
      <div className="page-shell grid gap-10 xl:grid-cols-[minmax(0,1fr)_380px] xl:gap-12">
        <section>
          <h1 className="type-display max-w-none">
            <span className="block sm:inline">1 In & 3 Out</span>
            <span className="block sm:ml-[0.22em] sm:inline">읽지 말고 꺼내기</span>
          </h1>

          <p className="type-body mt-6">
            <span className="block">
              주제와 메모를 먼저 적고, 같은 핵심 개념을 책 없이 세 번 반복해서 적어 보세요.
            </span>
            <span className="mt-1 block">
              완벽하지 않아도 됩니다. 중요한 건 핵심을 기억 속에서 세 번 다시 꺼내는 것입니다.
            </span>
          </p>

          <div className="editor-card mt-7 sm:mt-8">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="text-2xl font-semibold text-white">
                  {phase === "completed"
                    ? "세션 완료"
                    : isStudyingWhileWriting
                      ? "공부 중 정리 작성"
                      : isBreakWhileWriting
                        ? "휴식 중 정리 작성"
                        : "복습 진행 중"}
                </p>
                <p className="type-meta mt-2 max-w-[58ch]">
                  {isStudyingWhileWriting
                    ? "Study에서 바로 들어와도 공부 타이머는 계속 흐릅니다."
                    : isBreakWhileWriting
                      ? `현재는 쉬는 시간입니다. 남은 휴식은 ${String(
                          Math.floor(breakSecondsLeft / 60)
                        ).padStart(2, "0")}:${String(
                          breakSecondsLeft % 60
                        ).padStart(2, "0")} 입니다.`
                      : "복습 단계로 이동한 상태입니다."}
                </p>
                <p className="type-meta mt-1 max-w-[58ch]">
                  {focusLockActive
                    ? "포커스 모드에서는 이 페이지에서도 다른 메뉴 없이 루틴 메인 화면으로만 돌아갈 수 있습니다."
                    : "첫 번째 확인을 누르는 순간 주제와 메모도 함께 잠겨 흐름이 고정됩니다."}
                </p>
              </div>

              <Button
                asChild
                variant="secondary"
                className="h-11 rounded-full bg-white text-slate-950 hover:bg-white/88"
              >
                <Link href="/study">
                  <ArrowLeft />
                  루틴 메인으로 돌아가기
                </Link>
              </Button>
            </div>
          </div>

          <form
            className="editor-section mt-8"
            onSubmit={(event) => {
              event.preventDefault();
            }}
          >
            <div className="grid gap-5 xl:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)]">
              <section className="editor-card">
                <label htmlFor="topic" className="text-sm font-semibold text-white/74">
                  핵심 주제
                </label>
                <input
                  id="topic"
                  value={form.topic}
                  onChange={(event) => handleTopicChange(event.target.value)}
                  placeholder="예: 미토콘드리아는 ATP 합성과 어떤 관계가 있는가"
                  className="editor-field mt-3 text-[1.02rem] font-semibold leading-7 md:text-[1.08rem]"
                  disabled={baseLocked}
                />
                <p className="type-meta mt-4">
                  단원을 대표하는 질문이나 핵심 문장을 한 줄로 적어 두세요.
                </p>
                {(fieldErrors.topic ?? []).map((error) => (
                  <p key={error} className="mt-2 text-sm text-rose-300">
                    {error}
                  </p>
                ))}
              </section>

              <section className="editor-card">
                <label
                  htmlFor="chapter-note"
                  className="text-sm font-semibold text-white/74"
                >
                  챕터 메모
                </label>
                <textarea
                  id="chapter-note"
                  value={form.chapterNote}
                  onChange={(event) => handleChapterNoteChange(event.target.value)}
                  placeholder="헷갈린 지점이나 중요하다고 느낀 문장을 짧게 메모해 두세요."
                  className="editor-textarea mt-3 min-h-32 text-[0.98rem] leading-7"
                  disabled={baseLocked}
                />
                <p className="type-meta mt-4">
                  내가 중요하다 생각하는 단어 또는 핵심을 메모해주세요.
                </p>
                {(fieldErrors.chapterNote ?? []).map((error) => (
                  <p key={error} className="mt-2 text-sm text-rose-300">
                    {error}
                  </p>
                ))}
              </section>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <p className="type-meta max-w-[60ch]">
                핵심 주제와 챕터 메모를 먼저 입력해야 아래 반복 입력이 열립니다.
              </p>

              <Button
                type="button"
                className="h-11 rounded-full bg-white px-4 text-[13px] text-slate-950 hover:bg-white/88 sm:px-5 sm:text-sm"
                onClick={handleConfirmBase}
                disabled={baseLocked || isEvaluating || isSaving || !canConfirmBase}
              >
                <CheckCircle2 />
                입력 확인
              </Button>
            </div>

            {hasOpenedOutputs ? (
              <div className="editor-section mt-8 sm:mt-10">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xl font-semibold text-white">
                      같은 핵심 세 번 반복해서 적기
                    </p>
                    <p className="type-meta mt-2 max-w-[60ch]">
                      같은 핵심을 세 번 다시 적습니다. 한 번 확인할 때마다 다음 칸으로 넘어가고, 이미 확인한 문장은 다시 수정되지 않습니다.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="editor-chip">
                      {lockedOutputs.filter(Boolean).length} / 3 단계 완료
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-10 rounded-full px-3 text-[13px] text-white/76 hover:bg-white/8 hover:text-white sm:px-4 sm:text-sm"
                      onClick={handleResetOutputs}
                      disabled={isEvaluating || isSaving || isGeneratingReference}
                    >
                      <RotateCcw />
                      다시 입력
                    </Button>
                  </div>
                </div>

                <p className="type-meta mt-3 max-w-[60ch]">
                  다시 입력을 누르면 주제와 챕터 메모는 그대로 두고, 세 문장만 모두 비워 다시 쓸 수 있습니다.
                </p>

                <div className="mt-5 grid gap-4 xl:grid-cols-[minmax(0,1fr)_260px]">
                  <section className="editor-card">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-white/52">
                          0{Math.min(currentOutputIndex + 1, 3)}
                        </p>
                        <p className="mt-3 text-xl font-semibold text-white">
                          {allLocked ? "세 문장 확인이 끝났습니다." : currentStep.title}
                        </p>
                      </div>
                      <span className="rounded-full bg-white/8 px-2.5 py-1 text-[11px] font-semibold text-white/72 sm:px-3 sm:text-xs">
                        {allLocked ? "완료" : `${currentOutputIndex + 1}번째 반복`}
                      </span>
                    </div>

                    <p className="type-meta mt-4">
                      {allLocked
                        ? "세 번 모두 같은 핵심을 반복해서 적었습니다. 아래 결과를 확인하거나 다시 입력할 수 있습니다."
                        : currentStep.hint}
                    </p>

                    <textarea
                      value={currentOutputValue}
                      onChange={(event) =>
                        activeOutputIndex >= 0 &&
                        handleOutputChange(activeOutputIndex, event.target.value)
                      }
                      placeholder={currentStep.placeholder}
                      className="editor-textarea mt-5 min-h-[18rem] text-[0.96rem] leading-7 sm:mt-6 sm:min-h-[22rem] sm:text-[1rem] sm:leading-8"
                      disabled={activeOutputIndex < 0 || allLocked}
                    />

                    {activeOutputIndex >= 0
                      ? (fieldErrors[`outputs.${activeOutputIndex}`] ?? []).map((error) => (
                          <p key={error} className="mt-2 text-sm text-rose-300">
                            {error}
                          </p>
                        ))
                      : null}

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                      <p className="type-meta">
                        최소 20자 이상. 세 번 모두 같은 핵심을 반복해서 적고, 문장이 거의 같아도 괜찮습니다.
                      </p>

                      {allLocked ? (
                        <span className="inline-flex items-center gap-2 rounded-full bg-emerald-300/14 px-3 py-2 text-sm font-semibold text-emerald-200">
                          <Lock className="size-4" />
                          세 번 모두 확인 완료
                        </span>
                      ) : (
                        <Button
                          type="button"
                          className="h-11 rounded-full bg-white px-4 text-[13px] text-slate-950 hover:bg-white/88 sm:px-5 sm:text-sm"
                          disabled={activeOutputIndex < 0 || isEvaluating || isSaving}
                          onClick={() =>
                            activeOutputIndex >= 0 && handleConfirmOutput(activeOutputIndex)
                          }
                        >
                          <CheckCircle2 />
                          확인하고 다음으로
                        </Button>
                      )}
                    </div>
                  </section>

                  <section className="editor-card-soft">
                    <p className="text-sm font-semibold text-white/52">반복 진행</p>
                    <div className="mt-4 space-y-3">
                      {reviewSteps.map((step, index) => {
                        const isLocked = lockedOutputs[index];
                        const isCurrent = !isLocked && activeOutputIndex === index;

                        return (
                          <div
                            key={step.title}
                            className="border-t border-white/8 pt-4 first:border-t-0 first:pt-0"
                          >
                            <div className="flex items-center justify-between gap-3">
                              <p className="text-sm font-semibold text-white">
                                0{index + 1}번째 반복
                              </p>
                              <span
                                className={cn(
                                  "text-xs font-semibold",
                                  isLocked
                                    ? "text-emerald-200"
                                    : isCurrent
                                      ? "text-white/82"
                                      : "text-white/40"
                                )}
                              >
                                {isLocked ? "완료" : isCurrent ? "작성 중" : "대기"}
                              </span>
                            </div>
                            <p className="type-meta mt-2">{step.hint}</p>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                </div>
              </div>
            ) : (
              <div className="editor-card-soft mt-8 sm:mt-10">
                <p className="text-lg font-semibold text-white">
                  입력 확인 후 반복 쓰기가 열립니다
                </p>
                <p className="type-meta mt-3 max-w-[58ch]">
                  핵심 주제와 챕터 메모를 먼저 적고 입력 확인을 누르면, 아래에서 같은 핵심을 세 번 반복해 적을 수 있습니다.
                </p>
              </div>
            )}

            {analysis ? (
              <section className="editor-card mt-8">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-white/52">
                      이해도 분석
                    </p>
                    <p
                      className={cn(
                        "mt-3 text-3xl font-semibold",
                        understandingLevel && getUnderstandingTone(understandingLevel)
                      )}
                    >
                      이해도 {understandingLevel}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="type-meta">자동 판정 점수</p>
                    <p className="mt-2 text-2xl font-semibold text-white">
                      {analysis.score}
                      <span className="ml-1 text-base text-white/48">/ 100</span>
                    </p>
                  </div>
                </div>

                <p className="type-body mt-6">
                  <span className="block">{analysis.overall_feedback}</span>
                </p>

                <div className="mt-6 grid gap-4 lg:grid-cols-2 sm:mt-8 sm:gap-5">
                  <div className="editor-card-soft">
                    <p className="text-sm font-semibold text-white">좋았던 점</p>
                    <ul className="mt-4 space-y-2 text-sm leading-7 text-white/74">
                      {analysis.good_points.map((item) => (
                        <li key={item}>• {item}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="editor-card-soft">
                    <p className="text-sm font-semibold text-white">다음에 보완할 점</p>
                    <ul className="mt-4 space-y-2 text-sm leading-7 text-white/74">
                      {analysis.bad_points.map((item) => (
                        <li key={item}>• {item}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </section>
            ) : null}

            {referenceAnswers ? (
              <section className="editor-card mt-8">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-white/52">모범 답안</p>
                    <p className="mt-3 text-3xl font-semibold text-white">
                      웹 자료를 바탕으로 정리했습니다
                    </p>
                  </div>

                  {!focusLockActive ? (
                    <a
                      href={referenceAnswers.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="editor-button"
                    >
                      출처 보기
                      <ExternalLink className="size-3.5" />
                    </a>
                  ) : null}
                </div>

                <p className="type-body mt-6">
                  <span className="block">
                    참고 자료: {referenceAnswers.sourceTitle}
                    {referenceAnswers.sourceLanguage === "en" ? " (영문 자료)" : ""}
                  </span>
                  <span className="mt-1 block">{referenceAnswers.sourceSummary}</span>
                </p>

                <div className="mt-6 grid gap-4 lg:grid-cols-3 sm:mt-8 sm:gap-5">
                  {referenceAnswers.answers.map((answer, index) => (
                    <div key={referenceLabels[index]} className="editor-card-soft">
                      <p className="text-sm font-semibold text-white/52">
                        {referenceLabels[index]}
                      </p>
                      <p className="mt-4 text-base leading-8 text-white/84">
                        {answer}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {serverMessage ? (
              <div className="editor-card-soft mt-6">
                <p className="type-meta text-white/82">{serverMessage}</p>
              </div>
            ) : null}

            <div className="editor-section mt-6 flex flex-wrap items-center gap-2.5 sm:mt-8 sm:gap-3">
              {!focusLockActive && (isStudyingWhileWriting || isBreakWhileWriting) && (
                <Button
                  asChild
                  type="button"
                  size="lg"
                  variant="secondary"
                  className="h-11 rounded-full bg-white/10 px-4 text-[13px] text-white hover:bg-white/18 sm:h-12 sm:px-5 sm:text-sm"
                >
                  <Link href="/study">
                    <TimerReset />
                    공부 계속하기
                  </Link>
                </Button>
              )}

              {isEvaluating ? (
                <span className="editor-chip">
                  <LoaderCircle className="size-3.5 animate-spin" />
                  이해도 분석 중
                </span>
              ) : null}

              {isSaving ? (
                <span className="editor-chip">
                  <LoaderCircle className="size-3.5 animate-spin" />
                  자동 저장 중
                </span>
              ) : null}

              {isGeneratingReference ? (
                <span className="editor-chip">
                  <LoaderCircle className="size-3.5 animate-spin" />
                  웹 자료 기반 모범 답안 불러오는 중
                </span>
              ) : null}

              <span className="editor-chip">
                <Sparkles className="size-3.5" />
                세 문장을 모두 잠그면 분석과 모범 답안이 열리고 자동 저장됩니다
              </span>

              {hasAutoSaved ? (
                <span className="editor-chip">오늘 복습 자동 저장 완료</span>
              ) : null}

              <p className="type-meta">
                세션 ID {sessionId ?? "없음"} · {isRunning ? "타이머 진행 중" : "타이머 정지"}
              </p>
            </div>
          </form>
        </section>

        <div className="xl:sticky xl:top-8 xl:self-start">
          <AiQaSidebar
            topic={form.topic}
            outputs={form.outputs.map((output, index) =>
              lockedOutputs[index] ? output : ""
            )}
            studySessionId={sessionId ?? undefined}
            allowGlossaryNavigation={!focusLockActive}
          />
        </div>
      </div>
    </main>
  );
}
