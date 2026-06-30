import { z } from "zod";

export const reviewTopicSchema = z
  .string()
  .trim()
  .min(3, "핵심 주제는 최소 3자 이상 입력해 주세요.")
  .max(120, "핵심 주제는 120자 이하로 적어 주세요.");

export const reviewChapterNoteSchema = z
  .string()
  .trim()
  .min(8, "챕터 메모는 최소 8자 이상 적어 주세요.")
  .max(400, "챕터 메모는 400자 이하로 적어 주세요.");

export const reviewOutputSchema = z
  .string()
  .trim()
  .min(20, "각 문장은 최소 20자 이상 작성해 주세요.")
  .max(2000, "각 문장은 2000자 이하로 작성해 주세요.");

export const reviewOutputsTupleSchema = z.tuple([
  reviewOutputSchema,
  reviewOutputSchema,
  reviewOutputSchema,
]);

export const reviewFormSchema = z.object({
  studySessionId: z.string().trim().optional(),
  topic: reviewTopicSchema,
  chapterNote: reviewChapterNoteSchema,
  outputs: reviewOutputsTupleSchema,
});

export const understandingAnalysisSchema = z.object({
  studySessionId: z.string().trim().optional(),
  topic: reviewTopicSchema,
  chapterNote: reviewChapterNoteSchema,
  outputs: reviewOutputsTupleSchema,
});

export const referenceAnswerSchema = z.object({
  studySessionId: z.string().trim().optional(),
  topic: reviewTopicSchema,
  chapterNote: reviewChapterNoteSchema,
  outputs: reviewOutputsTupleSchema,
});

export const aiQuestionSchema = z.object({
  studySessionId: z.string().trim().optional(),
  reviewId: z.string().trim().optional(),
  topic: z.string().trim().max(120, "핵심 주제는 120자 이하로 적어 주세요.").optional(),
  question: z
    .string()
    .trim()
    .min(1, "질문은 한 문장만 적어도 됩니다. 비워 두지만 말아 주세요.")
    .max(1000, "질문은 1000자 이하로 작성해 주세요."),
  contextOutputs: z
    .array(z.string().trim().max(2000))
    .max(3, "복습 문장은 최대 3개까지만 전달할 수 있습니다.")
    .default([]),
});

export type ReviewFormValues = z.infer<typeof reviewFormSchema>;
export type UnderstandingAnalysisValues = z.infer<
  typeof understandingAnalysisSchema
>;
export type ReferenceAnswerValues = z.infer<typeof referenceAnswerSchema>;
export type AiQuestionValues = z.infer<typeof aiQuestionSchema>;
