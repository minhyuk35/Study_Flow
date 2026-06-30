/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { and, desc, eq, isNotNull, isNull, lte, sql } from "drizzle-orm";
import { getServerSession } from "next-auth";

import { authOptions } from "@/lib/auth";
import { getDb } from "@/server/db";
import { reviewSchedules, studySessions, topics, users } from "@/server/db/schema";
import { getOrCreateCurrentUserId } from "@/server/current-user";

async function getProfileData() {
  const db = getDb();
  const session = await getServerSession(authOptions);
  const userId = await getOrCreateCurrentUserId();
  const now = new Date();

  const [userRow] = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      image: users.image,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  const [dueCountRow] = await db
    .select({
      count: sql<number>`count(*)::int`,
    })
    .from(reviewSchedules)
    .where(
      and(
        eq(reviewSchedules.userId, userId),
        isNull(reviewSchedules.completedAt),
        lte(reviewSchedules.dueAt, now)
      )
    );

  const [masteredCountRow] = await db
    .select({
      count: sql<number>`count(*)::int`,
    })
    .from(reviewSchedules)
    .where(
      and(
        eq(reviewSchedules.userId, userId),
        eq(reviewSchedules.stageIndex, 3),
        isNotNull(reviewSchedules.completedAt)
      )
    );

  const [sessionCountRow] = await db
    .select({
      count: sql<number>`count(*)::int`,
    })
    .from(studySessions)
    .where(eq(studySessions.userId, userId));

  const masteredTopics = await db
    .select({
      id: topics.id,
      title: topics.title,
      completedAt: reviewSchedules.completedAt,
    })
    .from(reviewSchedules)
    .innerJoin(topics, eq(reviewSchedules.topicId, topics.id))
    .where(
      and(
        eq(reviewSchedules.userId, userId),
        eq(reviewSchedules.stageIndex, 3),
        isNotNull(reviewSchedules.completedAt)
      )
    )
    .orderBy(desc(reviewSchedules.completedAt))
    .limit(12);

  return {
    user: {
      name: userRow?.name ?? session?.user?.name ?? "Study Flow 사용자",
      email: userRow?.email ?? session?.user?.email ?? "demo@study-efficiency.local",
      image: userRow?.image ?? session?.user?.image ?? null,
    },
    dueCount: dueCountRow?.count ?? 0,
    masteredCount: masteredCountRow?.count ?? 0,
    sessionCount: sessionCountRow?.count ?? 0,
    masteredTopics: masteredTopics.map((item) => ({
      id: item.id,
      title: item.title,
      completedAt: item.completedAt?.toISOString() ?? null,
    })),
  };
}

function formatDate(value: string | null) {
  if (!value) {
    return "";
  }

  return new Intl.DateTimeFormat("ko-KR", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date(value));
}

export default async function ProfilePage() {
  const profile = await getProfileData();
  const initial = profile.user.name.trim().charAt(0) || "S";

  return (
    <main className="min-h-screen bg-[#081a2b] px-5 py-10 text-white md:px-8">
      <div className="page-shell">
        <header className="border-b border-white/10 pb-8">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-4">
              {profile.user.image ? (
                <img
                  src={profile.user.image}
                  alt={profile.user.name}
                  className="size-16 rounded-full border border-white/10 object-cover"
                />
              ) : (
                <div className="flex size-16 items-center justify-center rounded-full border border-white/10 bg-white/6 text-2xl font-semibold text-white">
                  {initial}
                </div>
              )}

              <div>
                <h1 className="type-title">{profile.user.name}</h1>
                <p className="type-meta mt-2">{profile.user.email}</p>
              </div>
            </div>

            <Link href="/" className="editor-button">
              홈으로 돌아가기
            </Link>
          </div>
        </header>

        <section className="editor-section">
          <div className="grid gap-8 md:grid-cols-3">
            <div>
              <p className="text-sm font-semibold text-white/52">장기 기억 배지</p>
              <p className="mt-3 text-4xl font-semibold tracking-tight text-white">
                {profile.masteredCount}
              </p>
              <p className="type-meta mt-3">
                7일 복습까지 통과한 주제 수입니다.
              </p>
            </div>

            <div>
              <p className="text-sm font-semibold text-white/52">오늘 남은 복습</p>
              <p className="mt-3 text-4xl font-semibold tracking-tight text-white">
                {profile.dueCount}
              </p>
              <p className="type-meta mt-3">
                홈에 뜨는 To-do 퀴즈 팝업으로 바로 이어집니다.
              </p>
            </div>

            <div>
              <p className="text-sm font-semibold text-white/52">누적 세션</p>
              <p className="mt-3 text-4xl font-semibold tracking-tight text-white">
                {profile.sessionCount}
              </p>
              <p className="type-meta mt-3">
                저장된 공부 세션 기준으로 누적됩니다.
              </p>
            </div>
          </div>
        </section>

        <section className="editor-section">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <h2 className="type-title">장기 기억 배지 목록</h2>
              <p className="type-body mt-4">
                <span className="block">
                  1일, 3일, 7일 복습 퀴즈를 모두 통과한 주제만 여기 남습니다.
                </span>
              </p>
            </div>

            <Link href="/reviews" className="editor-button">
              복습 기록 보기
            </Link>
          </div>

          {profile.masteredTopics.length === 0 ? (
            <div className="editor-card-soft mt-8">
              <p className="type-meta">
                아직 장기 기억 배지가 없습니다. 복습 저장 후 홈의 To-do 퀴즈를 차례로 통과해 보세요.
              </p>
            </div>
          ) : (
            <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {profile.masteredTopics.map((topic) => (
                <article key={topic.id} className="editor-card-soft">
                  <p className="text-lg font-semibold text-white">{topic.title}</p>
                  <p className="type-meta mt-3">장기 기억화 완료</p>
                  <p className="type-meta mt-1">{formatDate(topic.completedAt)}</p>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
