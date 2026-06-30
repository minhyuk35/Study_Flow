"use client";

import { BookCheck, LoaderCircle, X } from "lucide-react";
import { useEffect, useMemo, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import {
  getTodayReviewTodosAction,
  submitReviewTodoAction,
  type ReviewTodoItem,
} from "@/server/actions/memoryActions";

function formatDueAt(value: string) {
  return new Intl.DateTimeFormat("ko-KR", {
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function TodayReviewTodoPopup() {
  const [items, setItems] = useState<ReviewTodoItem[]>([]);
  const [answer, setAnswer] = useState("");
  const [isOpen, setIsOpen] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [isLoading, startLoadingTransition] = useTransition();

  const currentItem = useMemo(() => items[0] ?? null, [items]);

  useEffect(() => {
    startLoadingTransition(async () => {
      const result = await getTodayReviewTodosAction();

      if (!result.success) {
        setLoadError(result.message);
        return;
      }

      setItems(result.data);
    });
  }, []);

  if (isLoading || !isOpen || !currentItem) {
    return null;
  }

  const handleSubmit = () => {
    startTransition(async () => {
      const result = await submitReviewTodoAction({
        scheduleId: currentItem.id,
        answer,
      });

      if (!result.success) {
        setMessage(result.message);
        return;
      }

      setMessage(result.message);
      setAnswer("");
      setItems((prev) => prev.slice(1));

      if (items.length <= 1) {
        setTimeout(() => setIsOpen(false), 900);
      }
    });
  };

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
                onClick={() => setIsOpen(false)}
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
                예정 시각 {formatDueAt(currentItem.dueAt)}. 책을 보지 말고 지금 기억나는 핵심만 짧게 적어 보세요.
              </p>

              <textarea
                value={answer}
                onChange={(event) => setAnswer(event.target.value)}
                placeholder="지금 기억나는 핵심을 한두 문장으로 적어 보세요."
                className="editor-textarea mt-6 min-h-44 text-[1rem] leading-8"
              />

              {message ? <p className="mt-3 text-sm text-white/74">{message}</p> : null}
              {loadError ? <p className="mt-3 text-sm text-rose-300">{loadError}</p> : null}

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  className="h-11 rounded-full bg-white px-5 text-slate-950 hover:bg-white/88"
                  disabled={isPending}
                  onClick={handleSubmit}
                >
                  {isPending ? (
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
                  onClick={() => setIsOpen(false)}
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
