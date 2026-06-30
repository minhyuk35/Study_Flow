import Link from "next/link";
import { desc, eq } from "drizzle-orm";

import { buildGlossaryItems, extractAiDisplayAnswer } from "@/lib/ai-glossary";
import { normalizeQuestion } from "@/lib/utils";
import { getDb } from "@/server/db";
import { aiCache, aiQuestions, topics } from "@/server/db/schema";
import { getCurrentUserIdOrNull } from "@/server/current-user";

type GlossaryRecord = {
  term: string;
  meaning: string;
  updatedAt: string;
  items: {
    id: string;
    topic: string;
    question: string;
    answer: string;
    createdAt: string;
  }[];
};

async function getGlossaryRecords(userId: string): Promise<GlossaryRecord[]> {
  const db = getDb();

  const questionRows = await db
    .select({
      id: aiQuestions.id,
      question: aiQuestions.question,
      answer: aiQuestions.answer,
      createdAt: aiQuestions.createdAt,
      topic: topics.title,
    })
    .from(aiQuestions)
    .innerJoin(topics, eq(aiQuestions.topicId, topics.id))
    .where(eq(aiQuestions.userId, userId))
    .orderBy(desc(aiQuestions.createdAt))
    .limit(60);

  const cacheRows = await db
    .select({
      topic: aiCache.topic,
      normalizedQuestion: aiCache.normalizedQuestion,
      keywords: aiCache.keywords,
    })
    .from(aiCache);

  const cacheMap = new Map(
    cacheRows.map((row) => [
      `${row.topic}::${row.normalizedQuestion}`,
      Array.isArray(row.keywords) ? row.keywords : [],
    ])
  );

  const glossaryMap = new Map<string, GlossaryRecord>();

  for (const row of questionRows) {
    const displayAnswer = extractAiDisplayAnswer(row.answer);
    const normalizedKey = normalizeQuestion(row.question);
    const cacheKeywords = cacheMap.get(`${row.topic}::${normalizedKey}`) ?? [];
    const glossaryItems = buildGlossaryItems({
      keywords: cacheKeywords,
      question: row.question,
      answer: displayAnswer,
      maxItems: 2,
    });

    for (const glossary of glossaryItems) {
      const existing = glossaryMap.get(glossary.term);
      const item = {
        id: row.id,
        topic: row.topic,
        question: row.question,
        answer: displayAnswer,
        createdAt: row.createdAt.toISOString(),
      };

      if (!existing) {
        glossaryMap.set(glossary.term, {
          term: glossary.term,
          meaning: glossary.meaning,
          updatedAt: row.createdAt.toISOString(),
          items: [item],
        });
        continue;
      }

      glossaryMap.set(glossary.term, {
        term: existing.term,
        meaning: existing.meaning,
        updatedAt: existing.updatedAt,
        items: existing.items.some((existingItem) => existingItem.id === item.id)
          ? existing.items
          : [...existing.items, item].slice(0, 4),
      });
    }
  }

  return [...glossaryMap.values()].sort((left, right) =>
    right.updatedAt.localeCompare(left.updatedAt)
  );
}

export default async function GlossaryPage() {
  const userId = await getCurrentUserIdOrNull();

  if (!userId) {
    return (
      <main className="min-h-screen bg-[#081a2b] px-4 py-8 text-white sm:px-5 sm:py-10 md:px-8">
        <div className="page-shell max-w-3xl">
          <header className="border-b border-white/10 pb-8">
            <p className="text-sm font-semibold tracking-[0.28em] text-white/46">
              GLOSSARY ACCESS
            </p>
            <h1 className="type-display mt-5">단어장은 로그인 후 열립니다</h1>
            <p className="type-body mt-6">
              <span className="block">
                이 단어장은 복습 페이지에서 AI에게 질문해 만든 본인 기록만 모아 보여줍니다.
              </span>
              <span className="mt-1 block">
                로그인 후 복습 페이지에서 질문을 남기면 생성된 단어장을 여기서 다시 볼 수 있습니다.
              </span>
            </p>
          </header>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/api/auth/signin"
              className="editor-button editor-button-active"
            >
              로그인 또는 회원가입
            </Link>
            <Link href="/review" className="editor-button">
              복습 페이지로 가기
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const glossaryRecords = await getGlossaryRecords(userId);

  return (
    <main className="min-h-screen bg-[#081a2b] px-4 py-8 text-white sm:px-5 sm:py-10 md:px-8">
      <div className="page-shell">
        <header className="border-b border-white/10 pb-8">
          <h1 className="type-display">
            질문에서 남긴 핵심 단어장
          </h1>
          <p className="type-body mt-6 max-w-[58ch]">
            <span className="block">
              AI에게 물었던 질문에서 정말 중요한 개념만 골라 모읍니다.
            </span>
            <span className="mt-1 block">
              나중에 다시 열어 보고, 어떤 질문과 연결됐는지 바로 확인할 수 있습니다.
            </span>
          </p>
        </header>

        {glossaryRecords.length === 0 ? (
          <section className="border-b border-white/10 py-12">
            <p className="text-2xl font-semibold text-white">
              아직 저장된 단어장이 없습니다.
            </p>
            <p className="type-meta mt-3 max-w-[44ch]">
              복습 페이지에서 AI에게 질문하면 그 질문 기록을 바탕으로 단어장이 쌓입니다.
            </p>
          </section>
        ) : (
          <section className="divide-y divide-white/10">
            {glossaryRecords.map((record) => (
              <article
                key={record.term}
                className="grid gap-8 py-10 lg:grid-cols-[220px_minmax(0,1fr)]"
              >
                <div>
                  <p className="text-3xl font-semibold text-white">
                    {record.term}
                  </p>
                  <p className="type-meta mt-3">{record.meaning}</p>
                </div>

                <div className="space-y-5">
                  {record.items.map((item) => (
                    <div
                      key={item.id}
                      className="border-t border-white/8 pt-5 first:border-t-0 first:pt-0"
                    >
                      <p className="text-sm font-semibold text-white/52">
                        {item.topic}
                      </p>
                      <p className="mt-2 text-lg font-semibold text-white">
                        {item.question}
                      </p>
                      <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-white/72">
                        {item.answer}
                      </p>
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </section>
        )}
      </div>
    </main>
  );
}
