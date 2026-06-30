export type GlossaryItem = {
  term: string;
  meaning: string;
};

const stopwords = new Set([
  "나오는",
  "나오는",
  "관련",
  "관한",
  "설명",
  "설명해줘",
  "설명해주세요",
  "알려줘",
  "알려주세요",
  "정리",
  "정리해줘",
  "정리해주세요",
  "무엇",
  "뭐",
  "뭐야",
  "뭔데",
  "질문",
  "개념",
  "핵심",
  "핵심개념",
  "핵심 개념",
  "차이",
  "비교",
  "이유",
  "대해",
  "대해서",
  "대하여",
  "줄",
  "줄로",
  "세",
  "세줄",
  "세 줄",
  "좀",
  "주세요",
]);

const removableSuffixes = [
  "에대해서",
  "에대해",
  "대해서",
  "대해",
  "에서는",
  "에서",
  "으로는",
  "로는",
  "으로",
  "로",
  "이라는",
  "라는",
  "이란",
  "란",
  "입니다",
  "이다",
  "이야",
  "야",
  "은",
  "는",
  "이",
  "가",
  "을",
  "를",
  "의",
  "에",
  "와",
  "과",
  "도",
  "만",
  "요",
];

function trimMeaning(text: string, maxLength = 96) {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) {
    return normalized;
  }

  return `${normalized.slice(0, maxLength).trim()}...`;
}

function cleanNumbering(text: string) {
  return text.replace(/^\d+[.)]\s*/g, "").trim();
}

function trimJsonNoise(text: string) {
  return text
    .replace(/^\s*\{[\s\S]*?"answer"\s*:\s*"/, "")
    .replace(/"\s*}\s*$/, "")
    .replace(/\\"/g, '"')
    .replace(/\\n/g, "\n")
    .trim();
}

export function extractAiDisplayAnswer(answer: string) {
  const cleanText = answer.replace(/```json/g, "").replace(/```/g, "").trim();

  const tryParse = (value: string) => {
    try {
      const parsed = JSON.parse(value) as { answer?: unknown };
      return typeof parsed.answer === "string" ? parsed.answer : null;
    } catch {
      return null;
    }
  };

  const direct = tryParse(cleanText);
  if (direct) {
    return direct;
  }

  const answerFieldMatch = cleanText.match(/"answer"\s*:\s*"([\s\S]*)$/);
  if (answerFieldMatch?.[1]) {
    return trimJsonNoise(answerFieldMatch[1]);
  }

  const objectMatch = cleanText.match(/\{[\s\S]*\}/);
  if (!objectMatch) {
    return trimJsonNoise(answer);
  }

  return tryParse(objectMatch[0]) ?? trimJsonNoise(answer);
}

export function splitAnswerSegments(answer: string) {
  return extractAiDisplayAnswer(answer)
    .split(/\n+/)
    .map((line) => cleanNumbering(line))
    .filter(Boolean);
}

export function cleanGlossaryTerm(term: string) {
  let normalized = term
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized) {
    return "";
  }

  for (const suffix of removableSuffixes) {
    if (normalized.length <= suffix.length + 1) {
      continue;
    }

    if (normalized.endsWith(suffix)) {
      normalized = normalized.slice(0, -suffix.length).trim();
      break;
    }
  }

  if (stopwords.has(normalized.toLowerCase())) {
    return "";
  }

  return normalized;
}

export function extractFallbackTerms(question: string, maxItems = 2) {
  const rawTokens = question.match(/[\p{L}\p{N}]+/gu) ?? [];
  const cleaned = rawTokens
    .map((token) => cleanGlossaryTerm(token))
    .filter((token) => token.length >= 2);

  const unique = [...new Set(cleaned)];

  if (unique.length === 0) {
    return [];
  }

  if (unique.length === 1) {
    return unique;
  }

  return [`${unique.at(-2)} ${unique.at(-1)}`.trim()].slice(0, maxItems);
}

function selectGlossaryTerms(
  keywords: string[] | undefined,
  question: string,
  maxItems: number
) {
  const cleanedKeywords = [...new Set((keywords ?? []).map(cleanGlossaryTerm).filter(Boolean))];
  const multiWordKeywords = cleanedKeywords
    .filter((keyword) => keyword.includes(" "))
    .sort((left, right) => right.length - left.length);

  if (multiWordKeywords[0]) {
    return [multiWordKeywords[0]].slice(0, maxItems);
  }

  if (cleanedKeywords[0]) {
    return [cleanedKeywords.sort((left, right) => right.length - left.length)[0]].slice(
      0,
      maxItems
    );
  }

  return extractFallbackTerms(question, maxItems);
}

export function buildGlossaryItems(params: {
  keywords?: string[];
  question: string;
  answer: string;
  maxItems?: number;
}) {
  const displayAnswer = extractAiDisplayAnswer(params.answer);
  const answerSegments = splitAnswerSegments(displayAnswer);
  const selectedTerms = selectGlossaryTerms(
    params.keywords,
    params.question,
    params.maxItems ?? 2
  );

  return selectedTerms.map((term) => {
    const pickedSegment =
      answerSegments.find((segment) => segment.includes(term)) ??
      answerSegments[0] ??
      displayAnswer;

    return {
      term,
      meaning: trimMeaning(pickedSegment),
    } satisfies GlossaryItem;
  });
}
