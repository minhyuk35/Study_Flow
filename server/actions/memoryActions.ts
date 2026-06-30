"use server";

import { and, asc, eq, isNull, lte } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getOrCreateCurrentUserId } from "@/server/current-user";
import { getDb } from "@/server/db";
import { reviewSchedules, topics } from "@/server/db/schema";

const reviewTodoSubmitSchema = z.object({
  scheduleId: z.string().trim().min(1),
  answer: z.string().trim().min(8, "복습 답안은 최소 8자 이상 적어 주세요."),
});

export type ReviewTodoItem = {
  id: string;
  topic: string;
  stageIndex: number;
  stageLabel: string;
  dueAt: string;
};

type ReviewTodoResult =
  | {
      success: true;
      message: string;
      data: ReviewTodoItem[];
    }
  | {
      success: false;
      message: string;
    };

type SubmitReviewTodoResult =
  | {
      success: true;
      message: string;
      mastered: boolean;
      remainingCount: number;
    }
  | {
      success: false;
      message: string;
    };

const STAGE_LABELS: Record<number, string> = {
  1: "1일 복습",
  2: "3일 복습",
  3: "7일 복습",
};

function formatStageLabel(stageIndex: number) {
  return STAGE_LABELS[stageIndex] ?? `${stageIndex}차 복습`;
}

async function getDueReviewTodoItems(userId: string) {
  const db = getDb();
  const now = new Date();

  const rows = await db
    .select({
      id: reviewSchedules.id,
      topic: topics.title,
      stageIndex: reviewSchedules.stageIndex,
      dueAt: reviewSchedules.dueAt,
    })
    .from(reviewSchedules)
    .innerJoin(topics, eq(reviewSchedules.topicId, topics.id))
    .where(
      and(
        eq(reviewSchedules.userId, userId),
        isNull(reviewSchedules.completedAt),
        lte(reviewSchedules.dueAt, now)
      )
    )
    .orderBy(asc(reviewSchedules.dueAt))
    .limit(5);

  return rows.map((row) => ({
    id: row.id,
    topic: row.topic,
    stageIndex: row.stageIndex,
    stageLabel: formatStageLabel(row.stageIndex),
    dueAt: row.dueAt.toISOString(),
  }));
}

export async function getTodayReviewTodosAction(): Promise<ReviewTodoResult> {
  try {
    const userId = await getOrCreateCurrentUserId();
    const items = await getDueReviewTodoItems(userId);

    return {
      success: true,
      message:
        items.length > 0
          ? "오늘 복습할 망각 곡선 퀴즈를 불러왔습니다."
          : "오늘 예정된 복습 퀴즈가 없습니다.",
      data: items,
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "오늘의 복습 퀴즈를 불러오는 중 오류가 발생했습니다.",
    };
  }
}

export async function submitReviewTodoAction(
  input: z.infer<typeof reviewTodoSubmitSchema>
): Promise<SubmitReviewTodoResult> {
  try {
    const parsed = reviewTodoSubmitSchema.parse(input);
    const userId = await getOrCreateCurrentUserId();
    const db = getDb();
    const now = new Date();

    const existing = await db
      .select({
        id: reviewSchedules.id,
        stageIndex: reviewSchedules.stageIndex,
      })
      .from(reviewSchedules)
      .where(
        and(
          eq(reviewSchedules.id, parsed.scheduleId),
          eq(reviewSchedules.userId, userId)
        )
      )
      .limit(1);

    if (!existing[0]) {
      return {
        success: false,
        message: "복습 퀴즈를 찾지 못했습니다.",
      };
    }

    await db
      .update(reviewSchedules)
      .set({
        completedAt: now,
        lastAnswer: parsed.answer,
        updatedAt: now,
      })
      .where(eq(reviewSchedules.id, existing[0].id));

    revalidatePath("/");
    revalidatePath("/profile");

    const remaining = await getDueReviewTodoItems(userId);

    return {
      success: true,
      message:
        existing[0].stageIndex >= 3
          ? "이번 복습까지 통과했습니다. 장기 기억 배지로 넘어갑니다."
          : "오늘 복습 퀴즈를 통과했습니다.",
      mastered: existing[0].stageIndex >= 3,
      remainingCount: remaining.length,
    };
  } catch (error) {
    if (error instanceof z.ZodError) {
      return {
        success: false,
        message: error.issues[0]?.message ?? "복습 답안을 다시 확인해 주세요.",
      };
    }

    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "복습 퀴즈를 제출하는 중 오류가 발생했습니다.",
    };
  }
}
