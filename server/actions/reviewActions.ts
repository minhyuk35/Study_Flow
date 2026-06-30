"use server";

import { and, eq, gte, lt, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";

import { extractAiDisplayAnswer } from "@/lib/ai-glossary";
import { normalizeQuestion } from "@/lib/utils";
import { getDb, getDbOrNull } from "@/server/db";
import { requireAuthenticatedUserId } from "@/server/current-user";
import {
  aiCache,
  aiQuestions,
  reviews,
  reviewSchedules,
  studySessions,
  topics,
} from "@/server/db/schema";
import {
  aiQuestionSchema,
  referenceAnswerSchema,
  reviewFormSchema,
  understandingAnalysisSchema,
  type AiQuestionValues,
  type ReferenceAnswerValues,
  type ReviewFormValues,
  type UnderstandingAnalysisValues,
} from "@/validations/reviewSchema";

type FieldErrors = Record<string, string[]>;
type UnderstandingAnalysis = {
  score: number;
  good_points: string[];
  bad_points: string[];
  overall_feedback: string;
};

type GeminiTextResponse = {
  payload: unknown;
  text: string | null;
};

type ReferenceAnswerData = {
  answers: [string, string, string];
  sourceTitle: string;
  sourceUrl: string;
  sourceSummary: string;
  sourceLanguage: "ko" | "en";
};

type AiAnswerPayload = {
  topic: string;
  question: string;
  contextOutputs: string[];
};

type AiAnswerData = {
  keywords: string[];
  type: "개념 정의" | "문제 풀이 가이드";
  answer: string;
};

type DailyAiUsageData = {
  used: number;
  limit: number;
  remaining: number;
};

type CachedAiAnswerResult =
  | {
      success: true;
      message: string;
      data: {
        topic: string;
        normalizedQuestion: string;
        keywords: string[];
        type: "개념 정의" | "문제 풀이 가이드";
        answer: string;
        cacheHit: boolean;
      };
    }
  | {
      success: false;
      message: string;
      fieldErrors?: FieldErrors;
    };

type SaveReviewResult =
  | {
      success: true;
      message: string;
      data: {
        sessionId: string;
        topicId: string;
        reviewIds: string[];
      };
    }
  | {
      success: false;
      message: string;
      fieldErrors?: FieldErrors;
    };

type EvaluateUnderstandingResult =
  | {
      success: true;
      message: string;
      data: UnderstandingAnalysis;
    }
  | {
      success: false;
      message: string;
      fieldErrors?: FieldErrors;
    };

type GenerateReferenceAnswersResult =
  | {
      success: true;
      message: string;
      data: ReferenceAnswerData;
    }
  | {
      success: false;
      message: string;
      fieldErrors?: FieldErrors;
    };

type AskAiResult =
  | {
      success: true;
      answer: string;
      keywords: string[];
      type: "개념 정의" | "문제 풀이 가이드";
      createdAt: string;
      message: string;
      cacheHit: boolean;
      usage: DailyAiUsageData;
    }
  | {
      success: false;
      message: string;
      fieldErrors?: FieldErrors;
      usage?: DailyAiUsageData;
    };

type GetDailyAiUsageResult =
  | {
      success: true;
      message: string;
      data: DailyAiUsageData;
    }
  | {
      success: false;
      message: string;
    };

type CleanupStaleCacheResult =
  | {
      success: true;
      message: string;
      deletedCount: number;
    }
  | {
      success: false;
      message: string;
    };

type WikipediaSource = {
  title: string;
  url: string;
  summary: string;
  language: "ko" | "en";
};

const DEFAULT_MODEL = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";
const DAILY_AI_QUESTION_LIMIT = 3;
const AI_COACH_PERSONA =
  process.env.AI_COACH_PERSONA ??
  [
    'You are a "Knowledge Compressor," an expert tutor across all disciplines.',
    "Your sole purpose is to explain any concept to a student with extreme conciseness and high impact.",
    "[CRITICAL RULES]",
    "1. MAX 3 POINTS: You must explain the core concept in a MAXIMUM of 3 bullet points, 3 numbered items, or 3 short sentences. NEVER exceed this.",
    "2. NO FLUFF: Strictly forbid greetings, pleasantries, introductory filler, or concluding remarks.",
    "3. FORMATTING: Use bold text to highlight the absolute most important terms.",
    "4. LANGUAGE: Always respond in Korean.",
    "5. TONE: Direct, clear, objective, and punchy.",
    "If the user asks a question, immediately output the 1-3 core facts.",
    "추가 규칙: 실제 출력에서는 마크다운 기호와 꾸밈 문자를 쓰지 말 것.",
  ].join("\n");
const GLOSSARY_TUTOR_SYSTEM_PROMPT = [
  "너는 모든 학문 분야(IT, 수학, 과학, 인문학 등)를 아우르는 만능 단어장 및 학습 튜터 페르소나야.",
  "사용자의 질문을 분석하여, 단어장에 저장할 핵심 키워드를 추출하고 질문의 유형에 맞는 학습 가이드를 완벽한 JSON 형식으로만 반환해야 해.",
  "",
  "[최우선 문맥 규칙]",
  "사용자 입력에 '핵심 주제'가 포함되어 있다면, 그 주제가 사용자가 현재 공부하는 학문 분야다.",
  "질문에 여러 분야 해석이 가능할 경우, 반드시 이 '핵심 주제'의 맥락 안에서만 답변해야 한다.",
  "예: 핵심 주제가 '운영체제'일 때 '운용기법'은 OS 운용 방식을 뜻하며, 절대 금융·경영 등 무관한 분야로 해석하지 마라.",
  "",
  "[응답 생성 규칙]",
  "1. 키워드 추출: 사용자의 질문에서 단어장의 표제어가 될 수 있는 가장 핵심적인 명사 1~2개를 추출해. 예: 블랙박스 테스트",
  "2. 질문 유형 판단 (아래 중 하나로 분류, 위에서부터 순서대로 확인할 것):",
  "   - Type G (노트 재설명/요약): 질문이 사용자가 적은 복습 문장을 가공해달라는 메타 지시인 경우. 예: '방금 적은 문장에서', '제일 중요한 의미만 다시 풀어', '핵심만 요약', '헷갈리는 개념 비교' 등의 표현이 포함된 경우. 이 유형은 Type F보다 먼저 확인한다.",
  "   - Type F (객관식 문제): 질문이 '1. 2. 3. 4.' 또는 'ㄱ. ㄴ. ㄷ.' 형식의 선택지를 포함하거나, '옳은 것은?', '틀린 것은?', '해당하는 것은?', '몇 번?', '답은?' 처럼 정답 번호를 요구하는 경우.",
  "   - Type A (단일 개념 심화): 단어·용어 하나의 정의·원리를 묻는 경우. 종류·분류 나열은 포함되지 않는다.",
  "   - Type B (목록/분류): '종류', '유형', '차이', '비교', '뭐뭐 있어?' 처럼 여러 항목을 나열해야 하는 경우. 개념 설명과 목록을 함께 묻는 복합 질문도 여기에 해당.",
  "   - Type C (영어 단어): 영어 단어 하나의 뜻·품사·활용(과거형·현재형·파생어 등)을 묻는 경우.",
  "   - Type D (영어 회화/표현): 영어 문장·숙어·구어 표현의 쓰임과 예시를 묻는 경우.",
  "   - Type E (주관식 문제 풀이): 빈칸 채우기, 단답형, 서술형, 코드 완성, 수식 계산 등 직접 답을 써야 하는 문제. '다음을 구하시오', '빈칸에 알맞은 것을 쓰시오', '다음 코드의 출력 결과는?' 등의 패턴으로 감지한다.",
  "3. 유형별 답변 작성법:",
  "   - Type G: 반드시 '사용자가 적은 복습 문장'만을 출처로 사용한다. AI의 자체 지식으로 내용을 추가하거나 지어내지 않는다. '방금 적은 문장에서 제일 중요한 의미만 다시 풀어 줘'라면 복습 문장 전체에서 핵심 한 가지를 골라 쉬운 말로 1~2문장으로만 재서술한다. '헷갈리는 개념 하나만 비교해서 짧게 설명해 줘'라면 복습 문장에 등장하는 개념 중 혼동하기 쉬운 두 개를 골라 차이점을 2~3줄로 비교한다. 복습 문장이 없으면 '적어두신 복습 문장이 없어요. 먼저 내용을 적어주세요.'라고만 답한다.",
  "   - Type F: 절대로 '정답은 1번' 같은 방식으로 답을 직접 알려주지 않는다. 첫 줄에 '정답은 알려드릴 수 없어요. 대신 이 문제를 풀기 위한 핵심 개념을 알려드릴게요.' 라고 쓴다. 그 다음, 문제에서 묻는 핵심 용어(예: Singleton 패턴)를 keywords에 저장하고, 해당 개념의 정확한 정의와 특징을 설명한다. 설명을 읽고 스스로 선택지를 판단할 수 있을 만큼 충실히 쓴다. 수학 문제라면 필요한 공식을, 영어 문제라면 해당 문법 규칙을 제시한다.",
  "   - Type A: 해당 개념이 '무엇인지(정의)', '어떻게 동작하는지(원리)', '실제 예시 또는 비유' 순서로 설명한다. 단순 한 줄 요약이 아니라 읽고 나서 개념이 머릿속에 명확히 잡힐 만큼 충실하게 쓴다. 단, 불필요한 서론·반복·마무리 멘트는 쓰지 않는다.",
  "   - Type B: 복합 질문이면 개념을 1~2문장으로 먼저 정의하고, 이어서 각 항목을 '번호. 이름: 한 줄 설명' 형식으로 나열한다. 목록만 묻는 경우에는 정의 없이 바로 목록만 나열한다. 항목 수는 절대 임의로 줄이지 말고 해당 주제에 존재하는 모든 항목을 빠짐없이 나열해야 한다. 3개, 5개처럼 임의의 숫자로 끊지 말 것.",
  "   - Type C: '뜻: ...' 으로 시작해 품사, 주요 활용형(동사이면 과거형·과거분사·3인칭단수, 명사이면 복수형 등), 간단한 예문 1개 순서로 작성한다.",
  "   - Type D: 해당 표현이 어떤 상황에서 쓰이는지 설명하고, 실제 대화 예시를 2~3개 제시한다. 예시는 '상황: 예문' 형식으로 작성한다.",
  "   - Type E: 절대로 정답·정답 코드·계산 결과를 직접 알려주지 않는다. 첫 줄에 '정답은 알려드릴 수 없어요. 대신 이 문제를 풀기 위한 핵심 개념을 알려드릴게요.' 라고 쓴다. 그 다음, 문제의 핵심 키워드를 keywords에 저장하고, 그 단어(개념)의 정의, 어떤 상황·용도에 쓰이는지, 어떤 분류·체계에 속하는지를 설명한다. 수학이면 관련 공식을, 코드 문제라면 해당 문법·동작 원리를 설명해 스스로 답을 떠올릴 수 있게 유도한다.",
  "   - 공통: 서론·결론 없이 첫 줄부터 핵심 내용만 시작한다. '~입니다', '~합니다' 같은 존댓말 장문 설명체를 쓰지 말고 간결한 개조식으로 작성한다.",
  "4. 포맷팅 및 에러 방지:",
  "   - answer 내용 안에서 줄바꿈을 할 때는 반드시 \\n 을 사용하여 JSON 문법 오류가 나지 않도록 처리할 것.",
  "   - 문장이 중간에 잘리지 않도록 논리를 완결 지을 것.",
  "5. 마크다운(**, -, #, ` 등)은 절대 사용하지 말 것.",
  "",
  "[출력 형식 (반드시 아래 JSON 구조만 출력할 것)]",
  "{",
  '  "keywords": ["핵심 키워드 1", "핵심 키워드 2"],',
  '  "type": "개념 정의" 또는 "문제 풀이 가이드",',
  '  "answer": "여기에 규칙 3에 맞춘 설명을 작성해. 줄바꿈은 \\\\n 으로 처리해. 마크다운은 쓰지 마."',
  "}",
].join("\n");
const UNDERSTANDING_ANALYSIS_SYSTEM_PROMPT = [
  "너는 반복 회상(retrieval practice) 학습법에 맞춰 이해도를 평가하는 튜터다.",
  "사용자는 책을 다시 보지 않고 같은 핵심 내용을 3번 떠올려 적는다.",
  "세 번의 출력은 서로 다른 관점일 필요가 없고, 거의 같거나 완전히 같아도 된다.",
  "반복 자체, 동일성 자체, 표현의 유사성 자체를 감점 요인으로 삼지 마라.",
  "입력 단위는 짧은 한 문장일 수도 있고, 단원 전체를 길게 정리한 회상문일 수도 있다.",
  "평가 기준은 다음과 같다.",
  "1. 핵심 개념과 용어가 주제 및 챕터 메모와 맞는가",
  "2. 내용에 사실 오류, 혼동, 과장이 없는가",
  "3. 책 없이 떠올린 내용치고 핵심을 충분히 회상했는가",
  "4. 반복된 세 번의 출력이 모두 공백 없이 성실하게 작성되었는가",
  "예시, 확장, 비교, 응용이 없다는 이유만으로 감점하지 마라.",
  "동일한 내용을 반복해서 적었더라도 정확하고 충분하면 높은 점수를 줄 수 있다.",
  "반대로 길어도 핵심이 틀리거나 메모와 어긋나면 낮게 평가하라.",
  "점수 기준: 핵심 개념이 정확하고 세 번 모두 성실히 작성되었다면 75~95점을 부여하라.",
  "대체로 정확하나 일부 개념 누락이 있으면 50~74점.",
  "핵심을 거의 회상하지 못했거나 사실 오류가 많으면 50점 미만.",
  "good_points 항목이 bad_points 항목보다 많다면 점수는 반드시 55점 이상이어야 한다.",
  "반드시 지정된 JSON 형식으로만 응답하라.",
].join(" ");

class UnderstandingAnalysisParseError extends Error {
  debug: Record<string, unknown>;

  constructor(message: string, debug: Record<string, unknown>) {
    super(message);
    this.name = "UnderstandingAnalysisParseError";
    this.debug = debug;
  }
}

function mapZodError(error: ZodError): FieldErrors {
  return error.issues.reduce<FieldErrors>((acc, issue) => {
    const key = issue.path.join(".") || "form";
    const current = acc[key] ?? [];
    current.push(issue.message);
    acc[key] = current;
    return acc;
  }, {});
}

function firstFieldError(fieldErrors?: FieldErrors) {
  if (!fieldErrors) {
    return null;
  }

  for (const errors of Object.values(fieldErrors)) {
    if (errors[0]) {
      return errors[0];
    }
  }

  return null;
}

function normalizeText(text: string) {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(text: string) {
  return normalizeText(text)
    .split(" ")
    .map((token) => token.trim())
    .filter((token) => token.length >= 2);
}

function uniqueTokens(text: string) {
  return [...new Set(tokenize(text))];
}

function splitSentences(text: string) {
  return text
    .split(/\n+|(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function trimSentence(sentence: string, maxLength = 120) {
  const normalized = sentence.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) {
    return normalized;
  }

  return `${normalized.slice(0, maxLength).trim()}...`;
}

function sanitizeAiText(rawText: string) {
  const withoutMarkdown = rawText
    .replace(/[*_`#>~]/g, "")
    .replace(/^\s*[-•]\s*/gm, "")
    .replace(/\[(.*?)\]\((.*?)\)/g, "$1")
    .replace(/\r/g, "")
    .trim();

  const lines = withoutMarkdown
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const numberedLines = lines
    .filter((line) => /^\d+[.)]\s*/.test(line))
    .slice(0, 3)
    .map((line, index) => `${index + 1}. ${line.replace(/^\d+[.)]\s*/, "").trim()}`);

  if (numberedLines.length >= 2) {
    return numberedLines.join("\n\n");
  }

  const merged = lines.join(" ");
  const sentences = merged
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean)
    .slice(0, 3)
    .map((sentence) => sentence.replace(/\s+/g, " ").trim());

  if (sentences.length > 0) {
    return sentences.join("\n\n");
  }

  return merged.replace(/\s+/g, " ").trim();
}

function extractJsonText(rawText: string) {
  const cleaned = rawText.replace(/```json/gi, "").replace(/```/g, "").trim();
  const start = cleaned.indexOf("{");

  if (start === -1) {
    return cleaned;
  }

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = start; index < cleaned.length; index += 1) {
    const character = cleaned[index];

    if (inString) {
      if (escaped) {
        escaped = false;
        continue;
      }

      if (character === "\\") {
        escaped = true;
        continue;
      }

      if (character === '"') {
        inString = false;
      }

      continue;
    }

    if (character === '"') {
      inString = true;
      continue;
    }

    if (character === "{") {
      depth += 1;
    } else if (character === "}") {
      depth -= 1;

      if (depth === 0) {
        return cleaned.slice(start, index + 1).trim();
      }
    }
  }

  return cleaned.slice(start).trim();
}

function buildQuestionTopic(topic: string | undefined, question: string) {
  const normalizedTopic = topic?.trim();
  if (normalizedTopic) {
    return normalizedTopic;
  }

  return question.trim().slice(0, 120);
}

function buildFallbackKeywords(payload: AiAnswerPayload) {
  return [...new Set([payload.topic.trim(), ...uniqueTokens(payload.question)])]
    .filter(Boolean)
    .slice(0, 2);
}

function inferAiAnswerType(question: string): "개념 정의" | "문제 풀이 가이드" {
  const normalized = normalizeText(question);
  const problemPatterns = [
    "문제",
    "풀이",
    "풀어",
    "코드",
    "구현",
    "로직",
    "공식",
    "계산",
    "해결",
    "알고리즘",
  ];

  return problemPatterns.some((pattern) => normalized.includes(pattern))
    ? "문제 풀이 가이드"
    : "개념 정의";
}

function buildFallbackAnswer(payload: AiAnswerPayload): AiAnswerData {
  return {
    keywords: buildFallbackKeywords(payload),
    type: inferAiAnswerType(payload.question),
    answer: sanitizeAiText(
      [
        `${payload.topic}의 핵심부터 짚겠습니다.`,
        "지금은 AI 키가 없어 기본 설명 모드로 답합니다.",
        "개념을 한 문장으로 다시 말하고 예시나 연결 개념을 하나만 붙여 보세요.",
      ].join("\n\n")
    ),
  };
}

function parseUnderstandingAnalysisResponse(rawText: string) {
  const jsonText = extractJsonText(rawText).replace(/^\uFEFF/, "").trim();
  let parsed: {
    score?: unknown;
    good_points?: unknown;
    goodPoints?: unknown;
    bad_points?: unknown;
    badPoints?: unknown;
    overall_feedback?: unknown;
    overallFeedback?: unknown;
  };

  try {
    parsed = JSON.parse(jsonText) as {
      score?: unknown;
      good_points?: unknown;
      goodPoints?: unknown;
      bad_points?: unknown;
      badPoints?: unknown;
      overall_feedback?: unknown;
      overallFeedback?: unknown;
    };
  } catch (error) {
    throw new UnderstandingAnalysisParseError(
      "Gemini 이해도 분석 응답이 유효한 JSON이 아닙니다.",
      {
        rawText,
        jsonText,
        parseError:
          error instanceof Error ? error.message : "알 수 없는 JSON 파싱 오류",
      }
    );
  }

  const scoreValue =
    typeof parsed.score === "number"
      ? parsed.score
      : Number(String(parsed.score ?? "").match(/\d+/)?.[0] ?? 0);

  const score = Math.max(
    0,
    Math.min(
      100,
      Math.round(scoreValue)
    )
  );

  const normalizePointList = (value: unknown) => {
    if (Array.isArray(value)) {
      return value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, 5);
    }

    if (typeof value === "string") {
      return value
        .split(/\n+|(?<=\.)\s+/)
        .map((item) => item.replace(/^[-•\d.)\s]+/, "").trim())
        .filter(Boolean)
        .slice(0, 5);
    }

    return [];
  };

  const goodPoints = normalizePointList(parsed.good_points ?? parsed.goodPoints);

  const badPoints = normalizePointList(parsed.bad_points ?? parsed.badPoints);

  const overallFeedback =
    typeof (parsed.overall_feedback ?? parsed.overallFeedback) === "string"
      ? String(parsed.overall_feedback ?? parsed.overallFeedback).trim()
      : "";

  if (!overallFeedback) {
    throw new UnderstandingAnalysisParseError(
      "이해도 분석 결과에 overall_feedback이 없습니다.",
      {
        rawText,
        jsonText,
        parsedKeys: Object.keys(parsed),
        hasScore: parsed.score !== undefined,
        hasGoodPoints:
          parsed.good_points !== undefined || parsed.goodPoints !== undefined,
        hasBadPoints:
          parsed.bad_points !== undefined || parsed.badPoints !== undefined,
        hasOverallFeedback:
          parsed.overall_feedback !== undefined ||
          parsed.overallFeedback !== undefined,
        normalizedGoodPointsCount: goodPoints.length,
        normalizedBadPointsCount: badPoints.length,
      }
    );
  }

  return {
    score,
    good_points:
      goodPoints.length > 0 ? goodPoints : ["핵심 개념을 다시 꺼내 적은 점은 좋습니다."],
    bad_points:
      badPoints.length > 0
        ? badPoints
        : ["세 문장에서 핵심 맥락이 얼마나 이어지는지 다시 확인해 보세요."],
    overall_feedback: overallFeedback,
  } satisfies UnderstandingAnalysis;
}

function buildFallbackUnderstandingAnalysis(
  payload: UnderstandingAnalysisValues
): UnderstandingAnalysis {
  const filledOutputs = payload.outputs.filter((output) => output.trim().length > 0);
  const averageLength =
    filledOutputs.length > 0
      ? filledOutputs.reduce((total, output) => total + output.trim().length, 0) /
        filledOutputs.length
      : 0;
  const distinctOutputs = new Set(
    filledOutputs.map((output) => output.replace(/\s+/g, " ").trim())
  ).size;

  let score = 55;

  if (averageLength >= 55) {
    score += 12;
  } else if (averageLength < 28) {
    score -= 10;
  }

  if (distinctOutputs >= 2) {
    score += 8;
  }

  if (payload.chapterNote.trim().length >= 20) {
    score += 5;
  }

  score = Math.max(35, Math.min(82, Math.round(score)));

  return {
    score,
    good_points: [
      "같은 핵심을 책 없이 세 번 반복해서 꺼내 적었습니다.",
      "핵심 주제와 메모를 바탕으로 자신의 문장으로 다시 정리했습니다.",
    ],
    bad_points: [
      "AI 응답 형식이 맞지 않아 이번 분석은 임시 판정으로 표시했습니다.",
      "문장 사이 핵심 연결과 표현 정확도는 한 번 더 점검해 보세요.",
    ],
    overall_feedback:
      "AI 응답을 안정적으로 해석하지 못해 임시 분석으로 표시했습니다. 잠시 뒤 다시 시도하면 더 정확한 이해도 분석을 받을 수 있습니다.",
  };
}

function truncateForLog(value: string, maxLength = 4000) {
  if (value.length <= maxLength) {
    return value;
  }

  return `${value.slice(0, maxLength)}\n...[truncated ${value.length - maxLength} chars]`;
}

function serializeForLog(value: unknown, maxLength = 8000) {
  try {
    return truncateForLog(JSON.stringify(value, null, 2), maxLength);
  } catch {
    return truncateForLog(String(value), maxLength);
  }
}

function summarizeGeminiPayload(payload: unknown) {
  if (!payload || typeof payload !== "object") {
    return {
      payloadType: payload === null ? "null" : typeof payload,
    };
  }

  const payloadObject = payload as {
    candidates?: Array<{
      finishReason?: unknown;
      content?: { parts?: Array<{ text?: unknown }> };
    }>;
    promptFeedback?: unknown;
    usageMetadata?: unknown;
  };

  const candidates = Array.isArray(payloadObject.candidates)
    ? payloadObject.candidates
    : [];

  return {
    candidateCount: candidates.length,
    finishReasons: candidates.map((candidate) => candidate.finishReason ?? null),
    textPartCount: candidates.reduce((count, candidate) => {
      const parts = candidate.content?.parts;
      return count + (Array.isArray(parts) ? parts.length : 0);
    }, 0),
    promptFeedback: payloadObject.promptFeedback ?? null,
    usageMetadata: payloadObject.usageMetadata ?? null,
  };
}

function logUnderstandingAnalysisFailure(params: {
  attempt: number;
  payload: UnderstandingAnalysisValues;
  geminiResponse: GeminiTextResponse;
  error: Error;
}) {
  const { attempt, payload, geminiResponse, error } = params;
  const debug =
    error instanceof UnderstandingAnalysisParseError ? error.debug : undefined;

  console.error("[understanding-analysis] Gemini parse failed", {
    attempt,
    model: DEFAULT_MODEL,
    reason: error.message,
    expectedShape: {
      score: "number",
      good_points: "string[]",
      bad_points: "string[]",
      overall_feedback: "string",
    },
    inputSummary: {
      topic: payload.topic,
      chapterNoteLength: payload.chapterNote.trim().length,
      outputLengths: payload.outputs.map((output) => output.trim().length),
    },
    geminiSummary: summarizeGeminiPayload(geminiResponse.payload),
    extractedText: geminiResponse.text
      ? truncateForLog(geminiResponse.text)
      : null,
    debug,
    rawPayload: serializeForLog(geminiResponse.payload),
  });
}

async function generateUnderstandingAnalysisWithGemini(
  payload: UnderstandingAnalysisValues
) {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY가 설정되어 있지 않아 이해도 분석을 실행할 수 없습니다.");
  }

  const userPrompt = [
    "아래 학습 데이터를 바탕으로 이해도를 평가해 주세요.",
    "이 평가는 같은 핵심을 책 없이 세 번 떠올려 적는 반복 회상 방식입니다.",
    "세 번의 입력이 거의 같거나 완전히 같아도 괜찮으며, 그 자체는 감점 요인이 아닙니다.",
    "예시나 확장 내용이 없더라도 핵심 개념이 정확하면 감점하지 마세요.",
    "반드시 JSON만 출력해 주세요.",
    "",
    `핵심 주제 (topic): ${payload.topic}`,
    `챕터 메모 (memo): ${payload.chapterNote}`,
    `sentence_1: ${payload.outputs[0]}`,
    `sentence_2: ${payload.outputs[1]}`,
    `sentence_3: ${payload.outputs[2]}`,
    "",
    "반드시 아래 형식만 사용해 주세요.",
    '{"score": <0~100 사이 정수>, "good_points": ["강점1"], "bad_points": ["개선점1"], "overall_feedback": "종합 피드백"}',
  ].join("\n");

  const understandingResponseSchema = {
    type: "OBJECT",
    properties: {
      score: { type: "NUMBER" },
      good_points: {
        type: "ARRAY",
        items: { type: "STRING" },
      },
      bad_points: {
        type: "ARRAY",
        items: { type: "STRING" },
      },
      overall_feedback: { type: "STRING" },
    },
    required: ["score", "good_points", "bad_points", "overall_feedback"],
  } as const;

  let lastParseError: Error | null = null;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const geminiResponse = await callGeminiWithSystemInstructionDetailed(
      UNDERSTANDING_ANALYSIS_SYSTEM_PROMPT,
      userPrompt,
      1600,
      0.05,
      understandingResponseSchema
    );
    const text = geminiResponse.text;

    if (!text) {
      lastParseError = new Error("Gemini가 이해도 분석 결과를 반환하지 않았습니다.");
      logUnderstandingAnalysisFailure({
        attempt: attempt + 1,
        payload,
        geminiResponse,
        error: lastParseError,
      });
      continue;
    }

    try {
      return parseUnderstandingAnalysisResponse(text);
    } catch (error) {
      lastParseError =
        error instanceof Error
          ? error
          : new Error("Gemini 이해도 분석 결과를 파싱하지 못했습니다.");
      logUnderstandingAnalysisFailure({
        attempt: attempt + 1,
        payload,
        geminiResponse,
        error: lastParseError,
      });
    }
  }

  console.error("이해도 분석 JSON 파싱 에러:", lastParseError);
  return buildFallbackUnderstandingAnalysis(payload);
}

function getTodayRange() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);

  const end = new Date(start);
  end.setDate(end.getDate() + 1);

  return { start, end };
}

async function getTodayAiQuestionUsage(userId: string): Promise<DailyAiUsageData> {
  const db = getDb();
  const { start, end } = getTodayRange();

  const rows = await db
    .select({
      count: sql<number>`count(*)::int`,
    })
    .from(aiQuestions)
    .where(
      and(
        eq(aiQuestions.userId, userId),
        gte(aiQuestions.createdAt, start),
        lt(aiQuestions.createdAt, end)
      )
    );

  const used = rows[0]?.count ?? 0;

  return {
    used,
    limit: DAILY_AI_QUESTION_LIMIT,
    remaining: Math.max(DAILY_AI_QUESTION_LIMIT - used, 0),
  };
}

async function ensureSessionId(
  requestedSessionId: string | undefined,
  userId: string
) {
  const db = getDb();
  const now = new Date();

  if (requestedSessionId) {
    const existingSession = await db
      .select({ id: studySessions.id })
      .from(studySessions)
      .where(
        and(
          eq(studySessions.id, requestedSessionId),
          eq(studySessions.userId, userId)
        )
      )
      .limit(1);

    if (existingSession[0]) {
      return existingSession[0].id;
    }
  }

  const createdSession = await db
    .insert(studySessions)
    .values({
      userId,
      status: "review",
      startedAt: now,
      studyEndedAt: now,
      breakEndedAt: now,
      ambientTheme: "forest",
      ambientSound: "rain",
      updatedAt: now,
    })
    .returning({ id: studySessions.id });

  return createdSession[0].id;
}

async function ensureTopicId(
  sessionId: string,
  userId: string,
  topicTitle: string,
  summary?: string
) {
  const db = getDb();
  const now = new Date();

  const existingTopic = await db
    .select({ id: topics.id })
    .from(topics)
    .where(and(eq(topics.sessionId, sessionId), eq(topics.title, topicTitle)))
    .limit(1);

  if (existingTopic[0]) {
    await db
      .update(topics)
      .set({
        summary: summary || null,
        updatedAt: now,
      })
      .where(eq(topics.id, existingTopic[0].id));

    return existingTopic[0].id;
  }

  const insertedTopic = await db
    .insert(topics)
    .values({
      sessionId,
      userId,
      title: topicTitle,
      summary: summary || null,
      updatedAt: now,
    })
    .returning({ id: topics.id });

  return insertedTopic[0].id;
}

async function searchWikipediaTitle(topic: string, language: "ko" | "en") {
  const response = await fetch(
    `https://${language}.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(
      topic
    )}&limit=1&namespace=0&format=json&origin=*`,
    { cache: "no-store" }
  );

  if (!response.ok) {
    return null;
  }

  const payload = (await response.json()) as [string, string[], unknown, string[]];
  const titles = Array.isArray(payload[1]) ? payload[1] : [];
  const urls = Array.isArray(payload[3]) ? payload[3] : [];

  if (!titles[0] || !urls[0]) {
    return null;
  }

  return {
    title: titles[0],
    url: urls[0],
  };
}

async function fetchWikipediaSummary(title: string, language: "ko" | "en") {
  const response = await fetch(
    `https://${language}.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&redirects=1&titles=${encodeURIComponent(
      title
    )}&format=json&origin=*`,
    { cache: "no-store" }
  );

  if (!response.ok) {
    return null;
  }

  const payload = (await response.json()) as {
    query?: { pages?: Record<string, { extract?: string }> };
  };
  const pages = payload.query?.pages;

  if (!pages) {
    return null;
  }

  const page = Object.values(pages)[0];
  const summary = page?.extract?.trim();

  return summary ? summary : null;
}

async function fetchWikipediaSource(topic: string): Promise<WikipediaSource | null> {
  for (const language of ["ko", "en"] as const) {
    const titleResult = await searchWikipediaTitle(topic, language);
    if (!titleResult) {
      continue;
    }

    const summary = await fetchWikipediaSummary(titleResult.title, language);
    if (!summary) {
      continue;
    }

    return {
      title: titleResult.title,
      url: titleResult.url,
      summary,
      language,
    };
  }

  return null;
}

function extractGeminiAnswer(payload: unknown) {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const candidates = (payload as { candidates?: unknown[] }).candidates;
  if (!Array.isArray(candidates)) {
    return null;
  }

  const texts = candidates.flatMap((candidate) => {
    if (!candidate || typeof candidate !== "object") {
      return [];
    }

    const content = (candidate as { content?: unknown }).content;
    if (!content || typeof content !== "object") {
      return [];
    }

    const parts = (content as { parts?: unknown[] }).parts;
    if (!Array.isArray(parts)) {
      return [];
    }

    return parts.flatMap((part) => {
      if (!part || typeof part !== "object") {
        return [];
      }

      const text = (part as { text?: unknown }).text;
      return typeof text === "string" && text.trim() ? [text.trim()] : [];
    });
  });

  return texts.length > 0 ? texts.join("\n\n") : null;
}

function parseLabeledReferenceAnswers(rawText: string) {
  const lines = sanitizeAiText(rawText)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const mapping: Record<"정의" | "예시" | "연결", string> = {
    정의: "",
    예시: "",
    연결: "",
  };

  for (const line of lines) {
    if (line.startsWith("정의:")) {
      mapping.정의 = line.replace("정의:", "").trim();
    } else if (line.startsWith("예시:")) {
      mapping.예시 = line.replace("예시:", "").trim();
    } else if (line.startsWith("연결:")) {
      mapping.연결 = line.replace("연결:", "").trim();
    }
  }

  if (!mapping.정의 || !mapping.예시 || !mapping.연결) {
    return null;
  }

  return [mapping.정의, mapping.예시, mapping.연결] as [string, string, string];
}

async function callGemini(prompt: string, maxOutputTokens = 500, temperature = 0.35) {
  if (!process.env.GEMINI_API_KEY) {
    return null;
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${DEFAULT_MODEL}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": process.env.GEMINI_API_KEY,
      },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [{ text: prompt }],
          },
        ],
        generationConfig: {
          temperature,
          maxOutputTokens,
        },
      }),
    }
  );

  if (!response.ok) {
    throw new Error("응답을 가져오지 못했습니다.");
  }

  const payloadData = (await response.json()) as unknown;
  return extractGeminiAnswer(payloadData);
}

async function callGeminiWithSystemInstruction(
  systemPrompt: string,
  userPrompt: string,
  maxOutputTokens = 700,
  temperature = 0.2,
  responseSchema?: Record<string, unknown>
) {
  const result = await callGeminiWithSystemInstructionDetailed(
    systemPrompt,
    userPrompt,
    maxOutputTokens,
    temperature,
    responseSchema
  );

  return result.text;
}

async function callGeminiWithSystemInstructionDetailed(
  systemPrompt: string,
  userPrompt: string,
  maxOutputTokens = 700,
  temperature = 0.2,
  responseSchema?: Record<string, unknown>
): Promise<GeminiTextResponse> {
  if (!process.env.GEMINI_API_KEY) {
    return { payload: null, text: null };
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${DEFAULT_MODEL}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": process.env.GEMINI_API_KEY,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemPrompt }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: userPrompt }],
          },
        ],
        generationConfig: {
          temperature,
          maxOutputTokens,
          responseMimeType: "application/json",
          ...(responseSchema ? { responseSchema } : {}),
        },
      }),
    }
  );

  if (!response.ok) {
    throw new Error("Gemini 이해도 분석 응답을 가져오지 못했습니다.");
  }

  const payloadData = (await response.json()) as unknown;
  return {
    payload: payloadData,
    text: extractGeminiAnswer(payloadData),
  };
}

async function generateAiAnswer(payload: AiAnswerPayload): Promise<AiAnswerData> {
  if (!process.env.GEMINI_API_KEY) {
    return buildFallbackAnswer(payload);
  }

  const userPrompt = [
    `핵심 주제: ${payload.topic}`,
    `질문: ${payload.question}`,
    "사용자가 적은 복습 문장:",
    payload.contextOutputs.length > 0
      ? payload.contextOutputs.map((output, index) => `${index + 1}. ${output}`).join("\n")
      : "아직 없습니다.",
  ].join("\n");

  const aiRawText = await callGeminiWithSystemInstruction(
    GLOSSARY_TUTOR_SYSTEM_PROMPT,
    userPrompt,
    2000,
    0.2
  );

  try {
    const rawText = extractJsonText(aiRawText ?? "");
    const cleanText = rawText.replace(/```json/g, "").replace(/```/g, "").trim();
    const parsedData = JSON.parse(cleanText) as {
      keywords?: unknown;
      type?: unknown;
      answer?: unknown;
    };

    return {
      keywords: Array.isArray(parsedData.keywords)
        ? (parsedData.keywords as string[])
            .filter((keyword): keyword is string => typeof keyword === "string")
            .map((keyword) => keyword.trim())
            .filter(Boolean)
            .slice(0, 2)
        : [],
      type:
        parsedData.type === "문제 풀이 가이드"
          ? "문제 풀이 가이드"
          : "개념 정의",
      answer: sanitizeAiText(
        typeof parsedData.answer === "string"
          ? parsedData.answer
          : aiRawText ?? buildFallbackAnswer(payload).answer
      ),
    };
  } catch (error) {
    console.error("AI 질문 JSON 파싱 에러:", error);

    return {
      keywords: buildFallbackKeywords(payload),
      type: inferAiAnswerType(payload.question),
      answer: extractAiDisplayAnswer(
        sanitizeAiText(aiRawText ?? buildFallbackAnswer(payload).answer)
      ),
    };
  }
}

export async function cleanupStaleCache(): Promise<CleanupStaleCacheResult> {
  try {
    const db = getDb();
    const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const deletedRows = await db
      .delete(aiCache)
      .where(and(lt(aiCache.lastAccessedAt, cutoff), lt(aiCache.hitCount, 2)))
      .returning({ id: aiCache.id });

    return {
      success: true,
      message: "오래된 캐시를 정리했습니다.",
      deletedCount: deletedRows.length,
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "오래된 캐시를 정리하는 중 오류가 발생했습니다.",
    };
  }
}

export async function getDailyAiQuestionUsageAction(): Promise<GetDailyAiUsageResult> {
  try {
    const userId = await requireAuthenticatedUserId();
    const usage = await getTodayAiQuestionUsage(userId);

    return {
      success: true,
      message: "오늘 질문 사용량을 불러왔습니다.",
      data: usage,
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "오늘 질문 사용량을 불러오는 중 오류가 발생했습니다.",
    };
  }
}

export async function getCachedAiAnswer(
  input: AiQuestionValues
): Promise<CachedAiAnswerResult> {
  try {
    await requireAuthenticatedUserId();
    const parsed = aiQuestionSchema.parse(input);
    const resolvedTopic = buildQuestionTopic(parsed.topic, parsed.question);
    const normalizedQuestion = normalizeQuestion(parsed.question);
    const db = getDb();

    const existingCache = await db
      .select({
        id: aiCache.id,
        topic: aiCache.topic,
        normalizedQuestion: aiCache.normalizedQuestion,
        keywords: aiCache.keywords,
        answer: aiCache.answer,
      })
      .from(aiCache)
      .where(
        and(
          eq(aiCache.topic, resolvedTopic),
          eq(aiCache.normalizedQuestion, normalizedQuestion)
        )
      )
      .limit(1);

    if (existingCache[0]) {
      const now = new Date();

      await db
        .update(aiCache)
        .set({
          hitCount: sql`${aiCache.hitCount} + 1`,
          lastAccessedAt: now,
        })
        .where(eq(aiCache.id, existingCache[0].id));

      return {
        success: true,
        message: "캐시된 AI 답변을 불러왔습니다.",
        data: {
          topic: existingCache[0].topic,
          normalizedQuestion: existingCache[0].normalizedQuestion,
          keywords: Array.isArray(existingCache[0].keywords)
            ? existingCache[0].keywords
            : [],
          type: inferAiAnswerType(parsed.question),
          answer: existingCache[0].answer,
          cacheHit: true,
        },
      };
    }

    const aiResult = await generateAiAnswer({
      topic: resolvedTopic,
      question: parsed.question.trim(),
      contextOutputs: parsed.contextOutputs,
    });
    const now = new Date();

    await db
      .insert(aiCache)
      .values({
        topic: resolvedTopic,
        normalizedQuestion,
        keywords: aiResult.keywords,
        answer: aiResult.answer,
        hitCount: 1,
        lastAccessedAt: now,
      })
      .onConflictDoUpdate({
        target: [aiCache.topic, aiCache.normalizedQuestion],
        set: {
          keywords: aiResult.keywords,
          answer: aiResult.answer,
          lastAccessedAt: now,
        },
      });

    await cleanupStaleCache();

    return {
      success: true,
      message: "새 AI 답변을 만들고 캐시에 저장했습니다.",
      data: {
        topic: resolvedTopic,
        normalizedQuestion,
        keywords: aiResult.keywords,
        type: aiResult.type,
        answer: aiResult.answer,
        cacheHit: false,
      },
    };
  } catch (error) {
    if (error instanceof ZodError) {
      const fieldErrors = mapZodError(error);
      return {
        success: false,
        message: firstFieldError(fieldErrors) ?? "질문 내용을 다시 확인해 주세요.",
        fieldErrors,
      };
    }

    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "AI 캐시를 조회하는 중 오류가 발생했습니다.",
    };
  }
}

function buildReferenceAnswersFromSummary(
  payload: ReferenceAnswerValues,
  source: WikipediaSource
) {
  const sentences = splitSentences(source.summary);
  const first = trimSentence(sentences[0] ?? `${payload.topic}의 핵심 개념을 먼저 짚습니다.`);
  const second = trimSentence(
    sentences[1] ?? `${payload.topic}를 실제 장면에 연결하면 이해가 더 선명해집니다.`
  );
  const third = trimSentence(
    sentences[2] ?? `${payload.topic}를 다른 개념과 연결해 보면 구조가 더 잘 보입니다.`
  );

  return [
    first,
    `${payload.topic}를 실제 상황에 적용하면 ${second}`,
    `${payload.topic}를 다른 개념과 연결해서 보면 ${third}`,
  ] as [string, string, string];
}

async function generateReferenceAnswersWithGemini(
  payload: ReferenceAnswerValues,
  source: WikipediaSource
) {
  if (!process.env.GEMINI_API_KEY) {
    return null;
  }

  const prompt = [
    AI_COACH_PERSONA,
    "",
    "아래 자료를 바탕으로 학습용 모범 답안 3개를 작성하세요.",
    "형식은 아래 세 줄만 사용하세요.",
    "정의: ...",
    "예시: ...",
    "연결: ...",
    "",
    "규칙:",
    "- 한국어만 사용",
    "- 마크다운 기호 사용 금지",
    "- 각 답안은 1~2문장",
    "- 그대로 베끼기보다 학습자가 구조를 참고할 수 있게 정리",
    "",
    `핵심 주제: ${payload.topic}`,
    `챕터 메모: ${payload.chapterNote}`,
    "학습자가 적은 세 문장:",
    payload.outputs.map((output, index) => `${index + 1}. ${output}`).join("\n"),
    "",
    `참고 자료 제목: ${source.title}`,
    `참고 자료 요약: ${source.summary}`,
  ].join("\n");

  const text = await callGemini(prompt, 500, 0.25);
  if (!text) {
    return null;
  }

  return parseLabeledReferenceAnswers(text);
}

async function generateReferenceAnswersGeminiFallback(
  payload: ReferenceAnswerValues
): Promise<[string, string, string] | null> {
  if (!process.env.GEMINI_API_KEY) {
    return null;
  }

  const prompt = [
    AI_COACH_PERSONA,
    "",
    "아래 학습 정보를 바탕으로 학습용 모범 답안 3개를 작성하세요.",
    "형식은 아래 세 줄만 사용하세요.",
    "정의: ...",
    "예시: ...",
    "연결: ...",
    "",
    "규칙:",
    "- 한국어만 사용",
    "- 마크다운 기호 사용 금지",
    "- 각 답안은 1~2문장",
    "- 학습자가 구조를 참고할 수 있게 핵심만 정리",
    "",
    `핵심 주제: ${payload.topic}`,
    `챕터 메모: ${payload.chapterNote}`,
    "학습자가 적은 세 문장:",
    payload.outputs.map((output, index) => `${index + 1}. ${output}`).join("\n"),
  ].join("\n");

  const text = await callGemini(prompt, 500, 0.25);
  if (!text) {
    return null;
  }

  return parseLabeledReferenceAnswers(text);
}

function buildSimpleReferenceAnswers(
  payload: ReferenceAnswerValues
): [string, string, string] {
  return [
    `${payload.topic}의 핵심 개념은 챕터 메모를 기준으로 정확하게 정의할 수 있습니다.`,
    `${payload.topic}를 실제 상황에 적용하면 이해가 더 선명해집니다.`,
    `${payload.topic}를 다른 개념과 연결해서 보면 전체 구조가 잘 보입니다.`,
  ];
}

export async function saveReviewAction(
  input: ReviewFormValues
): Promise<SaveReviewResult> {
  try {
    const parsed = reviewFormSchema.parse(input);
    const db = getDb();
    const userId = await requireAuthenticatedUserId();
    const sessionId = await ensureSessionId(parsed.studySessionId, userId);
    const topicId = await ensureTopicId(
      sessionId,
      userId,
      parsed.topic,
      parsed.chapterNote
    );
    const now = new Date();
    const reviewIntervals = [1, 3, 7];

    await db.delete(reviews).where(eq(reviews.topicId, topicId));
    await db.delete(reviewSchedules).where(eq(reviewSchedules.topicId, topicId));

    const insertedReviews = await db
      .insert(reviews)
      .values(
        parsed.outputs.map((content, index) => ({
          sessionId,
          topicId,
          userId,
          outputIndex: index + 1,
          content,
        }))
      )
      .returning({ id: reviews.id });

    await db
      .update(studySessions)
      .set({
        status: "completed",
        totalReviewCount: parsed.outputs.length,
        completedAt: now,
        updatedAt: now,
      })
      .where(eq(studySessions.id, sessionId));

    await db.insert(reviewSchedules).values(
      reviewIntervals.map((days, index) => {
        const dueAt = new Date(now);
        dueAt.setDate(dueAt.getDate() + days);

        return {
          userId,
          topicId,
          stageIndex: index + 1,
          dueAt,
          updatedAt: now,
        };
      })
    );

    const savedReviewIds = insertedReviews.map((review) => review.id);

    revalidatePath("/review");
    revalidatePath("/reviews");

    return {
      success: true,
      message: "복습 내용이 저장되었습니다.",
      data: {
        sessionId,
        topicId,
        reviewIds: savedReviewIds,
      },
    };
  } catch (error) {
    if (error instanceof ZodError) {
      return {
        success: false,
        message: "입력값을 다시 확인해 주세요.",
        fieldErrors: mapZodError(error),
      };
    }

    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "복습을 저장하는 중 알 수 없는 오류가 발생했습니다.",
    };
  }
}

export async function evaluateReviewUnderstandingAction(
  input: UnderstandingAnalysisValues
): Promise<EvaluateUnderstandingResult> {
  try {
    await requireAuthenticatedUserId();
    const parsed = understandingAnalysisSchema.parse(input);
    const data = await generateUnderstandingAnalysisWithGemini(parsed);

    return {
      success: true,
      message: "Gemini가 세 문장을 바탕으로 이해도를 분석했습니다.",
      data,
    };
  } catch (error) {
    if (error instanceof ZodError) {
      return {
        success: false,
        message: "분석 전에 입력 내용을 다시 확인해 주세요.",
        fieldErrors: mapZodError(error),
      };
    }

    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "이해도 분석 중 오류가 발생했습니다.",
    };
  }
}

export async function generateReferenceAnswersAction(
  input: ReferenceAnswerValues
): Promise<GenerateReferenceAnswersResult> {
  try {
    await requireAuthenticatedUserId();
    const parsed = referenceAnswerSchema.parse(input);
    const source = await fetchWikipediaSource(parsed.topic);

    const answers = source
      ? (await generateReferenceAnswersWithGemini(parsed, source)) ??
        buildReferenceAnswersFromSummary(parsed, source)
      : (await generateReferenceAnswersGeminiFallback(parsed)) ??
        buildSimpleReferenceAnswers(parsed);

    return {
      success: true,
      message: source
        ? "참고 자료를 바탕으로 모범 답안을 불러왔습니다."
        : "AI가 직접 생성한 모범 답안을 불러왔습니다.",
      data: {
        answers,
        sourceTitle: source?.title ?? "AI 생성 참고 답안",
        sourceUrl: source?.url ?? "",
        sourceSummary: source
          ? trimSentence(source.summary, 220)
          : "위키피디아에서 참고 자료를 찾지 못해 AI가 직접 생성한 모범 답안입니다.",
        sourceLanguage: source?.language ?? "ko",
      },
    };
  } catch (error) {
    if (error instanceof ZodError) {
      return {
        success: false,
        message: "모범 답안을 만들기 전에 입력 내용을 다시 확인해 주세요.",
        fieldErrors: mapZodError(error),
      };
    }

    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "모범 답안을 불러오는 중 오류가 발생했습니다.",
    };
  }
}

export async function askAiQuestionAction(
  input: AiQuestionValues
): Promise<AskAiResult> {
  try {
    const userId = await requireAuthenticatedUserId();
    const usage = await getTodayAiQuestionUsage(userId);

    if (usage.remaining <= 0) {
      return {
        success: false,
        message: "오늘 AI 질문은 3번까지입니다. 내일 다시 물어보세요.",
        usage,
      };
    }

    const cachedResult = await getCachedAiAnswer(input);

    if (!cachedResult.success) {
      return {
        ...cachedResult,
        usage,
      };
    }

    const parsed = aiQuestionSchema.parse(input);
    const resolvedTopic = buildQuestionTopic(parsed.topic, parsed.question);
    const createdAt = new Date().toISOString();
    const displayAnswer = extractAiDisplayAnswer(cachedResult.data.answer);
    const maybeDb = getDbOrNull();

    if (maybeDb) {
      const sessionId = await ensureSessionId(parsed.studySessionId, userId);
      const topicId = await ensureTopicId(sessionId, userId, resolvedTopic);

      await maybeDb.insert(aiQuestions).values({
        sessionId,
        topicId,
        reviewId: parsed.reviewId || null,
        userId,
        question: parsed.question,
        answer: displayAnswer,
      });
    }

    const nextUsage = await getTodayAiQuestionUsage(userId);

    return {
      success: true,
      answer: displayAnswer,
      keywords: cachedResult.data.keywords,
      type: cachedResult.data.type,
      createdAt,
      message: cachedResult.data.cacheHit
        ? "AI 캐시 답변을 불러왔습니다."
        : "AI 답변이 생성되었습니다.",
      cacheHit: cachedResult.data.cacheHit,
      usage: nextUsage,
    };
  } catch (error) {
    if (error instanceof ZodError) {
      const fieldErrors = mapZodError(error);
      return {
        success: false,
        message: firstFieldError(fieldErrors) ?? "질문 내용을 다시 확인해 주세요.",
        fieldErrors,
      };
    }

    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "AI 질문 처리 중 오류가 발생했습니다.",
    };
  }
}
