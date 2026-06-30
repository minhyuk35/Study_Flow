"use client";

import Link from "next/link";
import {
  BookOpen,
  Bot,
  LoaderCircle,
  MessageSquareMore,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState, useTransition } from "react";

import {
  buildGlossaryItems,
  extractAiDisplayAnswer,
  type GlossaryItem,
} from "@/lib/ai-glossary";
import { cn } from "@/lib/utils";
import {
  askAiQuestionAction,
  getDailyAiQuestionUsageAction,
} from "@/server/actions/reviewActions";
import { Button } from "@/components/ui/button";

type AiQaSidebarProps = {
  topic: string;
  outputs: string[];
  studySessionId?: string;
  className?: string;
  allowGlossaryNavigation?: boolean;
};

type ConversationItem = {
  id: string;
  question: string;
  answer: string;
  createdAt: string;
  glossary: GlossaryItem[];
};

type GlossaryBucket = {
  term: string;
  meaning: string;
  conversationIds: string[];
};

type DailyUsage = {
  used: number;
  limit: number;
  remaining: number;
};

const quickPrompts = [
  "방금 적은 문장에서 제일 중요한 의미만 다시 풀어 줘",
  "헷갈리는 개념 하나만 비교해서 짧게 설명해 줘",
];

function buildGlossaryBuckets(conversation: ConversationItem[]) {
  const glossaryMap = new Map<string, GlossaryBucket>();

  for (const item of conversation) {
    for (const glossary of item.glossary) {
      const existing = glossaryMap.get(glossary.term);

      if (!existing) {
        glossaryMap.set(glossary.term, {
          term: glossary.term,
          meaning: glossary.meaning,
          conversationIds: [item.id],
        });
        continue;
      }

      glossaryMap.set(glossary.term, {
        term: glossary.term,
        meaning: existing.meaning,
        conversationIds: [...new Set([...existing.conversationIds, item.id])],
      });
    }
  }

  return [...glossaryMap.values()];
}

