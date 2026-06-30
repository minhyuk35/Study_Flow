"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

type SavedReviewRecord = {
  id: string;
  sessionId: string;
  topic: string;
  chapterNote: string;
  createdAt: string;
  outputs: [string, string, string];
};

type ReviewArchiveListProps = {
  reviews: SavedReviewRecord[];
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("ko-KR", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function trimPreview(text: string, limit = 84) {
  const normalized = text.replace(/\s+/g, " ").trim();

  if (normalized.length <= limit) {
    return normalized;
  }

  return `${normalized.slice(0, limit).trim()}...`;
}

export function ReviewArchiveList({ reviews }: ReviewArchiveListProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const selectedReview = useMemo(
    () => reviews.find((item) => item.id === selectedId) ?? null,
    [reviews, selectedId]
  );

  useEffect(() => {
    if (!selectedReview) {
      return;
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedId(null);
      }
    };

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [selectedReview]);

  if (reviews.length === 0) {
    return (
      <section className="border-b border-white/10 py-12">
        <p className="text-2xl font-semibold text-white">
          아직 저장된 복습이 없습니다.
        </p>
        <p className="type-meta mt-3 max-w-[44ch]">
          복습 페이지에서 세 문장을 저장하면 여기 목록으로 차곡차곡 쌓입니다.
        </p>
        <Link href="/review" className="editor-button mt-6">
          복습 페이지로 가기
        </Link>
      </section>
    );
  }

  return (
    <>
      <section className="editor-list border-y border-white/10">
        {reviews.map((review) => (
          <button
            key={review.id}
            type="button"
            className="grid w-full gap-4 py-6 text-left transition hover:bg-white/[0.03] md:grid-cols-[160px_minmax(0,1fr)_130px]"
            onClick={() => setSelectedId(review.id)}
          >
            <div className="pr-4">
              <p className="text-sm font-semibold text-white/46">저장 시각</p>
              <p className="mt-2 text-sm leading-7 text-white/68">
                {formatDate(review.createdAt)}
              </p>
            </div>

            <div className="min-w-0 pr-4">
              <p className="text-2xl font-semibold leading-tight text-white">
                {review.topic}
              </p>
              <p className="mt-3 max-w-[64ch] text-sm leading-7 text-white/68">
                {trimPreview(review.chapterNote)}
              </p>
            </div>

            <div className="flex items-start justify-start md:justify-end">
              <span className="editor-button">내용 보기</span>
            </div>
          </button>
        ))}
      </section>

      {selectedReview ? (
        <div className="fixed inset-0 z-50 bg-slate-950/72 px-4 py-6 backdrop-blur-sm md:px-8">
          <div className="page-shell h-full">
            <div className="thin-scroll mx-auto h-full max-w-4xl overflow-y-auto rounded-[2rem] border border-white/10 bg-[#081a2b] px-5 py-6 shadow-2xl md:px-8 md:py-8">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-white/46">저장한 복습</p>
                  <h2 className="type-title mt-3 max-w-[18ch]">
                    {selectedReview.topic}
                  </h2>
                </div>

                <button
                  type="button"
                  className="rounded-full border border-white/10 p-2 text-white/68 transition hover:bg-white/8 hover:text-white"
                  onClick={() => setSelectedId(null)}
                  aria-label="복습 기록 닫기"
                >
                  <X className="size-4" />
                </button>
              </div>

              <p className="type-meta mt-4">{formatDate(selectedReview.createdAt)}</p>

              <section className="editor-section mt-8">
                <p className="text-sm font-semibold text-white/52">챕터 메모</p>
                <p className="mt-4 max-w-[62ch] whitespace-pre-wrap text-base leading-8 text-white/78">
                  {selectedReview.chapterNote}
                </p>
              </section>

              <section className="editor-section mt-8">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-white/52">세 번 적은 문장</p>
                  <Link href="/review" className="editor-button">
                    다시 작성하러 가기
                  </Link>
                </div>

                <div className="mt-6 space-y-6">
                  {selectedReview.outputs.map((output, index) => (
                    <article key={`${selectedReview.id}-${index}`} className="border-t border-white/8 pt-5 first:border-t-0 first:pt-0">
                      <p className="text-sm font-semibold text-white/46">
                        0{index + 1}
                      </p>
                      <p className="mt-3 max-w-[64ch] whitespace-pre-wrap text-lg leading-8 text-white/86">
                        {output}
                      </p>
                    </article>
                  ))}
                </div>
              </section>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
