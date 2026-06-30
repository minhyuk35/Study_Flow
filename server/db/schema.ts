import { relations, sql } from "drizzle-orm";
import {
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const sessionStatusEnum = pgEnum("session_status", [
  "idle",
  "study",
  "break",
  "review",
  "completed",
  "cancelled",
]);

export const ambientThemeEnum = pgEnum("ambient_theme", [
  "forest",
  "rain",
  "cafe",
  "night",
  "aurora",
]);

export const ambientSoundEnum = pgEnum("ambient_sound", [
  "none",
  "rain",
  "lofi",
  "waves",
  "cafe",
]);

export const users = pgTable("users", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  email: text("email").unique(),
  name: text("name"),
  image: text("image"),
  timezone: text("timezone").notNull().default("Asia/Seoul"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const studySessions = pgTable(
  "study_sessions",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: sessionStatusEnum("status").notNull().default("idle"),
    studyDurationMinutes: integer("study_duration_minutes")
      .notNull()
      .default(90),
    breakDurationMinutes: integer("break_duration_minutes")
      .notNull()
      .default(20),
    ambientTheme: ambientThemeEnum("ambient_theme").notNull().default("forest"),
    ambientSound: ambientSoundEnum("ambient_sound").notNull().default("rain"),
    startedAt: timestamp("started_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    studyEndedAt: timestamp("study_ended_at", { withTimezone: true }),
    breakEndedAt: timestamp("break_ended_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    totalReviewCount: integer("total_review_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    userStatusIdx: index("study_sessions_user_status_idx").on(
      table.userId,
      table.status
    ),
  })
);

export const topics = pgTable(
  "topics",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    sessionId: text("session_id")
      .notNull()
      .references(() => studySessions.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    summary: text("summary"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    sessionTitleIdx: uniqueIndex("topics_session_title_idx").on(
      table.sessionId,
      table.title
    ),
  })
);

export const reviews = pgTable(
  "reviews",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    sessionId: text("session_id")
      .notNull()
      .references(() => studySessions.id, { onDelete: "cascade" }),
    topicId: text("topic_id")
      .notNull()
      .references(() => topics.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    outputIndex: integer("output_index").notNull(),
    content: text("content").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    topicOutputIdx: uniqueIndex("reviews_topic_output_idx").on(
      table.topicId,
      table.outputIndex
    ),
  })
);

export const aiQuestions = pgTable(
  "ai_questions",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    sessionId: text("session_id")
      .notNull()
      .references(() => studySessions.id, { onDelete: "cascade" }),
    topicId: text("topic_id")
      .notNull()
      .references(() => topics.id, { onDelete: "cascade" }),
    reviewId: text("review_id").references(() => reviews.id, {
      onDelete: "set null",
    }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    question: text("question").notNull(),
    answer: text("answer").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    sessionCreatedIdx: index("ai_questions_session_created_idx").on(
      table.sessionId,
      table.createdAt
    ),
  })
);

export const aiCache = pgTable(
  "ai_cache",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    topic: text("topic").notNull(),
    normalizedQuestion: text("normalized_question").notNull(),
    keywords: jsonb("keywords").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    answer: text("answer").notNull(),
    hitCount: integer("hit_count").notNull().default(1),
    lastAccessedAt: timestamp("last_accessed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    topicQuestionUniqueIdx: uniqueIndex("ai_cache_topic_question_idx").on(
      table.topic,
      table.normalizedQuestion
    ),
    lastAccessedIdx: index("ai_cache_last_accessed_idx").on(table.lastAccessedAt),
  })
);

export const reviewSchedules = pgTable(
  "review_schedules",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    topicId: text("topic_id")
      .notNull()
      .references(() => topics.id, { onDelete: "cascade" }),
    stageIndex: integer("stage_index").notNull(),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    lastAnswer: text("last_answer"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    topicStageUniqueIdx: uniqueIndex("review_schedules_topic_stage_idx").on(
      table.topicId,
      table.stageIndex
    ),
    userDueIdx: index("review_schedules_user_due_idx").on(
      table.userId,
      table.dueAt
    ),
  })
);

export const usersRelations = relations(users, ({ many }) => ({
  studySessions: many(studySessions),
  topics: many(topics),
  reviews: many(reviews),
  aiQuestions: many(aiQuestions),
  reviewSchedules: many(reviewSchedules),
}));

export const studySessionsRelations = relations(studySessions, ({ one, many }) => ({
  user: one(users, {
    fields: [studySessions.userId],
    references: [users.id],
  }),
  topics: many(topics),
  reviews: many(reviews),
  aiQuestions: many(aiQuestions),
}));

export const topicsRelations = relations(topics, ({ one, many }) => ({
  user: one(users, {
    fields: [topics.userId],
    references: [users.id],
  }),
  session: one(studySessions, {
    fields: [topics.sessionId],
    references: [studySessions.id],
  }),
  reviews: many(reviews),
  aiQuestions: many(aiQuestions),
  reviewSchedules: many(reviewSchedules),
}));

export const reviewsRelations = relations(reviews, ({ one, many }) => ({
  user: one(users, {
    fields: [reviews.userId],
    references: [users.id],
  }),
  session: one(studySessions, {
    fields: [reviews.sessionId],
    references: [studySessions.id],
  }),
  topic: one(topics, {
    fields: [reviews.topicId],
    references: [topics.id],
  }),
  aiQuestions: many(aiQuestions),
}));

export const aiQuestionsRelations = relations(aiQuestions, ({ one }) => ({
  user: one(users, {
    fields: [aiQuestions.userId],
    references: [users.id],
  }),
  session: one(studySessions, {
    fields: [aiQuestions.sessionId],
    references: [studySessions.id],
  }),
  topic: one(topics, {
    fields: [aiQuestions.topicId],
    references: [topics.id],
  }),
  review: one(reviews, {
    fields: [aiQuestions.reviewId],
    references: [reviews.id],
  }),
}));

export const reviewSchedulesRelations = relations(reviewSchedules, ({ one }) => ({
  user: one(users, {
    fields: [reviewSchedules.userId],
    references: [users.id],
  }),
  topic: one(topics, {
    fields: [reviewSchedules.topicId],
    references: [topics.id],
  }),
}));

export type User = typeof users.$inferSelect;
export type StudySession = typeof studySessions.$inferSelect;
export type Topic = typeof topics.$inferSelect;
export type Review = typeof reviews.$inferSelect;
export type AiQuestion = typeof aiQuestions.$inferSelect;
export type AiCache = typeof aiCache.$inferSelect;
export type ReviewSchedule = typeof reviewSchedules.$inferSelect;