export function AiQaSidebar({
  topic,
  outputs,
  studySessionId,
  className,
  allowGlossaryNavigation = true,
}: AiQaSidebarProps) {
  const [question, setQuestion] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [conversation, setConversation] = useState<ConversationItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [selectedTerm, setSelectedTerm] = useState<string | null>(null);
  const [dailyUsage, setDailyUsage] = useState<DailyUsage>({
    used: 0,
    limit: 3,
    remaining: 3,
  });
  const [isPending, startTransition] = useTransition();
  const [isUsagePending, startUsageTransition] = useTransition();

  const usableOutputs = useMemo(
    () => outputs.map((value) => value.trim()).filter(Boolean),
    [outputs]
  );

  const glossaryBuckets = useMemo(
    () => buildGlossaryBuckets(conversation),
    [conversation]
  );

  const selectedGlossary = useMemo(
    () =>
      selectedTerm
        ? glossaryBuckets.find((item) => item.term === selectedTerm) ?? null
        : null,
    [glossaryBuckets, selectedTerm]
  );

  const relatedConversation = useMemo(() => {
    if (!selectedGlossary) {
      return [];
    }

    const relatedIds = new Set(selectedGlossary.conversationIds);
    return conversation.filter((item) => relatedIds.has(item.id));
  }, [conversation, selectedGlossary]);

  useEffect(() => {
    startUsageTransition(async () => {
      const result = await getDailyAiQuestionUsageAction();
      if (result.success) {
        setDailyUsage(result.data);
      }
    });
  }, []);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [isOpen]);

  const submitQuestion = (nextQuestion: string) => {
    const normalizedQuestion = nextQuestion.trim();

    if (!normalizedQuestion) {
      setErrorMessage("질문을 먼저 적어 주세요.");
      return;
    }

    if (dailyUsage.remaining <= 0) {
      setErrorMessage("오늘 AI 질문은 3번까지입니다. 내일 다시 물어보세요.");
      return;
    }

    startTransition(async () => {
      setErrorMessage(null);

      const result = await askAiQuestionAction({
        studySessionId,
        topic,
        question: normalizedQuestion,
        contextOutputs: usableOutputs,
      });

      if (!result.success) {
        setErrorMessage(result.message);
        if (result.usage) {
          setDailyUsage(result.usage);
        }
        return;
      }

      const displayAnswer = extractAiDisplayAnswer(result.answer);

      const glossary = buildGlossaryItems({
        keywords: result.keywords,
        question: normalizedQuestion,
        answer: displayAnswer,
        maxItems: 2,
      });

      setConversation((prev) => [
        {
          id: crypto.randomUUID(),
          question: normalizedQuestion,
          answer: displayAnswer,
          createdAt: result.createdAt,
          glossary,
        },
        ...prev,
      ]);
      setDailyUsage(result.usage);
      setSelectedTerm(glossary[0]?.term ?? null);
      setQuestion("");
      setIsOpen(true);
    });
  };

  return (
    <>
      <aside className={cn("editor-side-rail", className)}>
        <div className="editor-side-rail-icon-row">
          <Bot className="editor-side-rail-icon" />
        </div>

        <div className="mt-8">
          <h2 className="type-side-title">
            단어의 의미 & 뜻만 
            <br />
            질문해주세요.
          </h2>
        </div>

        <div className="editor-card mt-8">
          <p className="text-lg font-semibold text-white">
            {topic.trim() || "아직 주제가 없습니다"}
          </p>
          <p className="type-meta mt-3">
            {usableOutputs.length === 3
              ? "세 문장을 모두 잠근 뒤 물으면 문맥에 맞춰 더 정확하게 설명합니다."
              : "지금도 질문할 수 있지만, 세 문장을 잠근 뒤가 더 정확합니다."}
          </p>
        </div>

        <div className="editor-card mt-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-white">오늘 질문</p>
            <span className="editor-chip">
              {isUsagePending ? "불러오는 중" : `${dailyUsage.used}/${dailyUsage.limit}`}
            </span>
          </div>
          <p className="type-meta mt-3">
            하루에 최대 3번만 물을 수 있습니다. 남은 횟수는 {dailyUsage.remaining}번입니다.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            {quickPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                className="editor-button"
                disabled={dailyUsage.remaining <= 0}
                onClick={() => {
                  setQuestion(prompt);
                  setIsOpen(true);
                }}
              >
                <Sparkles className="size-3.5" />
                {prompt}
              </button>
            ))}
          </div>
        </div>

        <div className="editor-card mt-5">
          <p className="text-sm font-semibold text-white">질문 입력</p>
          <p className="type-meta mt-3">
            {allowGlossaryNavigation
              ? "짧게 물어도 됩니다. 오늘 저장된 단어는 따로 모아볼 수 있습니다."
              : "짧게 물어도 됩니다. 루틴이 끝날 때까지는 이 화면 안에서만 확인합니다."}
          </p>

          <div className="mt-5 flex flex-wrap gap-3">
            <Button
              type="button"
              className="h-11 rounded-full bg-white px-5 text-slate-950 hover:bg-white/88"
              disabled={dailyUsage.remaining <= 0}
              onClick={() => setIsOpen(true)}
            >
              <MessageSquareMore />
              AI에게 질문하기
            </Button>

            {allowGlossaryNavigation ? (
              <Button
                asChild
                type="button"
                variant="secondary"
                className="h-11 rounded-full bg-white/10 px-5 text-white hover:bg-white/18"
              >
                <Link href="/glossary">
                  <BookOpen />
                  단어장 모아보기
                </Link>
              </Button>
            ) : null}
          </div>
        </div>
      </aside>

      {isOpen ? (
        <div className="fixed inset-0 z-50 bg-slate-950/68 px-4 py-6 backdrop-blur-sm md:px-8">
          <div className="page-shell h-full">
            <div className="grid h-full overflow-hidden rounded-[2rem] border border-white/10 bg-[#081a2b] shadow-2xl xl:grid-cols-[minmax(0,1fr)_320px]">
              <section className="thin-scroll overflow-y-auto px-5 py-5 md:px-8 md:py-7">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-white/52">AI 코치</p>
                    <h3 className="type-title mt-3">
                      개념만 짚고
                      <br />
                      짧고 정확하게 다시 설명합니다
                    </h3>
                  </div>

                  <button
                    type="button"
                    className="rounded-full border border-white/10 p-2 text-white/68 transition hover:bg-white/8 hover:text-white"
                    onClick={() => setIsOpen(false)}
                    aria-label="AI 팝업 닫기"
                  >
                    <X className="size-4" />
                  </button>
                </div>

                <div className="editor-card mt-8">
                  <div className="flex items-center justify-between gap-3">
                    <label
                      htmlFor="ai-question"
                      className="text-sm font-semibold text-white"
                    >
                      질문 입력
                    </label>
                    <span className="editor-chip">
                      오늘 {dailyUsage.used}/{dailyUsage.limit}
                    </span>
                  </div>

                  <textarea
                    id="ai-question"
                    value={question}
                    onChange={(event) => setQuestion(event.target.value)}
                    placeholder="예: 블랙박스 테스트가 뭐야"
                    className="editor-textarea mt-3 min-h-32"
                  />

                  {errorMessage ? (
                    <p className="mt-2 text-sm text-rose-300">{errorMessage}</p>
                  ) : null}

                  <div className="mt-5 flex flex-wrap gap-2">
                    {quickPrompts.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        className="editor-button"
                        disabled={dailyUsage.remaining <= 0}
                        onClick={() => setQuestion(prompt)}
                      >
                        <Sparkles className="size-3.5" />
                        {prompt}
                      </button>
                    ))}
                  </div>

                  <Button
                    type="button"
                    className="mt-5 h-11 rounded-full bg-white px-5 text-slate-950 hover:bg-white/88"
                    disabled={isPending || dailyUsage.remaining <= 0}
                    onClick={() => submitQuestion(question)}
                  >
                    {isPending ? (
                      <>
                        <LoaderCircle className="animate-spin" />
                        답변 생성 중
                      </>
                    ) : (
                      <>
                        <MessageSquareMore />
                        AI에게 질문하기
                      </>
                    )}
                  </Button>
                </div>

                <div className="editor-section mt-8">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xl font-semibold text-white">질문 기록</p>
                    <p className="type-meta">{conversation.length}개</p>
                  </div>

                  <div className="mt-6 space-y-4">
                    {conversation.length === 0 ? (
                      <div className="editor-card-soft">
                        <p className="type-meta">
                          아직 질문 기록이 없습니다. 막힌 개념만 짧게 물어보면 됩니다.
                        </p>
                      </div>
                    ) : null}

                    {conversation.map((item) => (
                      <article key={item.id} className="editor-card-soft">
                        <p className="text-sm font-semibold text-white">
                          {item.question}
                        </p>
                        <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-white/76">
                          {item.answer}
                        </p>
                      </article>
                    ))}
                  </div>
                </div>
              </section>

              <aside className="thin-scroll overflow-y-auto border-t border-white/10 px-5 py-5 xl:border-l xl:border-t-0 xl:px-6 xl:py-7">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-white/52">단어장</p>
                  {allowGlossaryNavigation ? (
                    <Link
                      href="/glossary"
                      className="text-sm text-white/52 transition hover:text-white"
                    >
                      전체 보기
                    </Link>
                  ) : null}
                </div>

                <div className="mt-5 flex flex-wrap gap-2">
                  {glossaryBuckets.length === 0 ? (
                    <p className="type-meta">질문을 보내면 단어장이 여기 쌓입니다.</p>
                  ) : null}

                  {glossaryBuckets.map((item) => (
                    <button
                      key={item.term}
                      type="button"
                      className={cn(
                        "editor-button",
                        selectedTerm === item.term && "editor-button-active"
                      )}
                      onClick={() => setSelectedTerm(item.term)}
                    >
                      {item.term}
                    </button>
                  ))}
                </div>

                {selectedGlossary ? (
                  <div className="editor-card mt-7">
                    <p className="text-lg font-semibold text-white">
                      {selectedGlossary.term}
                    </p>
                    <p className="type-meta mt-3">{selectedGlossary.meaning}</p>
                  </div>
                ) : null}

                <div className="editor-section mt-7">
                  <p className="text-sm font-semibold text-white">이전 질문 보기</p>
                  <div className="mt-4 space-y-4">
                    {selectedTerm && relatedConversation.length === 0 ? (
                      <div className="editor-card-soft">
                        <p className="type-meta">
                          아직 이 단어와 연결된 질문 기록이 없습니다.
                        </p>
                      </div>
                    ) : null}

                    {!selectedTerm ? (
                      <div className="editor-card-soft">
                        <p className="type-meta">
                          단어를 하나 누르면 그 단어가 들어간 이전 질문과 답변을 보여줍니다.
                        </p>
                      </div>
                    ) : null}

                    {relatedConversation.map((item) => (
                      <article key={item.id} className="editor-card-soft">
                        <p className="text-sm font-semibold text-white">
                          {item.question}
                        </p>
                        <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-white/74">
                          {item.answer}
                        </p>
                      </article>
                    ))}
                  </div>
                </div>
              </aside>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
