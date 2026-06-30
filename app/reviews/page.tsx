import { desc, eq } from "drizzle-orm";

import { ReviewArchiveList } from "@/components/ReviewArchiveList";
import { getDb } from "@/server/db";
import { reviews, topics } from "@/server/db/schema";
import { getOrCreateCurrentUserId } from "@/server/current-user";

type ReviewArchiveRecord = {
  id: string;
  sessionId: string;
  topic: string;
  chapterNote: string;
  createdAt: string;
  outputs: [string, string, string];
};

async function getSavedReviews(): Promise<ReviewArchiveRecord[]> {
  const db = getDb();
  const userId = await getOrCreateCurrentUserId();

  const rows = await db
    .select({
      topicId: topics.id,
      sessionId: topics.sessionId,
      topic: topics.title,
      chapterNote: topics.summary,
      updatedAt: topics.updatedAt,
      outputIndex: reviews.outputIndex,
      content: reviews.content,
    })
    .from(topics)
    .innerJoin(reviews, eq(reviews.topicId, topics.id))
    .where(eq(topics.userId, userId))
    .orderBy(desc(topics.updatedAt), reviews.outputIndex);

  const grouped = new Map<string, ReviewArchiveRecord>();

  for (const row of rows) {
    const existing = grouped.get(row.topicId);

    if (!existing) {
      const outputs: [string, string, string] = ["", "", ""];
      outputs[row.outputIndex - 1] = row.content;

      grouped.set(row.topicId, {
        id: row.topicId,
        sessionId: row.sessionId,
        topic: row.topic,
        chapterNote: row.chapterNote ?? "",
        createdAt: row.updatedAt.toISOString(),
        outputs,
      });
      continue;
    }

    const nextOutputs = [...existing.outputs] as [string, string, string];
    nextOutputs[row.outputIndex - 1] = row.content;
    grouped.set(row.topicId, {
      ...existing,
      outputs: nextOutputs,
    });
  }

  return [...grouped.values()];
}

export default async function ReviewsPage() {
  const savedReviews = await getSavedReviews();

  return (
    <main className="min-h-screen bg-[#081a2b] px-4 py-8 text-white sm:px-5 sm:py-10 md:px-8">
      <div className="page-shell">
        <header className="border-b border-white/10 pb-8">
          <h1 className="type-display">
            저장한 복습 다시 보기
          </h1>
          <p className="type-body mt-6 max-w-[60ch]">
            <span className="block">
              주제와 메모, 그리고 세 번 다시 쓴 문장을 목록으로 모았습니다.
            </span>
            <span className="mt-1 block">
              항목을 누르면 팝업으로 열려서 예전에 어떻게 정리했는지 바로 확인할 수 있습니다.
            </span>
          </p>
        </header>

        <ReviewArchiveList reviews={savedReviews} />
      </div>
    </main>
  );
}
